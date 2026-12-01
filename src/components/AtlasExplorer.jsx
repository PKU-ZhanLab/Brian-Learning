import AtlasCanvas from './AtlasCanvas.jsx';
import {makeAtlasRegionRef} from '../lib/atlas-identity.js';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {loadAtlas,nativeAtlasId,unifiedAtlasId} from '../lib/volume.js';
import AtlasSlicePanel from './AtlasSlicePanel.jsx';
import SelectionTray from './SelectionTray.jsx';
import WorkspaceStatus from './WorkspaceStatus.jsx';
import {selectionLabel} from '../lib/workspace-status.js';
import {atlasResourceKeyFor} from '../lib/volume.js';
import {getResourceState,subscribe,retry} from '../lib/atlas-resource.js';
import {createAtlasWorkerSession} from '../lib/atlas-worker-session.js';
import {atlasLabelColor,nativeDisplayVolume} from '../lib/atlas-explorer.js';
import './AtlasExplorer.css';


export default function AtlasExplorer({manifest,language='zh',initialState,onStateChange,onClose,onAssignSelection,onRegionSelect,onRestoreReady,onImport,onSave,onShare,onViewStandard}){
  const en=language==='en',t=(zh,eng)=>en?eng:zh;
  const options=Object.entries(manifest?.atlases||{}).filter(([,m])=>m.available&&(m.data||m.file||m.metadata||m.custom));
  const [atlas,setAtlas]=useState(initialState?.atlas||'dk'),[query,setQuery]=useState(initialState?.query||''),[selected,setSelected]=useState(initialState?.selected||[]),[opacity,setOpacity]=useState(initialState?.opacity??1),[camera,setCamera]=useState(initialState?.camera||null);
  const [volume,setVolume]=useState(null),[labels,setLabels]=useState([]),[geometry,setGeometry]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[picked,setPicked]=useState(initialState?.picked??null),[threshold,setThreshold]=useState(initialState?.threshold??.5),[tail,setTail]=useState(initialState?.tail||'positive');
  const [display,setDisplay]=useState(initialState?.display||'boundaries'),[slicePoint,setSlicePoint]=useState(initialState?.slicePoint||[0,0,0]),[sliceOpacity,setSliceOpacity]=useState(initialState?.sliceOpacity??.55);
  const resourceKey=useMemo(()=>{try{return manifest?.atlases?.[atlas]?atlasResourceKeyFor(manifest.atlases[atlas]):null;}catch{return null;}},[manifest,atlas]);
  const [resourceGeneration,setResourceGeneration]=useState(0);
  useEffect(()=>{if(!resourceKey)return;const update=()=>setResourceGeneration(getResourceState(resourceKey).generation);const off=subscribe(resourceKey,update);update();return off;},[resourceKey]);
  const selectionSource=useRef(null);
  const hasSlices=['aal','aal3'].includes(atlas)||manifest?.atlases?.[atlas]?.canOverlayOnTarget===true;
  const callback=useRef(onStateChange);callback.current=onStateChange;const seq=useRef(0),worker=useRef(null),first=useRef(true),loaded=useRef(false);
  if(!worker.current)worker.current=createAtlasWorkerSession(()=>new Worker(new URL('../lib/atlas-explorer.worker.js',import.meta.url),{type:'module'}));
  useEffect(()=>{callback.current?.({atlas,query,selected,picked,opacity,camera,threshold,tail,display,slicePoint,sliceOpacity});},[atlas,query,selected,picked,opacity,camera,threshold,tail,display,slicePoint,sliceOpacity]);
  useEffect(()=>{
    let alive=true;
    const session=worker.current;
    const id=++seq.current;
    setVolume(null);setGeometry(null);setLabels([]);setError('');setBusy(true);loaded.current=false;
    loadAtlas(atlas).then(raw=>{
      if(!alive)return;
      if(!raw)throw Error(t('没有可读的数据文件','No volume data available'));
      const v=nativeDisplayVolume(raw,{threshold,tail});
      setVolume(v);
      session.request(v,{requestId:id,action:'summary'},data=>{
        if(!alive)return;
        setBusy(false);
        if(data.error){setError(data.error);return;}
        setLabels(data.result);
        loaded.current=true;
        const ids=new Set(data.result.map(l=>l.id));
        const preserveSelection=(first.current&&Array.isArray(initialState?.selected))||selectionSource.current===atlas;
        setSelected(previous=>preserveSelection?previous.filter(label=>ids.has(label)):data.result.map(label=>label.id));
        selectionSource.current=atlas;first.current=false;
      },()=>{if(alive){setBusy(false);setError(t('图谱处理失败','Atlas processing failed'));}});
    }).catch(e=>{if(alive){setError(e.message);setBusy(false);}});
    return ()=>{alive=false;session.dispose();};
  },[atlas,threshold,tail,resourceGeneration]);
  useEffect(()=>{
    if(!volume||!loaded.current)return;
    const session=worker.current;
    if(display==='slices'||!selected.length){
      session.dispose();setGeometry(null);setBusy(false);
      return;
    }
    setBusy(true);setError('');
    const request={requestId:++seq.current,action:'surfaces',ids:selected,options:{overview:selected.length>4}};
    return session.request(volume,request,data=>{
      setBusy(false);
      if(data.error){setError(data.error);return;}
      setGeometry(data.result);
    },()=>{setBusy(false);setError(t('三维边界生成失败，请减少所选区域','Surface generation failed. Select fewer regions.'));});
  },[volume,selected,display]);
  const matches=useMemo(()=>labels.filter(l=>[l.id,l.name,l.zh].join(' ').toLowerCase().includes(query.toLowerCase())),[labels,query]);
  const detail=labels.find(l=>l.id===picked)||labels.find(l=>selected.includes(l.id));
  const restoredScroll=useRef(false);
  useEffect(()=>{if(labels.length&&!restoredScroll.current){restoredScroll.current=true;onRestoreReady?.();}},[labels,onRestoreReady]);
  const selection=useMemo(()=>{try{return {regions:selected.map(id=>makeAtlasRegionRef(atlas,manifest.atlases[atlas],id)),error:null};}catch(error){return {regions:[],error:error.message};}},[atlas,selected,manifest]);
  const detailRef=selection.regions.find(ref=>ref.labelId===detail?.id);
  const chooseAtlas=id=>{if(id===atlas)return;setSelected([]);setCamera(null);setAtlas(id);setPicked(null);setSlicePoint([0,0,0]);if(!['aal','aal3'].includes(id)&&manifest?.atlases?.[id]?.canOverlayOnTarget!==true)setDisplay('boundaries');};
  return <div className="atlas-explorer"><header><div><span className="eyebrow">ATLAS LABELS</span><h2>{t('完整图谱分区','Atlas label explorer')}</h2></div><div><button onClick={onSave}>{t('保存与分享','Save and share')}</button><button onClick={onShare}>{t('复制视图链接','Copy view link')}</button><button onClick={onImport}>{t('导入图谱 / ROI','Import atlas / ROI')}</button><button onClick={onClose} aria-label={t('关闭图谱浏览','Close atlas explorer')}>×</button></div></header><div className="atlas-explorer-grid"><aside><label>{t('数据图谱','Atlas')}<select value={atlas} onChange={e=>chooseAtlas(e.target.value)} aria-label="Atlas explorer source">{options.map(([id,m])=><option key={id} value={id}>{m.name||id}{m.canOverlayOnTarget?'':t(' · 原生空间',' · native space')}</option>)}</select></label><input placeholder={t('搜索标签、编号','Find a label or ID')} aria-label="Search atlas labels" value={query} onChange={e=>setQuery(e.target.value)}/>{['probability','statistic'].includes(manifest?.atlases?.[atlas]?.kind)&&<div className="atlas-native-threshold"><label>{t('显示阈值','Display threshold')}<input type="number" min="0" step=".1" aria-label="Native map threshold" value={threshold} onChange={e=>setThreshold(Math.max(0,Number(e.target.value)||0))}/></label><select aria-label="Native map tail" value={tail} onChange={e=>setTail(e.target.value)}>{['positive','negative','absolute'].map(v=><option key={v} value={v}>{v==='positive'?t('正值','Positive'):v==='negative'?t('负值','Negative'):t('绝对值','Absolute')}</option>)}</select></div>}<div className="atlas-list-actions"><button onClick={()=>{setCamera(null);setSelected(matches.map(l=>l.id));}}>{t('显示筛选结果','Show matches')}</button><button onClick={()=>setSelected([])}>{t('清除','Clear')}</button></div><p>{t(`匹配 ${matches.length} / 全部 ${labels.length} 个标签 · 已选 ${selected.length} 个标签`,`Matching ${matches.length} / ${labels.length} total labels · ${selected.length} selected labels`)}</p>{!busy&&!error&&!matches.length&&<WorkspaceStatus status={{phase:'empty',message:labels.length?t('没有匹配标签。','No matching labels.'):t('此图谱没有可显示的标签。','This atlas has no displayable labels.'),retryLabel:t('清除搜索','Clear search')}} onRetry={query?()=>setQuery(''):undefined}/>}<div className="atlas-label-list">{matches.map(l=><div key={l.id} className={picked===l.id?'picked':''}><input type="checkbox" aria-label={`${t('显示','Show')} ${l.name}`} checked={selected.includes(l.id)} onChange={e=>{setCamera(null);setSelected(v=>e.target.checked?[...v,l.id]:v.filter(id=>id!==l.id));}}/><button aria-pressed={picked===l.id} onClick={()=>{setCamera(null);setPicked(l.id);setSelected([l.id]);setSlicePoint(l.representativePoint||l.centroid);}}><i style={{background:atlasLabelColor(l.id)}}/><span>{l.id} · {en?l.name:l.zh||l.name}</span></button></div>)}</div></aside><main aria-busy={busy}><div className="atlas-space-strip"><strong>{volume?.space||'—'}</strong><span>{volume?.canOverlayOnTarget?t('可用于当前参考空间比较','Available in the comparison frame'):t('独立原生空间 · 未叠加当前大脑模板','Independent native frame · no FSL brain overlay')}</span></div><div className="atlas-display-tabs"><button aria-pressed={display==='boundaries'} className={display==='boundaries'?'active':''} onClick={()=>setDisplay('boundaries')}>{t('标签边界 3D','Label boundaries')}</button><button disabled={!hasSlices} aria-pressed={display==='slices'} className={display==='slices'?'active':''} onClick={()=>{setBusy(false);setDisplay('slices');}}>{t('T1 三视图','T1 slices')}</button>{atlas.endsWith('-registered')&&nativeAtlasId(atlas)&&<button onClick={()=>{chooseAtlas(nativeAtlasId(atlas));setDisplay('slices');}}>{t('原始 T1 三视图','Original T1 slices')}</button>}{manifest?.atlases?.[unifiedAtlasId(atlas)]?.canOverlayOnTarget&&<button onClick={()=>onViewStandard?.(unifiedAtlasId(atlas))}>{t('在统一标准脑中查看','View on shared brain')}</button>}</div>{display==='slices'&&hasSlices?<AtlasSlicePanel atlas={atlas} displayVolume={volume} point={slicePoint} onPoint={setSlicePoint} opacity={sliceOpacity} onOpacity={setSliceOpacity} selected={selected} onPick={setPicked} language={language}/>:<AtlasCanvas geometry={geometry} opacity={opacity} language={language} onPick={setPicked} onCamera={setCamera} cameraState={camera}/>} <WorkspaceStatus status={{phase:busy?'loading':error?'error':'ready',message:busy?t('正在读取实际标签与生成边界…','Reading actual labels and generating boundaries…'):error?t('图谱未能载入或生成边界，请重试。','Atlas loading or boundary generation failed. Retry loading.'):'',retryLabel:t('重试加载图谱','Retry atlas loading')}} onRetry={resourceKey?()=>retry(resourceKey):undefined}/>{display==='boundaries'&&<div className="atlas-model-footer"><label>{t('不透明度','Opacity')} <input type="range" min="0" max="1" step=".05" value={opacity} onChange={e=>setOpacity(+e.target.value)}/><output>{Math.round(opacity*100)}%</output></label><span>{geometry?.stride>1?t(`概览按 ${geometry.stride} 倍步长采样；单选区域显示原始体素边界。`,`Overview uses stride ${geometry.stride}; a single region uses original voxel boundaries.`):t('原始标签的体素边界','Voxel boundaries of the source labels')}</span></div>}{display==='boundaries'&&geometry?.missingIds?.length>0&&<p className="atlas-error">{t('概览采样未显示以下小区，请单独选择：','Small regions absent from overview sampling; select individually: ')}{geometry.missingIds.join(', ')}</p>}</main><aside className="atlas-details"><SelectionTray regions={selection.regions} language={language} canAssign={volume?.canOverlayOnTarget===true} labelFor={ref=>selectionLabel(ref,labels.find(row=>row.id===ref.labelId)||manifest?.atlases?.[ref.atlasId]?.labels,language)} onClear={()=>setSelected([])} onRemove={ref=>setSelected(values=>values.filter(id=>id!==ref.labelId))} onAssign={(side,regions)=>onAssignSelection?.(side,regions)} onAdd={(side,regions)=>onAssignSelection?.(side,regions,{mode:'add'})}/>{selection.error&&<p role="status">{t('标签来源未核实，不能交接到比较集合。','Label provenance is unavailable; comparison handoff is disabled.')}</p>}<h3>{detail?(en?detail.name:detail.zh||detail.name):t('选择分区','Select a label')}</h3>{detail&&<><dl><dt>{t('标签编号','Label ID')}</dt><dd>{detail.id}</dd><dt>{t('原始体素数','Source voxels')}</dt><dd>{detail.voxels.toLocaleString()}</dd><dt>{t('体积','Volume')}</dt><dd>{detail.volumeMm3.toLocaleString()} mm³</dd><dt>{t('质心 · RAS mm','Centroid · RAS mm')}</dt><dd>{detail.centroid.map(n=>n.toFixed(1)).join(', ')}</dd></dl>{manifest?.atlases?.[atlas]?.atlasVersion&&<button aria-label="Use atlas label" disabled={!detailRef} title={selection.error||undefined} onClick={()=>detailRef&&onRegionSelect?.([detailRef],(display==='slices'?slicePoint:detail.representativePoint||detail.centroid),{atlasId:atlas,atlasVersion:manifest.atlases[atlas].atlasVersion,coordinate:(display==='slices'?slicePoint:detail.representativePoint||detail.centroid),method:display==='slices'?'native-volume-voxel':'source-label-boundary',requestId:seq.current})}>{t('查看标签详情','Use atlas label')}</button>}</>}<p>{t('点击列表单独显示，勾选组合显示；点击模型查看所属标签。标签质心是几何统计，不是论文激活坐标。','Click a name to isolate it, check labels to combine them, or click the model to inspect a label. A label centroid is a geometric statistic, not an experimental activation.')}</p><p>{volume?.note||volume?.limitations}</p>{volume?.source&&<a href={volume.source} target="_blank" rel="noreferrer">{t('数据来源','Data source')} ↗</a>}<p>{volume?.license}</p></aside></div></div>;
}
