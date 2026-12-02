import {APP_VERSION} from './lib/app-version.js';
import {createDraftManager,captureDraftSafeWorkspace} from './lib/draft-store.js';
import {applyUndoableAction,undoLast} from './lib/undo-history.js';
import React, { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Brain, Search, ChevronDown, ChevronRight, Eye, EyeOff, Layers3, Scan, Move3D, RotateCcw, Focus, Maximize2, Minimize2, Download, BookOpen, GraduationCap, PencilLine, X, Plus, Minus, Check, SlidersHorizontal, Boxes, CircleHelp, ArrowUpRight, LocateFixed, Bookmark, Network, CheckCircle2, MousePointer2, SquareDashedMousePointer, FolderOpen, MoreHorizontal, FileDown, Upload, Trash2, ExternalLink, Compass, Info, Sparkles } from 'lucide-react';
import CoordinateNavigator from './components/CoordinateNavigator.jsx';
import SceneSelection from './components/SceneSelection.jsx';
import WorkspaceNavigation from './components/WorkspaceNavigation.jsx';
import TaskEntryPoints from './components/TaskEntryPoints.jsx';
import StructureSearch from './components/StructureSearch.jsx';
import {coordinateNavigationSpace,coordinateReferenceSpace,nextCoordinateOrigin,coordinateOutsideBounds,formatCoordinateValues} from './lib/coordinate-input.js';
import AtlasLegend from './components/AtlasLegend.jsx';
import WorkspaceLayout from './components/WorkspaceLayout.jsx';
import {normalizeLayout,comparisonReturnScroll,scheduleLayoutSave} from './lib/workspace-layout.js';
import {retainComputation} from './lib/saved-computation.js';
import {assignSelectionToOperand} from './lib/selection-handoff.js';
import {createImportTaskHandoff} from './lib/roi-import-state.js';
import {pushNavigation,replaceNavigationEntry,goBack,goForward} from './lib/navigation-history.js';
import WorkspaceStatus from './components/WorkspaceStatus.jsx';
import {resourceFeedback,workspaceToastMessage,describePublicLinkOmissions} from './lib/workspace-status.js';
import ResultCoordinates from './components/ResultCoordinates.jsx';
import ResultLayerBar from './components/ResultLayerBar.jsx';
import DialogHost from './components/DialogHost.jsx';
import DisplaySettingsDrawer, {DisplaySettingsControls} from './components/DisplaySettingsDrawer.jsx';
import AtlasRegionDetails from './components/AtlasRegionDetails.jsx';
import { atlasRegionKey, makeAtlasRegionRef } from './lib/atlas-identity.js';
import { buildRegionIndex, regionDetails, restoreAtlasSelection, selectAtlasRegions, serializeAtlasSelection } from './lib/atlas-selection.js';
import {listCustomVolumes,subscribeCustomVolumes} from './lib/custom-volumes.js';
import {encodeView,decodeView,validateViewState} from './lib/workspace-project.js';
import {emptyEvidence} from './lib/evidence-workspace.js';
import {resolveResultLayers,projectPublicResultLayers} from './lib/result-layers.js';
import {editResultLayers} from './lib/result-layer-controls.js';
import {EVIDENCE_COLLECTIONS,getResultViewModel} from './lib/evidence-schema.js';
import {planAssetRemoval,planProjectExport,planRecoveryArchive} from './lib/workspace-assets.js';
import {createWorkspaceSession,restoreWorkspaceInitial,stageWorkspaceChange,stageProjectImport,downloadRecoveryArchive,acknowledgeRecoveryArchive,WORKSPACE_STORAGE_KEY} from './lib/workspace-session.js';
import {assetURL} from './lib/assets.js';
import {localizeStructure} from './i18n/catalog-en.js';
import {localizeReference} from './i18n/references-en.js';
import {localizeUI,translateUI} from './i18n/ui.js';
import {additionalLiteratureReferences} from './data/literature.js';
import {additionalResultsReferences,curatedEvidence} from './data/results.js';
import DataProvenance, { ClaimEvidence, EvidenceOverview, GeometryProvenance, alignmentLabel } from './components/DataProvenance.jsx';
import { loadAtlas, atlasLabelAt, atlasIdentityFor, SLICE_BOUNDS, atlasResourceKeyFor} from './lib/volume.js';
import { MAIN_MANIFEST_RESOURCE, ANATOMY_MANIFEST_RESOURCE, BA_COVERAGE_RESOURCE, ANATOMY_VOLUME_RESOURCE, getResourceState, subscribe, ensureResource, retry } from './lib/atlas-resource.js';
import { beginQuery, invalidateQuery, acceptQueryResult, queryableAtlasVolume, queryDisplayState } from './lib/query-state.js';
import { atlasEvidence } from './data/evidence.js';
import { structures as catalogStructures, references as catalogReferences, atlasOptions, categories, networks, brodmannIndex, citationGB } from './data/catalog.js';

// Boundaries are local to each panel: loading an optional workspace never hides
// its host dialog, header, focus owner or the current scientific/session state.
class WorkspaceLoadBoundary extends React.Component{
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){
    if(this.state.failed)return <div role="alert" className="workspace-load-state"><p>{this.props.language==='en'?'This panel could not be loaded. Your current project is retained.':'此面板未能载入，当前项目仍保留。'}</p>{this.props.onClose&&<button type="button" onClick={this.props.onClose}>{this.props.language==='en'?'Close':'关闭'}</button>}</div>;
    return this.props.children;
  }
}
function deferredWorkspace(load){
  const Component=lazy(load);
  return function DeferredWorkspace(props){
    const en=props.language==='en';
    const loading=<div className="workspace-load-state">
      <p role="status">{en?'Loading…':'正在载入…'}</p>
      {props.onClose&&<button type="button" className="workspace-load-dismiss" onClick={props.onClose}>{en?'Close':'关闭'}</button>}
    </div>;
    return <WorkspaceLoadBoundary language={props.language} onClose={props.onClose}>
      <Suspense fallback={loading}><Component {...props}/></Suspense>
    </WorkspaceLoadBoundary>;
  };
}
const BrainScene=deferredWorkspace(()=>import('./components/BrainScene.jsx'));
const SliceViews=deferredWorkspace(()=>import('./components/SliceViews.jsx'));
const LiteratureWorkspace=deferredWorkspace(()=>import('./components/LiteratureWorkspace.jsx'));
const ComparisonViewport=deferredWorkspace(()=>import('./components/ComparisonViewport.jsx'));
const ROICompare=deferredWorkspace(()=>import('./components/ROICompare.jsx'));
const AtlasExplorer=deferredWorkspace(()=>import('./components/AtlasExplorer.jsx'));
const WorkspaceFiles=deferredWorkspace(()=>import('./components/WorkspaceFiles.jsx'));

const viewerStructures = catalogStructures.filter(s=>s.category!=='spinal');
const viewerCategories = categories.filter(c=>c.id!=='spinal');
const ALL_CATEGORIES = viewerCategories.map(c=>c.id);
const atlasUsable = meta => meta?.available===true && meta.canOverlayOnTarget===true && Boolean(meta.data||meta.file||meta.metadata);
const PRESETS = [
  {id:'whole',name:'全脑概览',en:'WHOLE BRAIN',icon:Network,categories:['cortex','subcortical','cerebellum','brainstem'],opacity:1},
  {id:'cortex',name:'皮层表面',en:'CORTICAL SURFACE',icon:Brain,categories:['cortex','cerebellum','brainstem'],opacity:1},
  {id:'deep',name:'深部核团',en:'SUBCORTICAL NUCLEI',icon:Boxes,categories:['cortex','subcortical','brainstem'],opacity:.12},
  {id:'brainstem',name:'脑干与小脑',en:'BRAINSTEM & CEREBELLUM',icon:Network,categories:['brainstem','cranial','cerebellum'],opacity:.4},
  {id:'ventricles',name:'脑室系统',en:'VENTRICULAR SYSTEM',icon:Layers3,categories:['cortex','ventricle','brainstem'],opacity:.10},
  {id:'tracts',name:'白质纤维束',en:'WHITE MATTER TRACTS',icon:Move3D,categories:['cortex','tract','brainstem'],opacity:.09},
];
const VIEWS=[['oblique','三维'],['lateral','矢状'],['anterior','冠状'],['superior','轴位']];
const REF_TYPES={anatomy:'解剖学',fmri:'功能影像',lesion:'损伤研究',review:'综述',textbook:'教材',physiology:'生理实验',intervention:'干预研究'};
const getLabel = o => o.label || o.name;
const download=(text,name,type='text/plain;charset=utf-8')=>{const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);};
const allReferences=[...new Map([...catalogReferences,...additionalLiteratureReferences,...additionalResultsReferences].map(r=>[r.id,r])).values()];
const knownWorkspaceEvidence={...curatedEvidence,references:allReferences};
const urlParams=new URLSearchParams(window.location.search);
const initialRegion=viewerStructures.some(s=>s.id===urlParams.get('region'))?urlParams.get('region'):'precentral-l';
const initialAtlas=[...atlasOptions.map(a=>a.id),'aal-registered','aal3-registered'].includes(urlParams.get('atlas'))?urlParams.get('atlas'):'dk';
const navigationScrollSelectors={left:'.left-panel',right:'.right-panel',tree:'.structure-tree',model:'.center-panel',reading:'.literature-workspace',detail:'.detail-scroll, .evidence-matrix',literature:'.literature-scroll',atlas:'.atlas-label-list',atlasDetails:'.atlas-details',atlasSlices:'.atlas-slices',atlasWorkspace:'.atlas-explorer-grid',matrixX:'.evidence-matrix'};
const captureNavigationScroll=()=>({...Object.fromEntries(Object.entries(navigationScrollSelectors).map(([key,selector])=>[key,document.querySelector(selector)?.[key==='matrixX'?'scrollLeft':'scrollTop']??0])),windowX:window.scrollX,windowY:window.scrollY});
function restoreNavigationScroll(scroll){for(const [key,selector]of Object.entries(navigationScrollSelectors)){const el=document.querySelector(selector);if(el)el[key==='matrixX'?'scrollLeft':'scrollTop']=scroll[key]??0;}window.scrollTo(scroll.windowX??0,scroll.windowY??0);}
function IconButton({children,label,active,onClick,className=''}){return <button className={`icon-button ${active?'active':''} ${className}`} title={label} aria-label={label} aria-pressed={typeof active==='boolean'?active:undefined} onClick={onClick}>{children}</button>;}
function Reference({item,compact=false,language='zh'}){return <article className={`reference ${compact?'compact':''}`}><div className="ref-type">{translateUI(REF_TYPES[item.type]||'参考文献',language)}<span>{item.year}</span></div><a href={item.pmid?`https://pubmed.ncbi.nlm.nih.gov/${item.pmid}/`:item.url||(item.doi?`https://doi.org/${item.doi}`:undefined)} target="_blank" rel="noreferrer">{item.title}<ArrowUpRight size={13}/></a><p>{Array.isArray(item.authors)?item.authors.join(', '):item.authors} · <i>{item.journal}</i></p>{!compact&&item.summary&&<p className="ref-summary">{item.summary}</p>}{item.pmid&&<span className="pmid">PMID {item.pmid}</span>}</article>;}
function useResource(key){
  const [snapshot,setSnapshot]=useState(()=>key?getResourceState(key):null);
  useEffect(()=>{if(!key){setSnapshot(null);return;}const update=()=>setSnapshot(getResourceState(key));const off=subscribe(key,update);update();ensureResource(key);return off;},[key]);
  return key?(snapshot===getResourceState(key)?snapshot:getResourceState(key)):null;
}

