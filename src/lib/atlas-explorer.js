import {Matrix4} from 'three';

const palette=['#9ebdb2','#e4bcaa','#b6b7d3','#b8cbb0','#d9c797','#a6becf','#d5b0ba','#b8c5d5','#c9c1a7','#98bfbf','#d7c4b9','#c2b5ca'];
export function atlasLabelColor(id) {
  return palette[(id * 7) % palette.length];
}

const DIRECTIONS=[[-1,0,0],[1,0,0],[0,-1,0],[0,1,0],[0,0,-1],[0,0,1]];
const CORNERS=[[[0,0,0],[0,0,1],[0,1,1],[0,1,0]],[[1,0,0],[1,1,0],[1,1,1],[1,0,1]],[[0,0,0],[1,0,0],[1,0,1],[0,0,1]],[[0,1,0],[0,1,1],[1,1,1],[1,1,0]],[[0,0,0],[0,1,0],[1,1,0],[1,0,0]],[[0,0,1],[1,0,1],[1,1,1],[0,1,1]]];

/** A queued observer notification must never measure a stale atlas canvas. */
export function createAtlasCanvasResizeGuard(container,readHost,onResize){
  let active=true;
  return {
    resize(){
      if(!active||readHost()!==container||!container.isConnected)return;
      const {width,height}=container.getBoundingClientRect();
      if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return;
      onResize(width,height);
    },
    dispose(){active=false;},
  };
}

export function nativeDisplayVolume(volume,{threshold=.5,tail='positive'}={}){
  if(!volume.kind||volume.kind==='label')return volume;
  if(!['mask','probability','statistic'].includes(volume.kind)||!Number.isFinite(threshold)||threshold<0)throw Error('Invalid map threshold');
  if(volume.kind==='probability'&&(threshold>1||volume.data.some(v=>v<0||v>1)))throw Error('Probability values and threshold must be within 0–1');
  const data=new Uint8Array(volume.data.length);
  for(let i=0;i<data.length;i++){const v=volume.data[i];data[i]=Number(volume.kind==='mask'?v!==0:tail==='negative'?v<0&&v<=-threshold:tail==='absolute'?v!==0&&Math.abs(v)>=threshold:v>0&&v>=threshold);}
  return {...volume,data,sourceKind:volume.kind,kind:'label',labels:[{id:1,name:volume.name||'Thresholded map'}],displayThreshold:threshold,displayTail:tail};
}

export function atlasLabelSummary(volume){
  const counts=new Map(),sums=new Map(),positions=new Map();
  const [nx,ny,nz]=volume.shape,a=volume.affine.flat(),xfast=volume.order!=='z-fastest';
  if(![nx,ny,nz].every(n=>Number.isInteger(n)&&n>0)||volume.data.length!==nx*ny*nz)throw Error('Invalid atlas dimensions');
  for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const id=volume.data[xfast?i+nx*(j+ny*k):(i*ny+j)*nz+k];
    if(!Number.isInteger(id)||id<=0)continue;
    counts.set(id,(counts.get(id)||0)+1);const sum=sums.get(id)||[0,0,0];sum[0]+=i;sum[1]+=j;sum[2]+=k;sums.set(id,sum);
    if(!positions.has(id))positions.set(id,[i,j,k]);
  }
  const labels=Array.isArray(volume.labels)?volume.labels:Object.entries(volume.labels||{}).map(([id,v])=>({id:+id,...(typeof v==='string'?{name:v}:v)}));
  const map=new Map(labels.map(v=>[Number(v.id??v.value??v.index),v]));
  const mm3=Math.abs(new Matrix4().set(...a).determinant());
  const centers=new Map([...counts].map(([id,count])=>[id,sums.get(id).map(v=>v/count)])),distances=new Map();
  // The centroid of a thin or disconnected parcel can be outside it. Slice
  // navigation uses the closest actual voxel, while reporting the true centroid.
  for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const id=volume.data[xfast?i+nx*(j+ny*k):(i*ny+j)*nz+k],c=centers.get(id);if(!c)continue;
    const dx=i-c[0],dy=j-c[1],dz=k-c[2];
    const distance=(a[0]*dx+a[1]*dy+a[2]*dz)**2+(a[4]*dx+a[5]*dy+a[6]*dz)**2+(a[8]*dx+a[9]*dy+a[10]*dz)**2;
    if(distance<(distances.get(id)??Infinity)){distances.set(id,distance);positions.set(id,[i,j,k]);}
  }
  const world=xyz=>[a[0]*xyz[0]+a[1]*xyz[1]+a[2]*xyz[2]+a[3],a[4]*xyz[0]+a[5]*xyz[1]+a[6]*xyz[2]+a[7],a[8]*xyz[0]+a[9]*xyz[1]+a[10]*xyz[2]+a[11]];
  return [...counts].sort(([a],[b])=>a-b).map(([id,count])=>({...map.get(id),id,name:map.get(id)?.name||map.get(id)?.label||`Label ${id}`,voxels:count,volumeMm3:count*mm3,centroid:world(centers.get(id)),representativePoint:world(positions.get(id))}));
}

