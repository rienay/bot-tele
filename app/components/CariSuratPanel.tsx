'use client';

import { useState, useCallback } from 'react';

interface SearchResultItem {
  id: string;
  source: 'sheet' | 'drive';
  kodeArsip?: string;
  jenis: string;
  nomorSurat: string;
  tanggalSurat: string;
  pengirim: string;
  tujuan: string;
  perihal: string;
  kategori: string;
  sifat: string;
  ringkasan: string;
  berkas: string;
  score: number;
}

const QUICK_CHIPS = ['semua', 'undangan', 'mandat', 'izin', 'sppd', 'nota dinas'];

export default function CariSuratPanel() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchedQuery, setSearchedQuery] = useState('');
  const [error, setError] = useState<string | null>(null);

  const runSearch = useCallback(async (q: string) => {
    const clean = q.trim() || 'semua';
    setLoading(true);
    setHasSearched(true);
    setError(null);
    setSearchedQuery(clean);
    try {
      const res = await fetch(`/api/surat/search?q=${encodeURIComponent(clean)}`);
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Gagal mencari surat');
      setResults(json.results || []);
    } catch (err: any) {
      setError(err?.message || 'Terjadi gangguan saat mencari.');
    } finally {
      setLoading(false);
    }
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Search Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runSearch(query);
        }}
        style={{ display: 'flex', gap: 8 }}
      >
        <input
          className="p-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari surat atau berkas di Drive (cth: undangan, izin, sppd)..."
        />
        <button type="submit" className="p-btn p-btn-primary" style={{ flexShrink: 0 }} disabled={loading}>
          {loading ? 'Mencari...' : '🔍 Cari'}
        </button>
      </form>

      {/* Quick Chips */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {QUICK_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            className="chat-chip"
            onClick={() => {
              setQuery(chip === 'semua' ? '' : chip);
              runSearch(chip);
            }}
          >
            {chip}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-card" style={{ padding: '12px 14px', color: '#B91C1C', fontSize: 13, fontWeight: 600 }}>
          ❌ {error}
        </div>
      )}

      {/* Results Header */}
      {hasSearched && (
        <div style={{ fontSize: 13, fontWeight: 700, color: '#475569' }}>
          {loading
            ? `Mencari "${searchedQuery}" di Arsip & Google Drive...`
            : `Ditemukan ${results.length} hasil untuk "${searchedQuery}"`}
        </div>
      )}

      {/* Results List */}
      {hasSearched && !loading && results.length === 0 ? (
        <div className="p-card" style={{ textAlign: 'center', color: '#64748B', padding: 28, fontSize: 14 }}>
          Tidak ada surat atau berkas Drive yang cocok dengan &ldquo;{searchedQuery}&rdquo;.
        </div>
      ) : hasSearched ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {results.map((item) => {
            const firstLink = item.berkas ? item.berkas.split('\n')[0].trim() : '';
            return (
              <div key={`${item.source}-${item.id}`} className="m-item-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span
                      className="p-badge"
                      style={{
                        background: item.source === 'drive' ? '#FEF3C7' : '#DCFCE7',
                        color: item.source === 'drive' ? '#92400E' : '#166534',
                      }}
                    >
                      {item.source === 'drive' ? 'Google Drive' : 'Arsip Sheets'}
                    </span>
                    {item.kodeArsip && (
                      <span style={{ fontSize: 12, fontWeight: 700, color: '#475569' }}>{item.kodeArsip}</span>
                    )}
                  </div>
                  <span className="p-badge">{item.jenis}</span>
                </div>

                <div style={{ fontWeight: 700, fontSize: 15, color: '#0F172A', lineHeight: 1.35 }}>
                  {item.perihal}
                </div>

                <div style={{ fontSize: 12, color: '#64748B', display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {item.nomorSurat && item.nomorSurat !== '-' && <span>No: {item.nomorSurat}</span>}
                  {item.tanggalSurat && item.tanggalSurat !== '-' && <span>• {item.tanggalSurat}</span>}
                  <span>• {item.pengirim} → {item.tujuan}</span>
                </div>

                {item.ringkasan && item.ringkasan !== '-' && (
                  <div style={{ fontSize: 12, color: '#475569' }}>{item.ringkasan}</div>
                )}

                {firstLink && (
                  <div style={{ marginTop: 2 }}>
                    <a
                      href={firstLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-btn p-btn-outline"
                      style={{ padding: '6px 12px', fontSize: 12, minHeight: 34, textDecoration: 'none' }}
                    >
                      📄 Buka / Download Berkas ↗
                    </a>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
