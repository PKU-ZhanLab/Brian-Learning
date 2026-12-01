import {atlasLabelSummary,buildAtlasSurfaces} from './atlas-explorer.js';
let volume;
self.onmessage=({data})=>{
  try {
    if(data.volume)volume=data.volume;
    if(!volume)throw Error('Atlas volume unavailable');
    const summary=data.action==='summary';
    const result=summary?atlasLabelSummary(volume):buildAtlasSurfaces(volume,data.ids,data.options);
    const transfers=summary?[]:result.meshes.flatMap(m=>[m.positions.buffer,m.normals.buffer]);
    self.postMessage({requestId:data.requestId,result},transfers);
  } catch(error) {
    self.postMessage({requestId:data.requestId,error:error.message});
  }
};
