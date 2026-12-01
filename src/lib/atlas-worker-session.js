import {serializableVolume} from './roi.js';

// Keep one decoded volume in the worker while the explorer is open. Superseding
// a synchronous geometry build still terminates it instead of queuing more work.
export function createAtlasWorkerSession(spawn) {
  let worker=null, retainedVolume=null, activeRequest=null;
  function dispose() {
    worker?.terminate();
    worker=null;
    retainedVolume=null;
    activeRequest=null;
  }
  function request(volume, message, onResult, onFailure) {
    if(activeRequest!==null || retainedVolume!==volume)dispose();
    const needsVolume=!worker;
    const id=message.requestId;
    try {
      if(needsVolume){worker=spawn();retainedVolume=volume;}
      const current=worker;
      activeRequest=id;
      const isCurrent=()=>current===worker && activeRequest===id;
      worker.onmessage=({data})=>{
        if(!isCurrent() || data.requestId!==id)return;
        activeRequest=null;
        if(data.error)dispose();
        onResult(data);
      };
      worker.onerror=err=>{
        if(!isCurrent())return;
        dispose();
        onFailure(err);
      };
      worker.postMessage(needsVolume?{...message,volume:serializableVolume(volume)}:message);
      return ()=>{if(isCurrent())dispose();};
    } catch(error) {
      dispose();
      onFailure(error);
    }
  }
  return {request,dispose};
}
