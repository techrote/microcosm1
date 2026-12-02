import { readAtlas } from './atlas-source.mjs';
import { validateStencil } from '../src/engine/stencils.mjs';
/** Self-contained delivery with native Blob modules for the page and a closed
 * factory bundle for its classic Worker. Numerical function bodies remain unchanged.
 * Only our static, relative, named-import/export DAG is supported; unsupported
 * forms and cycles fail the build. This is intentionally not a general JS bundler.
 */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,relative,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {Script} from 'node:vm';

const imports = /(^\s*(?:import|export)\s*\{[^}]+\}\s*from\s*)(['"])([^'"]+)\2\s*;/gm;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export async function collectModules(root, entries) {
  root=resolve(root);
  const modules=new Map(),visiting=new Set();
  const id=file=>relative(root,file).split(sep).join('/');
  async function visit(file) {
    if(visiting.has(file))throw new Error(`Offline module cycle: ${id(file)}`);
    if(modules.has(file))return;
    if(!file.startsWith(resolve(root,'src')+sep))throw new Error('Offline entry escapes src/');
    visiting.add(file);
    const source=await readFile(file,'utf8'),dependencies={};
    for(const match of source.matchAll(new RegExp(imports.source,imports.flags))) {
      const specifier=match[3];
      if(!specifier.startsWith('.')||!specifier.endsWith('.mjs'))throw new Error(`Offline module requires relative .mjs import: ${specifier}`);
      const path=resolve(dirname(file),specifier);
      if(!path.startsWith(resolve(root,'src')+sep))throw new Error(`Offline import escapes src/: ${specifier}`);
      dependencies[specifier]=id(path);
      await visit(path);
    }
    const remainder=source.replace(new RegExp(imports.source,imports.flags),'');
    if(/^\s*import\b/m.test(remainder)||/\bimport\s*\(/.test(remainder)||/^\s*export\s+(?:default|\*)/m.test(remainder))throw new Error(`Unsupported offline module syntax in ${id(file)}`);
    modules.set(file,{source,dependencies,sha256:sha256(source)});
    visiting.delete(file);
  }
  for(const entry of entries)await visit(resolve(root,entry));
  return Object.fromEntries([...modules].sort(([a],[b])=>a.localeCompare(b)).map(([file,module])=>[id(file),module]));
}

/** Compile just the worker DAG to one classic Blob. Numerical function bodies
 * stay unchanged; named module bindings become one closed factory per module. */
export function workerBundle(modules,entry='src/ui/discovery-worker.mjs') {
  const compiled=new Map();
  const pairs=text=>text.split(',').map(s=>s.trim()).filter(Boolean).map(s=>{
    const parts=s.split(/\s+as\s+/);
    if(parts.length>2||parts.some(p=>!/^[$A-Z_a-z][$\w]*$/.test(p)))throw new Error('Unsupported worker binding '+s);
    return {source:parts[0],name:parts[1]||parts[0]};
  });
  function visit(id) {
    if(compiled.has(id))return;
    const module=modules[id];if(!module)throw new Error('Missing worker module '+id);
    for(const target of Object.values(module.dependencies))visit(target);
    const exported=new Map();let serial=0;
    let source=module.source.replace(/^\s*import\s*\{([^}]+)\}\s*from\s*(['"])([^'"]+)\2\s*;/gm,(_all,names,_q,spec)=>{
      const list=pairs(names);return 'const {'+list.map(p=>p.source===p.name?p.name:p.source+':'+p.name).join(',')+'}=__require('+JSON.stringify(module.dependencies[spec])+');';
    });
    source=source.replace(/^\s*export\s*\{([^}]+)\}\s*from\s*(['"])([^'"]+)\2\s*;/gm,(_all,names,_q,spec)=>{
      const alias='__reexport'+serial++;for(const p of pairs(names))exported.set(p.name,alias+'['+JSON.stringify(p.source)+']');
      return 'const '+alias+'=__require('+JSON.stringify(module.dependencies[spec])+');';
    });
    source=source.replace(/^\s*export\s*\{([^}]+)\}\s*;/gm,(_all,names)=>{for(const p of pairs(names))exported.set(p.name,p.source);return '';});
    source=source.replace(/^\s*export\s+(async\s+)?(function|class|const)\s+([$A-Z_a-z][$\w]*)/gm,(_all,a,kind,name)=>{exported.set(name,name);return (a||'')+kind+' '+name;});
    if(/^\s*(?:import|export)\b/m.test(source)||source.includes('import.meta'))throw new Error('Unsupported classic worker syntax in '+id);
    source+='\nObject.assign(__exports,{'+[...exported].map(([name,value])=>JSON.stringify(name)+':'+value).join(',')+'});';
    compiled.set(id,source);
  }
  visit(entry);
  const bundled="(()=>{'use strict';const factories={"+[...compiled].map(([id,source])=>JSON.stringify(id)+':function(__require,__exports){\n'+source+'\n}').join(',')+"};const cache=Object.create(null);function __require(id){if(Object.hasOwn(cache,id))return cache[id];const out={};cache[id]=out;factories[id](__require,out);return out;}__require("+JSON.stringify(entry)+');})();';
  new Script(bundled,{filename:'microcosm-offline-worker.js'});
  return bundled;
}

// Executes in the packaged page. Native browser modules preserve lexical scope,
// live bindings and exactly the same numerical source as the served application.
function bootstrapOffline() {
  const pack=JSON.parse(document.getElementById('microcosm-package').textContent);
  const urls=new Map(),building=new Set();
  const pattern=/(^\s*(?:import|export)\s*\{[^}]+\}\s*from\s*)(['"])([^'"]+)\2\s*;/gm;
  function moduleURL(id) {
    if(urls.has(id))return urls.get(id);
    if(building.has(id))throw new Error('Offline dependency cycle: '+id);
    const module=pack.modules[id];
    if(!module)throw new Error('Missing offline module: '+id);
    building.add(id);
    const source=module.source.replace(pattern,(_all,prefix,quote,specifier)=>{
      const target=module.dependencies[specifier];
      if(!target)throw new Error('Missing offline dependency: '+specifier);
      return prefix+quote+moduleURL(target)+quote+';';
    });
    const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
    urls.set(id,url);building.delete(id);return url;
  }
  globalThis.__MICROCOSM_OFFLINE__={atlas:pack.atlas,thumbnails:pack.thumbnails,stencils:pack.stencils,workerURL:URL.createObjectURL(new Blob([pack.workerSource],{type:'text/javascript'})),workerType:'classic'};
  import(moduleURL('src/ui/app.mjs')).catch(error=>{
    console.error(error);
    document.getElementById('app').textContent='The offline laboratory could not start: '+error.message;
    document.documentElement.dataset.offlineError=error.message;
  });
}

export async function buildOffline(root,destination) {
  root=resolve(root);destination=resolve(destination);
  const [modules,atlas,css,index]=await Promise.all([
    collectModules(root,['src/ui/app.mjs','src/ui/discovery-worker.mjs']),
    readAtlas(root),
    readFile(resolve(root,'styles/laboratory.css'),'utf8'),
    readFile(resolve(root,'index.html'),'utf8'),
  ]);
  const thumbnails={};
  if(!Array.isArray(atlas)||!atlas.length)throw new Error('Offline Atlas is empty');
  for(const definition of atlas) {
    if(typeof definition.id!=='string'||!/^[-a-zA-Z0-9_]+$/.test(definition.id))throw new Error('Unsafe Atlas thumbnail identifier');
    const image=await readFile(resolve(root,'atlas/thumbnails',definition.id+'.png'));
    thumbnails[definition.id]='data:image/png;base64,'+image.toString('base64');
  }
  const stencilIndex=JSON.parse(await readFile(resolve(root,'atlas/stencils/index.json'),'utf8')),stencils=[],stencilSourceHashes={};
  for(const entry of stencilIndex.entries){
    if(!/^[-a-zA-Z0-9_]+\.stencil\.json$/.test(entry.file))throw new Error('Invalid packaged stencil filename');
    const bytes=await readFile(resolve(root,'atlas/stencils',entry.file));
    stencils.push({id:entry.id,name:entry.name,stencil:validateStencil(bytes.toString('utf8'))});stencilSourceHashes['atlas/stencils/'+entry.file]=sha256(bytes);
  }
  const payload=JSON.stringify({schemaVersion:1,modules,atlas,thumbnails,stencils,workerSource:workerBundle(modules)}).replaceAll('<','\\u003c');
  const styleTag='<link rel="stylesheet" href="styles/laboratory.css">';
  const scriptTag='<script type="module" src="src/ui/app.mjs"></script>';
  if(!index.includes(styleTag)||!index.includes(scriptTag))throw new Error('Offline build could not locate canonical style/script entries');
  const html=index.replace(styleTag,'<style>'+css+'</style>').replace(scriptTag,`<script id="microcosm-package" type="application/json">${payload}</script><script>(${bootstrapOffline.toString()})();</script>`);
  const manifest={schemaVersion:1,format:'single-file-module-laboratory',pageModules:'native-es-modules',workerModules:'closed-factories',file:'MICROCOSM.html',bytes:Buffer.byteLength(html),sha256:sha256(html),atlasCount:atlas.length,stencilCount:stencils.length,moduleCount:Object.keys(modules).length,sourceModules:Object.fromEntries(Object.entries(modules).map(([id,data])=>[id,data.sha256])),stencilSourceHashes};
  await mkdir(destination,{recursive:true});
  await writeFile(resolve(destination,'MICROCOSM.html'),html);
  await writeFile(resolve(destination,'offline-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  return manifest;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
  const result=await buildOffline(root,process.argv[2]||resolve(root,'dist'));
  console.log(`Built ${result.file}: ${result.atlasCount} specimens, ${result.moduleCount} unchanged source modules, ${result.bytes} bytes.`);
}
