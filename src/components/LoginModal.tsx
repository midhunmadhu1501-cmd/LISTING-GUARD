import React, {useEffect, useRef, useState} from 'react';
import {tr} from '../i18n/translations';
import type {Lang, Role, UserSession} from '../types';

interface LoginModalProps {
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  onAuthenticated: (token: string, user: UserSession) => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  lang,
  onChangeLang,
  onAuthenticated,
}) => {
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [role, setRole] = useState<Role>('r');
  const [email, setEmail] = useState('');
  const [passcode, setPasscode] = useState('');
  const [adminConfigured, setAdminConfigured] = useState<boolean | null>(null);
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [deliveryInfo, setDeliveryInfo] = useState<{
    delivery: 'email' | 'demo';
    demoCode?: string;
  } | null>(null);
  const [otpToken, setOtpToken] = useState('');

  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    if (role !== 'a') return;
    let cancelled = false;
    fetch('/api/admin/bootstrap-status')
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) {
          setAdminConfigured(Boolean(data.configured));
        }
      })
      .catch(() => {
        if (!cancelled) setAdminConfigured(true);
      });
    return () => {
      cancelled = true;
    };
  }, [role]);

  const sendOtp = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setError('Enter a valid email address.');
      return;
    }

    setError('');
    setSending(true);
    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({email: cleanEmail, role}),
      });
      const text = await res.text();
      let data: Record<string, any> = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        setError(`Server error (HTTP ${res.status}). Check API deployment.`);
        return;
      }
      if (!res.ok) {
        setError(data.error || `Could not send verification code (HTTP ${res.status}).`);
        return;
      }

      setDeliveryInfo({
        delivery: data.delivery,
        demoCode: data.demoCode,
      });
      setOtpToken(typeof data.otpToken === 'string' ? data.otpToken : '');
      setDigits(['', '', '', '', '', '']);
      setStep('otp');
      setCooldown(30);
      setTimeout(() => otpRefs.current[0]?.focus(), 40);
    } catch {
      setError('Network error while sending code.');
    } finally {
      setSending(false);
    }
  };

  const verifyOtp = async () => {
    const code = digits.join('');
    if (code.length < 6) {
      setError('Enter all 6 digits.');
      return;
    }

    setError('');
    setVerifying(true);
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          code,
          otpToken,
          role,
        }),
      });
      const text = await res.text();
      let data: Record<string, any> = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        setError(`Server error (HTTP ${res.status}). Check API deployment.`);
        return;
      }
      if (!res.ok) {
        setError(data.error || `Verification failed (HTTP ${res.status}).`);
        return;
      }
      onAuthenticated(data.token, data.user);
    } catch {
      setError('Network error while verifying code.');
    } finally {
      setVerifying(false);
    }
  };

  const submitAdminAuth = async () => {
    if (adminConfigured === null) return;
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setError('Enter a valid admin email address.');
      return;
    }
    if (!passcode) {
      setError('Enter the admin passcode.');
      return;
    }

    setError('');
    setVerifying(true);
    try {
      const endpoint = adminConfigured ? '/api/admin/login' : '/api/admin/bootstrap';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({email: cleanEmail, passcode}),
      });
      const text = await res.text();
      let data: Record<string, any> = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        setError(`Server error (HTTP ${res.status}). Check API deployment.`);
        return;
      }
      if (!res.ok) {
        setError(data.error || `Admin sign-in failed (HTTP ${res.status}).`);
        return;
      }
      onAuthenticated(data.token, data.user);
    } catch {
      setError('Network error during admin sign-in.');
    } finally {
      setVerifying(false);
    }
  };

  const handleDigitChange = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, '').slice(-1);
    const next = [...digits];
    next[index] = clean;
    setDigits(next);
    if (clean && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
    if (e.key === 'Enter') {
      void verifyOtp();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const next = ['', '', '', '', '', ''];
    pasted.split('').forEach((char, idx) => {
      next[idx] = char;
    });
    setDigits(next);
    otpRefs.current[Math.min(pasted.length, 5)]?.focus();
  };

  return (
    <div className="lgo">
      <div className="lgc">
        <div className="sw" style={{width: 'max-content', margin: '0 0 14px auto'}}>
          {(['en', 'hi', 'mr'] as Lang[]).map((code) => (
            <button
              key={code}
              type="button"
              className={lang === code ? 'on' : ''}
              onClick={() => onChangeLang(code)}
            >
              {code === 'en' ? 'EN' : code === 'hi' ? 'हिं' : 'मरा'}
            </button>
          ))}
        </div>

        <h2 style={{margin: '0 0 4px', fontSize: 22}}>
          {role === 'a'
            ? adminConfigured === false
              ? 'Admin Initial Setup'
              : 'Admin Sign In'
            : tr('Sign in to Listing Guard', lang)}
        </h2>
        <p className="sub">
          {role === 'a'
            ? adminConfigured === false
              ? 'Claim the single admin account with your email and a passcode (min 8 characters).'
              : 'Sign in with the registered admin email and passcode.'
            : tr('Use your email. We verify it with a one-time code.', lang)}
        </p>

        {step === 'email' ? (
          <div>
            {role !== 'a' && (
              <div className="row" style={{margin: '0 0 6px'}}>
                <button
                  type="button"
                  className={`pl ${role === 'r' ? 'on' : ''}`}
                  onClick={() => {
                    setRole('r');
                    setError('');
                  }}
                >
                  {tr('I’m a renter', lang)}
                </button>
                <button
                  type="button"
                  className={`pl ${role === 'h' ? 'on' : ''}`}
                  onClick={() => {
                    setRole('h');
                    setError('');
                  }}
                >
                  {tr('I’m a host', lang)}
                </button>
              </div>
            )}

            <label className="field-label" htmlFor="login-email">
              {role === 'a' ? 'Admin Email' : tr('Email', lang)}
            </label>
            <div className="vf">
              <input
                id="login-email"
                type="text"
                inputMode="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    if (role === 'a') void submitAdminAuth();
                    else void sendOtp();
                  }
                }}
              />
            </div>

            {role === 'a' ? (
              <>
                <label className="field-label" htmlFor="admin-passcode">
                  {adminConfigured === false ? 'Create Admin Passcode' : 'Admin Passcode'}
                </label>
                <div className="vf">
                  <input
                    id="admin-passcode"
                    type="password"
                    autoComplete={adminConfigured === false ? 'new-password' : 'current-password'}
                    placeholder={
                      adminConfigured === false
                        ? 'At least 8 characters'
                        : 'Enter admin passcode'
                    }
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void submitAdminAuth();
                    }}
                  />
                </div>
                <div className="row">
                  <button
                    type="button"
                    className="btn"
                    disabled={verifying || adminConfigured === null}
                    onClick={() => void submitAdminAuth()}
                  >
                    {verifying
                      ? 'Signing in…'
                      : adminConfigured === false
                        ? 'Claim Admin & Sign In →'
                        : 'Sign in as Admin →'}
                  </button>
                </div>
                <button
                  type="button"
                  className="lk"
                  onClick={() => {
                    setRole('r');
                    setPasscode('');
                    setError('');
                  }}
                >
                  ← Back to Renter / Host sign in
                </button>
              </>
            ) : (
              <>
                <div className="row">
                  <button
                    type="button"
                    className="btn"
                    disabled={sending}
                    onClick={() => void sendOtp()}
                  >
                    {sending ? 'Sending…' : tr('Send code →', lang)}
                  </button>
                </div>
                <button
                  type="button"
                  className="lk"
                  onClick={() => {
                    setRole('a');
                    setError('');
                  }}
                >
                  Admin sign in →
                </button>
              </>
            )}
          </div>
        ) : (
          <div>
            <p className="sub">{tr('Enter the 6-digit code sent to your email.', lang)}</p>

            {deliveryInfo && (
              <div className="fb">
                {deliveryInfo.delivery === 'email' ? (
                  <>
                    <b>📧 Code sent to {email.trim().toLowerCase()}</b>
                    <div className="sub" style={{margin: '4px 0 0'}}>
                      Check your inbox and spam folder.
                    </div>
                  </>
                ) : (
                  <>
                    <b>📧 Demo inbox</b>
                    <div style={{fontSize: 12, color: 'var(--mut)', marginTop: 2}}>
                      To: {email.trim().toLowerCase()}
                    </div>
                    <div style={{marginTop: 6}}>
                      Your Listing Guard code is{' '}
                      <b className="cd">{deliveryInfo.demoCode}</b> (valid for 5 minutes)
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="otp" onPaste={handlePaste}>
              {digits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    otpRefs.current[idx] = el;
                  }}
                  maxLength={1}
                  inputMode="numeric"
                  aria-label={`OTP digit ${idx + 1}`}
                  value={digit}
                  onChange={(e) => handleDigitChange(idx, e.target.value)}
                  onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                />
              ))}
            </div>

            <div className="row" style={{marginTop: 0}}>
              <button
                type="button"
                className="btn"
                disabled={verifying}
                onClick={() => void verifyOtp()}
              >
                {verifying ? 'Verifying…' : tr('Verify & sign in', lang)}
              </button>
              <button
                type="button"
                className="btn g"
                disabled={cooldown > 0 || sending}
                onClick={() => void sendOtp()}
              >
                {cooldown > 0
                  ? `${tr('Resend in', lang)} ${cooldown}s`
                  : tr('Resend code', lang)}
              </button>
            </div>

            <button
              type="button"
              className="lk"
              onClick={() => {
                setStep('email');
                setError('');
                setDeliveryInfo(null);
              }}
            >
              {tr('Change email', lang)}
            </button>
          </div>
        )}

        {error && (
          <div className="sub" style={{color: 'var(--bad)', margin: '10px 0 0'}}>
            {error}
          </div>
        )}
      </div>
    </div>
  );
};
