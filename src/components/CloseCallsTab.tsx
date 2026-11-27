import React, {useEffect, useMemo, useState} from 'react';
import {HOST_FLAGS, RENTER_FLAGS, SEED_REPORTS} from '../data/seedData';
import {tr} from '../i18n/translations';
import type {CloseCallReport, Lang, Listing, Role} from '../types';
import {maskPII} from '../utils/masking';

interface CloseCallsTabProps {
  lang: Lang;
  role: Role;
  listings: Listing[];
  reports: CloseCallReport[];
  prefillListing: {id: string; title: string; area: string; key: number} | null;
  onReportAdded: (report: CloseCallReport) => void;
}

export const CloseCallsTab: React.FC<CloseCallsTabProps> = ({
  lang,
  role,
  listings,
  reports,
  prefillListing,
  onReportAdded,
}) => {
  const [reportType, setReportType] = useState<'scam' | 'good'>('scam');
  const [selectedListingId, setSelectedListingId] = useState('');
  const [area, setArea] = useState('');
  const [selectedFlags, setSelectedFlags] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const availableFlags = role === 'h' ? HOST_FLAGS : RENTER_FLAGS;
  const preview = useMemo(() => maskPII(text), [text]);

  useEffect(() => {
    if (!prefillListing) return;
    setReportType('scam');
    setSelectedListingId(prefillListing.id);
    setArea(prefillListing.area);
    setStatusMsg('');
  }, [prefillListing]);

  const toggleFlag = (flag: string) => {
    setSelectedFlags((prev) =>
      prev.includes(flag) ? prev.filter((f) => f !== flag) : [...prev, flag],
    );
  };

  const handleSubmit = async () => {
    if (!text.trim()) {
      setStatusMsg(tr('Write what happened first.', lang));
      return;
    }

    const linkedListing = listings.find((l) => l.id === selectedListingId);

    setSubmitting(true);
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          type: reportType,
          area: area.trim(),
          flags: selectedFlags,
          txt: text.trim(),
          listingId: linkedListing?.id || undefined,
          listingTitle: linkedListing?.title || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg(data.error || 'Could not submit report.');
        return;
      }

      onReportAdded(data.report);
      setSelectedListingId('');
      setArea('');
      setText('');
      setSelectedFlags([]);
      setStatusMsg(
        linkedListing
          ? 'Report saved and flagged for admin review.'
          : 'Thanks — report saved with personal details masked.',
      );
    } catch {
      setStatusMsg('Network error while saving report.');
    } finally {
      setSubmitting(false);
    }
  };

  const allReports = [...reports, ...SEED_REPORTS];

  return (
    <section className="grid enter">
      <div className="card">
        <h2>{tr('Close Call reports', lang)}</h2>
        <p className="sub">
          {tr(
            'Share a near miss or a good experience. Personal details are masked automatically before saving.',
            lang,
          )}
        </p>

        <div className="row" style={{margin: '0 0 4px'}}>
          <button
            type="button"
            className={`pl ${reportType === 'scam' ? 'on' : ''}`}
            onClick={() => setReportType('scam')}
          >
            {tr('Attempted scam', lang)}
          </button>
          <button
            type="button"
            className={`pl ${reportType === 'good' ? 'on' : ''}`}
            onClick={() => setReportType('good')}
          >
            {tr('Good experience', lang)}
          </button>
        </div>

        <label className="field-label" htmlFor="cc-listing">
          Reported listing (optional)
        </label>
        <div className="vf">
          <select
            id="cc-listing"
            value={selectedListingId}
            onChange={(e) => {
              const id = e.target.value;
              setSelectedListingId(id);
              const found = listings.find((l) => l.id === id);
              if (found && !area.trim()) {
                setArea(found.area);
              }
            }}
          >
            <option value="">— General area report (no specific listing) —</option>
            {listings.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title} ({l.area})
              </option>
            ))}
          </select>
        </div>

        <label className="field-label" htmlFor="cc-area">
          {tr('Area or station', lang)}
        </label>
        <div className="vf">
          <input
            id="cc-area"
            type="text"
            placeholder={tr('e.g. Near a railway station', lang)}
            value={area}
            onChange={(e) => setArea(e.target.value)}
          />
        </div>

        <label className="field-label">{tr('Red flags you saw', lang)}</label>
        <div className="row" style={{margin: 0}}>
          {availableFlags.map((flag) => (
            <button
              key={flag}
              type="button"
              className={`pl ${selectedFlags.includes(flag) ? 'on' : ''}`}
              onClick={() => toggleFlag(flag)}
            >
              {tr(flag, lang)}
            </button>
          ))}
        </div>

        <label className="field-label" htmlFor="cc-desc">
          {tr('What happened', lang)}
        </label>
        <div className="vf">
          <textarea
            id="cc-desc"
            rows={4}
            placeholder={tr('Describe it without names, numbers or UPI IDs…', lang)}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </div>

        <label className="field-label">{tr('Preview of what will be saved', lang)}</label>
        <div className="fb" style={{margin: 0}}>
          {preview.masked || '—'}
        </div>
        {preview.count > 0 && (
          <div className="sub" style={{margin: '6px 0 0'}}>
            {preview.count} {tr('details masked', lang)}
          </div>
        )}
        {statusMsg && (
          <div className="sub" style={{margin: '6px 0 0', color: 'var(--ok)'}}>
            {statusMsg}
          </div>
        )}

        <div className="row">
          <button
            type="button"
            className="btn"
            disabled={submitting}
            onClick={() => void handleSubmit()}
          >
            {submitting ? 'Submitting…' : tr('Submit report', lang)}
          </button>
        </div>
      </div>

      <div className="card">
        <h2>{tr('Reports', lang)}</h2>
        <p className="sub">
          {tr('Saved on this device only. Synthetic examples are labeled.', lang)}
        </p>

        <div>
          {allReports.map((r, idx) => (
            <div key={r.id || idx} className="rp">
              <span className={`bd ${r.type === 'scam' ? 's' : 'o'}`}>
                {r.type === 'scam'
                  ? tr('Attempted scam', lang)
                  : tr('Good experience', lang)}
              </span>
              {r.listingTitle && (
                <span className="bd y">🏠 {r.listingTitle}</span>
              )}
              {r.status === 'removed' && (
                <span className="bd o">Listing removed ✓</span>
              )}
              {r.syn ? <span className="bd y">{tr('Synthetic example', lang)}</span> : null}
              <small>
                {r.area || ''}
                {r.flags.length ? ` · ${r.flags.join(', ')}` : ''}
              </small>
              <div style={{marginTop: 6}}>{r.txt}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
