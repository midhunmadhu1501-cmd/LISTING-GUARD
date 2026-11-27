import React, {useCallback, useEffect, useRef, useState} from 'react';
import {KYC_CHALLENGES} from '../data/seedData';
import {tr} from '../i18n/translations';
import type {Lang, UserSession} from '../types';

interface ChallengeItem {
  num?: string;
  text?: string;
}

interface VideoKycModalProps {
  open: boolean;
  lang: Lang;
  user: UserSession | null;
  token: string | null;
  onClose: () => void;
  onGoToListings: () => void;
  onUserRefreshed: (user: UserSession) => void;
  onRequireSignIn: () => void;
}

function pickRecorderMimeType(hasAudio: boolean): string | undefined {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) {
    return undefined;
  }
  const candidates = hasAudio
    ? [
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9,opus',
        'video/webm',
        'video/mp4',
      ]
    : [
        'video/webm;codecs=vp8',
        'video/webm;codecs=vp9',
        'video/webm',
        'video/mp4',
      ];
  return candidates.find((mime) => MediaRecorder.isTypeSupported(mime));
}

function blobToDataUrl(blob: Blob): Promise<string | undefined> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : undefined;
      resolve(result);
    };
    reader.onerror = () => resolve(undefined);
    reader.readAsDataURL(blob);
  });
}

function dataUrlToBlobUrl(dataUrl?: string): string | undefined {
  if (!dataUrl || !dataUrl.startsWith('data:video/')) return undefined;
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return undefined;
    const header = dataUrl.slice(5, commaIdx);
    const mime = header.split(';')[0] || 'video/webm';
    const b64 = dataUrl.slice(commaIdx + 1);
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return URL.createObjectURL(new Blob([bytes], {type: mime}));
  } catch {
    return undefined;
  }
}

