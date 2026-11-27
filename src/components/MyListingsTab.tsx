import React, {useRef, useState} from 'react';
import {LISTING_SAFE_PRACTICES} from '../data/seedData';
import {tr} from '../i18n/translations';
import type {Lang, Listing, UserSession} from '../types';
import {checkListingPhrases} from '../utils/scamAnalyzer';
import {isSafeImageSrc} from '../utils/safeImage';

interface MyListingsTabProps {
  lang: Lang;
  user: UserSession | null;
  token: string | null;
  listings: Listing[];
  onOpenKyc: () => void;
  onRefreshKyc: () => Promise<void>;
  onRequireSignIn: () => void;
  onListingAdded: (listing: Listing) => void;
  onListingRemoved: (id: string) => void;
  onSelectListing: (listing: Listing) => void;
}

async function compressPhoto(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 800 / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.75));
      };
      img.onerror = () => resolve(null);
      img.src = String(fr.result || '');
    };
    fr.onerror = () => resolve(null);
    fr.readAsDataURL(file);
  });
}

export const MyListingsTab: React.FC<MyListingsTabProps> = ({
  lang,
  user,
  token,
  listings,
  onOpenKyc,
  onRefreshKyc,
  onRequireSignIn,
  onListingAdded,
  onListingRemoved,
  onSelectListing,
}) => {
  const [title, setTitle] = useState('');
  const [area, setArea] = useState('');
  const [rent, setRent] = useState('');
  const [dep, setDep] = useState('');
  const [lock, setLock] = useState('');
  const [extras, setExtras] = useState('');
  const [desc, setDesc] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [practices, setPractices] = useState<boolean[]>([false, false, false, false]);
  const [warnings, setWarnings] = useState<ReturnType<typeof checkListingPhrases>>([]);
  const [warnConfirmed, setWarnConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [refreshingKyc, setRefreshingKyc] = useState(false);
  const [feedback, setFeedback] = useState<{type: 'ok' | 'err'; text: string} | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const kycStatus = user?.kyc?.status || 'none';
  const isKycVerified = Boolean(user && user.role === 'h' && kycStatus === 'approved');
  const myListings = listings.filter((l) => user && l.owner === user.email);

  const togglePractice = (idx: number) => {
    setPractices((prev) => prev.map((v, i) => (i === idx ? !v : v)));
  };

  const handleSubmit = async (forcePost = false) => {
    setFeedback(null);

    if (!user || !token || user.role !== 'h') {
      onRequireSignIn();
      return;
    }
    if (user.kyc?.status !== 'approved') {
      onOpenKyc();
      return;
    }

    const cleanTitle = title.trim();
    const cleanArea = area.trim();
    const cleanRent = Number(rent.replace(/\D/g, ''));

    if (!cleanTitle || !cleanArea || !cleanRent) {
      setFeedback({type: 'err', text: 'Add a title, area and rent first.'});
      return;
    }

    const hits = checkListingPhrases(desc);
    if (hits.length > 0 && !warnConfirmed && !forcePost) {
      setWarnings(hits);
      setWarnConfirmed(true);
      return;
    }

    setSubmitting(true);
    try {
      const photos: string[] = [];
      for (const file of selectedFiles.slice(0, 3)) {
        const compressed = await compressPhoto(file);
        if (compressed) photos.push(compressed);
      }

      const res = await fetch('/api/listings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: cleanTitle,
          area: cleanArea,
          rent: cleanRent,
          dep: Number(dep.replace(/\D/g, '')) || 0,
          lock: Number(lock.replace(/\D/g, '')) || 0,
          extras: extras.trim(),
          desc: desc.trim(),
          score: practices.filter(Boolean).length * 25,
          photos,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setFeedback({type: 'err', text: data.error || 'Could not post listing.'});
        return;
      }

      onListingAdded(data.listing);
      setTitle('');
      setArea('');
      setRent('');
      setDep('');
      setLock('');
      setExtras('');
      setDesc('');
      setSelectedFiles([]);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setPractices([false, false, false, false]);
      setWarnings([]);
      setWarnConfirmed(false);
      setFeedback({type: 'ok', text: 'Listing posted! It is now live in Your Listings and Browse.'});
    } catch {
      setFeedback({type: 'err', text: 'Network error while posting listing.'});
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/listings/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {Authorization: `Bearer ${token}`},
      });
      if (res.ok) {
        onListingRemoved(id);
      }
    } catch {
      // ignore
    }
  };

  return (
    <section className="grid enter">
      <div className="card">
        {!isKycVerified ? (
          <div className="lock-gate">
            <div className="lock-icon">
              {kycStatus === 'pending' ? '⏳' : kycStatus === 'rejected' ? '✕' : '🔒'}
            </div>
            <h2 style={{margin: 0}}>{tr('Post a listing', lang)}</h2>
            <p className="sub" style={{margin: 0, maxWidth: 380}}>
              {!user || user.role !== 'h'
                ? 'Sign in as a host and complete Video KYC to unlock listing creation.'
                : kycStatus === 'pending'
                  ? 'Your Video KYC is submitted and waiting for admin approval. Listings unlock automatically once approved.'
                  : kycStatus === 'rejected'
                    ? `Your Video KYC was rejected${user.kyc?.reviewNote ? `: ${user.kyc.reviewNote}` : '.'} Redo Video KYC to unlock listing creation.`
                    : tr('Complete Video KYC first to unlock listing creation.', lang)}
            </p>
            {!user || user.role !== 'h' ? (
              <button type="button" className="btn" onClick={onRequireSignIn}>
                Sign in as Host →
              </button>
            ) : kycStatus === 'pending' ? (
              <div className="row" style={{marginTop: 4, justifyContent: 'center'}}>
                <button
                  type="button"
                  className="btn"
                  disabled={refreshingKyc}
                  onClick={async () => {
                    setRefreshingKyc(true);
                    await onRefreshKyc();
                    setRefreshingKyc(false);
                  }}
                >
                  {refreshingKyc ? 'Checking…' : '↻ Check approval status'}
                </button>
                <button type="button" className="btn g" onClick={onOpenKyc}>
                  View Video KYC
                </button>
              </div>
            ) : (
              <button type="button" className="btn" onClick={onOpenKyc}>
                {kycStatus === 'rejected'
                  ? '🎥 Redo Video KYC →'
                  : `🎥 ${tr('Complete Video KYC', lang)} →`}
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="fb ok-box" style={{margin: '0 0 12px'}}>
              <span>{tr('🎥 Video KYC Verified', lang)} — Listing creation unlocked</span>
            </div>
            <h2>{tr('Post a listing', lang)}</h2>
            <p className="sub">
              {tr('Your listing is checked for scam-style phrases before it goes live.', lang)}
            </p>

            <label className="field-label" htmlFor="host-title">
              {tr('Title', lang)}
            </label>
            <div className="vf">
              <input
                id="host-title"
                type="text"
                placeholder="e.g. Sunlit 1BHK near Indiranagar Metro"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <label className="field-label" htmlFor="host-area">
              {tr('Area or station', lang)}
            </label>
            <div className="vf">
              <input
                id="host-area"
                type="text"
                placeholder="e.g. Indiranagar 100ft Road"
                value={area}
                onChange={(e) => setArea(e.target.value)}
              />
            </div>

            <label className="field-label" htmlFor="host-rent">
              {tr('Monthly rent (₹)', lang)}
            </label>
            <div className="vf">
              <input
                id="host-rent"
                type="text"
                inputMode="numeric"
                placeholder="18000"
                value={rent}
                onChange={(e) => setRent(e.target.value)}
              />
            </div>

            <label className="field-label" htmlFor="host-dep">
              {tr('Deposit (months)', lang)}
            </label>
            <div className="vf">
              <input
                id="host-dep"
                type="text"
                inputMode="numeric"
                placeholder="2"
                value={dep}
                onChange={(e) => setDep(e.target.value)}
              />
            </div>

            <label className="field-label" htmlFor="host-lock">
              {tr('Lock-in (months)', lang)}
            </label>
            <div className="vf">
              <input
                id="host-lock"
                type="text"
                inputMode="numeric"
                placeholder="3"
                value={lock}
                onChange={(e) => setLock(e.target.value)}
              />
            </div>

            <label className="field-label" htmlFor="host-extras">
              {tr('Extra charges (electricity, water, Wi-Fi…)', lang)}
            </label>
            <div className="vf">
              <input
                id="host-extras"
                type="text"
                placeholder="Electricity at actual, Wi-Fi included"
                value={extras}
                onChange={(e) => setExtras(e.target.value)}
              />
            </div>

            <label className="field-label" htmlFor="host-desc">
              {tr('Description', lang)}
            </label>
            <div className="vf">
              <textarea
                id="host-desc"
                rows={4}
                placeholder="Live video walkthrough available. Deposit after written agreement."
                value={desc}
                onChange={(e) => {
                  setDesc(e.target.value);
                  setWarnConfirmed(false);
                  setWarnings([]);
                }}
              />
            </div>

            <label className="field-label" htmlFor="host-photos">
              {tr('Photos (up to 3)', lang)}
            </label>
            <input
              ref={fileInputRef}
              id="host-photos"
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => setSelectedFiles(Array.from(e.target.files || []).slice(0, 3))}
            />
            {selectedFiles.length > 0 && (
              <div className="sub" style={{margin: '4px 0 0'}}>
                {selectedFiles.length} photo{selectedFiles.length > 1 ? 's' : ''} selected
              </div>
            )}

            <label className="field-label">{tr('Safe practices you follow', lang)}</label>
            <div>
              {LISTING_SAFE_PRACTICES.map((item, idx) => (
                <label key={item} className="ck" style={{fontWeight: 400, margin: 0}}>
                  <input
                    type="checkbox"
                    checked={practices[idx]}
                    onChange={() => togglePractice(idx)}
                  />
                  <span>{tr(item, lang)}</span>
                </label>
              ))}
            </div>

            {warnings.length > 0 && (
              <div className="fb warn-box">
                <strong>{tr('Phrases that may worry renters:', lang)}</strong>
                <ul style={{margin: '6px 0 4px', paddingLeft: 18}}>
                  {warnings.map((w) => (
                    <li key={w.title}>
                      <b>{tr(w.title, lang)}</b>: “{w.matchedText}”
                    </li>
                  ))}
                </ul>
                <small style={{color: 'var(--mut)'}}>
                  You can edit the description or click &ldquo;{tr('Post anyway', lang)}&rdquo; to
                  publish.
                </small>
              </div>
            )}

            <div className="row">
              <button
                type="button"
                className="btn"
                disabled={submitting}
                onClick={() => void handleSubmit(false)}
              >
                {submitting
                  ? 'Posting…'
                  : warnConfirmed
                    ? tr('Post anyway', lang)
                    : tr('Check & post listing', lang)}
              </button>
            </div>

            {feedback && (
              <div
                className={`fb ${feedback.type === 'ok' ? 'ok-box' : 'warn-box'}`}
                style={{marginTop: 10}}
              >
                {feedback.text}
              </div>
            )}
          </>
        )}
      </div>

      <div className="card">
        <h2>{tr('Your listings', lang)}</h2>
        <div className="lg2">
          {myListings.length === 0 ? (
            <p className="sub">{tr('No listings yet.', lang)}</p>
          ) : (
            myListings.map((l, idx) => {
              const bc = l.score >= 70 ? 'o' : l.score >= 40 ? 'y' : 's';
              return (
                <div
                  key={l.id}
                  className="lc"
                  style={{'--i': idx} as React.CSSProperties}
                  onClick={() => onSelectListing(l)}
                >
                  {l.photos?.[0] && isSafeImageSrc(l.photos[0]) ? (
                    <img src={l.photos[0]} alt={l.title} referrerPolicy="no-referrer" />
                  ) : (
                    <div className="ph">🏠</div>
                  )}
                  <div className="lb">
                    <b>{l.title}</b>
                    <small>{l.area}</small>
                    <div>
                      ₹{Number(l.rent).toLocaleString('en-IN')} {tr('per month', lang)}
                    </div>
                    <small>
                      {tr('Deposit', lang)}: {l.dep} {tr('months', lang)} ·{' '}
                      {tr('Lock-in period', lang)}: {l.lock} {tr('months', lang)}
                    </small>
                    {l.extras && <small>{l.extras}</small>}
                    <div>
                      <span className={`bd ${l.kyc ? 'o' : 'y'}`}>
                        {l.kyc ? tr('🎥 Video KYC Verified', lang) : tr('Not KYC verified', lang)}
                      </span>
                      <span className={`bd ${bc}`}>
                        {l.score}/100 {tr('transparency', lang)}
                      </span>
                    </div>
                    <div className="row" style={{margin: '6px 0 0'}}>
                      <button
                        type="button"
                        className="btn g"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDelete(l.id);
                        }}
                      >
                        {tr('Remove', lang)}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
};
