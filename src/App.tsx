import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {AdminKycTab} from './components/AdminKycTab';
import {AnalyzerTab} from './components/AnalyzerTab';
import {BrowseListingsTab} from './components/BrowseListingsTab';
import {CloseCallsTab} from './components/CloseCallsTab';
import {Header} from './components/Header';
import {HostCheckTab} from './components/HostCheckTab';
import {ListingDetailModal} from './components/ListingDetailModal';
import {LoginModal} from './components/LoginModal';
import {MyListingsTab} from './components/MyListingsTab';
import {SpotScamTab} from './components/SpotScamTab';
import {TrendsTab} from './components/TrendsTab';
import {VerifyVisitTab} from './components/VerifyVisitTab';
import {VideoKycModal} from './components/VideoKycModal';
import {SEED_LISTINGS} from './data/seedData';
import {tr} from './i18n/translations';
import type {
  CloseCallReport,
  Lang,
  Listing,
  Role,
  TabId,
  ThemeMode,
  UserSession,
} from './types';

interface TabConfig {
  id: TabId;
  label: string;
  roles: Array<Role>;
}

const TABS: TabConfig[] = [
  {id: 'a', label: 'Analyzer', roles: ['r']},
  {id: 'ml', label: 'My Listings', roles: ['h']},
  {id: 'adm', label: 'KYC Requests', roles: ['a']},
  {id: 'bl', label: 'Browse', roles: ['r', 'h', 'a']},
  {id: 'v', label: 'Verify & Visit', roles: ['r']},
  {id: 'ho', label: 'Host Check', roles: ['h']},
  {id: 'tr', label: 'Trends', roles: ['r', 'h']},
  {id: 'clc', label: 'Close Calls', roles: ['r', 'h']},
  {id: 's', label: 'Spot-the-Scam', roles: ['r']},
];

const HERO_WORDS_EN = [
  {text: 'Don’t', grad: false},
  {text: 'pay', grad: false},
  {text: 'a', grad: false},
  {text: 'token', grad: false},
  {text: 'until', grad: false},
  {text: 'you’ve', grad: false},
  {text: 'checked', grad: true},
  {text: 'the', grad: true},
  {text: 'listing.', grad: true},
];

