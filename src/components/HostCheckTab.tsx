import React, {useState} from 'react';
import {HOST_CHECKLIST} from '../data/seedData';
import {tr} from '../i18n/translations';
import type {Lang, UserSession} from '../types';
import {checkListingPhrases} from '../utils/scamAnalyzer';

interface HostCheckTabProps {
  lang: Lang;
  user: UserSession | null;
  onOpenKyc: () => void;
}

export const HostCheckTab: React.FC<HostCheckTabProps> = ({lang, user, onOpenKyc}) => {
  const [checked, setChecked] = useState<boolean[]>(() =>
    Array.from({length: HOST_CHECKLIST.length}, () => false),
  );
  const [copyMsg, setCopyMsg] = useState('');
  const [sampleText, setSampleText] = useState('');
  const [phraseHits, setPhraseHits] = useState<ReturnType<typeof checkListingPhrases> | null>(
    null,
  );

  const count = checked.filter(Boolean).length;
  const score = Math.round((count / HOST_CHECKLIST.length) * 100);
  const gaugeColor =
    score < 50 ? 'var(--bad)' : score < 85 ? 'var(--warn)' : 'var(--ok)';
  const label = score < 50 ? 'Needs work' : score < 85 ? 'Good' : 'Excellent';

  const copyCard = async () => {
    const lines = HOST_CHECKLIST.filter((_, i) => checked[i]).map((item) => ` ✓ ${item}`);
    const text = `SAFE LISTING PRACTICES (self-declared, not verified)\nTransparency: ${score}/100\n${lines.join('\n')}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore clipboard errors
    }
    setCopyMsg(tr('Card copied.', lang));
  };

  const checkMyListing = () => {
    if (!sampleText.trim()) {
      setPhraseHits(null);
      return;
    }
    setPhraseHits(checkListingPhrases(sampleText));
  };

  const kycStatus = user?.kyc?.status || 'none';

  return (
    <section className="grid enter">
      <div className="card">
        <div
          className={`fb ${kycStatus === 'approved' ? 'ok-box' : 'warn-box'}`}
          style={{
            margin: '0 0 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <span>
            {kycStatus === 'approved'
              ? tr('🎥 Video KYC Verified', lang)
              : kycStatus === 'pending'
                ? '⏳ Video KYC pending admin approval'
                : kycStatus === 'rejected'
                  ? '✕ Video KYC rejected — redo required'
                  : 'Video KYC required to publish listings'}
          </span>
          <button type="button" className="btn g" onClick={onOpenKyc}>
            {kycStatus === 'approved'
              ? 'Manage Video KYC'
              : kycStatus === 'pending'
                ? 'Check Status'
                : tr('Complete Video KYC', lang)}
          </button>
        </div>

        <h2>{tr('Host Trust Check', lang)}</h2>
        <p className="sub">
          {tr(
            'Tick the safe practices you follow. This is self-declared, not a verified badge.',
            lang,
          )}
        </p>

        <div>
          {HOST_CHECKLIST.map((item, idx) => (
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
      </div>

      <div className="card">
        <div className="top">
          <div
            className="gauge hg"
            style={
              {
                '--p': score,
                '--c': gaugeColor,
              } as React.CSSProperties
            }
          >
            <div>
              <span>
                <b>{score}</b>
                <br />
                <small>/ 100</small>
              </span>
            </div>
          </div>
          <div>
            <div className="sub" style={{margin: 0}}>
              {tr('Transparency score', lang)}
            </div>
            <div className="lvl">{tr(label, lang)}</div>
          </div>
        </div>

        <div className="row">
          <button type="button" className="btn g" onClick={() => void copyCard()}>
            {tr('Copy Safe Listing card', lang)}
          </button>
        </div>
        {copyMsg && (
          <div className="sub" style={{marginTop: 8}}>
            {copyMsg}
          </div>
        )}

        <h2 style={{marginTop: 20}}>{tr('How does my listing sound to renters?', lang)}</h2>
        <p className="sub">
          {tr('Paste your listing to see which phrases may look like scam signals.', lang)}
        </p>

        <div className="vf">
          <textarea
            rows={4}
            placeholder={tr('Paste your listing text here…', lang)}
            value={sampleText}
            onChange={(e) => setSampleText(e.target.value)}
          />
        </div>

        <div className="row">
          <button type="button" className="btn" onClick={checkMyListing}>
            {tr('Check my listing', lang)}
          </button>
        </div>

        {phraseHits !== null && (
          <div style={{marginTop: 10}}>
            {phraseHits.length === 0 ? (
              <p className="sub">
                {tr('Looks renter-friendly — no scam-style phrases found.', lang)}
              </p>
            ) : (
              <>
                <p className="sub">{tr('Phrases that may worry renters:', lang)}</p>
                <ul>
                  {phraseHits.map((hit) => (
                    <li key={hit.title}>
                      <b>{tr(hit.title, lang)}</b>: “{hit.matchedText}”
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
