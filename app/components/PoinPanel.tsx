'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { downloadCsv, printReport } from '@/lib/exportReport';

type PiketKategori = 'DKC' | 'Unit';

interface PiketPointAnggota {
  nama: string;
  unit: string;
  kategori: PiketKategori;
  jumlahPiket: number;
  totalPoin: number;
}

interface PiketPointUnit {
  unit: string;
  kategori: PiketKategori;
  jumlahPiket: number;
  totalPoin: number;
}

function GoldCoin({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" style={{ flexShrink: 0 }}>
      <defs>
        <radialGradient id="goldCoinGrad" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="55%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#CA8A04" />
        </radialGradient>
      </defs>
      <circle cx="16" cy="16" r="14" fill="url(#goldCoinGrad)" stroke="#FDE047" strokeWidth="1.5" />
      <path
        d="M16 8.5l2.2 4.5 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z"
        fill="#EAB308"
        stroke="#A16207"
        strokeWidth="0.8"
      />
    </svg>
  );
}

function getLevel(poin: number): number {
  return Math.max(1, Math.floor(poin / 30) + 1);
}

function getInitials(name: string): string {
  const parts = String(name || '?').trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return String(name || '?').slice(0, 2).toUpperCase();
}

const AVATAR_COLORS = [
  ['#EC4899', '#9D174D'],
  ['#8B5CF6', '#5B21B6'],
  ['#3B82F6', '#1D4ED8'],
  ['#10B981', '#047857'],
  ['#F59E0B', '#B45309'],
  ['#06B6D4', '#0E7490'],
];

function getAvatarGradient(name: string): [string, string] {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length] as [string, string];
}

