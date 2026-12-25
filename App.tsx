import React, { lazy, Suspense, useState, useEffect, useRef, useCallback } from 'react';
import { Car, Plane, ShieldAlert, Package, Heart } from 'lucide-react';
import { Language, UserRole } from './types';
import { db, seedDatabase } from './db';
import { supabase, getAgentByEmail, getUserTcStatus, recordTcAcceptance, recordUserHeartbeat, recordPageView, getActiveOjkRateSet, getActiveB2BFleetRateConfig, fetchMyProfileForLogin, ensureProfile } from './services/supabaseService';
import { SESSION_EXPIRED_EVENT, isSessionRejection } from './services/db';
import { isTcCachedLocally, cacheTcAcceptedId } from './services/tnc';
import { applyOjkRateSet } from './services/ojkRates';
import {
  cachedPinConfigured, clearAgentPinSession, getAgentPinStatus, isAgentPinIdle,
  isAgentPinUnlocked, markAgentPinLocked, markAgentPinUnlocked, recordAgentActivity,
  reportAppDownloadedOnce,
} from './services/agentPin';
import { clearAllQuoteDrafts } from './services/quoteDraft';
import { heldSignup, releaseSignup, rememberPartner } from './components/agent/auth/partnerDevice';
import { setActiveBulkRateConfig } from './services/b2bFleetRating';
import { initVehicleOverrides } from './services/vehicleOverrides';
import { isStandalone } from './services/pwaInstall';
import { runPageTransition, usesViewTransition } from './services/pageTransition';
import { trackPageView } from './services/analytics';
import TermsModal from './components/TermsModal';
import AgentPinGate from './components/agent/AgentPinGate';
import { inject as injectVercelAnalytics } from '@vercel/analytics';
import RoleSelectionScreen from './components/RoleSelectionScreen';
import { useDarkMode } from './components/shared/theme';
import { RevampedSplashScreen as SplashScreen, RevampedAppEntryScreen as AppEntryScreen } from './src/routes/RevampedSplashScreen';
import { RevampedPortalLoader as PortalLoader } from './src/routes/RevampedPortalLoader';
import AppUpdateNotification from './components/AppUpdateNotification';
import { APP_VERSION } from './src/version';
import { resolveSeo, applyDocumentHead } from './src/seo/seo';
import { AppRoutes } from './src/app/routes/index';
import { effectiveAppsFor, INSURER_APP_PATH, isInsurerAccount, WACRM_ROLES, isWacrmPath } from './src/app/routeHelpers';
import { verifySecurityIntegrity } from './services/security';

// Langkah 3 pendaftaran mitra membawa teks perjanjian lengkap, jadi dimuat hanya saat perlu.
const AgentSignupAgreement = lazy(() => import('./components/agent/AgentSignupAgreement'));

const ADMIN_ROLES = [UserRole.MASTER_ADMIN, UserRole.ADMIN, UserRole.FINANCE, UserRole.FINANCE_MANAGER, UserRole.FINANCE_DIRECTOR];

const effectiveApps = effectiveAppsFor;

const rolePath = (user: any) => {
  if (user?.role === UserRole.B2B_CLIENT) return '/b2bapps';
  if (isInsurerAccount(user)) return INSURER_APP_PATH;
  const allowed = effectiveApps(user);
  if (allowed.length > 1) return '/select-app';
  if (allowed.length === 1) {
    const app = allowed[0];
    if (app === 'ADMIN') return '/admin';
    if (app === 'OPERATOR') return '/operatorapp';
    if (app === 'MARKETING') return '/marketingapp';
    if (app === 'AGENT') return '/agapps';
    return '/custapp';
  }
  const role = user?.role;
  return ADMIN_ROLES.includes(role) ? '/admin'
    : role === UserRole.OPERATOR ? '/operatorapp'
    : role === UserRole.MARKETING ? '/marketingapp'
    : role === UserRole.AGENT ? '/agapps'
    : role === UserRole.B2B_CLIENT ? '/b2bapps' : '/custapp';
};

const isPublicStandalonePath = (path: string) =>
  /^\/(q|review)\//.test(path) || path.startsWith('/payment/');

