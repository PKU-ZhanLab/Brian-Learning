import React,{useEffect} from 'react';
import ResultRecordPage from './ResultRecordPage.jsx';
import {resolvePublicResultRoute,publicResultHref,publicResultDirectoryHref} from '../lib/public-result-route.js';
const base=import.meta.env.BASE_URL;
const route=resolvePublicResultRoute(window.location.search);
if(route.kind==='redirect') window.location.replace(base+route.href);
export default function PublicResultEntry(){
  const en=route.language==='en',t=(zh,english)=>en?english:zh;
  useEffect(()=>{
    document.documentElement.lang=en?'en':'zh-CN';
    document.title=route.record?`${route.record.result.finding?.[en?'en':'zh']||route.resultId} · ${route.dataVersion} · NeuroAtlas`:t('结果不可获取 · NeuroAtlas','Result unavailable · NeuroAtlas');
    const description=document.querySelector('meta[name="description"]');
    if(description)description.content=t('固定版本结果、来源、空间与核对范围。','Fixed result version, sources, space and review scope.');
    if(route.kind==='result'){
      const href=publicResultHref(route.resultId,route.dataVersion,{base,language:route.language});
      window.history.replaceState(null,'',href);
      const canonical=document.createElement('link');canonical.rel='canonical';canonical.href=new URL(href,window.location.origin).href;document.head.append(canonical);
      return()=>canonical.remove();
    }
  },[en,route]);
  return <main className="public-result-entry" data-public-result-state={route.kind}>
    <nav aria-label={t('结果导航','Result navigation')}><a href={base}>{t('返回工作区','Return to workspace')}</a><a href={publicResultDirectoryHref({base,language:route.language})}>{t('全部公开结果','All public results')}</a>{route.kind==='result'&&<a href={publicResultHref(route.resultId,route.dataVersion,{base,language:en?'zh':'en'})}>{en?'中文':'English'}</a>}</nav>
    {route.kind==='result'?<ResultRecordPage resultId={route.resultId} dataVersion={route.dataVersion} language={route.language} standalone/>:<><h1>{route.kind==='redirect'?t('正在打开固定版本…','Opening fixed version…'):t('结果不可获取','Result unavailable')}</h1><p>{route.kind==='redirect'?t('将转到带明确版本的公开地址。','Redirecting to an explicitly versioned public address.'):t('未找到该公开结果或固定版本。','This public result or fixed version is unavailable.')}</p>{route.kind==='redirect'&&<a href={base+route.href}>{t('打开固定版本','Open fixed version')}</a>}</>}
  </main>;
}