export default function App() {
  const [lang, setLang] = useState<Lang>('en');
  const [theme, setTheme] = useState<ThemeMode>(() =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light',
  );
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserSession | null>(null);
  const [showLogin, setShowLogin] = useState(true);
  const [showKycModal, setShowKycModal] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>('a');
  const [listings, setListings] = useState<Listing[]>([]);
  const [removedSeedIds, setRemovedSeedIds] = useState<string[]>([]);
  const [reports, setReports] = useState<CloseCallReport[]>([]);
  const [selectedListing, setSelectedListing] = useState<Listing | null>(null);
  const [analyzerPrefill, setAnalyzerPrefill] = useState<{
    txt: string;
    lnk: string;
    trm: string;
    key: number;
  } | null>(null);
  const [reportPrefill, setReportPrefill] = useState<{
    id: string;
    title: string;
    area: string;
    key: number;
  } | null>(null);

  const glowRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({});
  const [pillStyle, setPillStyle] = useState<{width: number; left: number}>({
    width: 0,
    left: 0,
  });

  const currentRole: Role = user?.role || 'r';
  const visibleTabs = TABS.filter((tab) => tab.roles.includes(currentRole));

  const allActiveListings = useMemo(
    () => [
      ...listings,
      ...SEED_LISTINGS.filter((s) => !removedSeedIds.includes(s.id)),
    ],
    [listings, removedSeedIds],
  );

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (glowRef.current) {
        glowRef.current.style.left = `${e.clientX}px`;
        glowRef.current.style.top = `${e.clientY}px`;
      }
      const target = e.target as HTMLElement | null;
      const card = target?.closest?.('.card') as HTMLElement | null;
      if (card) {
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${e.clientX - rect.left}px`);
        card.style.setProperty('--my', `${e.clientY - rect.top}px`);
      }
    };
    document.addEventListener('pointermove', handlePointerMove);
    return () => document.removeEventListener('pointermove', handlePointerMove);
  }, []);

  const loadListingsAndReports = useCallback(async () => {
    try {
      const [listingsRes, reportsRes] = await Promise.all([
        fetch('/api/listings'),
        fetch('/api/reports'),
      ]);
      if (listingsRes.ok) {
        const data = await listingsRes.json();
        setListings(data.listings || []);
        setRemovedSeedIds(data.removedSeedIds || []);
      }
      if (reportsRes.ok) {
        const data = await reportsRes.json();
        setReports(data.reports || []);
      }
    } catch {
      // ignore initial fetch errors
    }
  }, []);

  useEffect(() => {
    void loadListingsAndReports();
  }, [loadListingsAndReports]);

  const handleLogout = useCallback(() => {
    setToken(null);
    setUser(null);
    setShowKycModal(false);
    setShowLogin(true);
    setActiveTab('a');
  }, []);

  const refreshCurrentUser = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/auth/me', {
        headers: {Authorization: `Bearer ${token}`},
      });
      if (res.status === 401) {
        handleLogout();
        return;
      }
      if (res.ok) {
        const data = await res.json();
        if (data?.user) {
          setUser(data.user);
        }
      }
    } catch {
      // ignore transient network errors
    }
  }, [token, handleLogout]);

  useEffect(() => {
    if (!token || !user || user.role !== 'h') return;
    if (activeTab !== 'ml' && activeTab !== 'ho') return;
    void refreshCurrentUser();
  }, [activeTab, token, user?.role, refreshCurrentUser]);

  useEffect(() => {
    if (!token || !user || user.role !== 'h' || user.kyc?.status !== 'pending') return;
    const onFocus = () => {
      void refreshCurrentUser();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [token, user, refreshCurrentUser]);

  const updatePill = useCallback(() => {
    const el = tabRefs.current[activeTab];
    if (el && el.offsetWidth) {
      setPillStyle({
        width: el.offsetWidth,
        left: el.offsetLeft - 5,
      });
    }
  }, [activeTab]);

  useEffect(() => {
    const timer = window.setTimeout(updatePill, 30);
    window.addEventListener('resize', updatePill);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', updatePill);
    };
  }, [updatePill, lang, currentRole]);

  const handleAuthenticated = (nextToken: string, nextUser: UserSession) => {
    setToken(nextToken);
    setUser(nextUser);
    setShowLogin(false);
    setActiveTab(nextUser.role === 'h' ? 'ml' : nextUser.role === 'a' ? 'adm' : 'a');
  };

  const handleCheckListingInAnalyzer = (listing: Listing) => {
    setAnalyzerPrefill({
      txt: `${listing.title}. ${listing.desc}`,
      lnk: '',
      trm: `Rent ₹${listing.rent}. Deposit ${listing.dep} months. Lock-in ${listing.lock} months. ${listing.extras || ''}`,
      key: Date.now(),
    });
    setActiveTab('a');
  };

  const handleReportListing = (listing: Listing) => {
    setReportPrefill({
      id: listing.id,
      title: listing.title,
      area: listing.area,
      key: Date.now(),
    });
    setActiveTab('clc');
  };

  const handleListingRemoved = (id: string) => {
    if (/^s\d+$/.test(id)) {
      setRemovedSeedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    } else {
      setListings((prev) => prev.filter((item) => item.id !== id));
    }
    setReports((prev) =>
      prev.map((r) => (r.listingId === id ? {...r, status: 'removed'} : r)),
    );
  };

  return (
    <>
      <div className="aurora">
        <i />
        <i />
        <i />
      </div>
      <div className="glow" ref={glowRef} />

      {showLogin && (
        <LoginModal
          lang={lang}
          onChangeLang={setLang}
          onAuthenticated={handleAuthenticated}
        />
      )}

      <VideoKycModal
        open={showKycModal}
        lang={lang}
        user={user}
        token={token}
        onClose={() => setShowKycModal(false)}
        onGoToListings={() => {
          setShowKycModal(false);
          setActiveTab('ml');
        }}
        onUserRefreshed={(nextUser) => {
          setUser(nextUser);
        }}
        onRequireSignIn={() => {
          setShowKycModal(false);
          setShowLogin(true);
        }}
      />

      <ListingDetailModal
        listing={selectedListing}
        lang={lang}
        user={user}
        token={token}
        reports={reports}
        onClose={() => setSelectedListing(null)}
        onCheckListing={handleCheckListingInAnalyzer}
        onReportListing={handleReportListing}
        onListingRemoved={handleListingRemoved}
      />

      <Header
        user={user}
        lang={lang}
        theme={theme}
        onChangeLang={setLang}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onOpenKyc={() => setShowKycModal(true)}
        onLogout={handleLogout}
        onOpenLogin={() => setShowLogin(true)}
      />

      <section className="hero">
        {lang === 'en' ? (
          <h1>
            {HERO_WORDS_EN.map((word, idx) => (
              <React.Fragment key={word.text}>
                {word.grad ? (
                  <span className="g">
                    <span className="w" style={{'--i': idx} as React.CSSProperties}>
                      {word.text}
                    </span>
                  </span>
                ) : (
                  <span className="w" style={{'--i': idx} as React.CSSProperties}>
                    {word.text}
                  </span>
                )}{' '}
              </React.Fragment>
            ))}
          </h1>
        ) : lang === 'hi' ? (
          <h1>
            <span className="w" style={{'--i': 0} as React.CSSProperties}>
              टोकन देने से पहले
            </span>{' '}
            <span className="g">
              <span className="w" style={{'--i': 1} as React.CSSProperties}>
                लिस्टिंग की जाँच कर लें।
              </span>
            </span>
          </h1>
        ) : (
          <h1>
            <span className="w" style={{'--i': 0} as React.CSSProperties}>
              टोकन देण्यापूर्वी
            </span>{' '}
            <span className="g">
              <span className="w" style={{'--i': 1} as React.CSSProperties}>
                लिस्टिंग तपासून घ्या.
              </span>
            </span>
          </h1>
        )}

        <p>
          {tr(
            'Paste a listing, chat, link or rental terms. Get a plain-language risk score, see exactly which signals fired, and follow guided steps before any money moves.',
            lang,
          )}
        </p>
      </section>

      <div className="tabs" role="tablist">
        <span
          className="pill"
          style={{
            width: pillStyle.width,
            transform: `translateX(${pillStyle.left}px)`,
          }}
        />
        {visibleTabs.map((tab) => (
          <button
            key={tab.id}
            ref={(el) => {
              tabRefs.current[tab.id] = el;
            }}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={activeTab === tab.id ? 'on' : ''}
            onClick={() => setActiveTab(tab.id)}
          >
            {tr(tab.label, lang)}
          </button>
        ))}
      </div>

      <main>
        <div hidden={activeTab !== 'a'}>
          <AnalyzerTab
            lang={lang}
            active={activeTab === 'a'}
            prefill={analyzerPrefill}
          />
        </div>
        <div hidden={activeTab !== 'ml'}>
          <MyListingsTab
            lang={lang}
            user={user}
            token={token}
            listings={listings}
            onOpenKyc={() => setShowKycModal(true)}
            onRefreshKyc={refreshCurrentUser}
            onRequireSignIn={() => setShowLogin(true)}
            onListingAdded={(created) => setListings((prev) => [created, ...prev])}
            onListingRemoved={handleListingRemoved}
            onSelectListing={setSelectedListing}
          />
        </div>
        {currentRole === 'a' && (
          <div hidden={activeTab !== 'adm'}>
            <AdminKycTab
              lang={lang}
              token={token}
              listings={allActiveListings}
              reports={reports}
              onListingRemoved={handleListingRemoved}
              onReportDismissed={(reportId) =>
                setReports((prev) =>
                  prev.map((r) => (r.id === reportId ? {...r, status: 'dismissed'} : r)),
                )
              }
              onSelectListing={setSelectedListing}
            />
          </div>
        )}
        <div hidden={activeTab !== 'bl'}>
          <BrowseListingsTab
            lang={lang}
            user={user}
            token={token}
            listings={allActiveListings}
            reports={reports}
            onCheckListing={handleCheckListingInAnalyzer}
            onReportListing={handleReportListing}
            onListingRemoved={handleListingRemoved}
            onSelectListing={setSelectedListing}
          />
        </div>
        <div hidden={activeTab !== 'v'}>
          <VerifyVisitTab lang={lang} />
        </div>
        <div hidden={activeTab !== 'ho'}>
          <HostCheckTab
            lang={lang}
            user={user}
            onOpenKyc={() => setShowKycModal(true)}
          />
        </div>
        <div hidden={activeTab !== 'tr'}>
          <TrendsTab lang={lang} />
        </div>
        <div hidden={activeTab !== 'clc'}>
          <CloseCallsTab
            lang={lang}
            role={currentRole}
            listings={allActiveListings}
            reports={reports}
            prefillListing={reportPrefill}
            onReportAdded={(created) => setReports((prev) => [created, ...prev])}
          />
        </div>
        <div hidden={activeTab !== 's'}>
          <SpotScamTab lang={lang} />
        </div>
      </main>

      <footer>
        {tr(
          'Independent awareness tool. Not affiliated with any government or municipal body. It gives guidance, not a guarantee — always verify in person. All demo data is synthetic.',
          lang,
        )}
      </footer>
    </>
  );
}
