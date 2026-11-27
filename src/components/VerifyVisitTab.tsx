import React, {useMemo, useState} from 'react';
import {ONSITE_ITEMS, PHOTO_CHECKS, WALKTHROUGH_PROMPTS} from '../data/seedData';
import {tr} from '../i18n/translations';
import type {Lang} from '../types';

interface VerifyVisitTabProps {
  lang: Lang;
}

export const VerifyVisitTab: React.FC<VerifyVisitTabProps> = ({lang}) => {
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [checked, setChecked] = useState<boolean[]>(() =>
    Array.from({length: ONSITE_ITEMS.length}, () => false),
  );

  const visiblePrompts = useMemo(() => {
    void shuffleSeed;
    return [...WALKTHROUGH_PROMPTS].sort(() => Math.random() - 0.5).slice(0, 4);
  }, [shuffleSeed]);

  const checkedCount = checked.filter(Boolean).length;

  return (
    <section className="grid enter">
      <div className="card">
        <h2>{tr('Live walkthrough prompts', lang)}</h2>
        <p className="sub">
          {tr('Ask these during a video call. Genuine hosts say yes easily; scammers stall.', lang)}
        </p>

        <div>
          {visiblePrompts.map((prompt) => (
            <div key={prompt} className="ck">
              <span>🎥</span>
              <span>{tr(prompt, lang)}</span>
            </div>
          ))}
        </div>

        <div className="row">
          <button
            type="button"
            className="btn g"
            onClick={() => setShuffleSeed((s) => s + 1)}
          >
            {tr('Shuffle prompts', lang)}
          </button>
        </div>

        <h2 style={{marginTop: 22}}>{tr('Photo checks', lang)}</h2>
        <div>
          {PHOTO_CHECKS.map((item) => (
            <div key={item} className="ck">
              <span>🖼</span>
              <span>{tr(item, lang)}</span>
            </div>
          ))}
        </div>
        <p className="sub">
          {tr(
            'Tip: run photos through a reverse-image search (Google Lens, TinEye) to catch reused images.',
            lang,
          )}
        </p>
      </div>

      <div className="card">
        <h2>{tr('On-site reality checklist', lang)}</h2>
        <p className="sub">{tr('Tick off as you inspect in person.', lang)}</p>

        <div>
          {ONSITE_ITEMS.map((item, idx) => (
            <label key={item} className="ck" style={{fontWeight: 400, margin: 0}}>
              <input
                type="checkbox"
                checked={checked[idx]}
                onChange={() =>
                  setChecked((prev) => prev.map((v, i) => (i === idx ? !v : v)))
                }
              />
              <span>{tr(item, lang)}</span>
            </label>
          ))}
        </div>

        <div className="prog">
          <i style={{width: `${(checkedCount / ONSITE_ITEMS.length) * 100}%`}} />
        </div>
        <small style={{color: 'var(--mut)'}}>
          {checkedCount} / {ONSITE_ITEMS.length} ✓
        </small>
      </div>
    </section>
  );
};
