/** Optional GUI qualification. Runtime application has no Playwright dependency. */
import { spawn, execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, isAbsolute } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const output = resolve(process.env.MICROCOSM_BROWSER_OUTPUT || resolve(root, 'evidence'));
const moduleName = process.env.MICROCOSM_PLAYWRIGHT_MODULE || 'playwright';
const { chromium, firefox } = await import(isAbsolute(moduleName) ? pathToFileURL(moduleName).href : moduleName)
  .catch(() => { throw new Error('Optional browser qualification requires Playwright. Install it separately or set MICROCOSM_PLAYWRIGHT_MODULE to its index.mjs.'); });
const port = Number(process.env.MICROCOSM_BROWSER_PORT || 4282);
const offlineOnly=process.argv.includes('--offline-only'),firefoxOnly=process.argv.includes('--firefox-only');
if(firefoxOnly&&!offlineOnly)throw new Error('--firefox-only requires --offline-only.');
if(firefoxOnly&&process.argv.includes('--chromium-only'))throw new Error('Choose one browser filter.');
if(offlineOnly&&process.argv.includes('--skip-offline'))throw new Error('--offline-only conflicts with --skip-offline.');
const report = {
  schemaVersion: 1, mode: offlineOnly?'standalone-only':'served-and-standalone',
  startedAt: new Date().toISOString(),
  node: process.version,
  platform: process.platform,
  architecture: process.arch,
  sourceCommit: (() => { try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(); } catch { return null; } })(),
  sourceDirty: (() => { try { return execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim().length > 0; } catch { return null; } })(),
  chromiumArguments: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'],
  status: 'running', checks: [], errors: [], expectedErrors: [], skipped: [], browsers: {},
};
await mkdir(output, { recursive: true });
const server = offlineOnly?null:spawn(process.execPath, ['tools/serve.mjs', '--port', String(port)], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
if(firefoxOnly)report.skipped.push('Chromium explicitly omitted by --firefox-only; separate browser session.');
if(offlineOnly)report.atlasCount=JSON.parse(await readFile(resolve(root,'atlas/index.json'),'utf8')).length;
let browser, expectedError = false;
const check = name => report.checks.push({ name, passed: true });
try {
  if(!offlineOnly){
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Local server startup timed out.')), 10000);
    server.stdout.once('data', () => { clearTimeout(timeout); resolve(); });
    server.once('error', error => { clearTimeout(timeout); reject(error); });
    server.once('exit', code => { if (code) { clearTimeout(timeout); reject(new Error(`Local server exited ${code}; check MICROCOSM_BROWSER_PORT.`)); } });
  });
  browser = await chromium.launch({ headless: true, executablePath: process.env.MICROCOSM_CHROMIUM_EXECUTABLE || undefined, args: ['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'] });
  report.browsers.chromium = browser.version();
  const page = await browser.newPage({ viewport: { width: 1600, height: 1050 }, acceptDownloads: true });
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') (expectedError ? report.expectedErrors : report.errors).push(message.text());
  });
  await page.goto(`http://127.0.0.1:${port}/?specimen=lacuna-reef`);
  await page.waitForFunction(() => document.documentElement.dataset.ready === 'true', null, { timeout: 60000 });
  if (await page.locator('#run-state').textContent() === 'EVOLVING') await page.locator('#play-toggle').click();
  report.atlasCount = await page.locator('.atlas-card').count();
  assert.ok(report.atlasCount >= 7);
  await page.screenshot({ path: resolve(output, 'laboratory.png'), fullPage: true });
  check('Atlas and real simulation rendering');
  const tick = Number(await page.locator('#tick-counter').textContent());
  await page.locator('#step-world').click();
  assert.equal(Number(await page.locator('#tick-counter').textContent()), tick + 1);
  check('Paused single step advances exactly one tick');

  await page.locator('#tab-record').click();
  await page.locator('#hash-world').click();
  const fingerprint = await page.locator('#world-hash').textContent();
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#save-checkpoint').click()]);
  const checkpoint = JSON.parse(await readFile(await download.path(), 'utf8'));
  assert.equal(checkpoint.tick, tick + 1);
  check('Exact checkpoint export captures the displayed tick');
  await page.locator('#tab-controls').click();
  await page.locator('#value-feed').fill('0.04');
  await page.locator('#value-feed').dispatchEvent('change');
  const field = await page.locator('#world-canvas').boundingBox();
  await page.mouse.click(field.x + field.width * .5, field.y + field.height * .5);
  await page.locator('#tab-record').click();
  await page.locator('#hash-world').click();
  assert.notEqual(await page.locator('#world-hash').textContent(), fingerprint);
  check('Live rule change and field painting alter evolving state');
  await page.locator('#import-file').setInputFiles({ name: 'qualified.checkpoint.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(checkpoint)) });
  await page.waitForFunction(() => document.getElementById('run-state').textContent === 'PAUSED');
  await page.locator('#hash-world').click();
  assert.equal(await page.locator('#world-hash').textContent(), fingerprint);
  check('Checkpoint import exactly restores complete state fingerprint');
  expectedError = true;
  await page.locator('#import-file').setInputFiles({ name: 'unsupported.json', mimeType: 'application/json', buffer: Buffer.from('{"schemaVersion":1000}') });
  await page.waitForFunction(() => document.getElementById('toast').textContent.includes('Unsupported schema'));
  expectedError = false;
  await page.locator('#hash-world').click();
  assert.equal(await page.locator('#world-hash').textContent(), fingerprint);
  check('Rejected malformed import preserves existing world');
  expectedError = true;
  await page.evaluate(async () => {
    const { World } = await import('/src/engine/world.mjs');
    const original = World.prototype.step;
    World.prototype.step = function () {
      World.prototype.step = original;
      throw new Error('Qualification: simulated numerical update failure');
    };
  });
  await page.locator('#step-world').click();
  await page.waitForFunction(() => document.getElementById('run-state').textContent === 'HALTED');
  assert.equal(await page.locator('#play-toggle').isDisabled(), true);
  assert.equal(await page.locator('#step-world').isDisabled(), true);
  assert.match(await page.locator('#health-status').textContent(), /restart or restore/);
  expectedError = false;
  await page.locator('#reset-world').click();
  await page.waitForFunction(() => document.getElementById('run-state').textContent === 'PAUSED');
  assert.equal(await page.locator('#step-world').isEnabled(), true);
  await page.locator('#import-file').setInputFiles({ name: 'qualified.checkpoint.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(checkpoint)) });
  await page.waitForFunction(() => document.getElementById('run-state').textContent === 'PAUSED');
  await page.locator('#hash-world').click();
  assert.equal(await page.locator('#world-hash').textContent(), fingerprint);
  check('Failed numerical update blocks continuation until reset or checkpoint restoration');
  await page.locator('#capture-checkpoint').click();
  assert.equal(await page.locator('.checkpoint-row').count(), 1);
  await page.locator('#step-world').click();
  await page.locator('.checkpoint-row button').first().click();
  await page.locator('#hash-world').click();
  assert.equal(await page.locator('#world-hash').textContent(), fingerprint);
  check('In-memory checkpoint restores state after temporal branching');
  await page.locator('#pin-world').click();
  assert.equal(await page.locator('#comparison-panel').isVisible(), true);
  await page.locator('[data-tool="probe"]').click();
  await page.mouse.click(field.x + field.width * .4, field.y + field.height * .4);
  assert.equal(await page.locator('.probe-item').count(), 1);
  check('Pinned comparison and point probe');
  const [metricsDownload] = await Promise.all([page.waitForEvent('download'), page.locator('#export-metrics').click()]);
  const measurements = await readFile(await metricsDownload.path(), 'utf8');
  assert.ok(measurements.split('\r\n')[0].includes('activityInterval'));
  assert.ok(measurements.split('\r\n').length > 2);
  check('Measurement CSV exports numerical rows and explicit activity lag');
  const [pngDownload] = await Promise.all([page.waitForEvent('download'), page.locator('#export-image').click()]);
  const png = await readFile(await pngDownload.path());
  assert.equal(png.subarray(1, 4).toString('ascii'), 'PNG');
  assert.equal(png.readUInt32BE(16), checkpoint.definition.width);
  assert.equal(png.readUInt32BE(20), checkpoint.definition.height);
  check('PNG download preserves native field dimensions');
  await page.locator('#close-comparison').click();

  await page.locator('#new-experiment').click();
  await page.locator('#new-family').selectOption('life');
  await page.locator('#new-width').selectOption('64');
  await page.locator('#new-height').selectOption('64');
  await page.locator('#new-form button[type="submit"]').click();
  await page.waitForFunction(() => document.getElementById('family-label').textContent === 'OUTER-TOTALISTIC LIFE');
  if (await page.locator('#run-state').textContent() === 'EVOLVING') await page.locator('#play-toggle').click();
  await page.locator('#tab-controls').click();
  await page.locator('#life-rule').fill('B36/S23');
  await page.locator('#life-rule').dispatchEvent('change');
  assert.equal(await page.locator('#value-birthMask').inputValue(), '72');
  check('New-world creation and Life birth/survival rule editing');

  await page.locator('#open-discovery').click();
  await page.locator('#discovery-family').selectOption('gray-scott');
  await page.locator('#discovery-candidates').selectOption('6');
  await page.locator('#discovery-steps').selectOption('100');
  await page.locator('#run-discovery').click();
  await page.waitForFunction(() => document.getElementById('discovery-status').textContent.startsWith('Campaign complete'), null, { timeout: 60000 });
  report.discoveryCards = await page.locator('.discovery-card').count();
  assert.ok(report.discoveryCards > 0);
  check('Worker search evaluates candidates and renders retained worlds');
  await page.screenshot({ path: resolve(output, 'laboratory-discovery.png'), fullPage: true });
  const [campaignDownload] = await Promise.all([page.waitForEvent('download'), page.locator('#export-campaign').click()]);
  const campaign = JSON.parse(await readFile(await campaignDownload.path(), 'utf8'));
  assert.equal(campaign.results.length, 6);
  assert.ok(campaign.retained.length > 0);
  check('Campaign export preserves evaluated and retained candidates');
  await page.locator('#discovery-family').selectOption('lenia');
  await page.locator('#discovery-candidates').selectOption('48');
  await page.locator('#discovery-steps').selectOption('1200');
  await page.locator('#run-discovery').click();
  await page.locator('#stop-discovery').click();
  await page.waitForFunction(() => document.getElementById('discovery-status').textContent.startsWith('Campaign stopped'), null, { timeout: 60000 });
  assert.equal(await page.locator('#export-campaign').isEnabled(), true);
  check('Campaign cancellation preserves exportable partial report');
  await page.locator('[data-close="discovery-dialog"]').click();
  await page.locator('.atlas-card[data-id="lacuna-reef"]').click();
  await page.waitForFunction(() => document.getElementById('loading-overlay').hidden);
  if (await page.locator('#run-state').textContent() === 'EVOLVING') await page.locator('#play-toggle').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: resolve(output, 'laboratory-mobile.png'), fullPage: true });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  check('390px responsive layout has no horizontal overflow');
  await browser.close(); browser = null;
  if (process.argv.includes('--chromium-only')) {
    report.skipped.push('Firefox explicitly skipped by --chromium-only');
  } else {
    browser = await firefox.launch({ headless: true, executablePath: process.env.MICROCOSM_FIREFOX_EXECUTABLE || undefined });
    report.browsers.firefox = browser.version();
    // Null viewport supports existing older Firefox Playwright installations too.
    const page = await browser.newPage({ viewport: null });
    page.on('pageerror', error => report.errors.push('Firefox: ' + error.message));
    await page.goto(`http://127.0.0.1:${port}/?specimen=lacuna-reef`);
    await page.waitForFunction(() => document.documentElement.dataset.ready === 'true', null, { timeout: 60000 });
    if (await page.locator('#run-state').textContent() === 'EVOLVING') await page.locator('#play-toggle').click();
    const tick = Number(await page.locator('#tick-counter').textContent());
    await page.locator('#step-world').click();
    assert.equal(Number(await page.locator('#tick-counter').textContent()), tick + 1);
    check('Firefox startup, CPU rendering and exact single step');
  }
  await browser?.close(); browser=null;
  }
  if(process.argv.includes('--skip-offline'))report.skipped.push('Standalone qualification explicitly skipped by --skip-offline');
  else{if(!firefoxOnly)await qualifyOffline(chromium,'chromium');if(!process.argv.includes('--chromium-only'))await qualifyOffline(firefox,'firefox');}
  assert.deepEqual(report.errors, []);
  assert.ok(report.checks.length>0,'Qualification must execute at least one check.');
  report.status = 'pass';
} catch (error) {
  report.status = 'fail';
  report.failure = error.stack || String(error);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server?.kill();
  report.finishedAt = new Date().toISOString();
  await writeFile(resolve(output, 'browser-ui.json'), JSON.stringify(report, null, 2) + '\n');
}
console.log(JSON.stringify({ status: report.status, checks: report.checks.length, errors: report.errors, failure: report.failure, output }, null, 2));