export const VideoKycModal: React.FC<VideoKycModalProps> = ({
  open,
  lang,
  user,
  token,
  onClose,
  onGoToListings,
  onUserRefreshed,
  onRequireSignIn,
}) => {
  const [consent, setConsent] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [recording, setRecording] = useState(false);
  const [mode, setMode] = useState<'video' | 'demo'>('video');
  const [challenges, setChallenges] = useState<ChallengeItem[]>([]);
  const [stepIndex, setStepIndex] = useState(0);
  const [snapshot, setSnapshot] = useState<string | undefined>(undefined);
  const [recordedVideoData, setRecordedVideoData] = useState<string | undefined>(undefined);
  const [recordedBlobUrl, setRecordedBlobUrl] = useState<string | undefined>(undefined);
  const [savedBlobUrl, setSavedBlobUrl] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const stopPromiseRef = useRef<Promise<{dataUrl?: string; blobUrl?: string}> | null>(null);

  const stopCamera = useCallback(async () => {
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.requestData?.();
      } catch {
        // ignore requestData errors
      }
      try {
        rec.stop();
      } catch {
        // ignore recorder stop errors
      }
      if (stopPromiseRef.current) {
        const result = await stopPromiseRef.current;
        if (result.blobUrl) {
          setRecordedBlobUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return result.blobUrl;
          });
        }
        if (result.dataUrl) {
          setRecordedVideoData(result.dataUrl);
        }
      }
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null;
    }
    recorderRef.current = null;
    stopPromiseRef.current = null;
    setCameraActive(false);
    setRecording(false);
  }, []);

  useEffect(() => {
    if (!open) {
      void stopCamera();
      setSubmitting(false);
      setError('');
      setStatusMsg('');
    }
    return () => {
      void stopCamera();
    };
  }, [open, stopCamera]);

  // Convert saved server videoData into an Object URL for smooth playback
  useEffect(() => {
    const url = dataUrlToBlobUrl(user?.kyc?.videoData);
    setSavedBlobUrl(url);
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [user?.kyc?.videoData]);

  // Clean up recordedBlobUrl on unmount
  useEffect(() => {
    return () => {
      if (recordedBlobUrl) URL.revokeObjectURL(recordedBlobUrl);
    };
  }, [recordedBlobUrl]);

  // Bind live MediaStream once live <video> element mounts
  useEffect(() => {
    const el = liveVideoRef.current;
    const stream = streamRef.current;
    if (cameraActive && el && stream) {
      el.muted = true;
      el.srcObject = stream;
      void el.play().catch(() => {
        // handled by autoPlay + click gesture
      });
    }
  }, [cameraActive]);

  if (!open) return null;

  const kycStatus = user?.kyc?.status || 'none';
  const playbackVideoSrc = !cameraActive
    ? recordedBlobUrl || savedBlobUrl || recordedVideoData || user?.kyc?.videoData
    : undefined;

  const captureVideoSnapshot = (): string | undefined => {
    const vid = liveVideoRef.current;
    if (!vid || !vid.videoWidth || !vid.videoHeight) return undefined;
    try {
      const scale = Math.min(1, 320 / Math.max(vid.videoWidth, vid.videoHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(vid.videoWidth * scale);
      canvas.height = Math.round(vid.videoHeight * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) return undefined;
      ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.7);
    } catch {
      return undefined;
    }
  };

  const beginChallenges = (selectedMode: 'video' | 'demo') => {
    const num = String(1000 + Math.floor(Math.random() * 9000));
    const others = [...KYC_CHALLENGES].sort(() => Math.random() - 0.5).slice(0, 2);
    const list: ChallengeItem[] = [
      {num},
      {text: KYC_CHALLENGES[3]},
      {text: others.find((x) => x !== KYC_CHALLENGES[3]) || KYC_CHALLENGES[0]},
    ].sort(() => Math.random() - 0.5);

    setMode(selectedMode);
    setChallenges(list);
    setStepIndex(0);
    setSnapshot(undefined);
    setRecordedVideoData(undefined);
    setRecordedBlobUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return undefined;
    });
    setStatusMsg('');
  };

  const startRecorder = (stream: MediaStream) => {
    const hasAudio = stream.getAudioTracks().length > 0;
    const preferredMime = pickRecorderMimeType(hasAudio);
    const attemptCreate = (withMime: boolean): MediaRecorder => {
      const options: MediaRecorderOptions = {
        videoBitsPerSecond: 220_000,
        ...(withMime && preferredMime ? {mimeType: preferredMime} : {}),
      };
      return new MediaRecorder(stream, options);
    };

    let rec: MediaRecorder;
    try {
      rec = attemptCreate(true);
    } catch {
      rec = new MediaRecorder(stream);
    }

    chunksRef.current = [];
    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunksRef.current.push(ev.data);
      }
    };

    stopPromiseRef.current = new Promise((resolve) => {
      rec.onstop = async () => {
        if (chunksRef.current.length === 0) {
          resolve({});
          return;
        }
        const chunkType = chunksRef.current[0]?.type;
        const rawType = chunkType || rec.mimeType || preferredMime || 'video/webm';
        const cleanBlobType = rawType.split(';')[0] || 'video/webm';
        const blob = new Blob(chunksRef.current, {type: cleanBlobType});
        const blobUrl = URL.createObjectURL(blob);
        const dataUrl = await blobToDataUrl(blob);
        if (dataUrl && dataUrl.length > 5_400_000) {
          setError('Recorded video was over 5MB. Please keep it under 20s or redo KYC.');
        }
        resolve({
          blobUrl,
          dataUrl: dataUrl && dataUrl.length <= 5_400_000 ? dataUrl : undefined,
        });
      };
    });

    rec.start(250);
    recorderRef.current = rec;
    setRecording(true);
  };

  const handleStartCamera = async () => {
    if (!consent) {
      setError('Tick the consent box first.');
      return;
    }
    setError('');
    await stopCamera();

    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {width: {ideal: 480}, height: {ideal: 360}, facingMode: 'user'},
        audio: true,
      });
    } catch {
      try {
        stream = await navigator.mediaDevices.getUserMedia({video: true});
      } catch {
        setError('Camera unavailable here. You can run the demo without a camera.');
        return;
      }
    }

    const videoTrack = stream.getVideoTracks()[0];
    if (!videoTrack || videoTrack.readyState !== 'live') {
      stream.getTracks().forEach((t) => t.stop());
      setError('No active camera video track found. Try the camera-free demo.');
      return;
    }

    streamRef.current = stream;
    beginChallenges('video');
    setCameraActive(true);

    try {
      startRecorder(stream);
    } catch {
      recorderRef.current = null;
      stopPromiseRef.current = null;
      setRecording(false);
    }
  };

  const handleRunDemo = async () => {
    if (!consent) {
      setError('Tick the consent box first.');
      return;
    }
    setError('');
    await stopCamera();
    beginChallenges('demo');
  };

  const handleCompleteChallenge = async () => {
    if (mode === 'video' && cameraActive) {
      const frame = captureVideoSnapshot();
      if (frame) setSnapshot(frame);
    }
    const next = stepIndex + 1;
    setStepIndex(next);
    if (next >= 3) {
      await stopCamera();
    }
  };

  const handleSubmitReview = async () => {
    if (!token || !user || user.role !== 'h') {
      onRequireSignIn();
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const summary = challenges.map((c) =>
        c.num ? `Say number aloud: ${c.num}` : c.text || '',
      );
      const res = await fetch('/api/kyc/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mode,
          snapshot,
          videoData: recordedVideoData,
          challenges: summary,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not submit Video KYC.');
        return;
      }
      setStatusMsg('Submitted! An admin will review and approve your Video KYC.');
      onUserRefreshed(data.user);
    } catch {
      setError('Network error submitting Video KYC.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefreshStatus = async () => {
    if (!token) return;
    setRefreshing(true);
    try {
      const res = await fetch('/api/auth/me', {
        headers: {Authorization: `Bearer ${token}`},
      });
      const data = await res.json();
      if (res.ok && data.user) {
        onUserRefreshed(data.user);
      }
    } catch {
      // ignore
    } finally {
      setRefreshing(false);
    }
  };

  const handleRedo = async () => {
    if (!token) return;
    await stopCamera();
    try {
      const res = await fetch('/api/kyc/reset', {
        method: 'POST',
        headers: {Authorization: `Bearer ${token}`},
      });
      const data = await res.json();
      if (res.ok) {
        setChallenges([]);
        setStepIndex(0);
        setSnapshot(undefined);
        setRecordedVideoData(undefined);
        setRecordedBlobUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return undefined;
        });
        setStatusMsg('');
        onUserRefreshed(data.user);
      }
    } catch {
      // ignore
    }
  };

  const allDone = challenges.length === 3 && stepIndex >= 3;
  const currentChallenge = challenges[stepIndex];
  const hasVisibleVideo = cameraActive || Boolean(playbackVideoSrc);

  return (
    <div className="lgo" role="dialog" aria-modal="true" aria-label="Host Video KYC">
      <div className="kyc-modal-card">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 14,
          }}
        >
          <div>
            <h2 style={{margin: 0, fontSize: 22}}>{tr('Video KYC', lang)}</h2>
            <p className="sub" style={{margin: '2px 0 0'}}>
              Submit your Video KYC for admin approval to unlock host listing creation.
            </p>
          </div>
          <button type="button" className="ic" onClick={onClose}>
            ✕ Close
          </button>
        </div>

        <div className="grid">
          <div className="card" style={{animationDelay: '0s'}}>
            <div
              className={`fb ${
                kycStatus === 'approved'
                  ? 'ok-box'
                  : kycStatus === 'pending' || kycStatus === 'rejected'
                    ? 'warn-box'
                    : ''
              }`}
              style={{margin: '0 0 12px'}}
            >
              <span>
                {kycStatus === 'approved'
                  ? `${tr('Verified Host', lang)} ✓`
                  : kycStatus === 'pending'
                    ? `⏳ ${tr('Pending admin review', lang)}`
                    : kycStatus === 'rejected'
                      ? `✕ ${tr('KYC Rejected', lang)}${user?.kyc?.reviewNote ? ` — ${user.kyc.reviewNote}` : ''}`
                      : tr('Not verified yet', lang)}
              </span>
            </div>

            <div className={`vid ${cameraActive ? 'live on' : hasVisibleVideo ? 'on' : ''}`}>
              {cameraActive ? (
                <video
                  key="live-camera-video"
                  ref={liveVideoRef}
                  muted
                  playsInline
                  autoPlay
                  onLoadedMetadata={() => {
                    void liveVideoRef.current?.play().catch(() => {});
                  }}
                />
              ) : playbackVideoSrc ? (
                <video
                  key={playbackVideoSrc}
                  src={playbackVideoSrc}
                  controls
                  playsInline
                  preload="auto"
                />
              ) : (
                <div className="kph">
                  {mode === 'demo' && challenges.length > 0 ? '🧪 Demo check active' : '🎥'}
                </div>
              )}
              {cameraActive && recording && <div className="rec">● REC</div>}
            </div>

            {playbackVideoSrc && (
              <div className="sub" style={{margin: '-4px 0 8px'}}>
                Recorded verification clip ready for preview and admin review.
              </div>
            )}

            <label className="ck" style={{fontWeight: 400, margin: 0}}>
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              <span>I agree to record a short verification check for admin review.</span>
            </label>

            <div className="row">
              <button
                type="button"
                className="btn"
                disabled={kycStatus === 'pending' || kycStatus === 'approved'}
                onClick={() => void handleStartCamera()}
              >
                {tr('Start camera', lang)}
              </button>
              <button
                type="button"
                className="btn g"
                disabled={kycStatus === 'pending' || kycStatus === 'approved'}
                onClick={() => void handleRunDemo()}
              >
                {tr('Run demo without camera', lang)}
              </button>
            </div>

            {error && (
              <div className="sub" style={{color: 'var(--bad)', marginTop: 8}}>
                {error}
              </div>
            )}
          </div>

          <div className="card" style={{animationDelay: '0.05s'}}>
            <h2>{tr('Challenges', lang)}</h2>
            <p className="sub">Cover the ID number before showing your ID on camera.</p>

            {kycStatus === 'pending' ? (
              <div className="fb warn-box">
                <strong>⏳ Waiting for admin approval</strong>
                <div className="sub" style={{margin: '4px 0 0'}}>
                  Your Video KYC request has been sent to the Admin Panel. Once an admin
                  approves it, listing creation will unlock.
                </div>
              </div>
            ) : kycStatus === 'approved' ? (
              <div className="fb ok-box">
                <strong>✅ Video KYC Approved!</strong>
                <div className="sub" style={{margin: '4px 0 0'}}>
                  Your host account is verified and you can now post listings.
                </div>
              </div>
            ) : kycStatus === 'rejected' && challenges.length === 0 ? (
              <div className="fb warn-box">
                <strong>✕ Previous submission was rejected</strong>
                {user?.kyc?.reviewNote && (
                  <div className="sub" style={{margin: '4px 0 0'}}>
                    Reason: {user.kyc.reviewNote}
                  </div>
                )}
                <div className="sub" style={{margin: '4px 0 0'}}>
                  Click &ldquo;{tr('Redo KYC', lang)}&rdquo; below to submit a new check.
                </div>
              </div>
            ) : challenges.length === 0 ? (
              <div className="fb">
                Start your camera or run the camera-free demo to receive 3 quick verification
                prompts.
              </div>
            ) : allDone ? (
              <div className="lvl" style={{fontSize: 18, margin: '10px 0'}}>
                ✅ {tr('All challenges done!', lang)}
              </div>
            ) : (
              <div>
                <div className="lvl" style={{fontSize: 18}}>
                  {tr('Challenge', lang)} {stepIndex + 1}/3
                </div>
                <p style={{fontSize: 16, margin: '8px 0'}}>
                  {currentChallenge?.num ? (
                    <>
                      Say this number aloud: <b className="cd">{currentChallenge.num}</b>
                    </>
                  ) : (
                    currentChallenge?.text
                  )}
                </p>
              </div>
            )}

            <div className="prog">
              <i
                style={{
                  width: `${
                    kycStatus === 'approved' || kycStatus === 'pending'
                      ? 100
                      : (Math.min(stepIndex, 3) / 3) * 100
                  }%`,
                }}
              />
            </div>

            <div className="row">
              {kycStatus !== 'pending' && kycStatus !== 'approved' && !allDone && (
                <button
                  type="button"
                  className="btn"
                  disabled={challenges.length === 0}
                  onClick={() => void handleCompleteChallenge()}
                >
                  {tr('I did it ✓', lang)}
                </button>
              )}

              {kycStatus !== 'pending' && kycStatus !== 'approved' && allDone && (
                <button
                  type="button"
                  className="btn"
                  disabled={submitting}
                  onClick={() => void handleSubmitReview()}
                >
                  {submitting ? 'Submitting…' : tr('Submit for review', lang)}
                </button>
              )}

              {kycStatus === 'pending' && (
                <>
                  <button
                    type="button"
                    className="btn"
                    disabled={refreshing}
                    onClick={() => void handleRefreshStatus()}
                  >
                    {refreshing ? 'Checking…' : '↻ Check approval status'}
                  </button>
                  <button type="button" className="btn g" onClick={() => void handleRedo()}>
                    {tr('Redo KYC', lang)}
                  </button>
                </>
              )}

              {kycStatus === 'rejected' && (
                <button type="button" className="btn" onClick={() => void handleRedo()}>
                  {tr('Redo KYC', lang)}
                </button>
              )}

              {kycStatus === 'approved' && (
                <>
                  <button type="button" className="btn" onClick={onGoToListings}>
                    Go post a listing →
                  </button>
                  <button type="button" className="btn g" onClick={() => void handleRedo()}>
                    {tr('Redo KYC', lang)}
                  </button>
                </>
              )}
            </div>

            {statusMsg && (
              <div className="fb ok-box" style={{marginTop: 12}}>
                {statusMsg}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
