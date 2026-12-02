/** Actual offline Renaissance UI qualification; Playwright is test-only. */
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {createExperiment,createWorld,FAMILIES,restoreWorld} from '../src/engine/index.mjs';
import {replaySession} from '../src/engine/continuity.mjs';
const root=resolve(import.meta.dirname,'..'),name=process.argv.includes('--firefox')?'firefox':'chromium';
const out=resolve(process.env.MICROCOSM_RENAISSANCE_OUTPUT||`.browser-renaissance/${name}`);await mkdir(out,{recursive:true});
const driver=process.env.MICROCOSM_PLAYWRIGHT_MODULE||'playwright';const playwright=await import(driver.startsWith('/')?pathToFileURL(driver):driver);
const artifact=resolve(process.env.MICROCOSM_ARTIFACT||'dist/MICROCOSM.html'),bytes=await readFile(artifact);
const report={schema:'microcosm/browser-renaissance',version:1,browser:name,sourceCommit:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),artifactSHA256:createHash('sha256').update(bytes).digest('hex'),checks:[],errors:[],network:[],status:'running'};
let browser,page;const check=(name,data={})=>report.checks.push({name,...data});
try{
 const executablePath=process.env[name==='chromium'?'MICROCOSM_CHROMIUM_EXECUTABLE':'MICROCOSM_FIREFOX_EXECUTABLE'];
 browser=await playwright[name].launch({headless:true,...(executablePath?{executablePath}:{}),args:name==='chromium'?['--no-sandbox','--disable-dev-shm-usage']:[]});report.browserVersion=browser.version();
 const context=await browser.newContext({viewport:{width:1440,height:1000},offline:true,acceptDownloads:true});page=await context.newPage();
 page.on('pageerror',e=>report.errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))report.network.push(r.url());});
 await page.goto(pathToFileURL(artifact).href);
 await page.waitForFunction(()=>{if(document.documentElement.dataset.ready==='true'){microcosmLab.setPlaying(false);return true;}},null,{timeout:120000});check('standalone-launch');
 const cases=[...Object.keys(FAMILIES).map(family=>({family})),...['lenia','symbiotic-matter'].map(family=>({family,numerics:{schemaVersion:1,convolution:'fft64-v1'}}))];
 for(const {family,numerics} of cases){
  const definition=createExperiment(family,{width:32,height:32,seed:314159,steps:0,...(numerics?{numerics}:{})}),expected=createWorld(definition);expected.step(64);
  const result=await page.evaluate(async d=>{await microcosmLab.loadWorld(d,{warm:false,play:false});microcosmLab.step(64);const w=microcosmLab.world,checkpoint=w.snapshot();microcosmLab.step(12);return {checkpoint,future:w.hash()};},definition);
  const native=expected.snapshot();let maxAbs=0;
  for(const key of Object.keys(native.fields))for(let i=0;i<native.fields[key].length;i++)maxAbs=Math.max(maxAbs,Math.abs(native.fields[key][i]-result.checkpoint.fields[key][i]));
  if(native.agents)for(const key of Object.keys(native.agents))for(let i=0;i<native.agents[key].length;i++)maxAbs=Math.max(maxAbs,Math.abs(native.agents[key][i]-result.checkpoint.agents[key][i]));
  assert.ok(maxAbs<=2e-5,`${family} browser/Node maximum difference ${maxAbs}`);
  const continued=await page.evaluate(async checkpoint=>{await microcosmLab.loadWorld(null,{checkpoint,play:false});microcosmLab.step(12);return microcosmLab.world.hash();},result.checkpoint);
  assert.equal(continued,result.future,`${family} exact browser continuation`);check('browser-headless-and-continuation',{family,backend:numerics?.convolution||'direct',maxAbs,exactAt64:restoreWorld(result.checkpoint).hash()===expected.hash()});
 }
 await page.click('#new-experiment');await page.selectOption('#new-family','lenia');await page.selectOption('#new-width','64');await page.selectOption('#new-height','64');await page.selectOption('#new-convolution','fft64-v1');await page.selectOption('#new-boundary','reflect');assert.equal(await page.inputValue('#new-convolution'),'direct');await page.selectOption('#new-boundary','wrap');await page.selectOption('#new-convolution','fft64-v1');await page.click('#new-form button[type="submit"]');await page.waitForFunction(()=>microcosmLab.world.definition.numerics?.convolution==='fft64-v1');await page.evaluate(()=>microcosmLab.setPlaying(false));assert.equal(await page.evaluate(()=>microcosmLab.world.definition.schemaVersion),2);check('explicit-fft-creation-and-versioned-persistence');
 await page.click('#new-experiment');await page.selectOption('#new-family','phase-ocean');await page.selectOption('#new-width','64');await page.selectOption('#new-height','64');await page.click('#new-form button[type="submit"]');
 await page.waitForFunction(()=>microcosmLab.world.definition.family==='phase-ocean'&&!document.querySelector('#loading-overlay:not([hidden])'));
 await page.evaluate(()=>microcosmLab.setPlaying(false));await page.selectOption('#paint-channel','intrinsic');
 const box=await page.locator('#world-canvas').boundingBox();await page.mouse.click(box.x+box.width*.4,box.y+box.height*.45);
 await page.fill('#value-coupling','0.7');await page.locator('#value-coupling').dispatchEvent('change');
 await page.click('#pin-world');await page.check('#comparison-sync');const pairedBox=await page.locator('#world-canvas').boundingBox();await page.mouse.click(pairedBox.x+pairedBox.width*.6,pairedBox.y+pairedBox.height*.5);
 for(let i=0;i<4;i++)await page.click('#step-world');assert.ok((await page.evaluate(()=>microcosmLab.session.events.length))>=3);
 await page.click('#tab-record');const downloading=page.waitForEvent('download');await page.click('#save-session');const saved=resolve(out,'edited-session.json');await(await downloading).saveAs(saved);
 const sessionDoc=JSON.parse(await readFile(saved,'utf8'));assert.equal(replaySession(sessionDoc).hash,sessionDoc.finalHash);check('real-field-parameter-session-and-comparison',{events:sessionDoc.events.length,clock:sessionDoc.elapsedTime});await page.click('#verify-history');await page.waitForFunction(()=>document.querySelector('#replay-status').textContent.startsWith('Exact replay verified'));check('actual-cancellable-history-verifier');
 const original=await page.evaluate(()=>{const h=microcosmLab.world.hash();microcosmLab.world.step=function(){this.field[0]=NaN;this.tick++;throw new Error('qualification partial step');};return h;});
 await page.click('#step-world');assert.equal(await page.evaluate(()=>microcosmLab.world.hash()),original);assert.equal(await page.evaluate(()=>microcosmLab.session.status),'recovered');await page.click('#step-world');check('actual-ui-partial-step-recovery');
 await page.screenshot({path:resolve(out,'workbench.png'),fullPage:true});
 await page.click('#open-discovery');await page.selectOption('#discovery-family','phase-ocean');await page.selectOption('#discovery-candidates','6');await page.selectOption('#discovery-steps','100');await page.click('#run-discovery');
 await page.waitForFunction(()=>document.querySelector('#discovery-status').textContent.startsWith('Campaign complete'),null,{timeout:120000});
 const archiveDownload=page.waitForEvent('download');await page.click('#export-campaign');await(await archiveDownload).saveAs(resolve(out,'discovery-archive.json'));
 const archive=JSON.parse(await readFile(resolve(out,'discovery-archive.json'),'utf8'));assert.equal(archive.status,'complete');assert.equal(archive.results.length,6);check('offline-quality-diversity-worker',{candidates:archive.results.length,archiveCells:Object.keys(archive.archive).length});
 await page.selectOption('#archive-family','phase-ocean');assert.equal(await page.locator('#archive-map-box').isVisible(),true);check('interactive-behavioural-archive-map');await page.screenshot({path:resolve(out,'discovery.png'),fullPage:true});await page.locator('.discovery-card-body button').filter({hasText:'Mutate & compare'}).first().click();assert.equal(await page.isChecked('#comparison-sync'),true);assert.ok(await page.evaluate(()=>microcosmLab.world.definition.provenance.mutation));await page.click('#step-world');check('searched-world-mutation-and-paired-evolution');
 await page.setViewportSize({width:900,height:900});await page.screenshot({path:resolve(out,'compact-layout.png'),fullPage:true});
 assert.equal(report.network.length,0);assert.equal(report.errors.length,0);check('offline-zero-network-and-no-page-errors');report.status='passed';
}catch(error){report.status='failed';report.failure={message:error.message,stack:error.stack};if(page)try{await page.screenshot({path:resolve(out,'failure.png'),fullPage:true});await writeFile(resolve(out,'failure-dom.html'),await page.content());}catch{}throw error;}
finally{await browser?.close();await writeFile(resolve(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,browser:name,checks:report.checks.length,output:out}));}
