import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
/** Historical definitions remain in their original file; additions are explicit. */
export async function readAtlas(root){
 const legacy=JSON.parse(await readFile(resolve(root,'atlas/index.json'),'utf8'));
 const renaissance=JSON.parse(await readFile(resolve(root,'atlas/renaissance.json'),'utf8'));
 if(!Array.isArray(legacy)||!Array.isArray(renaissance))throw new Error('Atlas collections must be arrays');
 const atlas=[...legacy,...renaissance];if(new Set(atlas.map(d=>d.id)).size!==atlas.length)throw new Error('Atlas specimen identifiers must be unique');return atlas;
}
