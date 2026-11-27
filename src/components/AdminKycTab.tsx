import React, {useCallback, useEffect, useState} from 'react';
import {tr} from '../i18n/translations';
import type {CloseCallReport, KycRequestRecord, Lang, Listing} from '../types';
import {isSafeImageSrc} from '../utils/safeImage';

interface AdminKycTabProps {
  lang: Lang;
  token: string | null;
  listings: Listing[];
  reports: CloseCallReport[];
  onListingRemoved: (id: string) => void;
  onReportDismissed: (reportId: string) => void;
  onSelectListing: (listing: Listing) => void;
}

const KycVideoPlayer: React.FC<{dataUrl: string; snapshot?: string; email: string}> = ({
  dataUrl,
  snapshot,
  email,
}) => {
  const [blobUrl, setBlobUrl] = useState<string | undefined>(undefined);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!dataUrl.startsWith('data:video/')) {
      setBlobUrl(undefined);
      return;
    }
    try {
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx === -1) return;
      const header = dataUrl.slice(5, commaIdx);
      const mime = header.split(';')[0] || 'video/webm';
      const b64 = dataUrl.slice(commaIdx + 1);
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      const url = URL.createObjectURL(new Blob([bytes], {type: mime}));
      setBlobUrl(url);
      return () => URL.revokeObjectURL(url);
    } catch {
      setBlobUrl(undefined);
    }
  }, [dataUrl]);

  if (failed && snapshot) {
    return (
      <img
        src={snapshot}
        alt={`KYC snapshot for ${email}`}
        referrerPolicy="no-referrer"
        style={{
          width: 112,
          height: 84,
          objectFit: 'cover',
          borderRadius: 10,
          border: '1px solid var(--line)',
        }}
      />
    );
  }

  return (
    <video
      key={blobUrl || dataUrl}
      src={blobUrl || dataUrl}
      controls
      playsInline
      preload="auto"
      onError={() => setFailed(true)}
      style={{
        width: 240,
        maxWidth: '100%',
        aspectRatio: '4 / 3',
        objectFit: 'cover',
        borderRadius: 10,
        border: '1px solid var(--line)',
        background: '#000',
        display: 'block',
      }}
    />
  );
};