const detectLang = (): Language => {
  const s = localStorage.getItem('SUREPATH_LANG');
  if (s === 'EN' || s === 'ID') return s as Language;
  return Language.ID;
};

const INITIAL_PRODUCTS = [
  { id: 'car', title: 'Car Protection', label: 'Asuransi Mobil', icon: Car, color: 'text-blue-500', bg: 'bg-blue-50', active: true, cat: 'Retail', tech: 'Smart Scan AI', desc: 'Proteksi lengkap kendaraan dengan pengecekan kerusakan instan lewat foto HP.' },
  { id: 'travel', title: 'Travel Safe', label: 'Asuransi Perjalanan', icon: Plane, color: 'text-emerald-500', bg: 'bg-emerald-50', active: true, cat: 'Retail', tech: 'Direct Payout', desc: 'Pembayaran otomatis untuk pesawat terlambat dan perlindungan medis dunia.' },
  { id: 'pa', title: 'Personal Safety', label: 'Kecelakaan Diri', icon: ShieldAlert, color: 'text-rose-500', bg: 'bg-rose-50', active: true, cat: 'Retail', tech: 'Instant Approval', desc: 'Santunan cepat kecelakaan diri dengan pendaftaran mudah cuma 60 detik.' },
  { id: 'mpar', title: 'Item Shield', label: 'Proteksi Barang', icon: Package, color: 'text-amber-500', bg: 'bg-amber-50', active: true, cat: 'Retail', tech: 'Device Guard', desc: 'Lindungi gadget, elektronik, dan barang berharga dari kerusakan tak terduga.' },
  { id: 'health-ind', title: 'Family Health', label: 'Kesehatan Keluarga', icon: Heart, color: 'text-pink-500', bg: 'bg-pink-50', active: true, cat: 'Retail', tech: 'AI Chat', desc: 'Konsultasi gratis dengan asisten medis AI SurePath — pembelian polis kesehatan segera hadir.' },
];

const SESSION_KEY = 'SUREPATH_SESSION';

type AppProps = {
  initialRoute?: string;
};