export default function App(){
  const [startup]=useState(()=>{
    const fallback={projectId:`project-${crypto.randomUUID()}`,revision:0,view:validateViewState({atlas:initialAtlas,selectedIds:[initialRegion]}),notes:[],evidence:emptyEvidence(),drafts:[],volumes:[],roiSnapshot:null,recomputedSnapshot:null};
    try{return {initial:restoreWorkspaceInitial({storage:localStorage,fallback,knownEvidence:knownWorkspaceEvidence,legacyNotesKey:'neuroatlas-notes'}),restoreView:!!localStorage.getItem(WORKSPACE_STORAGE_KEY)};}
    catch(error){return {initial:fallback,restoreView:false,error:error.message};}
  });
  const [workspaceSession]=useState(()=>createWorkspaceSession({storage:localStorage,initial:startup.initial,knownEvidence:knownWorkspaceEvidence}));
  const [startupViewReady, setStartupViewReady] = useState(() => !startup.restoreView || new URLSearchParams(window.location.hash.slice(1)).has('view'));
  const [workspaceSnapshot,setWorkspaceSnapshot]=useState(workspaceSession.getSnapshot);
  const latestDraftView=useRef(null);
  const [draftManager]=useState(()=>createDraftManager(workspaceSession,{readView:()=>latestDraftView.current?.()??workspaceSession.getSnapshot().view}));
  const [draftState,setDraftState]=useState(draftManager.getSnapshot),draftTimer=useRef(null);
  const undoHistory=useRef(null),[undoEntries,setUndoEntries]=useState([]);
  useEffect(()=>draftManager.subscribe(()=>setDraftState(draftManager.getSnapshot())),[draftManager]);
  useEffect(()=>{const leave=event=>{if(draftManager.getSnapshot().dirty){event.preventDefault();event.returnValue='';}};window.addEventListener('beforeunload',leave);return()=>{window.removeEventListener('beforeunload',leave);clearTimeout(draftTimer.current);};},[draftManager]);
  const updateResearchDraft=record=>{draftManager.update(record);clearTimeout(draftTimer.current);draftTimer.current=setTimeout(()=>draftManager.flush().catch(()=>{}),300);};
  const computationHistory=useRef({roiSnapshot:startup.initial.roiSnapshot,recomputedSnapshot:startup.initial.recomputedSnapshot});
  const importEpoch=useRef(0),projectEpoch=useRef(0),importRequests=useRef(new WeakMap()),restoredEnvelope=useRef(false);
  const [language,setLanguage]=useState(()=>{try{return urlParams.get('lang')==='en'?'en':urlParams.get('lang')==='zh'?'zh':localStorage.getItem('neuroatlas-language')==='en'?'en':'zh';}catch{return 'zh';}});
  const [mode,setMode]=useState(['research','roi'].includes(urlParams.get('mode'))?urlParams.get('mode'):'anatomy'),[researchScope,setResearchScope]=useState(false),[roiComparison,setRoiComparison]=useState(null);
  const [imageTaskHandoff]=useState(()=>createImportTaskHandoff()),[imageTaskIntent,setImageTaskIntent]=useState(null);
  const cancelImageTask=()=>{imageTaskHandoff.cancel();setImageTaskIntent(null);};
  const imageTaskScope=`${workspaceSnapshot.projectId}:${projectEpoch.current}`;
  useLayoutEffect(()=>{if(mode!=='roi'||(imageTaskIntent&&imageTaskIntent.scope!==imageTaskScope))cancelImageTask();},[mode,imageTaskScope,imageTaskIntent]);
  useEffect(()=>()=>imageTaskHandoff.cancel(),[imageTaskHandoff]);
  const imageInputReady=(intent,input)=>{
    if(!input)return;
    imageTaskHandoff.whenReady(intent,imageTaskScope,()=>{
      if(!input.isConnected||input.closest('[inert]'))return;
      input.closest('details').open=true;input.focus();setImageTaskIntent(current=>current===intent?null:current);
    });
  };
  const layoutDirty=useRef(false),latestLayoutSave=useRef(null);
  const [evidenceEditing,setEvidenceEditing]=useState(false);
  const [layout,setLayout]=useState(()=>normalizeLayout({mode:'research',...(startup.restoreView?startup.initial.view.layout:{})}));
  const [localEvidence,setLocalEvidence]=useState(startup.initial.evidence);
  const references=useMemo(()=>[...new Map([...allReferences,...(localEvidence.references||[])].map(r=>[r.id,r])).values()].map(r=>({...localizeReference(r,language),...(language==='en'&&r.summaryEn?{summary:r.summaryEn}:{})})),[language,localEvidence]);
  const refMap=useMemo(()=>Object.fromEntries(references.map(r=>[r.id,r])),[references]);
  useEffect(()=>{document.documentElement.lang=language==='en'?'en':'zh-CN';document.title=language==='en'?'NeuroAtlas | Brain & Evidence':'NeuroAtlas｜脑结构与研究证据';try{localStorage.setItem('neuroatlas-language',language);}catch{}},[language]);
  const scene=useRef(null), searchRef=useRef(null), fileInput=useRef(null), previousOpacity=useRef(1),treeRef=useRef(null),resultTrigger=useRef(null);
  const [atlas,setAtlas]=useState(initialAtlas),[baseManifest,setManifest]=useState(null),[sceneStatus,setSceneStatus]=useState(null);
  const mainResource=useResource(MAIN_MANIFEST_RESOURCE),anatomyResource=useResource(ANATOMY_MANIFEST_RESOURCE),baResource=useResource(BA_COVERAGE_RESOURCE),t1Resource=useResource(ANATOMY_VOLUME_RESOURCE);
  const [customVolumes,setCustomVolumes]=useState(startup.initial.volumes);
  useEffect(()=>subscribeCustomVolumes(()=>setCustomVolumes(listCustomVolumes())),[]);
  const manifest=useMemo(()=>baseManifest?{...baseManifest,atlases:{...baseManifest.atlases,...Object.fromEntries(customVolumes.map(v=>[v.id,{...v,atlasId:v.id,atlasVersion:v.atlasVersion||v.identity?.version,sha256:v.identity?.sha256||v.sha256,spaceId:v.identity?v.identity.spaceId:v.spaceId??null,data:'local-import',file:undefined,custom:true}]))}}:null,[baseManifest,customVolumes]);
  const [showAtlasExplorer,setShowAtlasExplorer]=useState(false),[atlasExplorerState,setAtlasExplorerState]=useState(null),[showWorkspaceFiles,setShowWorkspaceFiles]=useState(false),[activeResult,setActiveResult]=useState(null);
  const [activeResultCoordinateId,setActiveResultCoordinateId]=useState(null);
  const resultLayerView=useMemo(()=>resolveResultLayers(workspaceSnapshot.view.resultLayers??[],{evidence:workspaceSnapshot.evidence,publicEvidence:knownWorkspaceEvidence}),[workspaceSnapshot]);
  const resultEvidence=useMemo(()=>({...knownWorkspaceEvidence,...Object.fromEntries(EVIDENCE_COLLECTIONS.map(key=>[key,[...new Map([...(knownWorkspaceEvidence[key]||[]),...(workspaceSnapshot.evidence[key]||[])].map(row=>[row.id,row])).values()]]))}),[workspaceSnapshot.evidence]);
  const layerResults=useMemo(()=>Object.fromEntries(resultLayerView.layers.map(layer=>[layer.resultId,getResultViewModel(layer.resultId,resultEvidence)])),[resultLayerView,resultEvidence]);
  const studyMarkers=resultLayerView.markers;
  const [comparisonViewer,setComparisonViewer]=useState(null);
  const [roiSummaryHost,setRoiSummaryHost]=useState(null);
  const detailPanel=useRef(null);
  const roiState=useRef(null),literatureState=useRef(null),atlasState=useRef(null),pendingView=useRef(null),restoringView=useRef(false),autoAtlas=useRef(null),restoreCamera=useRef(null);
  const [roiInitialState,setRoiInitialState]=useState(null),[literatureInitialState,setLiteratureInitialState]=useState(null),[workspaceRevision,setWorkspaceRevision]=useState(0);
  const navigationLock=useRef(false),pendingNavigationScroll=useRef(null),restoredNavigationScroll=useRef(null);
  const [navigating,setNavigating]=useState(false);
  const [restoringCamera, setRestoringCamera] = useState(false);
  const [anatomy,setAnatomy]=useState(null),[alignment,setAlignment]=useState(null),[baCoverage,setBaCoverage]=useState([]),[showSchematic,setShowSchematic]=useState(false);
  const structures=useMemo(()=>viewerStructures.map(s=>{const label=manifest?.atlases?.dk?.labels?.find(l=>l.structureId===s.id);const geometry=anatomy?.structures?.[s.id];return {...localizeStructure(s,language),position:geometry?.center||label?.surfaceAnchor||s.position};}),[manifest,anatomy,language]);
  const [selectedIds,setSelectedIds]=useState([initialRegion]);
  const [selectedRegions,setSelectedRegions]=useState([]),[regionQuery,setRegionQuery]=useState(null),[regionRelations,setRegionRelations]=useState([]),[unresolvedRegions,setUnresolvedRegions]=useState([]);
  const regionIndex=useMemo(()=>buildRegionIndex(manifest),[manifest]);
  const selectedRegion=selectedRegions.at(-1)||null;
  const selectedRegionDetails=useMemo(()=>selectedRegion?regionDetails(selectedRegion,regionIndex,regionRelations):null,[selectedRegion,regionIndex,regionRelations]);
  const [visibleCategories,setVisibleCategories]=useState(['cortex','cerebellum','brainstem']);
  const [hiddenIds,setHiddenIds]=useState([]),[hemisphere,setHemisphere]=useState('both');
  const [showDisplaySettings,setShowDisplaySettings]=useState(false);
  const displaySettingsTrigger=useRef(null);
  const [opacity,setOpacity]=useState(1),[exploded,setExploded]=useState(false),[labels,setLabels]=useState(false);
  const [labelMode,setLabelMode]=useState('list'),[network,setNetwork]=useState(null),[preset,setPreset]=useState('cortex'),[view,setView]=useState('oblique');
  const [slices,setSlices]=useState({enabled:false,x:-38,y:-20,z:54,axis:'z'}),[showSlices,setShowSlices]=useState(window.innerHeight>=850);
  const [boxSelect,setBoxSelect]=useState(false),[focused,setFocused]=useState(false),[clinical,setClinical]=useState(false);
  const displaySettings={opacity,exploded,labels,showSchematic,clinical,hiddenCount:hiddenIds.length};
  const changeDisplaySettings=patch=>{
    if(Object.hasOwn(patch,'opacity'))setOpacity(patch.opacity);
    if(Object.hasOwn(patch,'exploded'))setExploded(patch.exploded);
    if(Object.hasOwn(patch,'labels')){setLabels(patch.labels);setLabelMode(patch.labels?'floating':'list');}
    if(Object.hasOwn(patch,'showSchematic'))setShowSchematic(patch.showSchematic);
    if(Object.hasOwn(patch,'clinical'))setClinical(patch.clinical);
  };
  const [query,setQuery]=useState(''),[searchOpen,setSearchOpen]=useState(false),[treeTab,setTreeTab]=useState('anatomy'),[openGroups,setOpenGroups]=useState(['cortex']);
  const [infoTab,setInfoTab]=useState('anatomy'),[modal,setModal]=useState(null),[refQuery,setRefQuery]=useState('');
  const [notes,setNotes]=useState(startup.initial.notes),[draft,setDraft]=useState(''),[toast,setToast]=useState(startup.error?{error:startup.error}:startup.initial.startupRecovery?.unavailableAssetIds.length?(language==='en'?'Previous session images are unavailable. Notes are retained; open the full project file to recover images and results.':'上一会话的影像已不可用。笔记仍保留；请打开完整项目文件恢复影像和结果。'):'');
  const [quiz,setQuiz]=useState(null),[quizType,setQuizType]=useState('name'),[quizScore,setQuizScore]=useState({correct:0,total:0});
  const [coordinate,setCoordinate]=useState([-38,-20,54]),[coordinateSpace,setCoordinateSpace]=useState('brain');
  const [coordinateOrigin,setCoordinateOrigin]=useState({kind:'manual',cameraSensitive:false,explorerSensitive:false,imported:false});
  const coordinateInput=useRef(null);
  const structureSpace=s=>s?.category==='spinal'?((anatomy?.structures?.[s.id]?.geometry||anatomy?.structures?.[s.id]?.remoteGeometry)?'pam50':'schematic'):'brain';
  const [activeVolume,setActiveVolume]=useState(null);
  const [queryState,setQueryState]=useState(()=>invalidateQuery(null,'initial')),[selectionActive,setSelectionActive]=useState(false);
  const queryRequest=useRef(0),pendingSurfaceQuery=useRef(null);
  const selected=structures.find(s=>s.id===selectedIds.at(-1))||null;
  const restoredSharedView=useRef(false);
  const atlasInfo=['aal-registered','aal3-registered'].includes(atlas)?{label:atlas==='aal-registered'?'AAL · 116':'AAL3 · 166'}:atlasOptions.find(a=>a.id===atlas)||{label:manifest?.atlases?.[atlas]?.name||atlas};
  const liveAtlas=manifest?.atlases?.[atlas];
  const atlasKey=liveAtlas?.atlasVersion&&liveAtlas?.sha256?atlasResourceKeyFor(liveAtlas):null;
  const atlasResource=useResource(atlasKey);
  const resourceEpoch=`${mainResource?.generation??0}:${atlasResource?.generation??0}`;
  const queryVolume=atlasResource?.status==='ready'?queryableAtlasVolume(activeVolume,atlas,liveAtlas?atlasIdentityFor(liveAtlas):null):null;
  const currentQuery=queryState.context?.atlasId===atlas&&queryState.context?.atlasVersion===liveAtlas?.atlasVersion&&queryState.context?.coordinate.every((v,i)=>v===coordinate[i])&&coordinateSpace==='brain'&&queryVolume&&(!queryState.result||['id','version','sha256','spaceId'].every(key=>queryState.result.sourceAsset?.[key]===queryVolume.identity[key]))?queryState:null;
  const queryBlocked=coordinateSpace!=='brain'||Boolean(liveAtlas&&(liveAtlas.canOverlayOnTarget!==true||!liveAtlas.spaceId||/unknown|unspecified/i.test(liveAtlas.spaceId)));
  const displayedQuery=queryDisplayState(currentQuery,{blocked:queryBlocked,resourceStatus:atlasResource?.status||mainResource?.status||'idle',hasVolume:Boolean(queryVolume)});
  const queryStatus=displayedQuery.status,activeQueryResult=displayedQuery.result;
  useEffect(()=>{if(manifest&&!atlasUsable(manifest.atlases?.[atlas])){setAtlas('dk');setToast(language==='en'?'This atlas has no usable overlay. Showing DK.':'该图谱暂不能显示，已切回 DK。');}},[manifest,atlas]);
  useEffect(()=>{if(quiz||!manifest||!atlasUsable(manifest.atlases?.[atlas])||restoringView.current||autoAtlas.current===atlas)return;const previous=autoAtlas.current;autoAtlas.current=atlas;const cortical=['dk','aal-registered','aal3-registered','ba','ba-histology'];if(cortical.includes(atlas)&&cortical.includes(previous))return;if(['ho','jhu'].includes(atlas)){setSlices(v=>({...v,enabled:true,x:0,y:-20,z:20}));setCoordinate([0,-20,20]);setShowSlices(true);setOpacity(.12);setVisibleCategories(atlas==='ho'?['cortex','subcortical','brainstem']:['brainstem']);setPreset(atlas==='ho'?'deep':'atlas');}else{setVisibleCategories(['cortex','cerebellum','brainstem']);setPreset('cortex');setOpacity(1);setSlices(v=>({...v,enabled:false}));}setHiddenIds([]);setHemisphere('both');setNetwork(null);setExploded(false);},[atlas,manifest]);
  const voxelLabel=activeQueryResult?.label||null;
  const visibleStructures=useMemo(()=>structures.filter(s=>visibleCategories.includes(s.category)&&!hiddenIds.includes(s.id)&&(hemisphere==='both'||s.hemisphere==='M'||s.hemisphere===hemisphere)&&(!network||s.networks.includes(network))),[visibleCategories,hiddenIds,hemisphere,network]);
  const selectedEvidence=selected?.evidence;
  const voxelBA=liveAtlas?.labels?.find(l=>l.id===voxelLabel?.value)?.ba;
  const queryAtlasEvidence=!activeQueryResult?[]:atlas==='ba'?atlasEvidence.baTalairach:atlas==='ba-histology'&&voxelBA?atlasEvidence['ba'+voxelBA]||[]:[];
  const selectedReferences=[...new Set([...(selected?.references||[]),...Object.values(selectedEvidence||{}).filter(Array.isArray).flat().map(x=>x?.refId).filter(Boolean)])].map(id=>refMap[id]).filter(Boolean);
  const baQuery=query.trim().match(/^(?:BA|Brodmann\s*|布洛德曼\s*)(\d{1,2})$/i);
  const baResult=baQuery?brodmannIndex.find(b=>b.number===Number(baQuery[1])):null;
  const searchResults=useMemo(()=>{const q=query.trim().toLowerCase();if(!q)return [];const ba=q.match(/^(?:ba|brodmann\s*|布洛德曼\s*)(\d{1,2})$/);return structures.filter(s=>{const original=catalogStructures.find(v=>v.id===s.id);const text=[s.name,s.en,original?.name,...(original?.aliases||[]),...s.aliases,s.function,s.cognition,s.clinical,...Object.values(s.atlasLabels||{})].join(' ').toLowerCase();return ba?new RegExp(`\\bba\\s*${Number(ba[1])}\\b`).test(text):text.includes(q);}).slice(0,20);},[query,structures]);
  const visibleReferences=references.filter(r=>[r.title,r.authors,r.year,r.pmid,REF_TYPES[r.type]].join(' ').toLowerCase().includes(refQuery.toLowerCase()));

  useEffect(()=>{if(mainResource?.status==='ready')setManifest(mainResource.value);},[mainResource]);
  useEffect(()=>{if(anatomyResource?.status==='ready')setAnatomy(anatomyResource.value);},[anatomyResource]);
  useEffect(()=>{if(baResource?.status==='ready')setBaCoverage(baResource.value?.coverage||[]);},[baResource]);
  useEffect(()=>{fetch(assetURL('/data/space/alignment.json')).then(r=>r.ok?r.json():null).then(setAlignment).catch(()=>{});},[]);
  useEffect(()=>{let alive=true;setActiveVolume(null);setSelectionActive(false);setRegionQuery(previous=>previous?.atlasId===atlas&&previous?.atlasVersion===liveAtlas?.atlasVersion?previous:null);setQueryState(v=>invalidateQuery(v,'source changed'));pendingSurfaceQuery.current=null;loadAtlas(atlas).then(v=>{if(alive)setActiveVolume(v?.canOverlayOnTarget===true?v:null);}).catch(()=>{});return()=>{alive=false;};},[atlas,liveAtlas,customVolumes,resourceEpoch]);
  useEffect(()=>{
    if(!queryVolume||coordinateSpace!=='brain'){setQueryState(v=>invalidateQuery(v,'volume or space unavailable'));return;}
    const pending=pendingSurfaceQuery.current;pendingSurfaceQuery.current=null;
    const context={atlasId:atlas,atlasVersion:queryVolume.atlasVersion,coordinate:[...coordinate],method:'voxel',requestId:++queryRequest.current,spaceId:queryVolume.spaceId};
    let result;
    if(pending&&pending.context.atlasId===atlas&&pending.context.atlasVersion===context.atlasVersion&&pending.context.coordinate.every((v,i)=>v===coordinate[i])){
      context.method=pending.context.method;result=pending.result;
    }else{
      const label=atlasLabelAt(queryVolume,coordinate);let region=null;
      if(label){try{region=makeAtlasRegionRef(atlas,queryVolume,label.value);}catch{/* Unsourced labels stay unlinked. */}}
      result={region,label,observedHemisphere:null,sourceAsset:queryVolume.identity,mapping:'voxel',spaceId:queryVolume.spaceId,probability:label?.probability};
    }
    setQueryState(acceptQueryResult(beginQuery(null,context),context,result));
  },[atlas,coordinate,coordinateSpace,queryVolume]);
  useEffect(()=>{if(!manifest?.regionRelations)return;let alive=true;fetch(assetURL(`/data/${manifest.regionRelations}`)).then(r=>{if(!r.ok)throw Error('relations unavailable');return r.json();}).then(rows=>{if(alive)setRegionRelations(rows);}).catch(()=>{if(alive)setRegionRelations([]);});return()=>{alive=false;};},[manifest?.regionRelations]);
  useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(''),4000);return()=>clearTimeout(t);},[toast]);
  useEffect(()=>workspaceSession.subscribe(()=>{const next=workspaceSession.getSnapshot();computationHistory.current={roiSnapshot:next.roiSnapshot,recomputedSnapshot:next.recomputedSnapshot};setWorkspaceSnapshot(next);setNotes(next.notes);setLocalEvidence(next.evidence);}),[workspaceSession]);
  useEffect(()=>{const tree=treeRef.current,row=tree?.querySelector('.structure-row.selected');if(tree&&row)tree.scrollTop=Math.max(0,row.offsetTop-(tree.clientHeight-row.clientHeight)/2);},[selectedIds,openGroups]);
  useEffect(()=>{const handler=e=>{if(e.defaultPrevented||e.isComposing)return;if(e.key==='Escape'){setSearchOpen(false);setBoxSelect(false);}const target=e.target,textInput=target instanceof Element&&target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])');if(e.key==='/'&&!textInput&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!showAtlasExplorer&&!showWorkspaceFiles&&!showDisplaySettings&&!modal){e.preventDefault();searchRef.current?.focus();}};window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler);},[showAtlasExplorer,showWorkspaceFiles,showDisplaySettings,modal]);
  const rendererUnavailable = sceneStatus?.rendererUnavailable === true;
  const canRestoreView = Boolean(sceneStatus?.loaded || rendererUnavailable);
  useEffect(()=>{if(!urlParams.has('region')||restoredSharedView.current||!manifest||!anatomy||!canRestoreView)return;restoredSharedView.current=true;selectStructure(initialRegion);},[manifest,anatomy,canRestoreView]);

  const selectStructure=(id,focus=true)=>{
    const s=structures.find(v=>v.id===id);if(!s)return;
    setSelectedRegions([]);setUnresolvedRegions([]);setRegionQuery(null);
    setSelectedIds([id]);setHiddenIds(v=>v.filter(x=>x!==id));setVisibleCategories(v=>v.includes(s.category)?v:[...v,s.category]);
    if(s.category!=='cortex'&&s.category!=='cerebellum'&&s.category!=='brainstem'&&s.category!=='spinal')setOpacity(.14);
    if(hemisphere!=='both'&&s.hemisphere!=='M'&&s.hemisphere!==hemisphere)setHemisphere('both');
    if(network&&!s.networks.includes(network))setNetwork(null);
    setPoint(s.position,structureSpace(s),{kind:"manual"});
    setOpenGroups(v=>v.includes(s.category)?v:[...v,s.category]);
    if(focus)setTimeout(()=>scene.current?.focus(id),90);
    setSearchOpen(false);setQuery('');
  };
  const applyPreset=id=>{if(quiz&&!quiz.answered){setToast('请完成当前题目，或先结束测验');return;}const p=PRESETS.find(v=>v.id===id);setPreset(id);setVisibleCategories(p.categories);setOpacity(p.opacity);setHiddenIds([]);setHemisphere('both');setNetwork(null);setExploded(false);setView('oblique');setBoxSelect(false);};
  const toggleCategory=id=>setVisibleCategories(v=>v.includes(id)?v.filter(x=>x!==id):[...v,id]);
  const toggleGroup=id=>setOpenGroups(v=>v.includes(id)?v.filter(x=>x!==id):[...v,id]);
  const invalidateActiveQuery=reason=>{pendingSurfaceQuery.current=null;setQueryState(v=>invalidateQuery(v,reason));setRegionQuery(null);setSelectionActive(false);};
  const updateSlice=(axis,value)=>{invalidateActiveQuery('slice moved');setCoordinateSpace('brain');setSlices(v=>({...v,[axis]:value,axis}));setCoordinate(v=>v.map((a,i)=>i===['x','y','z'].indexOf(axis)?value:a));};
  const toggleSlices=()=>{if(!slices.enabled){previousOpacity.current=opacity;setOpacity(.14);}else setOpacity(previousOpacity.current);setSlices(v=>({...v,enabled:!v.enabled}));setShowSlices(true);};
  const setPoint=(p,space='brain',origin={kind:'unknown'})=>{if(!p||p.length!==3||!p.every(Number.isFinite))return;invalidateActiveQuery('coordinate moved');setCoordinateOrigin(current=>nextCoordinateOrigin(current,origin));setCoordinateSpace(space);setCoordinate([...p]);if(space==='brain')setSlices(v=>({...v,x:p[0],y:p[1],z:p[2]}));};
  const navigateCoordinate=(p,spaceId,{reason='input'}={})=>setPoint(p,coordinateNavigationSpace(spaceId),reason==='step'?coordinateOrigin:{kind:'manual',imported:false});
  const coordinateReference=coordinateReferenceSpace(coordinateSpace);
  const enterCoordinateTask=async()=>{if(!await navigateWorkspace({mode:'anatomy',atlasExplorerOpen:false}))return;requestAnimationFrame(()=>{const input=coordinateInput.current;if(input){input.closest('details').open=true;input.focus();}});};
  const enterImageTask=async()=>{
    const intent=imageTaskHandoff.begin(imageTaskScope);
    const accepted=await navigateWorkspace({mode:'roi',roi:roiState.current,atlasExplorerOpen:false},{imageTaskIntent:intent});
    if(!accepted){if(imageTaskHandoff.isCurrent(intent))cancelImageTask();return;}
    if(imageTaskHandoff.isCurrent(intent))setImageTaskIntent(intent);
  };
  const selectRegions=(refs,position,context={})=>{
    const restored=restoreAtlasSelection(refs,regionIndex);
    setSelectedRegions(current=>selectAtlasRegions(restored.selected,context.selectionMode||'replace',current));setUnresolvedRegions(restored.unresolved);setSelectedIds([]);
    const target=restored.selected.at(-1);
    if(target&&atlasUsable(manifest?.atlases?.[target.atlasId])){autoAtlas.current=target.atlasId;setAtlas(target.atlasId);}
    if(position&&refs.every(ref=>manifest?.atlases?.[ref.atlasId]?.canOverlayOnTarget===true))setPoint(position,'brain',{kind:refs.some(ref=>ref.atlasId.startsWith('custom-'))?'private':'manual'});
    const {sourceAsset,label,mapping,...storedContext}=context;
    setRegionQuery(storedContext);setSelectionActive(true);
    if(sourceAsset&&position){
      const queryContext={...storedContext,coordinate:[...position],requestId:++queryRequest.current,spaceId:sourceAsset.spaceId};
      const result={region:target||null,label:label||null,observedHemisphere:context.surfaceHemisphere||null,sourceAsset,mapping:mapping||context.method,spaceId:sourceAsset.spaceId};
      pendingSurfaceQuery.current={context:queryContext,result};setQueryState(acceptQueryResult(beginQuery(null,queryContext),queryContext,result));
    }
  };
  const saveNote=async()=>{if(!draft.trim()||(!selected&&!selectedRegion))return;const target=selectedRegion?{regionRef:serializeAtlasSelection([selectedRegion])[0],structureName:selectedRegionDetails.labelName,queryContext:regionQuery}:{structureId:selected.id,structureName:selected.name};try{await changeWorkspace({notes:[...workspaceSession.getSnapshot().notes,{id:crypto.randomUUID(),...target,position:selectedRegion?regionQuery?.coordinate:coordinate,coordinateSpace:selectedRegion?selectedRegion.spaceId:coordinateSpace,coordinateFrame:selectedRegion?selectedRegion.spaceId:coordinateReference||'unspecified reference',text:draft.trim(),createdAt:new Date().toISOString()}]});setDraft(current=>current===draft?'':current);setToast('批注已保存在此浏览器');}catch(error){setToast({error});}};
  const locatePaperRegions=(ids,paper)=>{setSelectedRegions([]);setUnresolvedRegions([]);setRegionQuery(null);const matched=ids.map(id=>structures.find(s=>s.id===id)).filter(Boolean);if(!matched.length){setSelectedIds([]);setSelectionActive(false);return;}setSelectedIds(matched.map(s=>s.id));setVisibleCategories(v=>[...new Set([...v,...matched.map(s=>s.category)])]);setHiddenIds(v=>v.filter(id=>!ids.includes(id)));setHemisphere('both');setNetwork(null);setOpacity(.25);setExploded(false);const target=matched.at(-1);setPoint(target.position,structureSpace(target),{kind:"manual"});if(matched.length>6){setPreset(matched.every(s=>s.category==='spinal')?'whole':'cortex');setTimeout(()=>scene.current?.reset(),80);}else setTimeout(()=>scene.current?.focus(target.id),80);};
  const openResearch=(scoped=false)=>navigateWorkspace({mode:'research',layout:{...layout,preset:!scoped&&literatureState.current?.showCompare?'compare':'evidence',panels:{...layout.panels,active:'evidence'}},researchScope:scoped,literature:scoped?null:literatureState.current,atlasExplorerOpen:false});
  async function enterPapersTask() {
    const opener = document.activeElement;
    if (!await openResearch(false)) return;
    requestAnimationFrame(() => {
      if (document.activeElement === opener) detailPanel.current?.focus();
    });
  }
  const handleRoiComparison=(value,{inspection=false}={})=>{const changed=value&&value.id!==roiComparison?.id;setRoiComparison(value);if(value&&!inspection){setExploded(false);setHemisphere('both');if(changed){if(restoreCamera.current){const camera=restoreCamera.current;restoreCamera.current=null;requestAnimationFrame(()=>scene.current?.setCameraState(camera));}else{setOpacity(.15);setPoint(value.center,"brain",{kind:"private"});setTimeout(()=>scene.current?.focusROI(),100);}}}};
  // A new navigation or export can capture the view before the surface paints the restored camera.
  const getWorkspaceView=()=>validateViewState({navigationHistory:workspaceSession.getSnapshot().view.navigationHistory,navigationContext:{infoTab,treeTab,query,openGroups},language,layout,atlas,atlasSelection:serializeAtlasSelection(selectedRegions),unresolvedAtlasSelection:serializeAtlasSelection(unresolvedRegions),atlasSelectionQuery:regionQuery,selectedIds,visibleCategories,hiddenIds,hemisphere,opacity,exploded,labels,showSchematic,preset,view,mode,network,coordinate,coordinateSpace,coordinateOrigin,slices,showSlices,camera:pendingView.current?.camera ?? scene.current?.getCameraState(),researchScope,roi:roiState.current,literature:literatureState.current,atlasExplorer:atlasState.current||atlasExplorerState,atlasExplorerOpen:showAtlasExplorer,resultLayers:workspaceSession.getSnapshot().view.resultLayers||[]});
  latestDraftView.current=getWorkspaceView;
  const restoreWorkspaceView=async (value,{scroll,imageTaskIntent:taskIntent,withinSessionNavigation=false}={})=>{
    if(!imageTaskHandoff.isCurrent(taskIntent))cancelImageTask();
    await draftManager.flush();
    const v=validateViewState(value);
    // Resolve all stable references before committing storage or touching any visible state.
    resolveResultLayers(v.resultLayers,{evidence:workspaceSession.getSnapshot().evidence,publicEvidence:knownWorkspaceEvidence});
    const required=[v.atlas,v.roi?.aAtlas,v.roi?.bAtlas,v.atlasExplorer?.atlas].filter(id=>id?.startsWith('custom-'));
    const available=new Set(listCustomVolumes().map(v=>v.id));
    if(required.some(id=>!available.has(id)))throw Error(language==='en'?'This view uses imported data that are not loaded. Open the full project file to restore it.':'此视图依赖尚未载入的自定义影像。请先打开包含这些影像的完整项目文件，再恢复视图。');
    const base=workspaceSession.getSnapshot();
    if(v.navigationHistory?.projectId!==undefined&&v.navigationHistory.projectId!==base.projectId)throw Error('navigation-history-project-mismatch');
    if (base.view !== value) await workspaceSession.restoreView(v);
    pendingNavigationScroll.current=scroll??v.navigationHistory?.entries[v.navigationHistory.index]?.scroll??null;restoredNavigationScroll.current=pendingNavigationScroll.current;
    if(v.navigationContext){setInfoTab(v.navigationContext.infoTab);setTreeTab(v.navigationContext.treeTab);setQuery(v.navigationContext.query);setOpenGroups(v.navigationContext.openGroups);}
    // Panel navigation can retain a surface pick. A fresh lookup here would sample the voxel instead.
    const keepQuery = withinSessionNavigation && v.atlas === atlas && v.coordinateSpace === coordinateSpace &&
      v.coordinate.every((value, i) => value === coordinate[i]);
    if (!keepQuery) invalidateActiveQuery('view restored');
    setSelectionActive(true);restoringView.current=true;pendingView.current=v;setRestoringCamera(Boolean(v.camera));setQuiz(null);setModal(null);setActiveResult(null);setRoiComparison(null);setLanguage(v.language);setAtlas(v.atlas);autoAtlas.current=v.atlas;
    const regions=restoreAtlasSelection([...(v.atlasSelection||[]),...(v.unresolvedAtlasSelection||[])],regionIndex);setSelectedRegions(regions.selected);setUnresolvedRegions(regions.unresolved);setRegionQuery(v.atlasSelectionQuery||null);setSelectedIds(v.selectedIds.filter(id=>viewerStructures.some(s=>s.id===id)));setVisibleCategories(v.visibleCategories.length?v.visibleCategories.filter(id=>ALL_CATEGORIES.includes(id)):['cortex','cerebellum','brainstem']);setHiddenIds(v.hiddenIds);setHemisphere(v.hemisphere);setOpacity(v.opacity);setExploded(v.exploded);setLabels(v.labels);setShowSchematic(v.showSchematic);setPreset(v.preset);setView(v.view);setMode(v.mode);layoutDirty.current=false;setLayout(v.layout);setNetwork(v.network);
    setCoordinate(previous => keepQuery && previous.every((value, i) => value === v.coordinate[i]) ? previous : v.coordinate);
    setCoordinateSpace(v.coordinateSpace);setCoordinateOrigin(current=>({...v.coordinateOrigin,cameraSensitive:current.cameraSensitive||v.coordinateOrigin.cameraSensitive,explorerSensitive:current.explorerSensitive||v.coordinateOrigin.explorerSensitive}));setSlices(v.slices);setShowSlices(v.showSlices);setResearchScope(v.researchScope);roiState.current=v.roi||null;literatureState.current=v.literature||null;setRoiInitialState(v.roi||null);setLiteratureInitialState(v.literature||null);atlasState.current=v.atlasExplorer||null;setAtlasExplorerState(v.atlasExplorer||null);setShowAtlasExplorer(v.atlasExplorerOpen);setComparisonViewer(null);setWorkspaceRevision(n=>n+1);restoreCamera.current=v.roi?.computed&&v.mode==='roi'?v.camera:null;
  };
  const navigationEntry=()=>{const view=getWorkspaceView();delete view.navigationHistory;return {view,scroll:captureNavigationScroll()};};
  const restoreReadyScroll=()=>{const scroll=restoredNavigationScroll.current;if(scroll)requestAnimationFrame(()=>restoreNavigationScroll(scroll));};
  const checkpointNavigation=()=>{const current=navigationEntry(),saved=workspaceSession.getSnapshot();return replaceNavigationEntry(saved.view.navigationHistory??{projectId:saved.projectId,entries:[],index:-1},current);};
  async function navigateWorkspace(patch,{scroll={},imageTaskIntent:taskIntent}={}){
    if(navigationLock.current)return false;navigationLock.current=true;setNavigating(true);
    if(!imageTaskHandoff.isCurrent(taskIntent))cancelImageTask();
    try{const current=navigationEntry(),history=checkpointNavigation(),target={view:validateViewState({...current.view,...patch}),scroll};delete target.view.navigationHistory;const next=pushNavigation(history,target);await restoreWorkspaceView({...target.view,navigationHistory:next.history},{scroll,imageTaskIntent:taskIntent,withinSessionNavigation:true});setFocused(false);return true;}
    catch(error){setToast({error});return false;}finally{navigationLock.current=false;setNavigating(false);}
  }
  const returnToComparison=literature=>navigateWorkspace({mode:'research',layout:{...layout,preset:'compare',panels:{...layout.panels,active:'evidence'}},literature:{...literature,paperId:null,showCompare:true}},{scroll:comparisonReturnScroll(workspaceSession.getSnapshot().view.navigationHistory,literature)});
  async function travelNavigation(direction){
    if(navigationLock.current)return;navigationLock.current=true;setNavigating(true);
    cancelImageTask();
    try{const history=checkpointNavigation(),next=typeof direction==='number'?{history:{...history,index:direction},target:history.entries[direction]}:(direction==='back'?goBack(history):goForward(history));if(next.target)await restoreWorkspaceView({...next.target.view,navigationHistory:next.history},{scroll:next.target.scroll});}
    catch(error){setToast({error});}finally{navigationLock.current=false;setNavigating(false);}
  }
  const restoreNamedWorkspaceView=saved=>{const view=validateViewState(saved.view,{savedProjectId:saved.projectId,projectId:workspaceSession.getSnapshot().projectId});if(view.roi)view.roi.snapshot??='none';return restoreWorkspaceView(view);};
  useEffect(() => {
    const saved = pendingView.current;
    if (!saved || !canRestoreView) return;
    let second;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        if (pendingView.current !== saved) return;
        // A 2D-only workspace can restore now and still export its original camera.
        if (!rendererUnavailable) scene.current?.setCameraState(saved.camera);
        pendingView.current = rendererUnavailable && saved.camera ? {camera:saved.camera} : null;
        if (pendingNavigationScroll.current) restoreNavigationScroll(pendingNavigationScroll.current);
        pendingNavigationScroll.current = null;
        restoringView.current = false;
        setRestoringCamera(false);
      });
    });
    return () => {
      cancelAnimationFrame(first);
      if (second) cancelAnimationFrame(second);
    };
  }, [atlas, workspaceRevision, canRestoreView, rendererUnavailable]);
  const sharedViewRestored=useRef(null),[viewHash,setViewHash]=useState(()=>window.location.hash);
  useEffect(()=>{const changed=()=>setViewHash(window.location.hash);window.addEventListener('hashchange',changed);return()=>window.removeEventListener('hashchange',changed);},[]);
  useEffect(()=>{if(sharedViewRestored.current===viewHash||!manifest||!canRestoreView)return;sharedViewRestored.current=viewHash;const encoded=new URLSearchParams(viewHash.slice(1)).get('view');if(encoded){const restore=async()=>{try{const v=decodeView(encoded),projection=projectPublicResultLayers(v.resultLayers,{publicReferenceIds:allReferences.map(r=>r.id),publicEvidence:knownWorkspaceEvidence,evidence:workspaceSession.getSnapshot().evidence});if(projection.omitted.length)throw Error(language==='en'?'A public result conflicts with local evidence. Open the full project file.':'公开结果与本地证据冲突，请打开完整项目文件。');await restoreWorkspaceView(v);restoredSharedView.current=true;}catch(e){setToast({error:e,prefix:(language==='en'?'Cannot restore view: ':'无法恢复视图：')});}};restore();}},[manifest,canRestoreView,viewHash]);
  const shareView=async({inline=false}={})=>{try{
    const {encoded,omitted}=encodeView(getWorkspaceView(),{publicReferenceIds:allReferences.map(r=>r.id),publicEvidence:knownWorkspaceEvidence,evidence:workspaceSession.getSnapshot().evidence}),url=new URL(window.location.href);url.search='';url.hash=new URLSearchParams({view:encoded}).toString();
    const message=describePublicLinkOmissions(omitted,language);
    try{await navigator.clipboard.writeText(url.href);}catch{download(url.href,'NeuroAtlas-view-link.txt');const fallback=language==='en'?'View link saved as a text file.':'视图链接已保存为文本文件。';const result=fallback+' '+message.replace(/^[^.。；]*[.。；]\s*/,'');if(!inline)setToast(result);return result;}
    if(!inline)setToast(message);return message;
  }catch(error){if(inline)throw error;setToast({error});}};
  // Scene inspection/display updates never replace the original numerical history.
  const captureWorkspace=()=>({...workspaceSession.getSnapshot(),...computationHistory.current,view:getWorkspaceView()});
  const retainComputedResult=async(result,guard)=>{
    const base=workspaceSession.getSnapshot();
    if(guard.projectId!==base.projectId||guard.epoch!==projectEpoch.current||!guard.isCurrent())throw Error('stale-workspace');
    const stage=await stageWorkspaceChange({...captureWorkspace(),...retainComputation(computationHistory.current,result)},{current:base,knownEvidence:knownWorkspaceEvidence});
    if(guard.epoch!==projectEpoch.current||!guard.isCurrent())throw Error('stale-workspace');
    workspaceSession.commit(stage);
  };
  const changeWorkspace=async(patch,{base=workspaceSession.getSnapshot(),projectId=base.projectId}={})=>{
    if(base!==workspaceSession.getSnapshot()||projectId!==base.projectId)throw Error('stale-workspace');
    const stage=await stageWorkspaceChange({...captureWorkspace(),...patch},{current:base,knownEvidence:knownWorkspaceEvidence});
    return workspaceSession.commit(stage);
  };
  latestLayoutSave.current={readView:getWorkspaceView,save:view=>changeWorkspace({view}),isCurrent:(owner,epoch)=>layoutDirty.current&&!restoringView.current&&owner===workspaceSession.getSnapshot().projectId&&epoch===projectEpoch.current,onSaved:()=>{layoutDirty.current=false;},onError:error=>{if(!draftManager.getSnapshot().error)setToast({error});}};
  useEffect(()=>{
    if(!layoutDirty.current||mode!=='research')return;
    return scheduleLayoutSave(latestLayoutSave,{projectId:workspaceSession.getSnapshot().projectId,epoch:projectEpoch.current});
  },[layout,mode]);
  const publishUndoHistory=history=>{undoHistory.current=history;setUndoEntries(history?.entries??[]);};
  const performResearchAction=async(action,{projectId=workspaceSession.getSnapshot().projectId,epoch=projectEpoch.current}={})=>{
    await draftManager.flush();let applied;
    const next=await workspaceSession.transact(base=>{
      if(epoch!==projectEpoch.current||projectId!==base.projectId)throw Error('stale-workspace');
      applied=applyUndoableAction({...base,view:getWorkspaceView()},action,{undoState:undoHistory.current,limit:20});return applied.state;
    });
    publishUndoHistory(applied.undoState);setActiveResult(null);if(action.type==='delete-evidence')await restoreWorkspaceView(next.view);return next;
  };
  const undoResearchAction=async()=>{
    await draftManager.flush();let undone;
    const next=await workspaceSession.transact(base=>{if(!undoHistory.current)throw Error('undo-unavailable');undone=undoLast(undoHistory.current,{...base,view:getWorkspaceView()});return undone.state;});
    publishUndoHistory(undone.undoState);await restoreWorkspaceView(next.view);setToast((language==='en'?'Undone: ':'已撤销：')+undone.label);
  };
  const saveWorkspaceEvidence=async(evidence,{projectId,epoch,draftId,label}={})=>{
    setToast('');
    if(epoch!==projectEpoch.current)throw Error('stale-workspace');
    // Draft removal and formal evidence publication share the same W2 commit.
    let applied;
    await draftManager.complete(draftId,base=>{
      if(epoch!==projectEpoch.current||projectId!==base.projectId)throw Error('stale-workspace');
      applied=applyUndoableAction({...base,view:getWorkspaceView()},{type:'change',patch:{evidence,drafts:base.drafts.filter(d=>d.id!==draftId)},label:label||(language==='en'?'Save evidence':'保存证据')},{undoState:undoHistory.current});return applied.state;
    });
    publishUndoHistory(applied.undoState);setActiveResult(null);return workspaceSession.getSnapshot().evidence;
  };
  const registerWorkspaceVolume=async(volume,{projectId,epoch,isCurrent}={})=>{
    const base=workspaceSession.getSnapshot(),id=`custom-${crypto.randomUUID()}`;
    if(projectId!==base.projectId||epoch!==projectEpoch.current||isCurrent?.()===false)throw Error('stale-workspace');
    const stage=await stageWorkspaceChange({...captureWorkspace(),volumes:[...base.volumes,{...volume,id}]},{current:base,knownEvidence:knownWorkspaceEvidence});
    if(epoch!==projectEpoch.current||isCurrent?.()===false)throw Error('stale-workspace');
    workspaceSession.commit(stage);return id;
  };
  const assetStages=useRef(new WeakMap());
  const stageAssetAction=async(mode,options)=>{
    const epoch=projectEpoch.current;
    const {base,captured}=mode==='export'?await captureDraftSafeWorkspace(workspaceSession,draftManager,captureWorkspace):{base:workspaceSession.getSnapshot(),captured:captureWorkspace()};
    if(epoch!==projectEpoch.current)throw Error('stale-workspace');
    const plan=mode==='archive-recovery'?planRecoveryArchive(captured):mode==='remove'?planAssetRemoval(captured,options):planProjectExport(captured,options);
    const preview=mode==='remove'?{mode,assetId:options,assetName:base.volumes.find(v=>v.id===options)?.name||options,dependentViewFields:plan.dependentViewFields,dependentResults:plan.dependentResults}:plan.preview;
    const stage=await stageWorkspaceChange(mode==='export'?plan.workspace:plan.next,{current:base,knownEvidence:knownWorkspaceEvidence,preview});
    if(base!==workspaceSession.getSnapshot())throw Error('stale-workspace');
    assetStages.current.set(stage,{base,mode});return stage;
  };
  const downloadRecoveryRecord=async stage=>{
    const action=assetStages.current.get(stage);
    if(!action||action.mode!=='archive-recovery'||action.base!==workspaceSession.getSnapshot())throw Error('stale-workspace');
    await downloadRecoveryArchive(stage,text=>download(text,`NeuroAtlas-startup-recovery-${new Date().toISOString().slice(0,10)}.json`,'application/json'));
  };
  const confirmAssetAction=async(stage,mode)=>{
    if(mode==='export')await draftManager.flush();
    const action=assetStages.current.get(stage);if(!action||action.mode!==mode||action.base!==workspaceSession.getSnapshot())throw Error('stale-workspace');
    if(mode==='export')download(stage.projectText,`NeuroAtlas-project-${new Date().toISOString().slice(0,10)}.neuroatlas`,'application/json');
    else if(mode==='archive-recovery'){acknowledgeRecoveryArchive(stage);workspaceSession.commit(stage);setToast(language==='en'?'Recovery copy removed from active project. Current research is retained.':'已从当前项目移除恢复副本，当前研究内容仍保留。');await draftManager.flush();}
    else {const next=workspaceSession.commit(stage);importEpoch.current++;projectEpoch.current++;await restoreWorkspaceView(next.view);setToast(language==='en'?'Asset removed.':'影像已移除。');}
    assetStages.current.delete(stage);
  };
  const stageWorkspaceImport=async(file,{mode})=>{
    if(file.size>180*1024*1024)throw Error(language==='en'?'Project exceeds 180 MiB':'项目文件超过 180 MiB');
    await draftManager.flush();
    const request=++importEpoch.current,base=workspaceSession.getSnapshot();
    const stage=await stageProjectImport(await file.text(),{current:base,currentView:getWorkspaceView(),mode,knownEvidence:knownWorkspaceEvidence});
    if(request!==importEpoch.current||base!==workspaceSession.getSnapshot())throw Error('stale-workspace');
    importRequests.current.set(stage,request);return stage;
  };
  const commitWorkspaceImport=async stage=>{
    if(importRequests.current.get(stage)!==importEpoch.current)throw Error('stale-workspace');
    await draftManager.flush();
    const next=workspaceSession.commit(stage);clearTimeout(draftTimer.current);draftManager.reset();publishUndoHistory(null);setEvidenceEditing(false);importEpoch.current++;projectEpoch.current++;await restoreWorkspaceView(next.view);setDraft('');setToast(language==='en'?'Project restored.':'项目已恢复。');
  };
  useEffect(() => {
    if (restoredEnvelope.current || !startup.restoreView || !manifest) return;
    restoredEnvelope.current = true;
    const saved = startup.initial.view;
    if (workspaceSession.getSnapshot().view !== saved || new URLSearchParams(window.location.hash.slice(1)).has('view')) {
      setStartupViewReady(true);
      return;
    }

    // Apply the admitted view when labels are available. The camera effect waits for the surface.
    const mode = urlParams.get('mode') ?? saved.mode;
    const language = urlParams.get('lang') ?? saved.language;
    const view = mode === saved.mode && language === saved.language ? saved : {...saved, mode, language};
    restoreWorkspaceView(view).catch(error => setToast({error})).finally(() => setStartupViewReady(true));
  }, [startup, manifest, workspaceSession]);
  const openAtlas=id=>{const v=id?{atlas:id,opacity:1}:atlasState.current||{atlas};return navigateWorkspace({atlasExplorer:v,atlasExplorerOpen:true});};
  const selectAtlas=id=>{if(['aal','aal3'].includes(id)&&manifest?.atlases?.[id+'-registered']?.available)id+='-registered';const m=manifest?.atlases?.[id];if(m?.available&&m.canOverlayOnTarget!==true)openAtlas(id);else setAtlas(id);};
  const assignAtlasSelection=(side,regions,options={})=>{
    try{for(const ref of regions){const meta=manifest?.atlases?.[ref.atlasId];if(!atlasUsable(meta)||atlasRegionKey(makeAtlasRegionRef(ref.atlasId,meta,ref.labelId))!==atlasRegionKey(ref))throw Error(language==='en'?'Source identity or comparison space is unavailable.':'来源身份或比较空间不可用。');}
      const previous=roiState.current??{aAtlas:'dk',aLabels:[],bAtlas:atlasUsable(manifest?.atlases?.[atlas])?atlas:'dk',bLabels:[],aThreshold:.5,bThreshold:.5,aTail:'positive',bTail:'positive'};
      const roi=assignSelectionToOperand(previous,{side,regions,...options});return navigateWorkspace({mode:'roi',atlasExplorerOpen:false,roi});
    }catch(error){const messages={'selection-source-mismatch':language==='en'?'One collection must use the same atlas, version and space.':'同一集合必须使用相同图谱、版本和空间。','selection-unresolved':language==='en'?'Reselect the current collection to verify its source before adding labels.':'当前集合来源未核实，请先重新选择后再加入标签。'};setToast(messages[error.message]??{error});}
  };
  const locateResult=(result,coordinateId=null)=>{const current=getResultViewModel(result.id,resultEvidence);if(!current)return;resultTrigger.current=document.activeElement;setActiveResultCoordinateId(coordinateId);setActiveResult(current);requestAnimationFrame(()=>document.querySelector('[data-dialog-id="result-coordinates"] button')?.focus());};
  const openResultById=(resultId,coordinateId=null)=>{const result=getResultViewModel(resultId,resultEvidence);if(result)locateResult(result,coordinateId);else setToast(language==='en'?'This result is no longer available.':'这条结果已不可用。');};
  const changeResultLayer=async action=>{try{const base=workspaceSession.getSnapshot(),view=editResultLayers(getWorkspaceView(),action,{evidence:base.evidence,publicEvidence:knownWorkspaceEvidence});await changeWorkspace({view},{base});}catch(error){setToast({error});}};
  const selectStudyMarker=marker=>{setPoint(marker.position,'brain',{kind:'result',resultId:marker.resultId,sourceReferenceId:marker.sourceReferenceId,coordinateId:marker.coordinateId,spaceId:marker.space});openResultById(marker.resultId,marker.coordinateId);};
  const openResultPaper=async(resultId,coordinateId=activeResultCoordinateId)=>{const result=getResultViewModel(resultId,resultEvidence);if(!result)return;if(await navigateWorkspace({mode:'research',layout:{...layout,preset:'evidence',panels:{...layout.panels,active:'evidence'}},researchScope:false,atlasExplorerOpen:false,literature:{...literatureState.current,paperId:result.referenceId,query:'',topic:'',modality:'',paperModality:'',resultModality:'',scope:false,onlyResults:false,showCompare:false}})){setActiveResultCoordinateId(coordinateId);setActiveResult(result);}};
  const overlayResult=async(result,spaceId)=>{try{const base=workspaceSession.getSnapshot(),layer={layerId:`layer-${crypto.randomUUID()}`,resultId:result.id,sourceReferenceId:result.referenceId,coordinateIds:result.coordinates.filter(p=>p.space===spaceId).map(p=>p.id),spaceId,visible:true,style:{color:'#b85163',opacity:1,size:2}},nextView={...getWorkspaceView(),resultLayers:[...(base.view.resultLayers??[]),layer]};const resolved=resolveResultLayers([layer],{evidence:base.evidence,publicEvidence:knownWorkspaceEvidence});await changeWorkspace({view:nextView},{base});if(resolved.markers.length){setExploded(false);setOpacity(.2);setPoint(resolved.markers[0].position,"brain",{kind:"result",resultId:result.id,sourceReferenceId:result.referenceId,coordinateId:resolved.markers[0].coordinateId,spaceId});}else setToast(language==='en'?'Layer saved; these coordinates cannot overlay the main brain.':'图层已保存；此空间或核查状态尚不能叠加到主脑。');setActiveResult(null);}catch(error){setToast({error});}};
  const exportReferences=()=>download(references.map((r,i)=>`[${i+1}] ${citationGB(r)}`).join('\n\n'),'NeuroAtlas-参考文献-GB-T-7714.txt');
  const importNotes=async e=>{const file=e.target.files?.[0],base=workspaceSession.getSnapshot();if(!file)return;try{if(file.size>2e6)throw Error('文件超过 2 MB');const raw=JSON.parse(await file.text());const arr=Array.isArray(raw)?raw:raw.notes;if(!Array.isArray(arr)||arr.length>2000||arr.some(n=>{try{if(n.regionRef)atlasRegionKey(n.regionRef);else if(!catalogStructures.some(s=>s.id===n.structureId))return true;return typeof n.text!=='string'||n.text.length>10000;}catch{return true;}}))throw Error('批注格式或结构编号无效');await changeWorkspace({notes:[...base.notes,...arr.map(n=>({id:crypto.randomUUID(),...(n.regionRef?{regionRef:serializeAtlasSelection([n.regionRef])[0],structureName:regionDetails(n.regionRef,regionIndex,regionRelations).labelName,queryContext:n.queryContext}:{structureId:n.structureId,structureName:localizeStructure(catalogStructures.find(s=>s.id===n.structureId),language).name}),text:n.text,createdAt:n.createdAt||new Date().toISOString(),position:n.position,coordinateSpace:n.regionRef?n.regionRef.spaceId:['brain','pam50','schematic'].includes(n.coordinateSpace)?n.coordinateSpace:'unknown',coordinateFrame:typeof n.coordinateFrame==='string'?n.coordinateFrame:'unspecified legacy note'}))]},{base});setToast(`已导入 ${arr.length} 条批注`);}catch(err){setToast({error:err,prefix:language==='en'?'Import failed: ':'无法导入：'});}e.target.value='';};
  const nextQuiz=(type=quizType)=>{if(!manifest||!sceneStatus?.loaded){setToast(rendererUnavailable ? (language==='en'?'This 3D quiz requires WebGL.':'三维测验需要 WebGL。') : (language==='en'?'Wait for the model to load before starting the quiz.':'请等待模型加载完成后开始测验'));return;}setAtlas('dk');let pool=structures.filter(s=>['cortex','subcortical','brainstem','cerebellum'].includes(s.category)&&s.hemisphere!=='R'&&!sceneStatus?.anatomyFailures?.includes(s.id)&&(showSchematic||['cortex','brainstem','cerebellum'].includes(s.category)||anatomy?.structures?.[s.id]?.geometry||manifest.meshes.some(m=>m.structureIds?.includes(s.id))));const target=pool[Math.floor(Math.random()*pool.length)];const options=[target,...pool.filter(s=>s.id!==target.id&&s.name!==target.name).sort(()=>Math.random()-.5).slice(0,3)].sort(()=>Math.random()-.5);setQuiz({target,options,answered:null,type});selectStructure(target.id);setSlices(v=>({...v,enabled:false}));setShowSlices(false);setVisibleCategories([...new Set(['cortex',target.category])]);setOpacity(target.category==='cortex'?1:.12);setPreset(target.category==='cortex'?'cortex':['brainstem','cerebellum'].includes(target.category)?'brainstem':'deep');setLabels(false);setModal(null);};
  const answerQuiz=id=>{if(quiz.answered)return;setQuiz({...quiz,answered:id});setQuizScore(v=>({correct:v.correct+(id===quiz.target.id?1:0),total:v.total+1}));};
  const exportImage=async()=>{try{const result=await scene.current?.exportPNG();if(result!==false)setToast('已导出带方向标记和比例尺的高清 PNG');}catch{setToast('截图暂时不可用，请等待模型加载完成');}};

  const genericDialogContent=modal?localizeUI(<div className="modal-backdrop" onClick={e=>{if(e.target===e.currentTarget)setModal(null);}}><section className={`modal ${modal==='refs'?'wide':''}`}><div className="modal-header"><div><span className="eyebrow">NEUROATLAS · BRAIN & EVIDENCE</span><h2>{{refs:'参考文献总目录',notes:'研究批注',help:'开始探索 NeuroAtlas',data:'图谱与数据来源',legend:'图谱图例'}[modal]}</h2></div><IconButton label="关闭弹窗" onClick={()=>setModal(null)}><X size={20}/></IconButton></div><div className="modal-content">
    {modal==='legend'&&<AtlasLegend language={language} atlas={liveAtlas}/>}
    {modal==='refs'&&<><div className="modal-toolbar"><div className="inline-search"><Search size={16}/><input aria-label="搜索参考文献" placeholder="作者、标题、年份或 PMID" value={refQuery} onChange={e=>setRefQuery(e.target.value)}/></div><button className="primary-button" onClick={exportReferences}><FileDown size={15}/>导出 GB/T 7714</button></div><p className="muted">共 {references.length} 条参考文献；点击标题访问 PubMed 或出版方。教材与历史著作可能没有 PMID。</p><div className="reference-grid">{visibleReferences.map(r=><Reference language={language} item={r} key={r.id}/>)}</div></>}
    {modal==='notes'&&<><div className="note-target"><span className="color-dot" style={{background:selected?.color}}/><strong>{selectedRegionDetails?.labelName||selected?.name||'请先选择一个结构'}</strong><span>{selected?.en}</span></div><label className="field-label" htmlFor="note-draft">记录研究要点</label><textarea id="note-draft" value={draft} onChange={e=>setDraft(e.target.value)} placeholder="添加研究结论、区域定义或阅读笔记…" rows={4} maxLength={10000}/><div className="note-actions"><span>批注仅保存在当前浏览器</span><button disabled={!draft.trim()||(!selected&&!selectedRegion)} className="primary-button" onClick={saveNote}><Plus size={14}/>保存批注</button></div><div className="modal-toolbar"><h3>全部批注 <span className="count-badge">{notes.length}</span></h3><div className="button-row"><button className="secondary-button" onClick={()=>fileInput.current?.click()}><Upload size={14}/>导入</button><button className="secondary-button" onClick={()=>download(JSON.stringify({schema:'neuroatlas-notes-v2',exportedAt:new Date().toISOString(),notes},null,2),'NeuroAtlas-notes.json','application/json')}><Download size={14}/>导出</button><input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={importNotes}/></div></div>{notes.length===0?<div className="empty-state"><PencilLine size={26}/><p>保存脑区、论文与结论之间的联系。</p></div>:notes.map(n=><article className="saved-note" key={n.id}><div><button disabled={n.regionRef?!regionIndex.has(atlasRegionKey(n.regionRef)):!structures.some(s=>s.id===n.structureId)} onClick={()=>{if(n.regionRef)selectRegions([n.regionRef],n.position,n.queryContext||{method:'saved-annotation',coordinate:n.position});else selectStructure(n.structureId);setModal(null);}}>{n.structureName}<ArrowUpRight size={12}/></button><IconButton label={`删除批注 ${n.structureName}`} onClick={()=>performResearchAction({type:'delete-note',id:n.id,label:(language==='en'?'Delete note: ':'删除批注：')+n.structureName}).catch(error=>setToast({error}))}><Trash2 size={14}/></IconButton></div><p data-user-content>{n.text}</p><small>{new Date(n.createdAt).toLocaleString(language==='en'?'en-US':'zh-CN')}</small></article>)}</>}
    {modal==='help'&&<><p className="intro-text">从脑回到神经通路，以三维解剖连接结构、功能与研究证据。</p><div className="help-grid"><div><Move3D/><h3>在空间中探索</h3><p>左键拖动旋转，滚轮缩放，右键拖动平移。使用右侧工具栏重置或框选结构，Shift + 点击可多选。</p></div><div><Scan/><h3>连接二维与三维</h3><p>拖动切片滑块或点击切片改变 RAS 坐标。开启“切片平面”观察三维切面，按住 Alt 拖动切面可改变位置。</p></div><div><Search/><h3>从问题找到结构</h3><p>搜索中英文名称、功能、疾病或 BA 编号。搜索结果会自动定位目标；功能网络可显示相关结构集合。</p></div><div><GraduationCap/><h3>保存与比较研究结果</h3><p>导入 ROI，记录论文结论，保存项目文件或分享视图链接。参考文献可导出为 GB/T 7714 格式。</p></div></div><div className="notice"><Info size={18}/><p>RAS 是坐标轴方向约定；切片采用放射学显示（轴位与冠状位的图像左侧为受试者右侧）。以各视图 R/L/A/P/S/I 标记为准。</p></div><button className="secondary-button" onClick={()=>setModal('data')}>查看图谱覆盖与数据说明 <ArrowUpRight size={14}/></button></>}
    {modal==='data'&&<DataProvenance language={language} manifest={manifest} atlasOptions={atlasOptions} alignment={alignment} anatomy={anatomy} baCoverage={baCoverage} referenceMap={refMap}/>}
    </div></section></div>,language):null;

  if (!startupViewReady && !mainResource?.error) return <p role="status">{language === 'en' ? 'Restoring workspace…' : '正在恢复工作区…'}</p>;
  return localizeUI(<div className={`app-shell ${mode==='research'?'research-mode':''} ${mode==='roi'?'roi-mode':''} ${quiz?'quiz-mode':''} ${focused?'focus-mode':''}`}>
    <header className="topbar">
      <a className="brand" href="#" onClick={e=>{e.preventDefault();applyPreset('cortex');}} aria-label="NeuroAtlas 首页"><div className="brand-icon"><Brain size={26} strokeWidth={1.5}/></div><div><strong>Neuro<span>Atlas</span></strong></div></a>
      <WorkspaceNavigation language={language} atlasOpen={showAtlasExplorer}
        current={mode==='anatomy' ? (quiz ? null : slices.enabled ? 'slices' : 'anatomy') : mode}
        onNavigate={destination=>{
          if(destination==='atlas') return openAtlas();
          if(destination==='research') return openResearch(false);
          if(destination==='roi') return navigateWorkspace({mode:'roi',roi:roiState.current,atlasExplorerOpen:false});
          return navigateWorkspace({mode:'anatomy',slices:{...slices,enabled:destination==='slices'},...(destination==='slices'?{showSlices:true}:{}),atlasExplorerOpen:false});
        }}/>
      <StructureSearch inputRef={searchRef} language={language} query={query} setQuery={setQuery}
        open={searchOpen} setOpen={setSearchOpen} results={searchResults} area={baResult}
        coverage={baResult && baCoverage.find(row=>row.number===baResult.number)} onSelect={selectStructure}
        onLocateArea={id=>{setAtlas('ba');selectStructure(id);}}/>
      <button className="language-switch" aria-label={language==='zh'?'Switch to English':'切换为中文'} onClick={()=>{setLanguage(v=>v==='zh'?'en':'zh');setQuiz(null);}}>{language==='zh'?'EN':'中文'}</button>
      <IconButton label="使用指南与数据说明" onClick={()=>setModal('help')}><CircleHelp size={19}/></IconButton>
      
    </header>

    {[[MAIN_MANIFEST_RESOURCE,mainResource],[ANATOMY_MANIFEST_RESOURCE,anatomyResource],[BA_COVERAGE_RESOURCE,baResource],[ANATOMY_VOLUME_RESOURCE,t1Resource],[atlasKey,atlasResource]].filter(([,state])=>state?.error).map(([key,state])=><div key={key} className="slice-error"><WorkspaceStatus status={resourceFeedback(state,language,key===ANATOMY_VOLUME_RESOURCE?'T1 MRI':undefined)} onRetry={()=>{pendingView.current??={camera:scene.current?.getCameraState()};retry(key);}}/></div>)}
    <div className="workspace-heading">
      <TaskEntryPoints language={language} onCoordinates={enterCoordinateTask} onSearch={()=>{setMode('anatomy');setQuiz(null);requestAnimationFrame(()=>searchRef.current?.focus());}} onImport={enterImageTask} onPapers={enterPapersTask} onExample={()=>{navigateCoordinate([-38.25,-20.5,54.1],'MNI152NLin6Asym');enterCoordinateTask();}}/>
      <div className="header-actions">
      <button className="text-button project-entry" aria-label={language==='en'?'Projects & views':'项目与视图'} aria-haspopup="dialog" onClick={()=>setShowWorkspaceFiles(true)}>
        <FolderOpen size={15}/><span className="action-full">{language==='en'?'Projects & views':'项目与视图'}</span>
        <span className="action-short" aria-hidden="true">{language==='en'?'Projects':'项目'}</span>
      </button>
      <button ref={displaySettingsTrigger} className="text-button display-entry" aria-label={language==='en'?'Display settings':'显示设置'} aria-haspopup="dialog" aria-expanded={showDisplaySettings} onClick={()=>setShowDisplaySettings(true)}><SlidersHorizontal size={15}/><span>{language==='en'?'Display settings':'显示设置'}</span></button>
      <button className="text-button share-shortcut" aria-label={language==='en'?'Share view':'分享视图'} title={language==='en'?'Share view':'分享视图'} onClick={shareView}><ExternalLink size={16}/></button>
      <details className="workspace-actions"
        onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))event.currentTarget.open=false;}}
        onKeyDown={event=>{
          if(event.key==='Escape'&&event.currentTarget.open){
            event.preventDefault();
            event.currentTarget.open=false;
            event.currentTarget.querySelector('summary').focus();
          }
        }}>
        <summary aria-label={language==='en'?'More actions':'更多操作'} title={language==='en'?'More actions':'更多操作'}><MoreHorizontal className="more-symbol" size={19}/><span>{language==='en'?'More actions':'更多操作'}</span><ChevronDown className="more-chevron" size={14}/></summary>
        <div onClick={event=>{if(event.target.closest('button'))event.currentTarget.closest('details').open=false;}}>
        <button className="text-button" onClick={()=>setModal('refs')}><BookOpen size={15}/>参考文献 <span className="count-badge">{references.length}</span></button>
        <button className="text-button" onClick={()=>setModal('notes')}><PencilLine size={15}/>我的批注{notes.length>0&&<span className="count-badge">{notes.length}</span>}</button>
        <button className="text-button" disabled={rendererUnavailable} onClick={exportImage} title={language==='en'?'Image of the current view; editable research data are saved in a project file.':'当前视图的图片；可编辑的研究数据通过项目文件保存。'}><Download size={15}/>{language==='en'?'Export image PNG':'导出图片 PNG'}</button>
      </div></details>
    </div>
    {!!workspaceSnapshot.view.navigationHistory?.entries.length&&<div className="research-navigation" aria-label={language==='en'?'Research navigation':'研究导航'}><button aria-label="Research back" disabled={navigating||!(workspaceSnapshot.view.navigationHistory?.index>0)} onClick={()=>travelNavigation('back')}>← {language==='en'?'Back':'返回'}</button><button aria-label="Research forward" disabled={navigating||!workspaceSnapshot.view.navigationHistory||workspaceSnapshot.view.navigationHistory.index>=workspaceSnapshot.view.navigationHistory.entries.length-1} onClick={()=>travelNavigation('forward')}>{language==='en'?'Forward':'前进'} →</button>{!!workspaceSnapshot.view.navigationHistory?.entries.length&&<details><summary>{language==='en'?'Recent visits':'最近访问'}</summary><ol>{workspaceSnapshot.view.navigationHistory.entries.map((entry,index)=><li key={index}><button disabled={navigating||index===workspaceSnapshot.view.navigationHistory.index} aria-current={index===workspaceSnapshot.view.navigationHistory.index?'location':undefined} onClick={()=>travelNavigation(index)}>{entry.view.atlasExplorerOpen?(language==='en'?'Atlas labels':'图谱分区'):entry.view.mode==='roi'?'ROI A / B':entry.view.mode==='research'?(entry.view.literature?.paperId?refMap[entry.view.literature.paperId]?.title||entry.view.literature.paperId:entry.view.literature?.showCompare?(language==='en'?'Paper comparison':'论文比较'):(language==='en'?'Evidence library':'文献工作台')):(language==='en'?'Anatomy':'解剖探索')}</button></li>)}</ol></details>}</div>}
    </div>
    <ResultLayerBar layers={resultLayerView.layers} results={layerResults} references={refMap} unavailable={resultLayerView.unavailable} language={language} onVisibilityChange={(layerId,visible)=>changeResultLayer({type:'visibility',layerId,visible})} onRemove={layerId=>changeResultLayer({type:'remove',layerId})} onClear={()=>changeResultLayer({type:'clear'})} onOpenResult={openResultById}/><WorkspaceLayout mode={mode} layout={layout} language={language} evidenceEditing={evidenceEditing} onChange={value=>{layoutDirty.current=true;setLayout(value);if(literatureState.current?.showCompare&&value.preset!=='compare')navigateWorkspace({layout:value,literature:{...literatureState.current,showCompare:false}});else if(value.preset==='compare'&&literatureState.current?.compared?.length>1)navigateWorkspace({layout:value,literature:{...literatureState.current,paperId:null,showCompare:true}});}}>
      <aside className="left-panel" inert={quiz&&!quiz.answered?true:undefined}>
        {mode==='roi'?<ROICompare summaryHost={roiSummaryHost} onOpenComparisonViewer={setComparisonViewer} imageTaskIntent={imageTaskIntent} onImportInputReady={imageInputReady} onRestoreReady={restoreReadyScroll} onRestoreAborted={()=>{restoreCamera.current=null;}} onViewNative={openAtlas} key={workspaceRevision} language={language} manifest={manifest} initialState={roiInitialState} savedSnapshot={computationHistory.current.roiSnapshot} recomputedSnapshot={computationHistory.current.recomputedSnapshot} provenanceStatus={workspaceSnapshot.provenanceStatus} onComputedResult={retainComputedResult} workspaceProjectId={workspaceSnapshot.projectId} workspaceEpoch={projectEpoch.current} onImportVolume={registerWorkspaceVolume} onManageAssets={()=>setShowWorkspaceFiles(true)} onStateChange={value=>{roiState.current=value;}} onComparisonChange={handleRoiComparison} onClose={()=>navigateWorkspace({mode:'anatomy',atlasExplorerOpen:false})}/>:<>
        <div className="panel-heading"><span>解剖结构</span><IconButton label="数据与图谱说明" onClick={()=>setModal('data')}><SlidersHorizontal size={16}/></IconButton></div>
        <div className="atlas-control"><label htmlFor="atlas">当前图谱</label><div className="select-wrap"><Layers3 size={16}/><select id="atlas" aria-label="选择脑图谱" value={atlas} onChange={e=>selectAtlas(e.target.value)}>{(manifest?Object.entries(manifest.atlases).filter(([id])=>!['aal','aal3'].includes(id)).map(([id,m])=>({id,label:id==='aal-registered'?'AAL · 116':id==='aal3-registered'?'AAL3 · 166':atlasOptions.find(a=>a.id===id)?.label||m.name||id,metadata:m})):atlasOptions).map(a=><option key={a.id} value={a.id} disabled={Boolean(manifest)&&!a.metadata?.available}>{a.label||a.name}{manifest&&!a.metadata?.available?(language==='en'?' · unavailable':' · 暂不可用'):a.metadata?.canOverlayOnTarget===false?(language==='en'?' · native viewer':' · 原生空间查看'):''}</option>)}</select><ChevronDown size={14}/></div><details className="atlas-alignment"><summary className="atlas-status"><span className={liveAtlas?.available?'status-dot ready':'status-dot'}/>{liveAtlas?.available?alignmentLabel(liveAtlas.alignmentStatus,language):'结构术语索引'}<ChevronDown size={13}/></summary><p className="atlas-availability-note">{language==='en'?'DK, AAL and AAL3 share one standard brain. AAL mappings are project estimates; source T1 slices remain available.':'DK、AAL、AAL3 共用标准脑形。AAL 映射为项目配准估计；保留原始 T1 三视图。'}</p><button className="atlas-data-link" onClick={()=>setModal('data')}>{language==='en'?'Data and atlas sources':'数据与图谱来源'}</button></details>{['aal-registered','aal3-registered'].includes(atlas)&&<button className="atlas-native-entry" onClick={()=>{const v={atlas:atlas.replace('-registered',''),display:'slices',opacity:1};atlasState.current=v;setAtlasExplorerState(v);setShowAtlasExplorer(true);}}>{language==='en'?'Original T1 slices':'原始 T1 三视图'} <ArrowUpRight size={12}/></button>}</div>
        <button className="atlas-explorer-entry" onClick={()=>openAtlas()}><Layers3 size={14}/>{language==='en'?'Browse atlas labels':'浏览图谱分区'}<ArrowUpRight size={13}/></button><div className="segmented tree-tabs"><button aria-pressed={treeTab==='anatomy'} className={treeTab==='anatomy'?'selected':''} onClick={()=>setTreeTab('anatomy')}>结构目录</button><button aria-pressed={treeTab==='networks'} className={treeTab==='networks'?'selected':''} onClick={()=>setTreeTab('networks')}>功能网络</button></div>
        <div className="hemisphere-controls"><span>半球</span><div className="segmented small"><button aria-pressed={hemisphere==='both'} className={hemisphere==='both'?'selected':''} onClick={()=>setHemisphere('both')}>双侧</button><button aria-pressed={hemisphere==='L'} className={hemisphere==='L'?'selected':''} onClick={()=>setHemisphere('L')}>左 L</button><button aria-pressed={hemisphere==='R'} className={hemisphere==='R'?'selected':''} onClick={()=>setHemisphere('R')}>右 R</button></div></div>
        <div className="structure-tree" ref={treeRef}>
        {treeTab==='anatomy'?viewerCategories.map(c=>{const entries=structures.filter(s=>s.category===c.id&&(hemisphere==='both'||s.hemisphere==='M'||s.hemisphere===hemisphere));return <section className="structure-group" key={c.id}><div className="group-row"><button className="group-expand" onClick={()=>toggleGroup(c.id)} aria-expanded={openGroups.includes(c.id)}>{openGroups.includes(c.id)?<ChevronDown size={13}/>:<ChevronRight size={13}/>}<span className="color-dot" style={{background:c.color}}/><strong>{getLabel(c)}</strong><span className="group-count">{entries.length}</span></button><IconButton label={`${visibleCategories.includes(c.id)?'隐藏':'显示'}${getLabel(c)}`} active={visibleCategories.includes(c.id)} onClick={()=>toggleCategory(c.id)}>{visibleCategories.includes(c.id)?<Eye size={14}/>:<EyeOff size={14}/>}</IconButton></div>{openGroups.includes(c.id)&&<div className="group-items">{entries.map(s=><div key={s.id} className={`structure-row ${selectedIds.includes(s.id)?'selected':''} ${hiddenIds.includes(s.id)?'is-hidden':''}`}><button aria-pressed={selectedIds.includes(s.id)} onClick={()=>selectStructure(s.id)}><span className="region-dot" style={{background:s.color}}/><span>{quiz&&!quiz.answered&&selectedIds.includes(s.id)?'测验目标':s.name}</span>{notes.some(n=>n.structureId===s.id)&&<Bookmark size={10}/>}</button><button aria-pressed={!hiddenIds.includes(s.id)} aria-label={`${hiddenIds.includes(s.id)?'显示':'隐藏'}${s.name}`} title="切换此结构显隐" onClick={()=>setHiddenIds(v=>v.includes(s.id)?v.filter(id=>id!==s.id):[...v,s.id])}>{hiddenIds.includes(s.id)?<EyeOff size={12}/>:<Eye size={12}/>}</button></div>)}</div>}</section>;}):<div className="networks-list"><p>选择网络，探索相关解剖结构。</p><button aria-pressed={!network} className={!network?'active':''} onClick={()=>setNetwork(null)}><span className="network-symbol">○</span>全部网络</button>{networks.map((n,i)=><button key={n.id} aria-pressed={network===n.id} className={network===n.id?'active':''} onClick={()=>{setNetwork(n.id);setVisibleCategories(ALL_CATEGORIES.filter(x=>x!=='vessel'));setOpacity(.18);}}><span className="network-symbol" style={{color:['#ae7d8c','#8e92b8','#bd9a64','#799f85'][i%4]}}>◈</span>{getLabel(n)}<span>{structures.filter(s=>s.networks.includes(n.id)).length}</span></button>)}<p className="network-footnote">功能网络与解剖分区并非一一对应；这里展示相关结构集合。</p></div>}
        </div>
        <details className="display-controls"><summary>{language==='en'?'Display settings':'显示设置'}</summary><DisplaySettingsControls settings={displaySettings} onChange={changeDisplaySettings} onRestoreHidden={()=>setHiddenIds([])} language={language}/></details>
        <div className="local-status"><span/>本地研究工作区<span className="version">v{APP_VERSION}</span></div></>}
      </aside>

      <section className={`center-panel ${['whole','brainstem'].includes(preset)?'overview-panel':''}`} aria-label="三维解剖工作区">
        {mode==='roi'&&<div className="roi-summary-dock" ref={setRoiSummaryHost}/>}
        <div className="viewer-top"><div><span className="eyebrow">EXPLORE THE HUMAN BRAIN</span><h1>{PRESETS.find(p=>p.id===preset)?.name||(language==='en'?'Atlas slices':'图谱切片')}</h1></div><div className="viewer-top-actions"><button aria-pressed={slices.enabled} aria-label={language==='en'?'Slice planes':'切片平面'} title={language==='en'?'Slice planes':'切片平面'} className={`slice-switch ${slices.enabled?'active':''}`} onClick={toggleSlices}><Scan size={15}/><span>切片平面</span></button><IconButton label={focused?'退出专注视图':'专注视图'} onClick={()=>setFocused(!focused)}>{focused?<Minimize2 size={17}/>:<Maximize2 size={17}/>}</IconButton></div></div>
        <details className="model-provenance" data-atlas-context={atlas}>
          <summary><Layers3 size={15}/><strong>{atlasInfo?.label||liveAtlas?.name||atlas}</strong><span>{liveAtlas?.available?(liveAtlas.surfaceProjection?(language==='en'?'Cortical ribbon labels':'皮层厚度采样'):(language==='en'?'Volume atlas':'体素图谱')):(language==='en'?'Cortical surface · structure index':'皮层曲面 · 结构定位')}</span>{liveAtlas&&liveAtlas.canOverlayOnTarget!==true&&<span className="model-provenance-warning">{language==='en'?'Unverified alignment · overlay disabled':'图谱与模型关系未验证 · 暂停叠加'}</span>}</summary>
          <div><dl>
            <dt>{language==='en'?'Model reference':'模型参考空间'}</dt><dd>MNI152NLin6Asym · RAS · mm</dd>
            <dt>{language==='en'?'Atlas reference':'图谱参考空间'}</dt><dd>{liveAtlas?.spaceId||(language==='en'?'Unspecified reference space':'未指定参考空间')}</dd>
            <dt>{language==='en'?'Spatial relationship':'空间关系'}</dt><dd>{alignmentLabel(liveAtlas?.alignmentStatus,language)}</dd>
            {liveAtlas?.atlasVersion&&<><dt>{language==='en'?'Atlas version':'图谱版本'}</dt><dd>{liveAtlas.atlasVersion}</dd></>}
          </dl>{liveAtlas?.surfaceProjection&&<p>{language==='en'?'Surface colours sample labels within cortical thickness. T1 slices query volume voxels independently.':'表面颜色取皮层厚度内的标签采样；T1 切片独立查询体素标签。'}</p>}</div>
        </details>
        {['ho','jhu','ba','ba-histology'].includes(atlas)&&<div className="atlas-view-note" role="status">{language==='en'?({ho:'Harvard–Oxford here covers subcortical labels. Deep structures and slice overlays are shown.',jhu:'JHU contains white-matter volume labels: view the coloured slices or use ROI comparison for a 3D label. Tract streamlines are a separate HCP1065 dataset.',ba:'These are historical BA approximations. Surface colours are volume samples, not complete cortical boundaries. Use slices for coverage.', 'ba-histology':'The histological subset covers 9 BA numbers, 22 labels including side and subdivisions. Uncovered cortex stays grey.'}[atlas]):({ho:'当前 Harvard–Oxford 为皮层下标签，已显示深部结构和切片叠加。',jhu:'JHU 是白质体素标签：请查看彩色切片，或在 ROI 对比中查看单一区域的三维边界。纤维流线另来自 HCP1065。',ba:'这里是历史 BA 近似标签。表面颜色为体素采样，不是完整皮层边界；覆盖范围请结合切片。','ba-histology':'组织学子集仅覆盖 9 个 BA 编号，含侧别及亚区共 22 个标签；未覆盖皮层保持灰色。'}[atlas])}</div>}
        {!quiz && <SceneSelection language={language} items={[
          ...selectedRegions.map(ref=>({key:atlasRegionKey(ref),name:regionDetails(ref,regionIndex,regionRelations).labelName+' · '+ref.atlasId+' #'+ref.labelId})),
          ...selectedIds.flatMap(id=>{const item=structures.find(row=>row.id===id);return item?[{key:id,name:language==='en'?item.en||item.name:item.name}]:[];}),
        ]} onOpen={mode==='anatomy'?()=>{
          detailPanel.current?.focus({preventScroll:true});
          detailPanel.current?.scrollIntoView({block:'nearest'});
        }:undefined}/>}
        <div className="scene-wrap" aria-busy={restoringCamera}>
          <BrainScene key={`${mainResource?.generation??0}:${anatomyResource?.generation??0}:${t1Resource?.generation??0}`} ref={scene} onViewChange={setView} volumeRevision={customVolumes} studyMarkers={studyMarkers} onStudyMarkerSelect={selectStudyMarker} language={language} roiComparison={mode==='roi'?roiComparison:null} showSchematic={showSchematic} structures={structures} selectedIds={selectedIds} selectedRegions={selectionActive&&queryVolume?selectedRegions.filter(ref=>ref.atlasId===atlas&&ref.atlasVersion===liveAtlas?.atlasVersion):[]} resourceEpoch={resourceEpoch} atlasIdentity={liveAtlas?atlasIdentityFor(liveAtlas):null} regionRelations={regionRelations} onRegionSelect={(refs,pos,context)=>{if(!quiz||quiz.answered)selectRegions(refs,pos,context);}} onSelect={(ids,pos,meta)=>{if(quiz&&!quiz.answered)return;setSelectedRegions([]);setUnresolvedRegions([]);setRegionQuery(null);setSelectedIds(ids);if(pos)setPoint(pos,meta?.coordinateSpace||structureSpace(structures.find(s=>s.id===(meta?.sourceStructureId||ids.at(-1)))),{kind:atlas.startsWith("custom-")||mode==="roi"?"private":"manual"});}} visibleCategories={visibleCategories} hiddenIds={hiddenIds} hemisphere={hemisphere} opacity={opacity} exploded={exploded} labels={labels&&!quiz} atlas={atlas} network={network} preset={preset} view={view} slices={coordinateSpace==='brain'?slices:{...slices,enabled:false}} onSliceChange={updateSlice} boxSelect={boxSelect} onReady={next=>setSceneStatus(previous=>({...previous,...next}))} onCoordinate={(p,meta)=>{if(!quiz||quiz.answered)setPoint(p,meta?.coordinateSpace||"brain",{kind:atlas.startsWith("custom-")||mode==="roi"?"private":"manual"});}}/>
          {!rendererUnavailable && <div className="view-selector" role="group" aria-label="标准视角">{VIEWS.map(([id,name])=><button key={id} aria-pressed={view===id} className={view===id?'selected':''} onClick={()=>{setView(id);scene.current?.setView(id);}}>{name}</button>)}</div>}
          {selectedIds.length>1&&<div className="selection-actions">已选择 {selectedIds.length} 个结构<button onClick={()=>{setHiddenIds(v=>[...new Set([...v,...selectedIds])]);setSelectedIds([]);}}><EyeOff size={13}/>隐藏选中</button><button onClick={()=>setSelectedIds([])}>取消</button></div>}
          <button className="atlas-legend-button" aria-label={language==='en'?'Atlas legend':'图谱图例'} title={language==='en'?'Atlas legend':'图谱图例'} onClick={()=>setModal('legend')}><Layers3 size={14}/><span>图谱图例</span></button>
          {!rendererUnavailable && <div className="scene-bottom"><span className="mouse-hint"><MousePointer2 size={12}/>{boxSelect?'拖动框选 · Shift 添加选择':'拖动旋转 · 滚轮缩放 · 右键平移'}</span><span className="touch-hint">{boxSelect?(language==='en'?'Drag to select':'拖动框选'):(language==='en'?'Drag to rotate · Pinch to zoom':'拖动旋转 · 双指缩放')}</span></div>}
        </div>
        <div className="model-category-key">{viewerCategories.filter(c=>visibleCategories.includes(c.id)).map(c=><span key={c.id}><i style={{background:c.color}}/>{getLabel(c)}</span>)}</div>
        <div className="model-control-bar">
          {!rendererUnavailable && <div className="viewer-tools" role="group" aria-label={language==='en'?'Model tools':'模型操作'}><IconButton label="旋转与平移" active={!boxSelect} onClick={()=>setBoxSelect(false)}><MousePointer2 size={18}/></IconButton><IconButton label="框选多个结构" active={boxSelect} onClick={()=>setBoxSelect(!boxSelect)}><SquareDashedMousePointer size={19}/></IconButton><span/><IconButton label="放大" onClick={()=>scene.current?.zoom(1)}><Plus size={19}/></IconButton><IconButton label="缩小" onClick={()=>scene.current?.zoom(-1)}><Minus size={19}/></IconButton><span/><IconButton label="重置视角" onClick={()=>{scene.current?.reset();setView("oblique");setCoordinateOrigin(origin=>({...origin,cameraSensitive:false}));}}><RotateCcw size={17}/></IconButton><IconButton label="定位选中结构" onClick={()=>scene.current?.focus(selected?.id)}><Focus size={18}/></IconButton></div>}
          <button className="model-data-notes" onClick={()=>setModal('data')}><Info size={15}/>模型与数据说明</button>
        </div>
        <details className="coordinate-navigation-disclosure"><summary>{language==='en'?'Enter coordinates':'输入坐标'}<span className="coordinate-summary-current" title={coordinate.join(', ')}> · {coordinateReference|| (language==='en'?'Unspecified reference space':'未指定参考空间')} · RAS {formatCoordinateValues(coordinate)} mm{coordinateSpace==='brain'&&coordinateOutsideBounds(coordinate,SLICE_BOUNDS)&&(language==='en'?' · Outside displayed template bounds':' · 超出模板显示范围')}</span></summary><CoordinateNavigator inputRef={coordinateInput} point={coordinate} spaceId={coordinateReference} onNavigate={navigateCoordinate} language={language} bounds={coordinateSpace==='brain'?SLICE_BOUNDS:null} independent={coordinateSpace!=='brain'}/></details>
        <div className="voxel-info" role="group" aria-label={language==='en'?'Coordinate query result':'坐标查询结果'} data-query-status={queryStatus} data-query-atlas={currentQuery?.context?.atlasId||atlas} data-query-version={currentQuery?.context?.atlasVersion||liveAtlas?.atlasVersion||''} data-query-source={activeQueryResult?.sourceAsset?.id||''} data-query-label={activeQueryResult?.region?.labelId??''} data-query-method={currentQuery?.context?.method||''} data-query-coordinate={JSON.stringify(coordinate)}>
          <div><LocateFixed size={13}/><span>{activeQueryResult?.mapping==='cortical-ribbon'?(language==='en'?'Surface query · cortical ribbon label':'表面查询 · 皮层投影标签'):(language==='en'?'Coordinate query · voxel label':'坐标查询 · 体素标签')}</span></div>
          <strong>{coordinateSpace!=='brain'?(language==='en'?'Independent reference space · brain lookup disabled':'独立参考空间 · 不查询脑图谱'):queryBlocked?'空间关系未验证 · 暂停主模板坐标查询':queryStatus==='error'?(language==='en'?'Atlas loading failed':'图谱加载失败'):queryStatus==='loading'?(language==='en'?'Loading atlas…':'正在加载图谱…'):queryStatus==='idle'?(language==='en'?'Coordinate not queried':'尚未查询当前坐标'):voxelLabel?.name||'当前图谱在此坐标无标签'}</strong>
          {voxelLabel?.probability!=null&&<small>群体概率 {voxelLabel.probability}% · 最大概率图阈值 25%</small>}
          {activeQueryResult&&<small>{atlas} · {activeQueryResult.region?.labelId??'—'} · {activeQueryResult.spaceId}</small>}
          {activeQueryResult?.mapping==='cortical-ribbon'&&<small>{language==='en'?'Most frequent label within cortical thickness. T1 slices query volume voxels independently.':'显示皮层厚度内的多数标签。T1 切片独立查询体素标签。'}</small>}
          {activeQueryResult?.mapping==='nearest-anchor'&&<small>{language==='en'?'Nearest anatomical anchor.':'邻近解剖定位点。'}</small>}
          {coordinateSpace==='pam50'&&<small>脊髓使用 PAM50 独立参考，脑切片不用于该空间定位。</small>}
          {!!queryAtlasEvidence.length&&<details className="query-sources"><summary>{language==='en'?'Atlas sources':'图谱依据'}</summary>{queryAtlasEvidence.map(({refId})=>refMap[refId]&&<Reference key={refId} item={refMap[refId]} language={language} compact/>)}</details>}
        </div>
        <div className="coordinates-bar"><button onClick={()=>setShowSlices(!showSlices)}><Scan size={13}/>{showSlices?'收起':'显示'}正交切片<ChevronDown size={12} className={showSlices?'flipped':''}/></button></div>
        {showSlices&&<SliceViews resourceEpoch={resourceEpoch} atlasIdentity={liveAtlas?atlasIdentityFor(liveAtlas):null} volumeRevision={customVolumes} language={language} spaceId={coordinateReference} independentSpace={coordinateSpace!=='brain'} onReturnToBrain={()=>setPoint([slices.x,slices.y,slices.z],"brain",{kind:"unknown"})} slices={slices} onChange={updateSlice} atlas={atlas} onCoordinate={p=>setPoint(p,"brain",coordinateOrigin)}/>}
        <div className="presets-header"><span>常用视图</span><small>从一个视角，开始探索</small></div>
        <div className="presets" inert={quiz&&!quiz.answered?true:undefined}>{PRESETS.map(p=><button key={p.id} aria-pressed={preset===p.id} className={preset===p.id?'selected':''} onClick={()=>applyPreset(p.id)}><p.icon size={23} strokeWidth={1.3}/><span>{p.name}</span>{preset===p.id&&<i/>}</button>)}</div>
      </section>

      <aside className="right-panel" ref={detailPanel} tabIndex={-1} aria-label={mode==='research'?(language==='en'?'Research details':'研究详情'):(language==='en'?'Selected structure details':'选中结构详情')}>


        {mode==='anatomy'&&!quiz&&<h2 className="detail-panel-heading">{language==='en'?'Selected structure':'选中结构'}</h2>}
        {mode==='research'?<LiteratureWorkspace key={`${workspaceRevision}-${researchScope?'region':'all'}`} initialState={literatureInitialState} onStateChange={value=>{literatureState.current=value;}} evidence={localEvidence} workspaceProjectId={workspaceSnapshot.projectId} workspaceEpoch={projectEpoch.current} onSaveEvidence={saveWorkspaceEvidence} draftState={draftState} onDraftChange={updateResearchDraft} onDiscardDraft={id=>draftManager.discard(id)} onDeleteEvidence={performResearchAction} onUndo={undoResearchAction} undoEntries={undoEntries} onEvidenceChange={value=>{setLocalEvidence(value);setActiveResult(null);}} onLocateResult={locateResult} language={language} structures={structures} references={references} selectedRegionId={selected?.id} regionScope={researchScope} onLocateRegions={locatePaperRegions} onClose={()=>navigateWorkspace({mode:'anatomy'})} onReturnComparison={returnToComparison} onEditorChange={editing=>{setEvidenceEditing(editing);if(editing){layoutDirty.current=true;setLayout(current=>({...current,preset:'evidence',panels:{...current.panels,...(current.preset!=='evidence'?{modelWidth:440}:{}),active:'evidence'}}));}}} onNavigate={async(value,locate)=>{if(await navigateWorkspace({mode:'research',layout:{...layout,preset:value.showCompare?'compare':'evidence',panels:{...layout.panels,...(!value.showCompare&&layout.preset!=='evidence'?{modelWidth:440}:{}),active:'evidence'}},literature:value}))if(locate)locatePaperRegions(locate.regionIds,locate.paper);}}/>:quiz?<div className="quiz-panel"><div className="eyebrow">LEARN BY EXPLORING</div><div className="quiz-heading"><GraduationCap size={26}/><h2>解剖小测验</h2></div><p>观察三维视图中高亮的结构。</p><div className="segmented"><button aria-pressed={quizType==='name'} className={quizType==='name'?'selected':''} onClick={()=>{setQuizType('name');nextQuiz('name');}}>辨认名称</button><button aria-pressed={quizType==='function'} className={quizType==='function'?'selected':''} onClick={()=>{setQuizType('function');nextQuiz('function');}}>识别功能</button></div><div className="quiz-question">{quiz.type==='name'?'这个结构叫什么？':'这个结构主要参与什么功能？'}</div><div className="quiz-options">{quiz.options.map((s,i)=><button key={s.id} disabled={!!quiz.answered} className={quiz.answered?(s.id===quiz.target.id?'correct':s.id===quiz.answered?'wrong':''):''} onClick={()=>answerQuiz(s.id)}><b>{'ABCD'[i]}</b>{quiz.type==='name'?s.name:s.function}</button>)}</div>{quiz.answered&&<div className="quiz-feedback"><strong>{quiz.answered===quiz.target.id?'回答正确':'再认识一下这个结构'}</strong><p>{quiz.target.name} · {quiz.target.function}</p><button className="primary-button" onClick={()=>nextQuiz()}>下一题 <ArrowUpRight size={15}/></button></div>}<div className="quiz-score">答对 <b>{quizScore.correct}</b> / {quizScore.total} 题</div><button className="text-button" onClick={()=>setQuiz(null)}>结束测验，返回知识卡片</button></div>:unresolvedRegions.length?<div className="atlas-region-details" role="alert">{language==='en'?'Saved atlas labels are unavailable or have changed version.':'保存的图谱标签不可用或版本已改变。'}{unresolvedRegions.map(ref=><p key={atlasRegionKey(ref)}>{ref.atlasId} · {ref.labelId} · {ref.atlasVersion}</p>)}</div>:selectedRegionDetails?<AtlasRegionDetails details={selectedRegionDetails} queryContext={regionQuery} language={language} notes={notes} onAnnotate={()=>setModal('notes')} onAssignROI={side=>assignAtlasSelection(side,[selectedRegion])} canCompare={atlasUsable(manifest?.atlases?.[selectedRegion.atlasId])} onConcept={id=>selectStructure(id,false)}/>:selected?<><div className="detail-topline"><span><span className="color-dot" style={{background:selected?.color}}/>{getLabel(categories.find(c=>c.id===selected?.category)||{})||'解剖结构'}</span><IconButton label="为当前结构添加批注" onClick={()=>setModal('notes')}><Bookmark size={17}/></IconButton></div><div className="structure-title"><h2>{selected?.name}</h2>{selected?.en && selected.en!==selected.name && <p lang="en">{selected.en}</p>}<div className="structure-tags"><span>{selected?.hemisphere==='L'?'左侧':selected?.hemisphere==='R'?'右侧':'中线 / 双侧'}</span>{selected?.atlasLabels?.ba&&<span>{selected?.atlasLabels.ba}</span>}<span>{selected?.category==='cortex'?'皮层':selected?.category==='tract'?'白质':'解剖结构'}</span></div></div><div className="detail-tabs"><button aria-pressed={infoTab==='anatomy'} className={infoTab==='anatomy'?'active':''} onClick={()=>setInfoTab('anatomy')}>结构与功能</button><button aria-pressed={infoTab==='references'} className={infoTab==='references'?'active':''} onClick={()=>setInfoTab('references')}>文献溯源 <span>{selectedReferences.length}</span></button></div><button className="research-action" onClick={()=>openResearch(true)}><BookOpen size={13}/>按脑区查文献 <ArrowUpRight size={12}/></button><div className="detail-scroll"><GeometryProvenance atlas={atlas} remoteLoaded={sceneStatus?.remoteAnatomyLoadedIds?.includes(selected?.id)} language={language} selected={selected} anatomy={anatomy} manifest={manifest} showSchematic={showSchematic}/>{infoTab==='anatomy'?<><div className="atlas-label-card"><div><Layers3 size={13}/>{atlasInfo?.label||atlas}<span>术语对照</span></div><strong>{selected?.atlasLabels?.[atlas==='ba-histology'||atlas==='ba-legacy'?'ba':atlas.replace('-registered','')]||'此结构不在该图谱标签体系中'}</strong></div><section className="knowledge-section"><h3><span className="section-marker green"/>解剖位置</h3><p>{selected?.anatomy}</p><ClaimEvidence language={language} evidence={selectedEvidence} field="anatomy" referenceMap={refMap}/></section><section className="knowledge-section"><h3><span className="section-marker peach"/>核心生理功能</h3><p>{selected?.function}</p><ClaimEvidence language={language} evidence={selectedEvidence} field="function" referenceMap={refMap}/></section><section className="knowledge-section"><h3><span className="section-marker lavender"/>认知与行为</h3><p>{selected?.cognition}</p><ClaimEvidence language={language} evidence={selectedEvidence} field="cognition" referenceMap={refMap}/>{selected?.networks.length>0&&<div className="network-tags">{selected?.networks.map(id=><button key={id} onClick={()=>{setTreeTab('networks');setNetwork(id);setVisibleCategories(ALL_CATEGORIES.filter(x=>x!=='vessel'));setOpacity(.18);}}>{getLabel(networks.find(n=>n.id===id)||{label:id})}<ArrowUpRight size={10}/></button>)}</div>}</section>{clinical&&<section className="knowledge-section clinical-section"><h3><span className="section-marker rose"/>临床关联</h3><p>{selected?.clinical}</p><ClaimEvidence language={language} evidence={selectedEvidence} field="clinical" referenceMap={refMap}/><small>表现受损伤侧别、范围及连接影响。</small></section>}<section className="references-preview"><div className="section-heading"><h3><BookOpen size={14}/>文献溯源</h3><button onClick={()=>setInfoTab('references')}>查看全部 <ArrowUpRight size={12}/></button></div>{selectedReferences.slice(0,2).map(r=><Reference language={language} item={r} key={r.id} compact/>)}{!selectedReferences.length&&<p className="muted">本条目的专门文献尚待整理。</p>}</section>{notes.filter(n=>n.structureId===selected?.id).length>0&&<section className="knowledge-section"><h3><Bookmark size={13}/>我的批注</h3>{notes.filter(n=>n.structureId===selected?.id).map(n=><p data-user-content className="inline-note" key={n.id}>{n.text}</p>)}</section>}</>:<div className="full-references"><EvidenceOverview language={language} evidence={selectedEvidence}/>{selectedReferences.map(r=><Reference language={language} item={r} key={r.id}/>)}<button className="secondary-button full-width" onClick={()=>setModal('refs')}><BookOpen size={14}/>打开参考文献总目录</button></div>}</div><div className="detail-footer"><Compass size={14}/><span>探索结构，理解连接。</span></div></>:<div className="empty-state">点击三维结构，开始探索</div>}
      </aside>
    </WorkspaceLayout>
    <footer className="app-footer"><span>NeuroAtlas <i/> 让神经科学触手可及</span><span><a href={assetURL('/data/licenses/NOTICE-DATA.md')} target="_blank" rel="noreferrer">{language==='en'?'Data licenses':'数据许可'}</a><span className="footer-divider">·</span>模板、分区与研究证据 <span className="footer-divider">·</span><button onClick={()=>setModal('data')}>数据来源与使用范围 <ArrowUpRight size={11}/></button></span></footer>
    {toast&&<div className="toast" role={toast?.error?'alert':'status'}><Info size={17}/>{workspaceToastMessage(toast,language)}</div>}

    <DialogHost dialogs={[
      ...(comparisonViewer?[{id:'source-comparison',modal:true,title:language==='en'?'Source comparison':'来源并排比较',content:<ComparisonViewport {...comparisonViewer} manifest={manifest} language={language} onClose={()=>setComparisonViewer(null)}/>}]:[]),
      ...(activeResult?[{id:'result-coordinates',modal:false,title:language==='en'?'Paper result coordinates':'论文结果坐标',returnFocusRef:resultTrigger,content:<ResultCoordinates result={activeResult} selectedCoordinateId={activeResultCoordinateId} reference={refMap[activeResult.referenceId]} language={language} onOpenSource={openResultPaper} onSelectCoordinate={point=>{setActiveResultCoordinateId(point.id);setPoint([point.x,point.y,point.z],coordinateNavigationSpace(point.space||'unspecified'),{kind:'result',resultId:activeResult.id,sourceReferenceId:activeResult.referenceId,coordinateId:point.id,spaceId:point.space});}} onClose={()=>setActiveResult(null)} onReturnFocus={()=>resultTrigger.current?.focus()} onOverlay={overlayResult}/>}]:[]),
      ...(showAtlasExplorer?[{id:'atlas-explorer',modal:true,title:language==='en'?'Atlas label explorer':'完整图谱分区',content:<AtlasExplorer key={`${workspaceRevision}-${atlasExplorerState?.atlas||'atlas'}`} manifest={manifest} language={language} initialState={atlasExplorerState} onStateChange={value=>{atlasState.current=value;}} onClose={()=>navigateWorkspace({atlasExplorerOpen:false})} onRestoreReady={restoreReadyScroll} onAssignSelection={assignAtlasSelection} onRegionSelect={async(refs,pos,context)=>{if(await navigateWorkspace({atlasExplorerOpen:false}))selectRegions(refs,pos,context);}} onViewStandard={id=>navigateWorkspace({atlas:id,atlasExplorerOpen:false})} onSave={()=>setShowWorkspaceFiles(true)} onShare={shareView} onImport={enterImageTask}/>}]:[]),
      ...(showDisplaySettings?[{id:'display-settings',modal:true,title:language==='en'?'Display settings':'显示设置',returnFocusRef:displaySettingsTrigger,content:<DisplaySettingsDrawer settings={displaySettings} onChange={changeDisplaySettings} onRestoreHidden={()=>setHiddenIds([])} onClose={()=>setShowDisplaySettings(false)} language={language}/>}]:[]),
      ...(modal?[{id:'app-modal',modal:true,title:translateUI({refs:'参考文献总目录',notes:'研究批注',help:'使用指南',data:'图谱与数据来源',legend:'图谱图例'}[modal],language),content:genericDialogContent}]:[]),
      ...(showWorkspaceFiles?[{id:'workspace-files',modal:true,title:language==='en'?'Save and share':'保存与分享',content:<WorkspaceFiles language={language} onClose={()=>setShowWorkspaceFiles(false)} getView={getWorkspaceView} onRestoreView={restoreNamedWorkspaceView} snapshot={captureWorkspace()} draftState={draftState} onFlushDrafts={()=>draftManager.flush()} undoEntries={undoEntries} onUndo={undoResearchAction} onRemovePlan={id=>stageAssetAction('remove',id)} onCommitRemoval={stage=>confirmAssetAction(stage,'remove')} onArchiveRecoveryPlan={()=>stageAssetAction('archive-recovery')} onDownloadRecovery={downloadRecoveryRecord} onCommitRecovery={stage=>confirmAssetAction(stage,'archive-recovery')} onExportPlan={options=>stageAssetAction('export',options)} onConfirmExport={stage=>confirmAssetAction(stage,'export')} onStageProject={stageWorkspaceImport} onCommitProject={commitWorkspaceImport} onShare={()=>shareView({inline:true})}/>}]:[]),
    ]} onCloseTop={id=>{if(id==='source-comparison')setComparisonViewer(null);else if(id==='workspace-files')setShowWorkspaceFiles(false);else if(id==='app-modal')setModal(null);else if(id==='display-settings')setShowDisplaySettings(false);else if(id==='atlas-explorer')navigateWorkspace({atlasExplorerOpen:false});else if(id==='result-coordinates')setActiveResult(null);}}/>

  </div>,language);
}