async function qualifyOffline(type, name) {
  const file=resolve(process.env.MICROCOSM_OFFLINE_FILE||resolve(root,'dist/MICROCOSM.html'));
  const bytes=await readFile(file); // Missing artifacts fail, never implicitly skip.
  const packageSha256=createHash('sha256').update(bytes).digest('hex');
  const launch={headless:true,executablePath:process.env[name==='chromium'?'MICROCOSM_CHROMIUM_EXECUTABLE':'MICROCOSM_FIREFOX_EXECUTABLE']||undefined};
  if(name==='chromium')launch.args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'];
  const offlineBrowser=await type.launch(launch);
  const offline={browser:name,version:offlineBrowser.version(),file:'MICROCOSM.html',packageSha256,httpRequests:[],errors:[]};
  report.offline??=[];report.offline.push(offline);
  try{
    const page=await offlineBrowser.newPage({viewport:name==='firefox'?null:{width:1440,height:1000},acceptDownloads:true});
    await page.context().setOffline(true);
    page.on('request',request=>{if(/^https?:/.test(request.url()))offline.httpRequests.push(request.url());});
    page.on('pageerror',error=>offline.errors.push(error.message));
    page.on('console',message=>{if(message.type()==='error')offline.errors.push(message.text());});
    await page.goto(pathToFileURL(file).href);
    await page.waitForFunction(()=>document.documentElement.dataset.ready==='true',null,{timeout:60000});
    if(await page.locator('#run-state').textContent()==='EVOLVING')await page.locator('#play-toggle').click();
    const images=await page.evaluate(async()=>{
      const images=[...document.querySelectorAll('.atlas-card img')];
      for(const image of images)image.loading='eager';
      await Promise.all(images.map(image=>image.decode()));
      return images.map(image=>({embedded:image.src.startsWith('data:image/png;base64,'),width:image.naturalWidth}));
    });
    assert.equal(images.length,report.atlasCount);
    assert.ok(images.every(image=>image.embedded&&image.width>0));
    offline.atlasImages=images.length;
    check(`${name} standalone file opens offline and decodes every embedded Atlas image`);
    await page.locator('#tab-record').click();await page.locator('#hash-world').click();
    const fingerprint=await page.locator('#world-hash').textContent();
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#save-checkpoint').click()]);
    const checkpoint=await readFile(await download.path());
    await page.locator('#step-world').click();
    await page.locator('#import-file').setInputFiles({name:'offline.checkpoint.json',mimeType:'application/json',buffer:checkpoint});
    await page.waitForFunction(()=>document.getElementById('run-state').textContent==='PAUSED');
    await page.locator('#hash-world').click();
    assert.equal(await page.locator('#world-hash').textContent(),fingerprint);
    check(`${name} standalone checkpoint export/import restores exact fingerprint`);
    await page.locator('#open-discovery').click();await page.locator('#discovery-family').selectOption('gray-scott');
    await page.locator('#discovery-candidates').selectOption('6');await page.locator('#discovery-steps').selectOption('100');
    await page.locator('#run-discovery').click();
    await page.waitForFunction(()=>document.getElementById('discovery-status').textContent.startsWith('Campaign complete'),null,{timeout:60000});
    offline.retained=await page.locator('.discovery-card').count();assert.ok(offline.retained>0);
    check(`${name} standalone worker completes a real discovery campaign`);
    assert.deepEqual(offline.httpRequests,[]);assert.deepEqual(offline.errors,[]);
    check(`${name} standalone uses no HTTP requests and emits no browser errors`);
    offline.status='pass';
  }finally{await offlineBrowser.close();}
}
