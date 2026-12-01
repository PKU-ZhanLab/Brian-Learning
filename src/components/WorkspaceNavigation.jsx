import React from 'react';

const destinations = [
  ['anatomy', '解剖探索', 'Anatomy', '解剖', 'Anatomy'],
  ['slices', '切片工作台', 'Slices', '切片', 'Slices'],
  ['research', '文献工作台', 'Evidence library', '文献', 'Evidence'],
  ['roi', 'ROI 对比', 'ROI comparison', 'ROI', 'ROI'],
  ['atlas', '图谱分区', 'Atlas labels', '图谱', 'Atlas'],
];

export default function WorkspaceNavigation({language, current, atlasOpen, onNavigate}) {
  const en = language === 'en';
  return <nav className="main-nav" aria-label={en ? 'Main navigation' : '主要导航'}>
    {destinations.map(([id, zh, english, shortZh, shortEn]) => {
      const dialog = id === 'atlas';
      const active = dialog ? atlasOpen : id === current && !atlasOpen;
      return <button key={id} className={active ? 'current' : undefined}
        aria-label={en ? english : zh} aria-current={active && !dialog ? 'page' : undefined}
        aria-haspopup={dialog ? 'dialog' : undefined} aria-expanded={dialog ? atlasOpen : undefined}
        onClick={() => onNavigate(id)}>
        <span className="nav-full">{en ? english : zh}</span>
        <span className="nav-short" aria-hidden="true">{en ? shortEn : shortZh}</span>
      </button>;
    })}
  </nav>;
}
