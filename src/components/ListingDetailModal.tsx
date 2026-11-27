import React, {useEffect, useState} from 'react';
import {tr} from '../i18n/translations';
import type {CloseCallReport, Lang, Listing, UserSession} from '../types';
import {isSafeImageSrc} from '../utils/safeImage';

interface ListingDetailModalProps {
  listing: Listing | null;
  lang: Lang;
  user: UserSession | null;
  token: string | null;
  reports: CloseCallReport[];
  onClose: () => void;
  onCheckListing: (listing: Listing) => void;
  onReportListing: (listing: Listing) => void;
  onListingRemoved: (id: string) => void;
}

export const ListingDetailModal: React.FC<ListingDetailModalProps> = ({
  listing,
  lang,
  user,
  token,
  reports,
  onClose,
  onCheckListing,
  onReportListing,
  onListingRemoved,
}) => {
  const [photoIndex, setPhotoIndex] = useState(0);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    setPhotoIndex(0);
    setRemoving(false);
  }, [listing?.id]);

  useEffect(() => {
    if (!listing) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [listing, onClose]);

  if (!listing) return null;

  const validPhotos = (listing.photos || []).filter((p) => isSafeImageSrc(p));
  const activePhoto = validPhotos[photoIndex] || validPhotos[0];
  const isRenter = !user || user.role === 'r';
  const isAdmin = user?.role === 'a';
  const isOwner = Boolean(user && listing.owner && user.email === listing.owner);
  const bc = listing.score >= 70 ? 'o' : listing.score >= 40 ? 'y' : 's';
  const reportCount = reports.filter(
    (r) => r.listingId === listing.id && r.type === 'scam' && r.status !== 'dismissed',
  ).length;

  const handleRemove = async () => {
    if (!token || (!isAdmin && !isOwner)) return;
    setRemoving(true);
    try {
      const res = await fetch(`/api/listings/${encodeURIComponent(listing.id)}`, {
        method: 'DELETE',
        headers: {Authorization: `Bearer ${token}`},
      });
      if (res.ok) {
        onListingRemoved(listing.id);
        onClose();
      }
    } catch {
      // ignore
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div
      className="lgo"
      role="dialog"
      aria-modal="true"
      aria-label={listing.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="listing-modal-card">
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 14,
          }}
        >
          <div>
            <h2 style={{margin: 0, fontSize: 22}}>{listing.title}</h2>
            <p className="sub" style={{margin: '4px 0 0'}}>
              📍 {listing.area}
              {!listing.syn && listing.owner ? ` · Host: ${listing.owner}` : ''}
            </p>
          </div>
          <button type="button" className="ic" onClick={onClose}>
            ✕ Close
          </button>
        </div>

        {activePhoto ? (
          <img
            src={activePhoto}
            alt={listing.title}
            className="listing-hero-img"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div
            className="ph"
            style={{
              height: 220,
              borderRadius: 16,
              fontSize: 54,
            }}
          >
            🏠
          </div>
        )}

        {validPhotos.length > 1 && (
          <div className="listing-thumbs">
            {validPhotos.map((src, idx) => (
              <button
                key={`${listing.id}-photo-${idx}`}
                type="button"
                className={idx === photoIndex ? 'on' : ''}
                onClick={() => setPhotoIndex(idx)}
                aria-label={`Photo ${idx + 1}`}
              >
                <img
                  src={src}
                  alt={`${listing.title} preview ${idx + 1}`}
                  referrerPolicy="no-referrer"
                />
              </button>
            ))}
          </div>
        )}

        <div style={{marginTop: 14}}>
          <span className={`bd ${listing.kyc ? 'o' : 'y'}`}>
            {listing.kyc ? tr('🎥 Video KYC Verified', lang) : tr('Not KYC verified', lang)}
          </span>
          <span className={`bd ${bc}`}>
            {listing.score}/100 {tr('transparency', lang)}
          </span>
          {reportCount > 0 && (
            <span className="bd s">🚩 Reported ({reportCount})</span>
          )}
          {listing.syn ? <span className="bd y">{tr('Synthetic example', lang)}</span> : null}
        </div>

        <div className="listing-specs">
          <div className="spec-box">
            <small>{tr('Monthly rent (₹)', lang)}</small>
            <b>
              ₹{Number(listing.rent).toLocaleString('en-IN')} / {tr('per month', lang)}
            </b>
          </div>
          <div className="spec-box">
            <small>{tr('Deposit', lang)}</small>
            <b>
              {listing.dep} {tr('months', lang)}
            </b>
          </div>
          <div className="spec-box">
            <small>{tr('Lock-in period', lang)}</small>
            <b>
              {listing.lock} {tr('months', lang)}
            </b>
          </div>
          <div className="spec-box">
            <small>Extra charges</small>
            <b>{listing.extras || 'None listed'}</b>
          </div>
        </div>

        <div className="fb" style={{marginTop: 0}}>
          <strong style={{display: 'block', marginBottom: 4}}>{tr('Description', lang)}</strong>
          <div style={{lineHeight: 1.55}}>
            {listing.desc || 'No additional description provided.'}
          </div>
        </div>

        <div className="row">
          {isRenter && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                onCheckListing(listing);
                onClose();
              }}
            >
              {tr('Check this listing', lang)} →
            </button>
          )}
          {!isAdmin && (
            <button
              type="button"
              className="btn g"
              style={{color: 'var(--bad)'}}
              onClick={() => {
                onReportListing(listing);
                onClose();
              }}
            >
              🚩 Report via Close Call
            </button>
          )}
          {(isAdmin || isOwner) && (
            <button
              type="button"
              className="btn g"
              style={{color: 'var(--bad)'}}
              disabled={removing}
              onClick={() => void handleRemove()}
            >
              {removing ? 'Removing…' : tr('Remove', lang)}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
