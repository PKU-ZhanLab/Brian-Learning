import React, {useEffect, useId, useRef, useState} from 'react';
import {ArrowUpRight, Search} from 'lucide-react';
import './StructureSearch.css';

export default function StructureSearch({inputRef, language, query, setQuery, open, setOpen, results, area, coverage, onSelect, onLocateArea}) {
  const root = useRef(null);
  const listId = useId();
  const [activeKey, setActiveKey] = useState(null);
  const en = language === 'en';
  const expanded = open && Boolean(query.trim());
  const areaKey = 'area:' + area?.id;
  const keys = results.map(s => s.id);
  if (area?.targetId) keys.push(areaKey);
  const active = keys.indexOf(activeKey);
  const optionId = index => listId + '-option-' + index;

  useEffect(() => {
    if (!expanded) return;
    const closeOutside = event => {
      if (!root.current?.contains(event.target)) {
        setActiveKey(null);
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [expanded, setOpen]);

  useEffect(() => {
    if (expanded && active >= 0) {
      document.getElementById(listId + '-option-' + active)?.scrollIntoView({block:'nearest'});
    }
  }, [expanded, active, listId]);

  function close() {
    setActiveKey(null);
    setOpen(false);
  }

  function choose(key) {
    if (key === areaKey) onLocateArea(area.targetId);
    else onSelect(key);
    close();
  }

  function handleKey(event) {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if (event.key === 'Tab' && expanded) {
      close();
    } else if (event.key === 'Escape' && expanded) {
      event.preventDefault();
      close();
    } else if (event.key === 'Enter' && expanded && keys.length) {
      event.preventDefault();
      choose(keys[active < 0 ? 0 : active]);
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && keys.length) {
      event.preventDefault();
      setOpen(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next = active < 0 ? (step > 0 ? 0 : keys.length - 1) : (active + step + keys.length) % keys.length;
      setActiveKey(keys[next]);
    }
  }

  function optionProps(key, index) {
    return {
      id:optionId(index), role:'option', tabIndex:-1, 'aria-selected':active === index,
      onMouseDown:event => event.preventDefault(),
      onClick:() => choose(key),
    };
  }

  return <div ref={root} className="global-search" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) close();
  }}>
    <Search size={16} aria-hidden="true"/>
    <input ref={inputRef} role="combobox" autoComplete="off" aria-autocomplete="list"
      aria-label={en ? 'Search regions, functions or conditions' : '搜索脑区、功能或疾病'}
      placeholder={en ? 'Search region, function, BA…' : '搜索脑区、功能、BA 编号…'}
      aria-expanded={expanded} aria-controls={expanded ? listId : undefined}
      aria-activedescendant={expanded && active >= 0 ? optionId(active) : undefined}
      aria-describedby={expanded && area ? listId+'-note' : undefined}
      value={query} onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onKeyDown={handleKey}
      onChange={event => {setActiveKey(null); setQuery(event.target.value); setOpen(true);}}/>
    <kbd aria-hidden="true">/</kbd>
    {expanded && <div className="search-results">
      <div className="dropdown-heading" role="status">{en ? 'Search results' : '搜索结果'} <span>{results.length}{results.length === 20 ? '+' : ''}</span></div>
      {area && <div className="ba-search-note" id={listId+'-note'}>
        <strong>{area.id} · {en ? 'Historical area index' : area.name}</strong>
        <p>{en ? 'Brodmann numbers describe historical cytoarchitectonic areas. Check histological and historical coverage separately.' : area.note}</p>
        <p>{en ? (coverage?.histological ? 'Histology and historical labels available' : coverage?.historical ? 'Historical label only' : 'No spatial label available') : (coverage?.status || '覆盖数据加载中')}</p>
      </div>}
      <div id={listId} role="listbox" aria-label={en ? 'Search results' : '搜索结果'}>
        {results.map((structure,index) => <button key={structure.id} type="button" {...optionProps(structure.id,index)}>
          <span className="color-dot" style={{background:structure.color}}/>
          <span><strong>{structure.name}</strong>{structure.name !== structure.en && <small>{structure.en}</small>}</span>
          <ArrowUpRight size={14} aria-hidden="true"/>
        </button>)}
        {area?.targetId && <button type="button" {...optionProps(areaKey,results.length)} aria-describedby={listId+'-note'}>
          {en ? 'Locate related structure' : '定位相关结构'} <ArrowUpRight size={12} aria-hidden="true"/>
        </button>}
      </div>
      {!results.length && !area && <p>{en ? 'No matches. Try “hippocampus”, “motor” or “BA17”.' : '没有匹配项。试试“海马”“运动”或“BA17”。'}
        {/BA\s*(1[2-6]|4[89]|5[01])/i.test(query) && (en ? ' Some Brodmann numbers are not standard human areas. See the atlas notes.' : ' 部分 Brodmann 编号并非通用人脑分区；详见数据说明。')}
      </p>}
    </div>}
  </div>;
}