const App = ({ initialRoute }: AppProps = {}) => {
  // Layar sambutan 2,6 detik untuk aplikasi saja. Pengunjung website yang
  // datang dari pencarian atau tautan langsung melihat halamannya, karena
  // sambutan itu menunda isi utama tampil (v2.84.0). Aplikasi yang dipasang
  // (mode standalone) tetap menampilkannya.
  const [isLoaded, setIsLoaded]       = useState(() => {
    if (sessionStorage.getItem('sp_splash_done_v2') === '1') return true;
    if (typeof window === 'undefined') return false;
    const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (window.navigator as any).standalone;
    return !standalone && resolveSeo(window.location.pathname).index !== false;
  });
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [darkMode, setDarkMode]       = useDarkMode();
  const [appMode, setAppMode]         = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone || false
      : false
  );
  const [oauthLoading, setOauthLoading] = useState(() => {
    if (typeof window === 'undefined') return false;
    const recoveryHash = new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery';
    return new URLSearchParams(window.location.search).has('code')
      || (window.location.hash.includes('access_token=') && !recoveryHash);
  });
  const [products, setProducts]   = useState<any[]>(INITIAL_PRODUCTS);
  const [lang, setLang]           = useState<Language>(detectLang);
  const [entryUser, setEntryUser] = useState<{ name: string } | null>(null);
  const [currentPath, setCurrentPath] = useState(() => initialRoute ?? window.location.pathname);
  // Halaman yang sedang tampil, untuk transisi tombol kembali (popstate).
  const currentPathRef = useRef(currentPath);
  useEffect(() => { currentPathRef.current = currentPath; }, [currentPath]);
  const [pendingRoleUser, setPendingRoleUser] = useState<{ id: string; name: string; email: string; intendedRole?: 'CUSTOMER' | 'AGENT' } | null>(null);
  const [showTc, setShowTc] = useState(false);
  // v2.81.0: email yang baru selesai mendaftar di HP ini. Langsung ke langkah 3
  // (perjanjian), tanpa layar sambutan "selamat datang kembali" di antaranya.
  const freshSignup = useRef<string | null>(null);
  // Pernah keluar sejak halaman ini dimuat: pemeriksaan S&K di awal tidak berjalan lagi.
  const signedOutHere = useRef(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [pinGate, setPinGate] = useState<{ mode: 'setup' | 'unlock'; userId: string } | null>(null);
  const [pinChecking, setPinChecking] = useState(false);
  const agentUserId = currentUser?.role === UserRole.AGENT
    ? String(currentUser.id ?? currentUser.supabaseId ?? '')
    : '';

  useEffect(() => {
    getActiveOjkRateSet().then(row => { if (row) applyOjkRateSet(row as any); }).catch(() => {});
  }, []);

  useEffect(() => {
    getActiveB2BFleetRateConfig().then(row => { if (row) setActiveBulkRateConfig(row.rates); }).catch(() => {});
  }, []);

  useEffect(() => {
    void initVehicleOverrides();
    const refresh = () => { void initVehicleOverrides(true); };
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', refresh);
    // Mitra yang baru login langsung memakai harga admin, tidak menunggu fokus ulang.
    const { data: { subscription: overrideAuthSub } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN') refresh();
    });
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', refresh);
      overrideAuthSub.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      void verifySecurityIntegrity();
    }
  }, []);

  useEffect(() => {
    const loadCustomProducts = async () => {
      try {
        const activeCustom = await db.customProducts.filter(p => p.isActive).toArray();
        if (activeCustom.length > 0) {
          const formatted = activeCustom.map(cp => ({
            id: `custom_${cp.id}`, title: cp.name, label: cp.name, icon: Package,
            color: 'text-emerald-500', bg: 'bg-emerald-50', active: true,
            cat: cp.type === 'SERVICES' ? 'Services' : 'Retail',
            desc: cp.description || 'Produk asuransi komprehensif.'
          }));
          setProducts(prev => {
            const coreIds = INITIAL_PRODUCTS.map(ip => ip.id);
            return [...prev.filter(p => coreIds.includes(p.id)), ...formatted];
          });
        }
      } catch (err) {
        console.warn('Failed to load custom products:', err);
      }
    };
    loadCustomProducts();
  }, []);

  useEffect(() => {
    const scale = parseFloat(localStorage.getItem('sp_ui_scale') ?? '1');
    if (!isNaN(scale) && scale !== 1) {
      document.documentElement.style.fontSize = `${scale * 16}px`;
    }
  }, []);

  const navigate = useCallback((path: string) => {
    const from = window.location.pathname;
    window.history.pushState({}, '', path);
    // v2.70.0: antar halaman situs berganti dengan transisi halus (View Transitions);
    // portal dan browser lain tetap langsung. Lihat services/pageTransition.ts.
    runPageTransition(from, path, () => {
      setCurrentPath(path);
      window.scrollTo({ top: 0, behavior: 'auto' });
    });
  }, []);

  const handleAuthSuccess = useCallback(async (user: any) => {
    let enrichedUser = user;
    if (user.role === UserRole.AGENT && !user.supabaseId) {
      const spUser = await getAgentByEmail(user.email).catch(() => null);
      if (spUser) enrichedUser = { ...user, supabaseId: spUser.id, agent_code: spUser.agent_code };
    }
    if (enrichedUser.role === UserRole.AGENT) {
      const freshAgentId = String(enrichedUser.id ?? enrichedUser.supabaseId ?? '');
      if (freshAgentId) markAgentPinUnlocked(freshAgentId);
      // Masuk lagi tanpa memuat ulang (misalnya setelah keluar dari langkah 3):
      // S&K yang belum disetujui tetap ditanyakan.
      if (signedOutHere.current && freshAgentId && !isTcCachedLocally(freshAgentId)) {
        getUserTcStatus(freshAgentId)
          .then(ok => { if (ok) cacheTcAcceptedId(freshAgentId); else if (!isTcCachedLocally(freshAgentId)) setShowTc(true); })
          .catch(() => {});
      }
    }
    const email = String(enrichedUser.email ?? '').toLowerCase();
    if (enrichedUser.role === UserRole.AGENT && email && heldSignup() === email) {
      freshSignup.current = email;
      releaseSignup();
      rememberPartner(enrichedUser);
    }
    const fresh = Boolean(email) && freshSignup.current === email;
    if (!fresh) setEntryUser({ name: enrichedUser.name?.split(' ')[0] || 'Pengguna' });

    try {
      const { setUserId, track } = await import('./services/analytics');
      setUserId(enrichedUser.id ?? enrichedUser.supabaseId ?? '', {
        role: enrichedUser.role,
      });
      track('login', { role: enrichedUser.role, method: enrichedUser.method ?? 'email' });
    } catch { /* analytics is non-blocking */ }

    setTimeout(() => {
      const userWithVersion = { ...enrichedUser, __appVersion: APP_VERSION };
      setCurrentUser(userWithVersion);
      localStorage.setItem(SESSION_KEY, JSON.stringify(userWithVersion));
      setAppMode(true);
      if (!isPublicStandalonePath(window.location.pathname)) {
        const entryPath = window.location.pathname;
        // v2.23.0 — staf admin yang login dari alamat menu admin
        // (/admin/komisi, dst.) tetap di menu itu, tidak dilempar ke /admin.
        if (ADMIN_ROLES.includes(userWithVersion.role) && entryPath.startsWith('/admin/')) return;
        const b2bEntryEligible = userWithVersion.role === UserRole.B2B_CLIENT ||
                                 userWithVersion.role === UserRole.MASTER_ADMIN;
        // Sama untuk Portal B2B: /b2bapps/quotes tetap di Penawaran.
        if (b2bEntryEligible && entryPath.startsWith('/b2bapps/')) return;
        // v2.40.0 — Pathy Coll: staf yang masuk dari /wacrm tetap di sana.
        if (WACRM_ROLES.includes(userWithVersion.role) && isWacrmPath(entryPath)) return;
        // v2.83.0 — giliran game dari rekan (/agapps#main-…) tetap terbuka
        // setelah mitra masuk; navigate() akan menghapus bagian hash-nya.
        if (entryPath === '/agapps' && rolePath(userWithVersion) === entryPath && /^#main-c/.test(window.location.hash)) return;
        navigate(entryPath === '/b2bapps' && b2bEntryEligible
          ? '/b2bapps'
          : rolePath(userWithVersion));
      }
    }, fresh ? 0 : 1400);
  }, [navigate]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref');
    if (ref) localStorage.setItem('SUREPATH_REF', ref);
  }, []);

  useEffect(() => {
    injectVercelAnalytics({ mode: 'auto' });
    seedDatabase().catch(console.error);
    const saved = localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY);
    let sessionRestored = false;
    if (saved) {
      try {
        const user = JSON.parse(saved);
        const savedVersion = (user as any)?.__appVersion;
        if (savedVersion && savedVersion !== APP_VERSION) {
          console.warn(`[SurePath] Session version mismatch (${savedVersion} → ${APP_VERSION}), clearing session for refresh.`);
          localStorage.removeItem(SESSION_KEY);
          sessionStorage.removeItem(SESSION_KEY);
        } else {
          sessionRestored = true;
          setCurrentUser(user);
          setAppMode(true);
          setOauthLoading(false);
          const restoredId = user?.supabaseId ?? user?.id;
          // Only AGENT role users need to accept T&C, and only once per app version.
          if (restoredId && user.role === UserRole.AGENT && !isTcCachedLocally(restoredId)) {
            getUserTcStatus(restoredId)
              .then((tcAccepted) => { if (tcAccepted) { cacheTcAcceptedId(restoredId); } else { setShowTc(true); } })
              .catch(() => {});
          } else if (restoredId && user.role !== UserRole.AGENT) {
            cacheTcAcceptedId(restoredId);
          }
          import('./services/supabaseService').then(({ callGateway }) => {
            callGateway('get_my_profile')
              .then(({ data, error, status }: any) => {
                if (error && isSessionRejection({ error, status })) {
                  localStorage.removeItem(SESSION_KEY);
                  sessionStorage.removeItem(SESSION_KEY);
                  setCurrentUser(null);
                  setAppMode(false);
                  setPinGate(null);
                  setLoginError('Sesi Anda telah berakhir. Silakan masuk kembali.');
                  return;
                }
                if (!error && data) {
                  if ((data as any).tc_accepted === true && restoredId) {
                    cacheTcAcceptedId(restoredId);
                    setShowTc(false);
                  }
                  const refreshedUser = {
                    ...user,
                    allowed_apps: (data as any).allowed_apps ?? null,
                    role: (data as any).role ?? user.role,
                    verified: (data as any).verified ?? user.verified,
                    tier: (data as any).tier ?? user.tier,
                    name: (data as any).name ?? user.name,
                    agent_code: (data as any).agent_code ?? user.agent_code,
                    commission_rate: (data as any).commission_rate ?? user.commission_rate,
                    profile_photo_url: (data as any).profile_photo_url ?? user.profile_photo_url,
                  };
                  setCurrentUser(refreshedUser);
                  localStorage.setItem(SESSION_KEY, JSON.stringify(refreshedUser));
                  const activePath = (initialRoute ?? window.location.pathname).replace(/\/+$/, '') || '/';
                  const desiredPath = rolePath(refreshedUser);
                  if (['/custapp', '/agapps', '/agentapp', '/select-app'].includes(activePath) && activePath !== desiredPath) {
                    window.history.replaceState({}, '', desiredPath);
                    setCurrentPath(desiredPath);
                  }
                }
              })
              .catch(() => {});
          }).catch(() => {});
        }
      } catch {
        localStorage.removeItem(SESSION_KEY);
        sessionStorage.removeItem(SESSION_KEY);
      }
    }
    if (!sessionRestored) {
      let resolved = false;
      const buildAndLogin = async (u: any) => {
        if (resolved) return;
        resolved = true;
        if (new URLSearchParams(window.location.search).has('code') || window.location.hash.includes('access_token=')) {
          window.history.replaceState({}, '', window.location.pathname);
        }
        const result = await fetchMyProfileForLogin();
        setOauthLoading(false);
        if ('profile' in result && result.profile) {
          const profile = result.profile;
          const tcAccepted = profile.role === UserRole.AGENT
            ? ((profile as any).tc_accepted === true
                || isTcCachedLocally(profile.id)
                || await getUserTcStatus(profile.id).catch(() => true))
            : true;
          if (tcAccepted) { cacheTcAcceptedId(profile.id); setShowTc(false); }
          else { setShowTc(true); }
          handleAuthSuccess({
            id: profile.id, name: profile.name, email: profile.email,
            role: profile.role as UserRole, supabaseId: profile.id,
            nodeId: profile.agent_code ?? `SP-${u.id.slice(0, 8).toUpperCase()}`,
            trustScore: profile.trust_score ?? 85,
            allowed_apps: (profile as any).allowed_apps ?? null,
          });
        } else if (result.noProfile) {
          const metaRole = String(u.user_metadata?.role ?? '').toUpperCase();
          const entryPath = initialRoute ?? window.location.pathname;
          const entryRole: 'AGENT' | 'CUSTOMER' | null = entryPath === '/agapps' ? 'AGENT' : entryPath === '/custapp' ? 'CUSTOMER' : null;
          const metadataRole: 'AGENT' | 'CUSTOMER' | null = metaRole === 'AGENT' || metaRole === 'CUSTOMER' ? metaRole : null;
          const intended: 'AGENT' | 'CUSTOMER' | null = metadataRole ?? entryRole;
          const displayName =
            u.user_metadata?.full_name ?? u.user_metadata?.name ?? u.email!.split('@')[0];

          if (intended) {
            const refCode = localStorage.getItem('SUREPATH_REF') || null;
            const created = await ensureProfile({
              name: displayName,
              role: intended,
              referral_code: refCode,
            }).catch(() => null);
            if (created) {
              if (refCode) localStorage.removeItem('SUREPATH_REF');
              if (!isTcCachedLocally(created.id)) setShowTc(true);
              handleAuthSuccess({
                id: created.id, name: created.name, email: created.email,
                role: created.role as UserRole, supabaseId: created.id,
                nodeId: created.agent_code ?? `SP-${u.id.slice(0, 8).toUpperCase()}`,
                trustScore: created.trust_score ?? 85,
                allowed_apps: (created as any).allowed_apps ?? null,
              });
              return;
            }
          }

          setPendingRoleUser({ id: u.id, name: displayName, email: u.email!, intendedRole: entryRole ?? undefined });
        } else {
          console.error('Profile lookup failed transiently:', (result as { lastError?: string }).lastError);
          setLoginError(
            'Tidak bisa memuat profil kamu. Cek koneksi lalu coba masuk lagi.'
          );
          await supabase.auth.signOut().catch(() => {});
        }
      };

      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session?.user) buildAndLogin(session.user);
      });

      const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
        if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && session?.user) {
          buildAndLogin(session.user);
        }
        if (event === 'INITIAL_SESSION' && !session) {
          setOauthLoading(false);
        }
      });

      const oauthTimeout = setTimeout(() => {
        if (!resolved) setOauthLoading(false);
      }, 10000);
      return () => { subscription.unsubscribe(); clearTimeout(oauthTimeout); };
    }
  }, [handleAuthSuccess, initialRoute]);

  // Global session-expiry guard: runs even when sessionRestored === true so
  // revocations on another device (400 Invalid Refresh Token / SIGNED_OUT) or
  // unrecoverable 401s never leave the user stuck in a zombie session.
  useEffect(() => {
    if (!currentUser) return;
    const clearExpiredSession = () => {
      if (heartbeatRef.current) { clearInterval(heartbeatRef.current); heartbeatRef.current = null; }
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
      setPinGate(null);
      setCurrentUser(null);
      setAppMode(false);
      setLoginError('Sesi Anda telah berakhir. Silakan masuk kembali.');
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') clearExpiredSession();
    });
    window.addEventListener(SESSION_EXPIRED_EVENT, clearExpiredSession);
    return () => {
      subscription.unsubscribe();
      window.removeEventListener(SESSION_EXPIRED_EVENT, clearExpiredSession);
    };
  }, [currentUser]);

  const handleSetLang = useCallback((l: Language) => {
    setLang(l);
    localStorage.setItem('SUREPATH_LANG', l);
  }, []);

  useEffect(() => {
    // Tombol kembali/maju browser memakai transisi yang sama dengan navigate().
    const fn = () => {
      const to = window.location.pathname;
      runPageTransition(currentPathRef.current, to, () => setCurrentPath(to));
    };
    window.addEventListener('popstate', fn);
    return () => window.removeEventListener('popstate', fn);
  }, []);

  const previousPathRef = useRef(currentPath);
  useEffect(() => {
    if (previousPathRef.current === currentPath) return;
    const previousPath = previousPathRef.current;
    previousPathRef.current = currentPath;
    // Pindah menu di dalam Admin CMS (/admin → /admin/komisi) bukan pindah
    // halaman: portal punya transisi kontennya sendiri.
    const within = (base: string) => (p: string) => p === base || p.startsWith(`${base}/`);
    if (['/admin', '/b2bapps'].some(base => within(base)(previousPath) && within(base)(currentPath))) return;
    // Antar halaman situs sudah dianimasikan View Transitions (runPageTransition).
    if (usesViewTransition(previousPath, currentPath)) return;
    const root = document.getElementById('root');
    if (!root) return;
    root.classList.remove('sp-page-enter');
    void root.offsetWidth;
    root.classList.add('sp-page-enter');
    const timeoutId = window.setTimeout(() => root.classList.remove('sp-page-enter'), 320);
    return () => window.clearTimeout(timeoutId);
  }, [currentPath]);

  useEffect(() => {
    applyDocumentHead(resolveSeo(currentPath));
    trackPageView(currentPath.replace(/\/+$/, '') || '/');
  }, [currentPath]);

  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    if (currentUser?.id && currentUser?.role) {
      recordUserHeartbeat(currentUser.id, currentUser.role).catch(() => {});
      heartbeatRef.current = setInterval(() => {
        recordUserHeartbeat(currentUser.id, currentUser.role).catch(() => {});
      }, 2 * 60 * 1000);
    }
    return () => {
      if (heartbeatRef.current) { clearInterval(heartbeatRef.current); heartbeatRef.current = null; }
    };
  }, [currentUser?.id, currentUser?.role]);

  useEffect(() => {
    if (!agentUserId) { setPinChecking(false); setPinGate(null); return; }
    let cancelled = false;
    setPinChecking(true);
    const loadPinStatus = async () => {
      try {
        return await getAgentPinStatus(agentUserId);
      } catch {
        // Coba sekali lagi (menangani token sesi yang masih refresh tepat setelah login).
        await new Promise(r => window.setTimeout(r, 900));
        if (cancelled) return null;
        return await getAgentPinStatus(agentUserId);
      }
    };
    loadPinStatus()
      .then(status => {
        if (cancelled || !status) return;
        if (!status.configured) setPinGate({ mode: 'setup', userId: agentUserId });
        else if (!isAgentPinUnlocked(agentUserId)) setPinGate({ mode: 'unlock', userId: agentUserId });
        else setPinGate(null);
      })
      .catch(() => {
        if (cancelled) return;
        // Hanya masuk ke 'unlock' jika kita PASTI tahu PIN sudah dibuat.
        // Bila belum diketahui (null) atau false, arahkan ke 'setup' — server
        // set_pin tetap menolak 409 bila akun sebenarnya sudah punya PIN.
        const mode = cachedPinConfigured(agentUserId) === true ? 'unlock' : 'setup';
        setPinGate({ mode, userId: agentUserId });
      })
      .finally(() => { if (!cancelled) setPinChecking(false); });
    return () => { cancelled = true; };
  }, [agentUserId]);

  useEffect(() => {
    if (!agentUserId || pinChecking) return;
    const lockIfIdle = () => {
      if (!isAgentPinIdle(agentUserId)) return false;
      const configured = cachedPinConfigured(agentUserId);
      // Jangan pernah memaksa layar 'unlock' untuk akun yang belum punya PIN.
      if (configured !== true) {
        if (configured === false) {
          setPinGate(prev => prev ?? { mode: 'setup', userId: agentUserId });
        }
        return false;
      }
      markAgentPinLocked(agentUserId);
      setPinGate(prev => prev ?? { mode: 'unlock', userId: agentUserId });
      return true;
    };
    const onActivity = () => {
      if (lockIfIdle()) return;
      recordAgentActivity(agentUserId);
    };
    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'scroll', 'focus'];
    events.forEach(name => window.addEventListener(name, onActivity, { passive: true }));
    document.addEventListener('visibilitychange', onActivity);
    const timer = window.setInterval(onActivity, 30 * 1000);
    return () => {
      events.forEach(name => window.removeEventListener(name, onActivity));
      document.removeEventListener('visibilitychange', onActivity);
      window.clearInterval(timer);
    };
  }, [agentUserId, pinChecking]);

  useEffect(() => {
    if (!agentUserId) return;
    const report = () => {
      if (!isStandalone()) return;
      void reportAppDownloadedOnce(agentUserId).catch(() => {});
    };
    report();
    window.addEventListener('appinstalled', report);
    return () => window.removeEventListener('appinstalled', report);
  }, [agentUserId]);

  useEffect(() => {
    if (currentPath) { recordPageView(currentPath).catch(() => {}); }
  }, [currentPath]);

  const handleLogout = useCallback(async () => {
    if (heartbeatRef.current) { clearInterval(heartbeatRef.current); heartbeatRef.current = null; }
    if (agentUserId) clearAgentPinSession(agentUserId);
    clearAllQuoteDrafts();
    setPinGate(null);
    setShowTc(false);
    freshSignup.current = null;
    signedOutHere.current = true;
    await supabase.auth.signOut().catch(() => {});
    setCurrentUser(null);
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
    setAppMode(false);
    navigate('/');
  }, [navigate, agentUserId]);

  if (!isLoaded) return <SplashScreen onFinish={() => { sessionStorage.setItem('sp_splash_done_v2', '1'); setIsLoaded(true); }} lang={lang} setLang={handleSetLang} darkMode={darkMode} />;
  if (oauthLoading && !currentUser) return <PortalLoader />;
  if (showTc && currentUser && !entryUser && !pendingRoleUser) {
    const acceptTerms = async () => {
      const userId = currentUser.id ?? currentUser.supabaseId;
      const ref = await recordTcAcceptance(userId);
      cacheTcAcceptedId(userId);
      return ref;
    };
    if (currentUser.role !== UserRole.AGENT) return <TermsModal lang={lang} onAccept={acceptTerms} onDone={() => setShowTc(false)} />;
    return (
      <Suspense fallback={<PortalLoader />}>
        <AgentSignupAgreement
          agent={currentUser} lang={lang} fallback={<PortalLoader />}
          onAcceptTerms={acceptTerms} onDone={() => setShowTc(false)} onLogout={() => { void handleLogout(); }}
        />
      </Suspense>
    );
  }
  if (pinChecking && agentUserId) return <PortalLoader />;
  if (pendingRoleUser) return (
    <RoleSelectionScreen
      authUser={pendingRoleUser}
      intendedRole={pendingRoleUser.intendedRole}
      onComplete={user => { setPendingRoleUser(null); handleAuthSuccess(user); }}
      onCancel={() => { setPendingRoleUser(null); handleLogout(); }}
    />
  );
  if (entryUser) return <AppEntryScreen name={entryUser.name} onDone={() => setEntryUser(null)} lang={lang} darkMode={darkMode} />;

  if (pinGate && agentUserId) {
    return (
      <AgentPinGate
        key={`${pinGate.userId}:${pinGate.mode}`}
        mode={pinGate.mode}
        userId={pinGate.userId}
        email={currentUser.email}
        name={currentUser.name}
        onUnlocked={() => {
          markAgentPinUnlocked(pinGate.userId);
          setPinGate(null);
        }}
        onLogout={() => { void handleLogout(); }}
      />
    );
  }

  const pathname = currentPath.replace(/\/+$/, '') || '/';
  const isPasswordRecovery =
    new URLSearchParams(window.location.search).get('reset') === '1' ||
    new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery';

  return (
    <AppRoutes
      pathname={pathname}
      lang={lang}
      setLang={setLang}
      persistLang={handleSetLang}
      darkMode={darkMode}
      setDarkMode={setDarkMode}
      navigate={navigate}
      currentUser={currentUser}
      appMode={appMode}
      isPasswordRecovery={isPasswordRecovery}
      loginError={loginError}
      onDismissLoginError={() => setLoginError(null)}
      onNeedsRoleSelection={user => {
        const intendedRole = currentPath === '/agapps' ? 'AGENT' : currentPath === '/custapp' ? 'CUSTOMER' : undefined;
        if (!intendedRole) {
          setPendingRoleUser(user);
          return;
        }
        void ensureProfile({ name: user.name, role: intendedRole })
          .then(profile => {
            if (!profile) { setPendingRoleUser({ ...user, intendedRole }); return; }
            handleAuthSuccess({
              id: profile.id,
              name: profile.name,
              email: profile.email,
              role: profile.role as UserRole,
              supabaseId: profile.id,
              nodeId: profile.agent_code ?? `SP-${profile.id.slice(0, 8).toUpperCase()}`,
              trustScore: profile.trust_score ?? 85,
              allowed_apps: profile.allowed_apps ?? null,
            });
          })
          .catch(() => setPendingRoleUser({ ...user, intendedRole }));
      }}
      onAuthSuccess={handleAuthSuccess}
      onLogout={handleLogout}
      resolvePortalPath={rolePath}
      products={products}
      setProducts={setProducts}
    />
  );
};

import { ToastProvider, ConfirmDialogProvider } from './components/ui';
import CookieConsentBanner from './components/shared/CookieConsentBanner';

const AppWithProviders: React.FC<AppProps> = ({ initialRoute }) => (
  <ToastProvider>
    <ConfirmDialogProvider>
      <>
        <App initialRoute={initialRoute} />
        <AppUpdateNotification />
        <CookieConsentBanner />
      </>
    </ConfirmDialogProvider>
  </ToastProvider>
);

export default AppWithProviders;
