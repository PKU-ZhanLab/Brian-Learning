import React,{useEffect,useRef,useState} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {atlasLabelColor,createAtlasCanvasResizeGuard} from '../lib/atlas-explorer.js';
import {listenForCanvasTap} from '../lib/canvas-tap.js';
export default function AtlasCanvas({geometry,opacity,onPick,onCamera,cameraState,language,ariaLabel,onRenderProbe}){
  const [unavailable,setUnavailable]=useState(false);
  const host=useRef(null),state=useRef(null),callbacks=useRef({onPick,onCamera});callbacks.current={onPick,onCamera};
  useEffect(()=>{
    const container=host.current;if(!container)return;
    let active=true;
    let renderer;try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});}catch{setUnavailable(true);return;}
    setUnavailable(false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));container.appendChild(renderer.domElement);
    const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(40,1,.1,4000),controls=new OrbitControls(camera,renderer.domElement),group=new THREE.Group();camera.up.set(0,0,1);camera.position.set(-220,300,170);scene.add(group,new THREE.HemisphereLight(0xffffff,0x829383,2.5));const light=new THREE.DirectionalLight(0xffffff,2);light.position.set(-200,200,300);scene.add(light);
    const render=()=>{if(active&&container.isConnected)renderer.render(scene,camera);};
    renderer.domElement.tabIndex=0;const keyboard=e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','-','='].includes(e.key))return;e.preventDefault();const delta=camera.position.clone().sub(controls.target),spherical=new THREE.Spherical().setFromVector3(delta);if(e.key==='ArrowLeft')spherical.theta-=.12;if(e.key==='ArrowRight')spherical.theta+=.12;if(e.key==='ArrowUp')spherical.phi=Math.max(.05,spherical.phi-.12);if(e.key==='ArrowDown')spherical.phi=Math.min(Math.PI-.05,spherical.phi+.12);camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(spherical));if(['+','-','='].includes(e.key))camera.zoom=THREE.MathUtils.clamp(camera.zoom*(e.key==='-'?.9:1.1),.05,40);camera.updateProjectionMatrix();controls.update();cameraEnd();};renderer.domElement.addEventListener('keydown',keyboard);
    const cameraEnd=()=>{if(active)callbacks.current.onCamera?.({position:camera.position.toArray(),target:controls.target.toArray(),zoom:camera.zoom,up:camera.up.toArray()});};
    controls.addEventListener('change',render);controls.addEventListener('end',cameraEnd);
    const resizeGuard=createAtlasCanvasResizeGuard(container,()=>host.current,(width,height)=>{renderer.setSize(width,Math.max(200,height));camera.aspect=width/Math.max(200,height);camera.updateProjectionMatrix();render();});
    const observer=new ResizeObserver(resizeGuard.resize);observer.observe(container);resizeGuard.resize();
    const pointer=new THREE.Vector2(),ray=new THREE.Raycaster();
    const stopPicking=listenForCanvasTap(renderer.domElement,event=>{
      const r=renderer.domElement.getBoundingClientRect();
      if(!active||!r.width||!r.height)return;
      pointer.set((event.clientX-r.left)/r.width*2-1,-(event.clientY-r.top)/r.height*2+1);
      ray.setFromCamera(pointer,camera);
      const hit=ray.intersectObjects(group.children)[0];
      if(hit)callbacks.current.onPick?.(hit.object.userData.labelId,hit.point.toArray());
    });
    const clear=()=>{for(const mesh of [...group.children]){group.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();}};
    state.current={renderer,scene,camera,controls,group,render,clear};onRenderProbe?.(()=>{const start=performance.now();render();return performance.now()-start;});render();
    return()=>{active=false;onRenderProbe?.(null);resizeGuard.dispose();observer.disconnect();controls.removeEventListener('change',render);controls.removeEventListener('end',cameraEnd);stopPicking();controls.dispose();renderer.domElement.removeEventListener('keydown',keyboard);clear();renderer.dispose();renderer.domElement.remove();state.current=null;};
  },[]);
  useEffect(()=>{
    const name=ariaLabel || (language==='en'?'Independent atlas label model':'独立图谱的三维标签模型');
    state.current?.renderer.domElement.setAttribute('aria-label',name);
  },[ariaLabel,language]);
  useEffect(()=>{const s=state.current;if(!s)return;s.clear();if(!geometry){s.render();return;}for(const part of geometry.meshes){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(part.positions,3));g.setAttribute('normal',new THREE.BufferAttribute(part.normals,3));const material=new THREE.MeshStandardMaterial({color:atlasLabelColor(part.id),roughness:.85,metalness:0,side:THREE.DoubleSide,transparent:opacity<1,opacity});const mesh=new THREE.Mesh(g,material);mesh.userData.labelId=part.id;s.group.add(mesh);}if(geometry.bounds){const box=new THREE.Box3(new THREE.Vector3(...geometry.bounds[0]),new THREE.Vector3(...geometry.bounds[1])),center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3()).length();s.controls.target.copy(center);s.camera.position.copy(center.clone().add(new THREE.Vector3(-.8,1,.6).normalize().multiplyScalar(Math.max(size*1.15,35))));s.camera.zoom=1;s.camera.updateProjectionMatrix();s.controls.update();}if(cameraState?.position?.length===3&&cameraState?.target?.length===3){if(cameraState.up)s.camera.up.fromArray(cameraState.up);s.camera.position.fromArray(cameraState.position);s.controls.target.fromArray(cameraState.target);s.camera.zoom=cameraState.zoom||1;s.camera.updateProjectionMatrix();s.controls.update();}s.render();},[geometry]);
  useEffect(()=>{const s=state.current;if(s){s.group.children.forEach(mesh=>{mesh.material.opacity=opacity;mesh.material.transparent=opacity<1;mesh.material.depthWrite=opacity>.95;});s.render();}},[opacity]);

  useEffect(()=>{const s=state.current;if(!s||!cameraState)return;if(cameraState.up)s.camera.up.fromArray(cameraState.up);s.camera.position.fromArray(cameraState.position);s.controls.target.fromArray(cameraState.target);s.camera.zoom=cameraState.zoom;s.camera.updateProjectionMatrix();s.controls.update();s.render();},[cameraState]);
  const save=()=>{const s=state.current;if(!s)return;s.render();const a=document.createElement('a');a.href=s.renderer.domElement.toDataURL('image/png');a.download='NeuroAtlas-atlas-labels.png';a.click();};
  return <div className="atlas-model">
    {unavailable&&<p role="status">{language==='en'?'WebGL is unavailable. Use the label list or slice views to explore this source.':'WebGL 不可用。可通过标签列表或切片查看此来源。'}</p>}
    <div hidden={unavailable} className="atlas-model-canvas" ref={host}/>
    {!unavailable&&<div className="atlas-model-toolbar"><span>RAS · mm</span><button onClick={save}>{language==='en'?'Save image':'保存图像'}</button></div>}
  </div>;
}
