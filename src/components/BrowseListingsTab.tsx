import React from 'react';
import {tr} from '../i18n/translations';
import type {CloseCallReport, Lang, Listing, UserSession} from '../types';
import {isSafeImageSrc} from '../utils/safeImage';

interface BrowseListingsTabProps {
  lang: Lang;
  user: UserSession | null;
  token: string | null;
  listings: Listing[];
  reports: CloseCallReport[];
  onCheckListing: (listing: Listing) => void;
  onReportListing: (listing: Listing) => void;
  onListingRemoved: (id: string) => void;
  onSelectListing: (listing: Listing) => void;
}

export const BrowseListingsTab: React.FC<BrowseListingsTabProps> = ({
  lang,
  user,
  token,
  listings,
  reports,
  onCheckListing,
  onReportListing,
  onListingRemoved,
  onSelectListing,
}) => {
  const isRenter = !user || user.role === 'r';
  const isAdmin = user?.role === 'a';

  const openReportCount = (listingId: string) =>
    reports.filter(
      (r) => r.listingId === listingId && r.type === 'scam' && r.status !== 'dismissed',
    ).length;

  const handleAdminRemove = async (id: string) => {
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
    <section className="enter">
      <div className="card">
        <h2>{tr('Browse listings', lang)}</h2>
        <p className="sub">
          {tr(
            'Synthetic examples are demo data. Listings posted by hosts stay on this device only.',
            lang,
          )}
        </p>
        <div className="lg2">
          {listings.length === 0 ? (
            <p className="sub">{tr('No listings yet.', lang)}</p>
          ) : (
            listings.map((l, idx) => {
              const bc = l.score >= 70 ? 'o' : l.score >= 40 ? 'y' : 's';
              const reportCount = openReportCount(l.id);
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
                      {reportCount > 0 && (
                        <span className="bd s">
                          🚩 Reported ({reportCount})
                        </span>
                      )}
                      {l.syn ? <span className="bd y">{tr('Synthetic example', lang)}</span> : null}
                    </div>
                    <div className="row" style={{margin: '6px 0 0'}}>
                      {isRenter && (
                        <button
                          type="button"
                          className="btn g"
                          onClick={(e) => {
                            e.stopPropagation();
                            onCheckListing(l);
                          }}
                        >
                          {tr('Check this listing', lang)}
                        </button>
                      )}
                      {!isAdmin && (
                        <button
                          type="button"
                          className="btn g"
                          style={{color: 'var(--bad)'}}
                          onClick={(e) => {
                            e.stopPropagation();
                            onReportListing(l);
                          }}
                        >
                          🚩 Report
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          className="btn g"
                          style={{color: 'var(--bad)'}}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleAdminRemove(l.id);
                          }}
                        >
                          {tr('Remove', lang)}
                        </button>
                      )}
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