/** Independent atlas geometry: no target template, coordinate transform or registration is inferred. */
export function buildAtlasSurfaces(volume,selectedIds,{overview=false,maxFaces=1_200_000}={}){
  const [nx,ny,nz]=volume.shape,a=volume.affine.flat(),matrix=new Matrix4().set(...a);
  if(a.length!==16||!a.every(Number.isFinite)||Math.abs(matrix.determinant())<1e-10)throw Error('Invalid atlas affine');
  const selected=new Set(selectedIds.map(Number)),stride=overview?Math.max(1,Math.ceil(Math.cbrt(nx*ny*nz/1_500_000))):1;
  const shape=[nx,ny,nz].map(n=>Math.ceil(n/stride)),[sx,sy,sz]=shape;
  const xfast=volume.order!=='z-fastest',at=(i,j,k)=>i<0||j<0||k<0||i>=sx||j>=sy||k>=sz?0:volume.data[xfast?(i*stride)+nx*((j*stride)+ny*(k*stride)):((i*stride)*ny+j*stride)*nz+k*stride];
  const inverseTranspose=matrix.clone().invert().transpose().elements;
  const triangles=matrix.determinant()<0?[0,2,1,0,3,2]:[0,1,2,0,2,3];
  const normalsByFace = DIRECTIONS.map(([dx,dy,dz])=>{
    const normal = [0,1,2].map(axis=>inverseTranspose[axis]*dx+inverseTranspose[4+axis]*dy+inverseTranspose[8+axis]*dz);
    const length = Math.hypot(...normal);
    return normal.map(value=>value/length);
  });
  const groups = new Map(), bounds = [[Infinity,Infinity,Infinity],[-Infinity,-Infinity,-Infinity]];
  function visitFaces(min,max,visit) {
    for(let k=min[2];k<max[2];k++)for(let j=min[1];j<max[1];j++)for(let i=min[0];i<max[0];i++){
      const id=at(i,j,k);
      if(!selected.has(id))continue;
      let group=groups.get(id);
      if(!group){group={id,count:0,offset:0};groups.set(id,group);}
      for(let face=0;face<DIRECTIONS.length;face++){
        const [dx,dy,dz]=DIRECTIONS[face];
        if(at(i+dx,j+dy,k+dz)!==id)visit(group,face,i,j,k);
      }
    }
  }
  // Count before allocating. Growing per-label JS arrays and then converting
  // them to transfer buffers kept two copies of all mesh attributes alive.
  let faces=0;
  const minCell=[sx,sy,sz], endCell=[0,0,0];
  visitFaces([0,0,0],shape,(group,face,i,j,k)=>{
    if(++faces>maxFaces)throw Error('Surface is too large; display fewer labels.');
    group.count++;
    minCell[0]=Math.min(minCell[0],i);endCell[0]=Math.max(endCell[0],i+1);
    minCell[1]=Math.min(minCell[1],j);endCell[1]=Math.max(endCell[1],j+1);
    minCell[2]=Math.min(minCell[2],k);endCell[2]=Math.max(endCell[2],k+1);
  });
  const meshes=Array.from(groups.values(),group=>{
    group.positions=new Float32Array(group.count*18);
    group.normals=new Float32Array(group.count*18);
    return {id:group.id,positions:group.positions,normals:group.normals};
  });
  if(faces)visitFaces(minCell,endCell,(group,face,i,j,k)=>{
    const normal=normalsByFace[face];
    for(const corner of triangles){
      const c=CORNERS[face][corner],x=(i+c[0]-.5)*stride,y=(j+c[1]-.5)*stride,z=(k+c[2]-.5)*stride;
      for(let axis=0;axis<3;axis++){
        const row=axis*4;
        const world=a[row]*x+a[row+1]*y+a[row+2]*z+a[row+3];
        group.positions[group.offset]=world;
        group.normals[group.offset]=normal[axis];
        group.offset++;
        bounds[0][axis]=Math.min(bounds[0][axis],world);
        bounds[1][axis]=Math.max(bounds[1][axis],world);
      }
    }
  });
  return {meshes,bounds:faces?bounds:null,stride,faces,missingIds:[...selected].filter(id=>!groups.has(id)),space:volume.space};
}
