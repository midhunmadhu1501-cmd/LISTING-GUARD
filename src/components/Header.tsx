import React from 'react';
import {tr} from '../i18n/translations';
import type {Lang, ThemeMode, UserSession} from '../types';

interface HeaderProps {
  user: UserSession | null;
  lang: Lang;
  theme: ThemeMode;
  onChangeLang: (lang: Lang) => void;
  onToggleTheme: () => void;
  onOpenKyc: () => void;
  onLogout: () => void;
  onOpenLogin: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  user,
  lang,
  theme,
  onChangeLang,
  onToggleTheme,
  onOpenKyc,
  onLogout,
  onOpenLogin,
}) => {
  const kycStatus = user?.kyc?.status || 'none';

  return (
    <header>
      <div className="logo">
        <i>🛡</i>
        <span>Listing Guard</span>
      </div>

      <nav>
        {user && (
          <span className="ic uc-chip" title={user.email}>
            {user.role === 'a' ? `🛡 Admin · ${user.email}` : user.email}
          </span>
        )}

        {user && user.role === 'h' && (
          <button
            type="button"
            className={`ic kyc-pill ${kycStatus === 'approved' ? 'verified' : 'pending'}`}
            onClick={onOpenKyc}
          >
            <span>
              {kycStatus === 'approved'
                ? '🎥 KYC Approved ✓'
                : kycStatus === 'pending'
                  ? '⏳ KYC Pending Review'
                  : kycStatus === 'rejected'
                    ? '✕ KYC Rejected — Redo'
                    : '🎥 Video KYC Required'}
            </span>
          </button>
        )}

        <div className="sw" aria-label="Language switch">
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

        <button
          type="button"
          className="ic"
          aria-label="Toggle light or dark theme"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          ◐
        </button>

        {user ? (
          <button type="button" className="ic" onClick={onLogout}>
            {tr('Log out', lang)}
          </button>
        ) : (
          <button type="button" className="ic" onClick={onOpenLogin}>
            Sign in
          </button>
        )}
      </nav>
    </header>
  );
};