export default function PoinPanel({
  unitOnly = null,
}: {
  unitOnly?: 'CYJI' | 'Paspanca' | 'Ubaloka' | 'UNPASA' | 'UNPRADA' | null;
}) {
  const [mode, setMode] = useState<'anggota' | 'unit'>('anggota');
  const [kategoriFilter, setKategoriFilter] = useState<'Semua' | PiketKategori>(
    unitOnly ? 'Unit' : 'Semua'
  );
  const [byAnggota, setByAnggota] = useState<PiketPointAnggota[]>([]);
  const [byUnit, setByUnit] = useState<PiketPointUnit[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/piket');
      const json = await res.json();
      if (json.success && json.data?.leaderboard) {
        setByAnggota(json.data.leaderboard.byAnggota || []);
        setByUnit(json.data.leaderboard.byUnit || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const rankedList = useMemo(() => {
    if (mode === 'unit') {
      return byUnit
        .filter((u) => kategoriFilter === 'Semua' || u.kategori === kategoriFilter)
        .map((u) => ({
          key: `${u.unit}-${u.kategori}`,
          title: u.unit,
          subtitle: `${u.kategori} · ${u.jumlahPiket}x piket`,
          kategori: u.kategori,
          unit: u.unit,
          jumlahPiket: u.jumlahPiket,
          totalPoin: u.totalPoin,
        }));
    }
    return byAnggota
      .filter((a) => kategoriFilter === 'Semua' || a.kategori === kategoriFilter)
      .map((a) => ({
        key: `${a.nama}-${a.unit}-${a.kategori}`,
        title: a.nama,
        subtitle: `${a.unit} · ${a.jumlahPiket}x piket`,
        kategori: a.kategori,
        unit: a.unit,
        jumlahPiket: a.jumlahPiket,
        totalPoin: a.totalPoin,
      }));
  }, [mode, kategoriFilter, byAnggota, byUnit]);

  const top1 = rankedList[0] || null;
  const top2 = rankedList[1] || null;
  const top3 = rankedList[2] || null;
  const rest = rankedList.slice(3);

  const podiumSlots = [
    { rank: 2, entry: top2, height: 126, stars: '★★', delay: '0s' },
    { rank: 1, entry: top1, height: 168, stars: '★', delay: '0s' },
    { rank: 3, entry: top3, height: 98, stars: '★★★', delay: '0s' },
  ];

  const handleExportCsv = () => {
    downloadCsv(
      `poin-piket-${mode}-${kategoriFilter.toLowerCase()}.csv`,
      ['Peringkat', mode === 'unit' ? 'Unit' : 'Nama', 'Kategori', 'Jumlah Piket', 'Total Poin'],
      rankedList.map((r, i) => [i + 1, r.title, r.kategori, r.jumlahPiket, r.totalPoin])
    );
  };

  const handlePrintPdf = () => {
    printReport({
      title: `Klasemen Poin Piket (${mode === 'unit' ? 'Per Unit & DKC' : 'Per Anggota'})`,
      subtitle: `Kategori: ${kategoriFilter}`,
      headers: ['Rank', mode === 'unit' ? 'Unit' : 'Nama', 'Keterangan', 'Total Poin'],
      rows: rankedList.map((r, i) => [`#${i + 1}`, r.title, r.subtitle, `${r.totalPoin} pts`]),
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Cosmic Leaderboard Container */}
      <div
        style={{
          borderRadius: 22,
          overflow: 'hidden',
          background:
            'radial-gradient(circle at 50% 42%, rgba(139, 92, 246, 0.26) 0%, #17103B 46%, #0D0924 100%)',
          color: '#FFFFFF',
          boxShadow: '0 16px 38px rgba(13, 9, 36, 0.35)',
          border: '1px solid rgba(167, 139, 250, 0.22)',
        }}
      >
        {/* Top Controls: 2 neat rows on mobile, crisp high contrast */}
        <div
          style={{
            padding: '14px 14px 6px',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          {/* Row 1: Mode toggle + compact Export/Refresh */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <div style={{ display: 'inline-flex', background: 'rgba(255,255,255,0.08)', padding: 3, borderRadius: 11, gap: 3 }}>
              <button
                type="button"
                onClick={() => setMode('anggota')}
                style={{
                  border: 'none',
                  borderRadius: 8,
                  padding: '6px 12px',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: mode === 'anggota' ? 'linear-gradient(135deg, #A855F7, #EC4899)' : 'transparent',
                  color: '#FFFFFF',
                  whiteSpace: 'nowrap',
                }}
              >
                Anggota
              </button>
              <button
                type="button"
                onClick={() => setMode('unit')}
                style={{
                  border: 'none',
                  borderRadius: 8,
                  padding: '6px 12px',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: mode === 'unit' ? 'linear-gradient(135deg, #A855F7, #EC4899)' : 'transparent',
                  color: '#FFFFFF',
                  whiteSpace: 'nowrap',
                }}
              >
                Unit &amp; DKC
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={rankedList.length === 0}
                style={{
                  border: '1px solid rgba(255,255,255,0.18)',
                  background: 'rgba(255,255,255,0.08)',
                  color: '#F8FAFC',
                  borderRadius: 8,
                  padding: '6px 9px',
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                CSV
              </button>
              <button
                type="button"
                onClick={handlePrintPdf}
                disabled={rankedList.length === 0}
                style={{
                  border: '1px solid rgba(255,255,255,0.18)',
                  background: 'rgba(255,255,255,0.08)',
                  color: '#F8FAFC',
                  borderRadius: 8,
                  padding: '6px 9px',
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                PDF
              </button>
              <button
                type="button"
                onClick={loadData}
                disabled={loading}
                style={{
                  border: '1px solid rgba(255,255,255,0.18)',
                  background: 'rgba(255,255,255,0.08)',
                  color: '#F8FAFC',
                  borderRadius: 8,
                  padding: '6px 9px',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
                aria-label="Segarkan klasemen"
              >
                {loading ? '…' : '↻'}
              </button>
            </div>
          </div>

          {/* Row 2: Full-width Kategori Segmented Pill */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', background: 'rgba(255,255,255,0.07)', padding: 3, borderRadius: 10, gap: 3 }}>
            {(['Semua', 'DKC', 'Unit'] as const).map((kat) => (
              <button
                key={kat}
                type="button"
                onClick={() => setKategoriFilter(kat)}
                style={{
                  border: 'none',
                  borderRadius: 8,
                  padding: '6px 8px',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: kategoriFilter === kat ? '#7C3AED' : 'transparent',
                  color: kategoriFilter === kat ? '#FFFFFF' : '#CBD5E1',
                }}
              >
                {kat}
              </button>
            ))}
          </div>
        </div>

        {/* 3D Podium Top 3 */}
        {loading && rankedList.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px 16px', color: '#CBD5E1', fontSize: 14 }}>
            Memuat klasemen poin...
          </div>
        ) : rankedList.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px 16px', color: '#CBD5E1', fontSize: 14 }}>
            Belum ada poin piket tercatat. Upload foto piket di menu Piket untuk mulai mengumpulkan poin!
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1.15fr 1fr',
              alignItems: 'end',
              gap: 6,
              padding: `20px 12px ${rest.length === 0 ? 18 : 0}px`,
              maxWidth: 500,
              margin: '0 auto',
            }}
          >
            {podiumSlots.map(({ rank, entry, height, stars }) => {
              const avatarSize = rank === 1 ? 72 : 58;
              const [c1, c2] = getAvatarGradient(entry?.title || String(rank));
              return (
                <div
                  key={rank}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    opacity: entry ? 1 : 0.45,
                  }}
                >
                  {/* Star Crown */}
                  <div
                    style={{
                      fontSize: rank === 1 ? 15 : 12,
                      color: '#F9A8D4',
                      textShadow: '0 0 8px rgba(236, 72, 153, 0.9)',
                      marginBottom: -7,
                      zIndex: 3,
                      letterSpacing: 1,
                    }}
                  >
                    {stars}
                  </div>

                  {/* Avatar Circle */}
                  <div
                    style={{
                      width: avatarSize,
                      height: avatarSize,
                      borderRadius: '50%',
                      padding: 3,
                      background:
                        rank === 1
                          ? 'linear-gradient(135deg, #F472B6, #C084FC, #FACC15)'
                          : 'linear-gradient(135deg, #C084FC, #EC4899)',
                      boxShadow:
                        rank === 1
                          ? '0 0 20px rgba(236, 72, 153, 0.5)'
                          : '0 0 12px rgba(168, 85, 247, 0.35)',
                      zIndex: 2,
                    }}
                  >
                    <div
                      style={{
                        width: '100%',
                        height: '100%',
                        borderRadius: '50%',
                        background: entry ? `linear-gradient(135deg, ${c1}, ${c2})` : '#1F1847',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 800,
                        fontSize: rank === 1 ? 21 : 16,
                        color: '#FFFFFF',
                        border: '2px solid #150E36',
                      }}
                    >
                      {entry ? getInitials(entry.title) : '-'}
                    </div>
                  </div>

                  {/* Name */}
                  <div
                    style={{
                      marginTop: 7,
                      marginBottom: 8,
                      fontWeight: 700,
                      fontSize: rank === 1 ? 13.5 : 12,
                      textAlign: 'center',
                      color: '#F8FAFC',
                      lineHeight: 1.2,
                      maxWidth: '100%',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      padding: '0 4px',
                    }}
                    title={entry?.title || ''}
                  >
                    {entry ? entry.title : 'Kosong'}
                  </div>

                  {/* 3D Podium Block */}
                  <div
                    style={{
                      width: '100%',
                      height: rank === 1 ? 148 : rank === 2 ? 112 : 88,
                      borderRadius: rest.length === 0 ? '14px' : '14px 14px 0 0',
                      background:
                        rank === 1
                          ? 'linear-gradient(180deg, #C084FC 0%, #9333EA 42%, #581C87 100%)'
                          : 'linear-gradient(180deg, #A855F7 0%, #7E22CE 55%, #4C1D95 100%)',
                      boxShadow:
                        rank === 1
                          ? 'inset 0 4px 0 rgba(255,255,255,0.38), 0 -4px 18px rgba(168, 85, 247, 0.35)'
                          : 'inset 0 3px 0 rgba(255,255,255,0.28)',
                      position: 'relative',
                      overflow: 'hidden',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      paddingTop: 12,
                    }}
                  >
                    <GoldCoin size={rank === 1 ? 28 : 22} />
                    <div
                      style={{
                        marginTop: 5,
                        fontWeight: 800,
                        fontSize: rank === 1 ? 17 : 14,
                        color: '#FFFFFF',
                        zIndex: 2,
                      }}
                    >
                      {entry ? entry.totalPoin : 0}
                    </div>
                    <div
                      style={{
                        position: 'absolute',
                        bottom: 4,
                        fontWeight: 900,
                        fontSize: rank === 1 ? 60 : 46,
                        lineHeight: 1,
                        color: 'rgba(30, 11, 68, 0.32)',
                        userSelect: 'none',
                        pointerEvents: 'none',
                      }}
                    >
                      {rank}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Bottom Sheet: Rank 4+ (hanya tampil jika ada peringkat #4+) */}
        {rest.length > 0 && (
          <div
            style={{
              background: '#140F33',
              borderTop: '2px solid rgba(168, 85, 247, 0.35)',
              borderRadius: '20px 20px 0 0',
              padding: '14px 12px 16px',
              display: 'flex',
              flexDirection: 'column',
              gap: 9,
            }}
          >
            {rest.map((item, idx) => {
                const rankNum = idx + 4;
                const [c1, c2] = getAvatarGradient(item.title);
                const level = getLevel(item.totalPoin);
                return (
                  <div
                    key={item.key}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '10px 14px',
                      borderRadius: 14,
                      background:
                        'linear-gradient(135deg, rgba(67, 41, 128, 0.55) 0%, rgba(34, 23, 79, 0.9) 100%)',
                      border: '1px solid rgba(168, 85, 247, 0.35)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 800,
                          color: '#C4B5FD',
                          minWidth: 22,
                          textAlign: 'center',
                        }}
                      >
                        #{rankNum}
                      </span>
                      <div
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: 12,
                          background: `linear-gradient(135deg, ${c1}, ${c2})`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 800,
                          fontSize: 15,
                          color: '#FFFFFF',
                          flexShrink: 0,
                          border: '1px solid rgba(255,255,255,0.2)',
                        }}
                      >
                        {getInitials(item.title)}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontWeight: 700,
                            fontSize: 14.5,
                            color: '#FFFFFF',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {item.title}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                          <span
                            style={{
                              padding: '2px 10px',
                              borderRadius: 6,
                              fontSize: 10.5,
                              fontWeight: 800,
                              background: 'linear-gradient(90deg, #9333EA, #C026D3)',
                              color: '#FFFFFF',
                              letterSpacing: '0.03em',
                            }}
                          >
                            LV-{level}
                          </span>
                          <span style={{ fontSize: 11.5, color: '#CBD5E1' }}>{item.subtitle}</span>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                      <span style={{ fontWeight: 800, fontSize: 15, color: '#FFFFFF' }}>
                        +{item.totalPoin}
                      </span>
                      <GoldCoin size={24} />
                    </div>
                  </div>
                );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
