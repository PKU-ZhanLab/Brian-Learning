import {useState} from 'react';
import {ArrowUpRight, BookOpen, Crosshair, ChartNoAxesCombined, Layers2} from 'lucide-react';
import {useT} from '../app/i18n.js';
import {addAtlasLayer, getState, pinKey, setState, focusRegion, focusTerm, setFocus} from '../app/store.js';
import {loadAtlas} from '../data/registry.js';
import {Dialog} from './AtlasLibrary.jsx';
import {ReadingLinks} from './Sources.jsx';

const tasks = [
  ['where', Crosshair],
  ['memory', BookOpen],
  ['function', ChartNoAxesCombined],
  ['compare', Layers2],
];
export default function Guide() {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const close = () => setState({panel: null});
  const start = async name => {
    setBusy(true);
    try {
      const ids = name === 'compare' ? ['dk', 'juelich'] : name === 'memory' ? ['ho-sub'] : ['dk'];
      await Promise.all(ids.map(loadAtlas));
      if (getState().panel !== 'guide') return;
      if (name === 'compare') {
        const pins = [...getState().pins];
        for (const item of [
          {atlasId: 'dk', regionId: 23},
          {atlasId: 'juelich', regionId: 47},
        ]) {
          if (!pins.some(pin => pinKey(pin) === pinKey(item))) pins.push(item);
        }
        if (pins.length > 8) {
          setError('guide.capacity');
          return;
        }
        addAtlasLayer('dk');
        addAtlasLayer('juelich', {activate: false, layer: {mode: 'outline'}});
        const point = getState().registry.byId.get('dk').byId.get(23).c;
        setState({pins, cursor: point, sampling: 'auto', fly: {point}});
        setFocus({type: 'compare'});
      } else if (name === 'function') {
        addAtlasLayer('dk');
        focusTerm('motor');
      } else {
        addAtlasLayer(ids[0]);
        if (name === 'where') focusRegion('dk', 23, {tab: 'notes'});
        else focusRegion('ho-sub', 9, {tab: 'papers'});
      }
      setState({panel: null, sheet: matchMedia('(max-width:940px)').matches ? 'inspect' : null, glass: null});
    } catch {
      setError('toast.load-failed');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog title={t('guide.title')} onClose={close}>
      <p className="tab-lead">{t('guide.help')}</p>
      {error && (
        <p className="notice" role="alert">
          {t(error)}
        </p>
      )}
      <div className="examples">
        {tasks.map(([id, Icon]) => (
          <button key={id} disabled={busy} onClick={() => start(id)}>
            <Icon size={20} />
            <span>
              <b>{t('guide.' + id)}</b>
              <small>{t('guide.' + id + 'Sub')}</small>
            </span>
            <ArrowUpRight size={16} />
          </button>
        ))}
      </div>
      <div className="focus-actions">
        {['courses', 'anatomy', 'papers', 'mine'].map(id => (
          <button className="btn" key={id} onClick={() => setState({panel: 'learn', studyPage: id, detail: null})}>
            {t('learn.' + id)}
          </button>
        ))}
      </div>
      <h3 className="section-title">{t('entry.titleResults')}</h3>
      <ReadingLinks />
      <button className="text-action" onClick={() => setState({panel: 'about'})}>
        {t('bar.about')}
      </button>
    </Dialog>
  );
}
