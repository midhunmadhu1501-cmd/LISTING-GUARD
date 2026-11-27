import React from 'react';
import {TREND_BARS, TREND_CARDS} from '../data/seedData';
import {tr} from '../i18n/translations';
import type {Lang} from '../types';

interface TrendsTabProps {
  lang: Lang;
}

export const TrendsTab: React.FC<TrendsTabProps> = ({lang}) => {
  return (
    <section className="enter">
      <div className="card">
        <h2>{tr('Locality Scam Trend Feed', lang)}</h2>
        <p className="sub">
          <span className="tag">{tr('Synthetic demo data', lang)}</span>
        </p>
        <p className="sub">{tr('Example patterns newcomers should watch for.', lang)}</p>

        <div className="tg">
          {TREND_CARDS.map((card, idx) => (
            <div
              key={card.area}
              className="tc"
              style={{'--i': idx} as React.CSSProperties}
            >
              <small>{card.area}</small>
              <b>{tr(card.pattern, lang)}</b>
              <span>
                {card.reports} {tr('reports', lang)}
              </span>{' '}
              <span className={card.delta > 0 ? 'up' : 'dn'}>
                {card.delta > 0 ? '▲' : '▼'} {Math.abs(card.delta)}%
              </span>
            </div>
          ))}
        </div>

        <h2 style={{marginTop: 22}}>{tr('Top patterns this month', lang)}</h2>
        <div>
          {TREND_BARS.map((bar, idx) => (
            <div
              key={bar.pattern}
              className="f"
              style={{'--i': idx} as React.CSSProperties}
            >
              <div className="h">
                <span>{tr(bar.pattern, lang)}</span>
                <span>{bar.pct}%</span>
              </div>
              <div className="bar">
                <i style={{width: `${bar.pct * 2.4}%`}} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
