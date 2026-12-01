import React from 'react';
import {ArrowUpRight} from 'lucide-react';

export default function SceneSelection({items, language, onOpen}) {
  if (!items.length) return null;
  const en = language === 'en';
  const names = items.map(item => item.name).join(' · ');
  const detail = en ? 'Selected structure' : '选中结构';
  return <div className="scene-selection-names" aria-label={en ? 'Selected regions' : '选中脑区'}>
    {onOpen
      ? <button className="selection-detail-link" onClick={onOpen} title={detail+' · '+names}
          aria-label={detail+' · '+names}>
          <span>{names}</span><ArrowUpRight size={14} aria-hidden="true"/>
        </button>
      : items.map(item => <span key={item.key}>{item.name}</span>)}
  </div>;
}
