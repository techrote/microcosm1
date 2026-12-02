export const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
export const esc=(value)=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function slug(value){return String(value??'world').toLowerCase().normalize('NFKD').replace(/[^a-z0-9_-]+/g,'-').replace(/^-|-$/g,'').slice(0,70)||'world';}
export function number(value,digits=3){return Number.isFinite(value)?Number(value).toFixed(digits):'—';}
export function csv(rows){if(!rows.length)return '';const keys=[...new Set(rows.flatMap(Object.keys))];const cell=v=>{const s=String(v??'');return /[",\r\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s;};return [keys.map(cell).join(','),...rows.map(row=>keys.map(k=>cell(row[k])).join(','))].join('\r\n')+'\r\n';}
export function download(data,name,type='application/json'){const blob=data instanceof Blob?data:new Blob([data],{type});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
export function parseImport(text){if(typeof text!=='string'||text.length>32*1024*1024)throw new Error('Experiment files must be smaller than 32 MiB.');let value;try{value=JSON.parse(text);}catch{throw new Error('This file is not valid JSON.');}if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Expected an experiment or checkpoint object.');if(value.schemaVersion!==1&&!(value.schemaVersion===2&&!value.kind&&['lenia','symbiotic-matter'].includes(value.family)&&value.numerics?.schemaVersion===1&&value.numerics?.convolution==='fft64-v1'))throw new Error('Unsupported schema version. This laboratory reads version 1 and explicit numerical version 2 definitions.');return {kind:value.kind==='session'?'session':value.kind==='checkpoint'?'checkpoint':'definition',value};}
export function screenToCell(clientX,clientY,rect,width,height){return {x:(clientX-rect.left)/rect.width*width,y:(clientY-rect.top)/rect.height*height,inside:clientX>=rect.left&&clientY>=rect.top&&clientX<rect.left+rect.width&&clientY<rect.top+rect.height};}
export const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
/** Lossless archive transport; decompressed size is bounded before JSON parsing. */
export async function readJsonFile(file,{maxBytes=32*1024*1024}={}){
  if(file.size>maxBytes)throw new Error(`File exceeds ${maxBytes/1024/1024} MiB`);
  let stream=file.stream();
  if(/\.gz$/i.test(file.name||'')){
    if(typeof DecompressionStream==='undefined')throw new Error('This browser cannot open gzip archives. Decompress the JSON file first.');
    stream=stream.pipeThrough(new DecompressionStream('gzip'));
  }
  const reader=stream.getReader(),chunks=[];let bytes=0;
  try{while(true){const{done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>maxBytes)throw new Error(`Decompressed file exceeds ${maxBytes/1024/1024} MiB`);chunks.push(value);}}
  catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
  const data=new Uint8Array(bytes);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.length;}
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data));
}
