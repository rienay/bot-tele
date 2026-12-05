'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { WebRoleConfig, WebRoleKey, getRoleConfig } from '@/lib/webAuth';
import { WebFinanceData } from '@/lib/types';
import FinancePanel from './components/FinancePanel';
import KasPanel from './components/KasPanel';
import IuranPanel from './components/IuranPanel';
import InventarisPanel from './components/InventarisPanel';
import SuratPanel from './components/SuratPanel';
import CariSuratPanel from './components/CariSuratPanel';
import AgendaPanel from './components/AgendaPanel';
import PiketPanel from './components/PiketPanel';
import PoinPanel from './components/PoinPanel';

type MenuTab = 'keuangan' | 'kas' | 'iuran' | 'inventaris' | 'surat' | 'sppd' | 'notadinas' | 'carisurat' | 'agenda' | 'piket' | 'poin';

interface StoredSession {
  role: WebRoleKey;
  userName: string;
}


type IconName = 'wallet' | 'coins' | 'box' | 'mail' | 'search' | 'chat' | 'menu' | 'close' | 'logout' | 'download';

const ICON_PATHS: Record<IconName, React.ReactNode> = {
  wallet: (
    <>
      <path d="M3 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v1" />
      <path d="M3 7v10a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2H5a2 2 0 0 1-2-1" />
      <circle cx="16.5" cy="13.5" r="1" />
    </>
  ),
  coins: (
    <>
      <circle cx="9" cy="9" r="6" />
      <path d="M15.2 7.2A6 6 0 1 1 7.2 15.2" />
      <path d="M9 7v4M7.5 9h3" />
    </>
  ),
  box: (
    <>
      <path d="M21 8 12 3 3 8v8l9 5 9-5V8Z" />
      <path d="m3 8 9 5 9-5M12 13v8" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  chat: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  logout: (
    <>
      <path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3" />
      <path d="m16 8 4 4-4 4M20 12H9" />
    </>
  ),
  download: (
    <>
      <path d="M12 4v11m0 0-4-4m4 4 4-4" />
      <path d="M5 19h14" />
    </>
  ),
};

function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

const MENU_ICON: Record<MenuTab, IconName> = {
  keuangan: 'wallet',
  kas: 'coins',
  iuran: 'coins',
  inventaris: 'box',
  surat: 'mail',
  sppd: 'mail',
  notadinas: 'mail',
  carisurat: 'search',
  agenda: 'mail',
  piket: 'box',
  poin: 'coins',
};

const STORAGE_KEY = 'dkc_web_session_v1';

export default function HomePage() {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<StoredSession | null>(null);
  const [activeTab, setActiveTab] = useState<MenuTab>('keuangan');

  const [loginError, setLoginError] = useState('');
  const [regName, setRegName] = useState('');
  const [regBagian, setRegBagian] = useState<'dkc' | 'cyber' | 'paspanca' | 'ubaloka' | 'unpasa' | 'unprada'>('dkc');
  const [regBusy, setRegBusy] = useState(false);
  const [authView, setAuthView] = useState<'register' | 'lupa' | 'kode'>('register');
  const [lupaHint, setLupaHint] = useState('');
  const [lupaCode, setLupaCode] = useState('');
  const [lupaMsg, setLupaMsg] = useState('');
  const [recoveryCodeInput, setRecoveryCodeInput] = useState('');

  const getOrCreateDeviceId = () => {
    try {
      const key = 'dkc_device_id_v1';
      let id = localStorage.getItem(key);
      if (!id) {
        id =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        localStorage.setItem(key, id);
      }
      return id;
    } catch {
      return '';
    }
  };

  // Finance state (for Bendahara)
  const [financeData, setFinanceData] = useState<WebFinanceData | null>(null);
  const [financeLoading, setFinanceLoading] = useState(false);
  const [selectedBook, setSelectedBook] = useState('Semua');

  // Refresh counters for child panels when chatbot mutates data
  const [kasRefresh, setKasRefresh] = useState(0);
  const [invRefresh, setInvRefresh] = useState(0);
  const [suratRefresh, setSuratRefresh] = useState(0);
  const [activeIuranCount, setActiveIuranCount] = useState(0);

  // PWA Install Prompt
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [showIosHint, setShowIosHint] = useState(false);

  // Header drawer (menu HP)
  const [menuOpen, setMenuOpen] = useState(false);
  const drawerCloseRef = useRef<HTMLButtonElement>(null);
  const swipeStartX = useRef<number | null>(null);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  // iOS Safari tidak punya beforeinstallprompt -> tampilkan petunjuk manual
  useEffect(() => {
    const ua = window.navigator.userAgent;
    const isIOS = /iphone|ipad|ipod/i.test(ua);
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true;
    setShowIosHint(isIOS && !standalone);
  }, []);

  // Drawer: kunci scroll, tutup dengan Esc, tutup otomatis saat layar melebar
  useEffect(() => {
    if (!menuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    drawerCloseRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth >= 900) setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [menuOpen]);

  const triggerInstall = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    try {
      await installPrompt.userChoice;
    } catch {
      // ignore
    }
    setInstallPrompt(null);
  };

  const roleConfig: WebRoleConfig | null = session ? getRoleConfig(session.role) : null;

  const getDefaultTab = (cfg: WebRoleConfig): MenuTab => {
    if (cfg.permissions.finance) return 'keuangan';
    return 'inventaris';
  };

  const expireSession = useCallback((message: string) => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    setSession(null);
    setFinanceData(null);
    setMenuOpen(false);
    setLoginError(message);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const tokenParam = params.get('token');
        if (tokenParam) {
          window.history.replaceState(null, '', window.location.pathname);
          const tRes = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: tokenParam }),
          });
          const tJson = await tRes.json();
          if (tRes.ok && tJson?.session) {
            const cfg = getRoleConfig(tJson.session.role);
            if (cfg && !cancelled) {
              const next: StoredSession = {
                role: cfg.key,
                userName: tJson.session.userName || cfg.shortLabel,
              };
              localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
              setSession(next);
              setActiveTab(getDefaultTab(cfg));
              return;
            }
          } else if (!cancelled) {
            setLoginError(tJson?.error || 'Link masuk tidak valid. Ketik /start di bot Telegram.');
          }
        }

        // Sesi yang sah ada di cookie server; localStorage hanya cadangan tampilan
        const res = await fetch('/api/auth/me', { cache: 'no-store' });
        if (res.ok) {
          const json = await res.json();
          const cfg = getRoleConfig(json?.session?.role);
          if (cfg && !cancelled) {
            const next: StoredSession = {
              role: cfg.key,
              userName: json.session.userName || cfg.shortLabel,
            };
            localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
            setSession(next);
            setActiveTab(getDefaultTab(cfg));
          }
        } else if (localStorage.getItem(STORAGE_KEY)) {
          localStorage.removeItem(STORAGE_KEY);
          if (!cancelled) setLoginError('Sesi berakhir. Silakan masuk lagi.');
        }
      } catch {
        // offline / error jaringan: tampilkan layar masuk
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Jika server menjawab 401 di mana pun (cookie habis), kembali ke layar masuk
  useEffect(() => {
    if (!session) return;
    const originalFetch = window.fetch;
    window.fetch = async (...args: Parameters<typeof fetch>) => {
      const res = await originalFetch(...args);
      const input = args[0];
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (res.status === 401 && url.includes('/api/') && !url.includes('/api/auth/')) {
        expireSession('Sesi berakhir. Silakan masuk lagi.');
      }
      return res;
    };
    return () => {
      window.fetch = originalFetch;
    };
  }, [session, expireSession]);

  const loadFinance = useCallback(async (book: string) => {
    setFinanceLoading(true);
    try {
      const res = await fetch(`/api/finances?book=${encodeURIComponent(book)}`);
      const json = await res.json();
      if (json.success && json.data) {
        setFinanceData(json.data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setFinanceLoading(false);
    }
  }, []);

  useEffect(() => {
    if (roleConfig?.permissions.finance) {
      loadFinance(selectedBook);
    }
  }, [roleConfig?.key, roleConfig?.permissions.finance, selectedBook, loadFinance]);

  useEffect(() => {
    if (!roleConfig?.permissions.kas) return;
    fetch('/api/iuran')
      .then((r) => r.json())
      .then((j) => {
        if (j?.success && j?.data?.kegiatanList) {
          const aktif = j.data.kegiatanList.filter((k: any) => k.aktif).length;
          setActiveIuranCount(aktif);
        }
      })
      .catch(() => {});
  }, [roleConfig?.key, roleConfig?.permissions.kas]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = regName.trim().toLowerCase();
    if (!cleanName || regBusy) return;
    setRegBusy(true);
    setLoginError('');
    try {
      const deviceId = getOrCreateDeviceId();
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          bagian: regBagian,
          deviceId,
          ...(authView === 'kode' ? { recoveryCode: recoveryCodeInput.trim().toUpperCase() } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success || !json?.session) {
        throw new Error(json?.error || 'Gagal mendaftar.');
      }
      const cfg = getRoleConfig(json.session.role);
      if (cfg) {
        const next: StoredSession = {
          role: cfg.key,
          userName: json.session.userName || cfg.shortLabel.toLowerCase(),
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        setSession(next);
        setActiveTab(getDefaultTab(cfg));
      }
    } catch (err: any) {
      setLoginError(err?.message || 'Gagal mendaftar.');
    } finally {
      setRegBusy(false);
    }
  };

  const handleRequestLupaAkun = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegBusy(true);
    setLoginError('');
    setLupaCode('');
    setLupaMsg('');
    try {
      const deviceId = getOrCreateDeviceId();
      const res = await fetch('/api/auth/recovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deviceId, hint: lupaHint.trim().toLowerCase() }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Gagal membuat kode pemulihan.');
      }
      setLupaCode(json.code);
      setLupaMsg(
        json.hasBoundAccount
          ? 'Berikan kode ini ke Admin. Admin akan mengirimnya ke bot Telegram untuk melihat nama login akunmu.'
          : 'Kode permintaan dibuat! Berikan kode ini ke Admin agar dicek lewat bot Telegram.'
      );
    } catch (err: any) {
      setLoginError(err?.message || 'Gagal meminta kode pemulihan.');
    } finally {
      setRegBusy(false);
    }
  };

  const handleLogout = () => {
    fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    setSession(null);
    setMenuOpen(false);
    setFinanceData(null);
    setLoginError('');
  };

  if (!ready) {
    return (
      <div className="login-shell">
        <div className="login-card" style={{ textAlign: 'center', color: '#64748B' }}>
          Memuat portal...
        </div>
      </div>
    );
  }

  // LOGIN SCREEN
  if (!session || !roleConfig) {
    return (
      <div className="login-shell">
        <section className="login-card">
          <div style={{ textAlign: 'center', marginBottom: 22 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icon-192.png"
              alt="Logo Ini Sanggar"
              style={{
                display: 'block',
                width: 92,
                height: 92,
                borderRadius: 22,
                margin: '0 auto 14px',
                objectFit: 'cover',
                boxShadow: '0 6px 18px rgba(15, 23, 42, 0.1)',
                border: '1px solid rgba(15, 23, 42, 0.06)',
              }}
            />
            <h1 style={{ fontSize: 22, fontWeight: 800, margin: '0 0 4px', color: '#0F172A' }}>
              Ini Sanggar
            </h1>
            <p style={{ fontSize: 13, color: '#64748B', margin: 0 }}>
              Masuk otomatis melalui link dari bot Telegram
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <a
              href="https://t.me/duit_pwd_bot"
              target="_blank"
              rel="noopener noreferrer"
              className="p-btn p-btn-primary"
              style={{ width: '100%', padding: '12px 16px', fontSize: 14, textDecoration: 'none' }}
            >
              🤖 Punya Telegram? Ketik /start di Bot
            </a>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                margin: '4px 0',
                color: '#94A3B8',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              <span style={{ flex: 1, height: 1, background: '#E2E8F0' }} />
              <span>atau masuk tanpa Telegram</span>
              <span style={{ flex: 1, height: 1, background: '#E2E8F0' }} />
            </div>

            {authView === 'lupa' ? (
              <form onSubmit={handleRequestLupaAkun} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                  Lupa Nama Akun?
                </div>
                <p style={{ fontSize: 12.5, color: '#475569', margin: 0, lineHeight: 1.5 }}>
                  Klik tombol di bawah untuk mendapatkan <strong>Kode Akun</strong>. Kirim kode tersebut ke Admin agar Admin mengeceknya di Telegram dan memberi tahu nama login kamu.
                </p>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4, color: '#334155' }}>
                    Petunjuk Unit / Perkiraan Nama (Opsional)
                  </label>
                  <input
                    className="p-input"
                    value={lupaHint}
                    onChange={(e) => setLupaHint(e.target.value.toLowerCase())}
                    placeholder="contoh: cyber / budi (huruf kecil)"
                    autoCapitalize="none"
                    style={{ textTransform: 'lowercase' }}
                  />
                </div>
                {lupaCode && (
                  <div
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      background: '#EFF6FF',
                      border: '1px solid #93C5FD',
                      textAlign: 'center',
                    }}
                  >
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#1E40AF', textTransform: 'uppercase' }}>
                      Kode Untuk Admin
                    </div>
                    <div style={{ fontSize: 22, fontWeight: 900, color: '#1E3A8A', letterSpacing: 1.5, margin: '4px 0' }}>
                      {lupaCode}
                    </div>
                    <div style={{ fontSize: 12, color: '#334155', lineHeight: 1.4 }}>{lupaMsg}</div>
                  </div>
                )}
                {loginError && (
                  <div style={{ padding: '10px 12px', borderRadius: 10, background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: 13, fontWeight: 600 }}>
                    {loginError}
                  </div>
                )}
                <button type="submit" className="p-btn p-btn-primary" style={{ width: '100%' }} disabled={regBusy}>
                  {regBusy ? 'Membuat Kode...' : 'Dapatkan Kode Untuk Admin'}
                </button>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                  <button type="button" onClick={() => { setAuthView('register'); setLoginError(''); }} style={{ background: 'none', border: 'none', color: '#2563EB', fontWeight: 700, cursor: 'pointer', padding: 0 }}>
                    ← Kembali Daftar / Masuk
                  </button>
                  <button type="button" onClick={() => { setAuthView('kode'); setLoginError(''); }} style={{ background: 'none', border: 'none', color: '#2563EB', fontWeight: 700, cursor: 'pointer', padding: 0 }}>
                    Sudah dapat kode?
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleRegister} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4, color: '#334155' }}>
                    Nama Kamu (huruf kecil semua)
                  </label>
                  <input
                    className="p-input"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value.toLowerCase())}
                    placeholder="contoh: budi santoso"
                    autoComplete="name"
                    autoCapitalize="none"
                    spellCheck={false}
                    style={{ textTransform: 'lowercase' }}
                    required
                  />
                </div>

                {authView === 'kode' ? (
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4, color: '#334155' }}>
                      Kode Akun dari Admin
                    </label>
                    <input
                      className="p-input"
                      value={recoveryCodeInput}
                      onChange={(e) => setRecoveryCodeInput(e.target.value.toUpperCase())}
                      placeholder="Contoh: DKC-1234"
                      required
                    />
                  </div>
                ) : (
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4, color: '#334155' }}>
                      Bagian / Unit
                    </label>
                    <select
                      className="p-select"
                      value={regBagian}
                      onChange={(e) => setRegBagian(e.target.value as any)}
                    >
                      <option value="dkc">DKC / Sekretaris (Inventaris &amp; Surat)</option>
                      <option value="cyber">Unit Cyber (CYJI)</option>
                      <option value="paspanca">Unit Paspanca</option>
                      <option value="ubaloka">Unit Ubaloka</option>
                      <option value="unpasa">Unit UNPASA</option>
                      <option value="unprada">Unit UNPRADA</option>
                    </select>
                  </div>
                )}

                {loginError && (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: '#FEF2F2',
                      border: '1px solid #FECACA',
                      color: '#B91C1C',
                      fontSize: 13,
                      fontWeight: 600,
                    }}
                  >
                    {loginError}
                  </div>
                )}

                <button
                  type="submit"
                  className="p-btn p-btn-outline"
                  style={{ width: '100%', padding: '12px 16px', fontSize: 15, fontWeight: 700 }}
                  disabled={regBusy}
                >
                  {regBusy ? 'Memproses...' : authView === 'kode' ? 'Masuk dengan Kode Akun' : 'Daftar & Masuk (1 Akun)'}
                </button>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginTop: 2 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthView('lupa');
                      setLoginError('');
                    }}
                    style={{ background: 'none', border: 'none', color: '#2563EB', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                  >
                    Lupa Akun?
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthView(authView === 'kode' ? 'register' : 'kode');
                      setLoginError('');
                    }}
                    style={{ background: 'none', border: 'none', color: '#475569', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                  >
                    {authView === 'kode' ? 'Daftar / Masuk Biasa' : 'Masuk Pakai Kode Akun'}
                  </button>
                </div>
              </form>
            )}

            {installPrompt && (
              <button
                type="button"
                className="p-btn p-btn-outline"
                style={{ width: '100%', padding: '10px 16px', fontSize: 14 }}
                onClick={triggerInstall}
              >
                📲 Install Aplikasi ke HP / Desktop
              </button>
            )}
          </div>
        </section>
      </div>
    );
  }

  // DYNAMIC THEME PER ROLE
  const themeVars = {
    '--accent': roleConfig.theme.primary,
    '--accent-dark': roleConfig.theme.primaryDark,
    '--accent-soft': roleConfig.theme.primarySoft,
    '--accent-border': roleConfig.theme.border,
    '--bg-page': roleConfig.theme.bgPage,
    '--text-headline': roleConfig.theme.textHeadline,
    '--badge-bg': roleConfig.theme.badgeBg,
    '--badge-text': roleConfig.theme.badgeText,
  } as React.CSSProperties;

  // MENU ITEMS BERDASARKAN HAK AKSES
  const menuItems: { id: MenuTab; label: string; desc: string }[] = [];
  if (roleConfig.permissions.finance) {
    menuItems.push({ id: 'keuangan', label: 'Keuangan', desc: 'Transaksi, pos & rekap saldo' });
  }
  if (roleConfig.permissions.kas) {
    menuItems.push({ id: 'kas', label: 'Kas Anggota', desc: 'Iuran bulanan anggota' });
    if (roleConfig.permissions.kasEdit || activeIuranCount > 0) {
      menuItems.push({ id: 'iuran', label: 'Iuran Kegiatan', desc: 'Iuran kegiatan & cicilan' });
    }
  }
  if (roleConfig.permissions.inventaris) {
    menuItems.push({
      id: 'inventaris',
      label: roleConfig.permissions.unitOnly ? `Inventaris ${roleConfig.shortLabel}` : 'Inventaris',
      desc: 'Data barang & kondisi',
    });
  }
  if (roleConfig.permissions.surat) {
    menuItems.push({ id: 'surat', label: 'Persuratan', desc: 'Arsip surat masuk & keluar' });
    menuItems.push({ id: 'sppd', label: 'SPPD', desc: 'Arsip surat perjalanan dinas' });
    menuItems.push({ id: 'notadinas', label: 'Nota Dinas', desc: 'Arsip nota dinas internal' });
    menuItems.push({ id: 'carisurat', label: 'Cari Surat', desc: 'Cari arsip & berkas Google Drive' });
  }
  if (roleConfig.permissions.kas) {
    menuItems.push({ id: 'agenda', label: 'Agenda', desc: 'Jadwal kegiatan & notulen rapat' });
  }
  if (roleConfig.permissions.piket) {
    menuItems.push({ id: 'piket', label: 'Piket', desc: 'Jadwal & lapor foto piket' });
    menuItems.push({ id: 'poin', label: 'Poin', desc: 'Klasemen poin piket' });
  }

  const currentMenu = menuItems.find((m) => m.id === activeTab) ?? menuItems[0];
  const initial = (session.userName || roleConfig.shortLabel || '?').trim().charAt(0).toUpperCase();

  const selectTab = (id: MenuTab) => {
    setActiveTab(id);
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const onDrawerTouchStart = (e: React.TouchEvent) => {
    swipeStartX.current = e.touches[0].clientX;
  };
  const onDrawerTouchEnd = (e: React.TouchEvent) => {
    if (swipeStartX.current === null) return;
    const dx = e.changedTouches[0].clientX - swipeStartX.current;
    swipeStartX.current = null;
    if (dx < -60) setMenuOpen(false); // geser ke kiri = tutup
  };

  return (
    <div className="portal-root" style={themeVars}>
      {/* ===== HEADER ===== */}
      <header className="app-header">
        <div className="app-header-inner">
          <button
            type="button"
            className="icon-btn app-header-menu"
            aria-label="Buka menu"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            <Icon name="menu" />
          </button>

          {/* Logo + nama (desktop) */}
          <div className="app-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon-192.png" alt="" className="app-brand-logo" />
            <div className="app-brand-text">
              <strong>Ini Sanggar</strong>
              <span>{roleConfig.label}</span>
            </div>
          </div>

          {/* Judul halaman (HP) */}
          <div className="app-header-title">
            <span className="app-header-eyebrow">{roleConfig.label}</span>
            <h1>{currentMenu?.label}</h1>
          </div>

          {/* Menu horizontal (desktop) */}
          <nav className="app-header-nav" aria-label="Menu utama">
            {menuItems.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`app-nav-link ${activeTab === m.id ? 'active' : ''}`}
                aria-current={activeTab === m.id ? 'page' : undefined}
                onClick={() => selectTab(m.id)}
              >
                <Icon name={MENU_ICON[m.id]} size={18} />
                <span>{m.label}</span>
              </button>
            ))}
          </nav>

          <div className="app-header-right">
            {installPrompt && (
              <button type="button" className="p-btn p-btn-outline app-install-desktop" onClick={triggerInstall}>
                <Icon name="download" size={16} />
                Install
              </button>
            )}
            <button
              type="button"
              className="app-avatar"
              aria-label={`Akun ${session.userName}. Buka menu`}
              onClick={() => setMenuOpen(true)}
            >
              {initial}
            </button>
            <button type="button" className="p-btn p-btn-outline app-logout-desktop" onClick={handleLogout}>
              <Icon name="logout" size={16} />
              Keluar
            </button>
          </div>
        </div>
      </header>

      {/* ===== DRAWER MENU (HP) ===== */}
      <div className={`drawer-root ${menuOpen ? 'open' : ''}`} aria-hidden={!menuOpen}>
        <div className="drawer-backdrop" onClick={() => setMenuOpen(false)} />
        <aside
          className="drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi"
          onTouchStart={onDrawerTouchStart}
          onTouchEnd={onDrawerTouchEnd}
        >
          <div className="drawer-head">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon-192.png" alt="" className="drawer-logo" />
            <div className="drawer-user">
              <strong>{session.userName}</strong>
              <span>{roleConfig.label}</span>
            </div>
            <button
              ref={drawerCloseRef}
              type="button"
              className="icon-btn"
              aria-label="Tutup menu"
              onClick={() => setMenuOpen(false)}
            >
              <Icon name="close" />
            </button>
          </div>

          <nav className="drawer-list" aria-label="Menu">
            {menuItems.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`drawer-item ${activeTab === m.id ? 'active' : ''}`}
                aria-current={activeTab === m.id ? 'page' : undefined}
                tabIndex={menuOpen ? 0 : -1}
                onClick={() => selectTab(m.id)}
              >
                <span className="drawer-item-icon">
                  <Icon name={MENU_ICON[m.id]} />
                </span>
                <span className="drawer-item-text">
                  <strong>{m.label}</strong>
                  <small>{m.desc}</small>
                </span>
              </button>
            ))}
          </nav>

          <div className="drawer-foot">
            {installPrompt && (
              <button
                type="button"
                className="drawer-item"
                tabIndex={menuOpen ? 0 : -1}
                onClick={() => {
                  setMenuOpen(false);
                  triggerInstall();
                }}
              >
                <span className="drawer-item-icon">
                  <Icon name="download" />
                </span>
                <span className="drawer-item-text">
                  <strong>Install aplikasi</strong>
                  <small>Pasang di layar utama HP</small>
                </span>
              </button>
            )}
            {showIosHint && !installPrompt && (
              <p className="drawer-hint">
                Untuk memasang di iPhone: ketuk tombol <b>Bagikan</b> lalu pilih <b>Tambah ke Layar Utama</b>.
              </p>
            )}
            <button
              type="button"
              className="drawer-item danger"
              tabIndex={menuOpen ? 0 : -1}
              onClick={handleLogout}
            >
              <span className="drawer-item-icon">
                <Icon name="logout" />
              </span>
              <span className="drawer-item-text">
                <strong>Keluar / Ganti akses</strong>
              </span>
            </button>
          </div>
        </aside>
      </div>

      {/* ===== KONTEN ===== */}
      <main className="portal-main">
        {activeTab === 'keuangan' && roleConfig.permissions.finance && (
          <FinancePanel
            data={financeData}
            loading={financeLoading}
            selectedBook={selectedBook}
            onSelectBook={setSelectedBook}
            onRefresh={() => loadFinance(selectedBook)}
          />
        )}

        {activeTab === 'kas' && roleConfig.permissions.kas && (
          <KasPanel readOnly={!roleConfig.permissions.kasEdit} refreshTrigger={kasRefresh} />
        )}

        {activeTab === 'iuran' && roleConfig.permissions.kas && (
          <IuranPanel readOnly={!roleConfig.permissions.kasEdit} onDataChange={setActiveIuranCount} />
        )}

        {activeTab === 'inventaris' && roleConfig.permissions.inventaris && (
          <InventarisPanel
            unitOnly={roleConfig.permissions.unitOnly}
            refreshTrigger={invRefresh}
          />
        )}

        {activeTab === 'surat' && roleConfig.permissions.surat && (
          <SuratPanel key="surat" mode="Surat" userName={session.userName} refreshTrigger={suratRefresh} />
        )}

        {activeTab === 'sppd' && roleConfig.permissions.surat && (
          <SuratPanel key="sppd" mode="SPPD" userName={session.userName} refreshTrigger={suratRefresh} />
        )}

        {activeTab === 'notadinas' && roleConfig.permissions.surat && (
          <SuratPanel key="notadinas" mode="Nota Dinas" userName={session.userName} refreshTrigger={suratRefresh} />
        )}

        {activeTab === 'carisurat' && roleConfig.permissions.surat && <CariSuratPanel />}

        {activeTab === 'agenda' && roleConfig.permissions.kas && (
          <AgendaPanel userName={session.userName} />
        )}

        {activeTab === 'piket' && roleConfig.permissions.piket && (
          <PiketPanel
            userName={session.userName}
            unitOnly={roleConfig.permissions.unitOnly}
            canManage={roleConfig.permissions.piketManage}
          />
        )}

        {activeTab === 'poin' && roleConfig.permissions.piket && (
          <PoinPanel unitOnly={roleConfig.permissions.unitOnly} />
        )}
      </main>
    </div>
  );
}