export const AdminKycTab: React.FC<AdminKycTabProps> = ({
  lang,
  token,
  listings,
  reports,
  onListingRemoved,
  onReportDismissed,
  onSelectListing,
}) => {
  const [requests, setRequests] = useState<KycRequestRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyEmail, setBusyEmail] = useState<string | null>(null);
  const [busyReportId, setBusyReportId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const fetchRequests = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/admin/kyc', {
        headers: {Authorization: `Bearer ${token}`},
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not load KYC requests.');
        return;
      }
      setRequests(data.requests || []);
    } catch {
      setError('Network error while loading KYC requests.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void fetchRequests();
  }, [fetchRequests]);

  const handleDecision = async (email: string, decision: 'approved' | 'rejected') => {
    if (!token) return;
    setBusyEmail(email);
    setError('');
    try {
      const res = await fetch(`/api/admin/kyc/${encodeURIComponent(email)}/decision`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          decision,
          note: notes[email] || '',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not update KYC decision.');
        return;
      }
      setRequests((prev) =>
        prev.map((item) => (item.email === email ? data.request : item)),
      );
    } catch {
      setError('Network error submitting decision.');
    } finally {
      setBusyEmail(null);
    }
  };

  const handleRemoveListing = async (id: string, reportId?: string) => {
    if (!token) return;
    if (reportId) setBusyReportId(reportId);
    setError('');
    try {
      const res = await fetch(`/api/listings/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {Authorization: `Bearer ${token}`},
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not remove listing.');
        return;
      }
      onListingRemoved(id);
    } catch {
      setError('Network error while removing listing.');
    } finally {
      setBusyReportId(null);
    }
  };

  const handleDismissReport = async (reportId: string) => {
    if (!token) return;
    setBusyReportId(reportId);
    try {
      const res = await fetch(`/api/admin/reports/${encodeURIComponent(reportId)}/dismiss`, {
        method: 'POST',
        headers: {Authorization: `Bearer ${token}`},
      });
      if (res.ok) {
        onReportDismissed(reportId);
      }
    } catch {
      // ignore
    } finally {
      setBusyReportId(null);
    }
  };

  const counts = {
    all: requests.length,
    pending: requests.filter((r) => r.status === 'pending').length,
    approved: requests.filter((r) => r.status === 'approved').length,
    rejected: requests.filter((r) => r.status === 'rejected').length,
  };

  const visibleRequests =
    filter === 'all' ? requests : requests.filter((r) => r.status === filter);

  const reportedListingReports = reports.filter((r) => r.listingId || r.type === 'scam');

  return (
    <section className="enter" style={{display: 'grid', gap: 16}}>
      <div className="card">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h2>{tr('KYC Requests', lang)}</h2>
            <p className="sub" style={{marginBottom: 0}}>
              Review host Video KYC submissions and approve or reject them to control listing access.
            </p>
          </div>
          <button
            type="button"
            className="btn g"
            disabled={loading}
            onClick={() => void fetchRequests()}
          >
            {loading ? 'Refreshing…' : '↻ Refresh queue'}
          </button>
        </div>

        <div className="row" style={{marginTop: 14}}>
          {(['all', 'pending', 'approved', 'rejected'] as const).map((key) => (
            <button
              key={key}
              type="button"
              className={`pl ${filter === key ? 'on' : ''}`}
              onClick={() => setFilter(key)}
            >
              {key === 'all'
                ? `All (${counts.all})`
                : key === 'pending'
                  ? `Pending (${counts.pending})`
                  : key === 'approved'
                    ? `Approved (${counts.approved})`
                    : `Rejected (${counts.rejected})`}
            </button>
          ))}
        </div>

        {error && (
          <div className="fb warn-box" style={{marginTop: 12}}>
            {error}
          </div>
        )}

        <div style={{marginTop: 14, display: 'grid', gap: 12}}>
          {visibleRequests.length === 0 ? (
            <div className="fb">
              {loading
                ? 'Loading KYC requests…'
                : 'No Video KYC requests in this queue yet.'}
            </div>
          ) : (
            visibleRequests.map((req) => {
              const badgeClass =
                req.status === 'approved' ? 'o' : req.status === 'rejected' ? 's' : 'y';
              return (
                <div key={req.email} className="rp" style={{margin: 0}}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: 12,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <span className={`bd ${badgeClass}`}>
                        {req.status === 'pending'
                          ? '⏳ Pending'
                          : req.status === 'approved'
                            ? '✓ Approved'
                            : '✕ Rejected'}
                      </span>
                      <span className="bd y">
                        {req.mode === 'video' ? '🎥 Live Camera' : '🧪 Demo Mode'}
                      </span>
                      <strong style={{display: 'block', marginTop: 4, fontSize: 15}}>
                        {req.email}
                      </strong>
                      <small>
                        Submitted: {new Date(req.ts).toLocaleString()}
                        {req.reviewedAt
                          ? ` · Reviewed: ${new Date(req.reviewedAt).toLocaleString()}`
                          : ''}
                      </small>
                    </div>

                    {req.videoData ? (
                      <KycVideoPlayer
                        dataUrl={req.videoData}
                        snapshot={req.snapshot}
                        email={req.email}
                      />
                    ) : req.snapshot ? (
                      <img
                        src={req.snapshot}
                        alt={`KYC snapshot for ${req.email}`}
                        referrerPolicy="no-referrer"
                        style={{
                          width: 112,
                          height: 84,
                          objectFit: 'cover',
                          borderRadius: 10,
                          border: '1px solid var(--line)',
                        }}
                      />
                    ) : null}
                  </div>

                  {req.challenges && req.challenges.length > 0 && (
                    <div style={{marginTop: 8}}>
                      <small style={{display: 'block', marginBottom: 4}}>
                        Completed challenges:
                      </small>
                      <ul style={{margin: 0, paddingLeft: 18, fontSize: 13}}>
                        {req.challenges.map((c, idx) => (
                          <li key={idx}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {req.reviewNote && (
                    <div style={{marginTop: 8, fontSize: 13}}>
                      <strong>Reviewer note:</strong> {req.reviewNote}
                    </div>
                  )}

                  <div style={{marginTop: 10}}>
                    <div className="vf">
                      <input
                        type="text"
                        placeholder="Optional review note or rejection reason…"
                        value={notes[req.email] ?? req.reviewNote ?? ''}
                        onChange={(e) =>
                          setNotes((prev) => ({...prev, [req.email]: e.target.value}))
                        }
                      />
                    </div>
                  </div>

                  <div className="row" style={{marginTop: 10}}>
                    <button
                      type="button"
                      className="btn"
                      disabled={busyEmail === req.email || req.status === 'approved'}
                      onClick={() => void handleDecision(req.email, 'approved')}
                    >
                      {busyEmail === req.email
                        ? 'Saving…'
                        : req.status === 'approved'
                          ? 'Approved ✓'
                          : tr('Approve KYC', lang) + ' ✓'}
                    </button>
                    <button
                      type="button"
                      className="btn g"
                      style={{color: 'var(--bad)'}}
                      disabled={busyEmail === req.email || req.status === 'rejected'}
                      onClick={() => void handleDecision(req.email, 'rejected')}
                    >
                      {req.status === 'rejected'
                        ? 'Rejected ✕'
                        : tr('Reject KYC', lang) + ' ✕'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="card">
        <h2>Close Call Reported Listings</h2>
        <p className="sub">
          Remove any listing flagged through Close Call reports or dismiss false reports.
        </p>
        {reportedListingReports.length === 0 ? (
          <div className="fb">No Close Call reports submitted yet.</div>
        ) : (
          <div style={{display: 'grid', gap: 10}}>
            {reportedListingReports.map((r, idx) => {
              const stillExists = r.listingId
                ? listings.some((l) => l.id === r.listingId)
                : false;
              return (
                <div key={r.id || idx} className="rp" style={{margin: 0}}>
                  <div>
                    <span className={`bd ${r.type === 'scam' ? 's' : 'o'}`}>
                      {r.type === 'scam' ? 'Attempted scam' : 'Good experience'}
                    </span>
                    {r.listingTitle && (
                      <span className="bd y">🏠 {r.listingTitle}</span>
                    )}
                    {r.status === 'removed' || (r.listingId && !stillExists) ? (
                      <span className="bd o">Listing removed ✓</span>
                    ) : r.status === 'dismissed' ? (
                      <span className="bd y">Dismissed</span>
                    ) : r.listingId && r.type === 'scam' ? (
                      <span className="bd s">Needs review</span>
                    ) : null}
                  </div>
                  <small style={{display: 'block', marginTop: 4}}>
                    {r.area || 'No area'}
                    {r.flags.length ? ` · ${r.flags.join(', ')}` : ''}
                  </small>
                  <div style={{marginTop: 6}}>{r.txt}</div>
                  {r.listingId && r.type === 'scam' && stillExists && r.status !== 'dismissed' && (
                    <div className="row" style={{marginTop: 10}}>
                      <button
                        type="button"
                        className="btn"
                        style={{background: 'var(--bad)'}}
                        disabled={busyReportId === r.id}
                        onClick={() => void handleRemoveListing(r.listingId!, r.id)}
                      >
                        {busyReportId === r.id ? 'Removing…' : 'Remove reported listing'}
                      </button>
                      {r.id && (
                        <button
                          type="button"
                          className="btn g"
                          disabled={busyReportId === r.id}
                          onClick={() => void handleDismissReport(r.id!)}
                        >
                          Dismiss report
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="card">
        <h2>All Active Listings Moderation</h2>
        <p className="sub">All visible host and demo listings across Browse.</p>
        {listings.length === 0 ? (
          <p className="sub">No active listings.</p>
        ) : (
          <div className="lg2">
            {listings.map((l, idx) => (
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
                  <small>
                    {l.area}
                    {l.owner ? ` · ${l.owner}` : ''}
                  </small>
                  <div>₹{Number(l.rent).toLocaleString('en-IN')} / month</div>
                  <div className="row" style={{margin: '6px 0 0'}}>
                    <button
                      type="button"
                      className="btn g"
                      style={{color: 'var(--bad)'}}
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleRemoveListing(l.id);
                      }}
                    >
                      {tr('Remove', lang)}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
