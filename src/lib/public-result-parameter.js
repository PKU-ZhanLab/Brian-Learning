// Inspect only short parameter names before allocating/decoding public query
// values. Long workspace view links with no result key retain their own route.
export function hasResultParameter(search){
  const hash=search.indexOf('#'),limit=hash<0?search.length:hash;
  for(let start=search.startsWith('?')?1:0;start<limit;){
    const amp=search.indexOf('&',start),end=amp<0?limit:Math.min(amp,limit);
    const name=search.slice(start,Math.min(end,start+19)).split('=',1)[0];
    if(name.length<=18){try{if(decodeURIComponent(name)==='result')return true;}catch{/* A malformed name cannot equal result. */}}
    start=end+1;
  }
  return false;
}
