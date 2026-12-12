import {Settings2} from 'lucide-react';
import {setView, setState, useStore} from '../app/store.js';
import {useT} from '../app/i18n.js';
import {Dialog} from './AtlasLibrary.jsx';

export function Scope() {
  const t = useT();
  const scope = useStore(s => s.scope);
  return (
    <button
      className={'scope-line' + (scope === 'explore' ? ' flagged' : '')}
      title={t('scope.choose')}
      onClick={() => setState({panel: 'scope'})}
    >
      <Settings2 size={14} /> Neurosynth v7 · {t(scope === 'explore' ? 'scope.all' : 'scope.reported')}
    </button>
  );
}
export default function ScopeDialog() {
  const t = useT();
  const scope = useStore(s => s.scope);
  const close = () => setState({panel: null});
  return (
    <Dialog title={t('scope.title')} onClose={close}>
      {['reported', 'explore'].map(value => (
        <button
          className="scope-option"
          key={value}
          aria-pressed={scope === value}
          onClick={() => setView({panel: null, scope: value, overlay: null})}
        >
          <b>
            {t(value === 'reported' ? 'scope.reported' : 'scope.choice')} · {value === 'reported' ? '12,539' : '14,371'}
          </b>
          <span>{t(value === 'reported' ? 'scope.detail' : 'scope.include')}</span>
        </button>
      ))}
    </Dialog>
  );
}
