import React, {useEffect, useRef, useState} from 'react';
import {DEMO_CASES, OPEN_QUESTIONS} from '../data/seedData';
import {tr} from '../i18n/translations';
import type {AnalysisResult, Lang} from '../types';
import {analyzeListing} from '../utils/scamAnalyzer';

interface AnalyzerTabProps {
  lang: Lang;
  active: boolean;
  prefill: {txt: string; lnk: string; trm: string; key: number} | null;
}

type InputMode = 'txt' | 'lnk' | 'trm';

export const AnalyzerTab: React.FC<AnalyzerTabProps> = ({lang, active, prefill}) => {
  const [mode, setMode] = useState<InputMode>('txt');
  const [txt, setTxt] = useState('');
  const [lnk, setLnk] = useState('');
  const [trm, setTrm] = useState('');
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [emptyPrompt, setEmptyPrompt] = useState(false);
  const [animatedScore, setAnimatedScore] = useState(0);
  const [copyMsg, setCopyMsg] = useState('');

  const segRefs = useRef<Record<InputMode, HTMLButtonElement | null>>({
    txt: null,
    lnk: null,
    trm: null,
  });
  const [thumbStyle, setThumbStyle] = useState<{width: number; left: number}>({
    width: 0,
    left: 0,
  });

  const updateThumb = () => {
    const activeEl = segRefs.current[mode];
    if (activeEl && activeEl.offsetWidth) {
      setThumbStyle({
        width: activeEl.offsetWidth,
        left: activeEl.offsetLeft - 4,
      });
    }
  };

  useEffect(() => {
    updateThumb();
    const timer = window.setTimeout(updateThumb, 30);
    window.addEventListener('resize', updateThumb);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', updateThumb);
    };
  }, [mode, lang, active]);

  useEffect(() => {
    if (!prefill) return;
    setTxt(prefill.txt);
    setLnk(prefill.lnk);
    setTrm(prefill.trm);
    runScan(prefill.txt, prefill.lnk, prefill.trm);
  }, [prefill]);

  const runScan = (nextTxt = txt, nextLnk = lnk, nextTrm = trm) => {
    if (!nextTxt.trim() && !nextLnk.trim() && !nextTrm.trim()) {
      setResult(null);
      setEmptyPrompt(true);
      return;
    }
    setEmptyPrompt(false);
    setScanning(true);
    setCopyMsg('');
    window.setTimeout(() => {
      const analysis = analyzeListing(nextTxt, nextLnk, nextTrm);
      setScanning(false);
      setResult(analysis);
      setAnimatedScore(0);
      const start = performance.now();
      const step = (now: number) => {
        const k = Math.min(1, (now - start - 150) / 1000);
        const eased = k < 0 ? 0 : 1 - Math.pow(1 - k, 3);
        setAnimatedScore(Math.round(analysis.score * eased));
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, 900);
  };

  const handleClear = () => {
    setTxt('');
    setLnk('');
    setTrm('');
    setResult(null);
    setEmptyPrompt(false);
    setCopyMsg('');
  };

  const copyText = async (value: string, message: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopyMsg(message);
    } catch {
      setCopyMsg('Copy not allowed here — select the text manually.');
    }
  };

  const activeValue = mode === 'txt' ? txt : mode === 'lnk' ? lnk : trm;
  const calmReply = tr(
    'Thanks! I’m happy to proceed, but I pay only after seeing the place and signing an agreement. Could we do a live video walkthrough or arrange a visit this week?',
    lang,
  );

  return (
    <section className="grid enter">
      <div className="card con">
        <div className="chd">
          <span className="dots">
            <i />
            <i />
            <i />
          </span>
          <b>{tr('Scan console', lang)}</b>
          <span className="st">
            <u />
            {tr('Ready', lang)}
          </span>
        </div>

        <p className="sub">
          {tr('Nothing leaves your device — analysis runs in your browser.', lang)}
        </p>

        <span className="tag">{tr('Synthetic demo cases', lang)}</span>
        <div className="cg">
          {DEMO_CASES.map((demo, idx) => (
            <button
              key={idx}
              type="button"
              className="cs"
              onClick={() => {
                setTxt(demo.txt);
                setLnk(demo.lnk);
                setTrm(demo.trm);
                runScan(demo.txt, demo.lnk, demo.trm);
              }}
            >
              <em>{demo.emoji}</em>
              <b>{tr(demo.title, lang)}</b>
              <small>{tr(demo.sub, lang)}</small>
            </button>
          ))}
        </div>

        <div className="seg">
          <span
            className="thumb"
            style={{
              width: thumbStyle.width,
              transform: `translateX(${thumbStyle.left}px)`,
            }}
          />
          <button
            ref={(el) => {
              segRefs.current.txt = el;
            }}
            type="button"
            className={`${mode === 'txt' ? 'on' : ''} ${txt.trim() ? 'has' : ''}`}
            onClick={() => setMode('txt')}
          >
            {tr('💬 Listing / chat', lang)}
          </button>
          <button
            ref={(el) => {
              segRefs.current.lnk = el;
            }}
            type="button"
            className={`${mode === 'lnk' ? 'on' : ''} ${lnk.trim() ? 'has' : ''}`}
            onClick={() => setMode('lnk')}
          >
            {tr('🔗 Link', lang)}
          </button>
          <button
            ref={(el) => {
              segRefs.current.trm = el;
            }}
            type="button"
            className={`${mode === 'trm' ? 'on' : ''} ${trm.trim() ? 'has' : ''}`}
            onClick={() => setMode('trm')}
          >
            {tr('📄 Terms', lang)}
          </button>
        </div>

        {mode === 'txt' && (
          <div className="fld">
            <div className="vf">
              <textarea
                rows={8}
                placeholder={tr('Paste the listing text or the broker’s messages…', lang)}
                value={txt}
                onChange={(e) => setTxt(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') runScan();
                }}
              />
            </div>
          </div>
        )}

        {mode === 'lnk' && (
          <div className="fld">
            <div className="vf">
              <input
                type="text"
                placeholder="https://…"
                value={lnk}
                onChange={(e) => setLnk(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') runScan();
                }}
              />
            </div>
            <p className="sub" style={{marginTop: 10}}>
              {tr('Any website or payment link the host sent you.', lang)}
            </p>
          </div>
        )}

        {mode === 'trm' && (
          <div className="fld">
            <div className="vf">
              <textarea
                rows={8}
                placeholder={tr('Paste the clauses: deposit, lock-in, notice, charges…', lang)}
                value={trm}
                onChange={(e) => setTrm(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') runScan();
                }}
              />
            </div>
          </div>
        )}

        <div className="ft">
          <span className="sub" style={{margin: 0}}>
            {activeValue.length} {tr('characters', lang)}
          </span>
          <div className="row" style={{margin: 0}}>
            <button type="button" className="btn g" onClick={handleClear}>
              {tr('Clear', lang)}
            </button>
            <button type="button" className="btn" onClick={() => runScan()}>
              {tr('Scan listing →', lang)}
            </button>
          </div>
        </div>
        <p className="sub" style={{margin: '10px 0 0'}}>
          {tr('Tip: press Ctrl/⌘ + Enter to scan.', lang)}
        </p>
      </div>

      <div className="card">
        {scanning ? (
          <div className="scan">
            <div className="beam" />
            <ul style={{margin: 0, padding: 0}}>
              {[
                'Reading text for pressure tactics',
                'Inspecting the link and domain',
                'Decoding rental terms',
                'Weighing the signals',
              ].map((step, i) => (
                <li key={step} style={{'--i': i} as React.CSSProperties}>
                  {tr(step, lang)}
                </li>
              ))}
            </ul>
          </div>
        ) : !result ? (
          <div className="empty">
            {emptyPrompt ? (
              tr('Add a listing, link or terms first.', lang)
            ) : (
              <>
                {tr('Your verdict will appear here.', lang)}
                <br />
                {tr('Try a demo case to see how it works.', lang)}
              </>
            )}
          </div>
        ) : (
          <div>
            <div className="top">
              <div
                className="gauge"
                style={
                  {
                    '--t': result.score,
                    '--c': result.colorVar,
                  } as React.CSSProperties
                }
              >
                <div>
                  <span>
                    <b>{animatedScore}</b>
                    <br />
                    <small>/ 100</small>
                  </span>
                </div>
              </div>
              <div>
                <div className="lvl" style={{color: result.colorVar}}>
                  {tr(result.level, lang)}
                </div>
                <div className="sub" style={{margin: '2px 0 0'}}>
                  {result.hits.length
                    ? `${result.hits.length} ${tr(
                        result.hits.length > 1 ? 'signals triggered' : 'signal triggered',
                        lang,
                      )}`
                    : tr('No known red flags found', lang)}
                  . {tr('This is guidance, not proof.', lang)}
                </div>
              </div>
            </div>

            <h2 style={{marginTop: 18}}>{tr('Why this score', lang)}</h2>
            {result.hits.length ? (
              result.hits.map((hit, idx) => (
                <div key={hit.title} className="f" style={{'--i': idx} as React.CSSProperties}>
                  <div className="h">
                    <span>{tr(hit.title, lang)}</span>
                    <span>+{hit.score}</span>
                  </div>
                  <p>{hit.reason}</p>
                  <div className="bar">
                    <i style={{width: `${Math.min(100, hit.score * 3.5)}%`}} />
                  </div>
                </div>
              ))
            ) : (
              <p className="sub">
                {tr('Nothing matched. Still verify in person before paying.', lang)}
              </p>
            )}

            <h2 style={{marginTop: 16}}>{tr('Still unverified', lang)}</h2>
            <ul style={{margin: '6px 0 0', paddingLeft: 20, color: 'var(--mut)', fontSize: 14}}>
              {OPEN_QUESTIONS.map((q) => (
                <li key={q}>{tr(q, lang)}</li>
              ))}
            </ul>

            {result.score >= 40 && (
              <div className="pause">
                <h3>{tr('⏸ Pause & cool down', lang)}</h3>
                {tr('Don’t transfer anything yet.', lang)}
                <ol>
                  <li>{tr('Visit in person, ideally with a friend or roommate.', lang)}</li>
                  <li>{tr('Ask for a live video walkthrough (see Verify & Visit).', lang)}</li>
                  <li>{tr('Get every term in writing first.', lang)}</li>
                </ol>
                {tr('Calm reply you can send:', lang)}
                <blockquote>{calmReply}</blockquote>
                <button
                  type="button"
                  className="btn g"
                  onClick={() => void copyText(calmReply, tr('Reply copied.', lang))}
                >
                  {tr('Copy reply', lang)}
                </button>
              </div>
            )}

            <div className="row">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  const summary =
                    `LISTING GUARD — SECOND OPINION\nRisk: ${result.level} (${result.score}/100)\nFlags:\n` +
                    (result.hits.map((r) => ` • ${r.title}: ${r.reason}`).join('\n') ||
                      ' • none found') +
                    '\nOpen questions:\n' +
                    OPEN_QUESTIONS.map((o) => ` ? ${o}`).join('\n') +
                    '\n(Automated guidance, not proof. Verify in person.)';
                  void copyText(
                    summary,
                    tr('Card copied — paste it to family or roommates.', lang),
                  );
                }}
              >
                {tr('Copy second-opinion card', lang)}
              </button>
            </div>
            {copyMsg && (
              <div className="sub" style={{marginTop: 8}}>
                {copyMsg}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
