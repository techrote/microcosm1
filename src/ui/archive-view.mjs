/** Presentation ordering never compares quality scores across different families. */
export function balancedDefinitions(definitions) {
  const groups=new Map();
  for(const definition of definitions){const family=definition.family;if(!groups.has(family))groups.set(family,[]);groups.get(family).push(definition);}
  for(const group of groups.values())group.sort((a,b)=>(b.provenance?.retention?.quality??0)-(a.provenance?.retention?.quality??0)||a.id.localeCompare(b.id));
  const families=[...groups.keys()].sort(),result=[];let index=0,added;
  do{added=false;for(const family of families){const definition=groups.get(family)[index];if(definition){result.push(definition);added=true;}}index++;}while(added);
  return result;
}
export function archivePage(definitions,{family='all',page=0,selected=null,pageSize=8}={}){
  const ordered=balancedDefinitions(definitions).filter(d=>(family==='all'||d.family===family)&&(!selected||d.id===selected));
  const pages=Math.max(1,Math.ceil(ordered.length/pageSize)),current=Math.max(0,Math.min(pages-1,Math.floor(page)||0));
  return {definitions:ordered.slice(current*pageSize,(current+1)*pageSize),page:current,pages,total:ordered.length};
}
export function browserCampaignAllowed(config){return !!config&&config.candidates<=48&&config.steps<=1200&&(config.challengeSteps??0)<=240&&config.width<=128&&config.height<=128&&(config.retain??0)<=8;}
