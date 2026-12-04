'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';

interface InventarisItem {
  kodeBarang: string;
  namaBarang: string;
  unit: string;
  jumlah: string | number;
  tahun: string | number;
  sumber: string;
  kondisi: string;
  foto: string;
  displayFoto?: string;
  keterangan: string;
}

const UNITS = ['DKC', 'CYJI', 'Paspanca', 'Ubaloka', 'UNPASA'];
const KONDISI_LIST = ['Baik', 'Rusak Ringan', 'Rusak Berat', 'Hilang'];

export default function InventarisPanel({
  unitOnly = null,
  refreshTrigger = 0,
}: {
  unitOnly?: 'CYJI' | 'Paspanca' | 'Ubaloka' | 'UNPASA' | null;
  refreshTrigger?: number;
}) {
  const [items, setItems] = useState<InventarisItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [unitFilter, setUnitFilter] = useState<string>(unitOnly || 'Semua');
  const [kondisiFilter, setKondisiFilter] = useState('Semua');
  const [tahunFilter, setTahunFilter] = useState('Semua');
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // Add form
  const [namaBarang, setNamaBarang] = useState('');
  const [unit, setUnit] = useState<string>(unitOnly || 'DKC');
  const [jumlah, setJumlah] = useState('1');
  const [tahun, setTahun] = useState(String(new Date().getFullYear()));
  const [sumber, setSumber] = useState('Pembelian Kas');
  const [kondisi, setKondisi] = useState('Baik');
  const [keterangan, setKeterangan] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const handleSelectPhoto = (selected: File | null) => {
    setFile(selected);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return selected ? URL.createObjectURL(selected) : null;
    });
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const targetUnit = unitOnly || unitFilter;
      const res = await fetch(
        `/api/inventaris?unit=${encodeURIComponent(targetUnit)}&kondisi=${encodeURIComponent(kondisiFilter)}`
      );
      const json = await res.json();
      if (json.success && json.data) {
        setItems(json.data.items || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [unitOnly, unitFilter, kondisiFilter]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshTrigger]);

  const availableYears = useMemo(() => {
    const years = new Set<string>([String(new Date().getFullYear())]);
    items.forEach((it) => {
      const y = String(it.tahun || '').trim();
      if (/^\d{4}$/.test(y)) years.add(y);
    });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [items]);

  const filtered = useMemo(() => {
    return items.filter((it) => {
      if (tahunFilter !== 'Semua' && String(it.tahun || '').trim() !== tahunFilter) {
        return false;
      }
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        it.namaBarang.toLowerCase().includes(q) ||
        it.kodeBarang.toLowerCase().includes(q) ||
        it.unit.toLowerCase().includes(q) ||
        it.keterangan.toLowerCase().includes(q)
      );
    });
  }, [items, tahunFilter, search]);

  const stats = useMemo(() => {
    let baik = 0;
    let rusak = 0;
    for (const it of filtered) {
      if (it.kondisi === 'Baik') baik++;
      else rusak++;
    }
    return { total: filtered.length, baik, rusak };
  }, [filtered]);

  const submitAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append('namaBarang', namaBarang);
      fd.append('unit', unitOnly || unit);
      fd.append('jumlah', jumlah);
      fd.append('tahun', tahun);
      fd.append('sumber', sumber);
      fd.append('kondisi', kondisi);
      fd.append('keterangan', keterangan || '-');
      if (file) fd.append('file', file);

      const res = await fetch('/api/inventaris', { method: 'POST', body: fd });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);

      setMsg(`✅ Barang "${namaBarang}" berhasil dicatat (${json.item?.kodeBarang || ''}).`);
      setNamaBarang('');
      setJumlah('1');
      setKeterangan('');
      handleSelectPhoto(null);
      setShowAdd(false);
      await loadData();
    } catch (err: any) {
      setMsg(`❌ ${err?.message || 'Gagal menambah barang'}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {msg && (
        <div className="p-card" style={{ padding: '12px 16px', fontSize: 14, fontWeight: 600 }}>
          {msg}
        </div>
      )}

      {/* Hidden Camera Input */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={(e) => {
          const picked = e.target.files?.[0] || null;
          e.target.value = '';
          if (picked) {
            handleSelectPhoto(picked);
            setShowAdd(true);
          }
        }}
      />

      {/* Compact Stats */}
      <div className="p-grid-stats compact-3" style={{ marginBottom: 0 }}>
        <div className="p-stat-card highlight">
          <div className="p-stat-label">Total {unitOnly || 'Barang'}</div>
          <div className="p-stat-value">{stats.total}</div>
        </div>
        <div className="p-stat-card">
          <div className="p-stat-label" style={{ color: '#047857' }}>Baik</div>
          <div className="p-stat-value" style={{ color: '#047857' }}>{stats.baik}</div>
        </div>
        <div className="p-stat-card">
          <div className="p-stat-label" style={{ color: '#B91C1C' }}>Rusak</div>
          <div className="p-stat-value" style={{ color: '#B91C1C' }}>{stats.rusak}</div>
        </div>
      </div>

      {/* Unified Clean Toolbar (Desktop: single clean bar, Mobile: stacked neatly) */}
      <div className="p-toolbar-pro">
        <div className="p-search-box">
          <input
            className="p-input"
            placeholder="Cari nama barang atau kode..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="p-filter-group">
          {!unitOnly && (
            <select
              className="p-select"
              style={{ fontWeight: 600 }}
              value={unitFilter}
              onChange={(e) => setUnitFilter(e.target.value)}
            >
              <option value="Semua">Semua Unit</option>
              {UNITS.map((u) => (
                <option key={u} value={u}>{u === 'CYJI' ? 'CYJI (Cyber)' : u}</option>
              ))}
            </select>
          )}
          <select
            className="p-select"
            value={kondisiFilter}
            onChange={(e) => setKondisiFilter(e.target.value)}
          >
            <option value="Semua">Semua Kondisi</option>
            {KONDISI_LIST.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
          <select
            className="p-select"
            value={tahunFilter}
            onChange={(e) => setTahunFilter(e.target.value)}
          >
            <option value="Semua">Semua Tahun</option>
            {availableYears.map((y) => <option key={y} value={y}>Tahun {y}</option>)}
          </select>
        </div>

        <div className="p-action-group">
          <button
            type="button"
            className="p-btn p-btn-outline"
            onClick={() => {
              handleSelectPhoto(null);
              setShowAdd(true);
            }}
          >
            Input Manual
          </button>
          <button
            type="button"
            className="p-btn p-btn-outline"
            style={{ padding: '0 12px' }}
            onClick={loadData}
            disabled={loading}
            aria-label="Segarkan data"
            title="Segarkan data"
          >
            {loading ? '…' : '↻'}
          </button>
        </div>
      </div>

      {/* Table (Desktop) */}
      <div className="p-card desktop-only-table" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="p-table-wrap">
          <table className="p-table">
            <thead>
              <tr>
                <th>Kode</th>
                <th>Nama Barang</th>
                {!unitOnly && <th>Unit</th>}
                <th>Jumlah</th>
                <th>Tahun</th>
                <th>Kondisi</th>
                <th>Foto</th>
              </tr>
            </thead>
            <tbody>
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={unitOnly ? 6 : 7} style={{ textAlign: 'center', padding: 32, color: '#64748B' }}>
                    Memuat data inventaris...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={unitOnly ? 6 : 7} style={{ textAlign: 'center', padding: 32, color: '#64748B' }}>
                    Belum ada barang inventaris.
                  </td>
                </tr>
              ) : (
                filtered.map((it) => (
                  <tr key={it.kodeBarang}>
                    <td style={{ fontWeight: 700, fontSize: 13 }}>{it.kodeBarang}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{it.namaBarang}</div>
                      {it.keterangan && it.keterangan !== '-' && (
                        <div style={{ fontSize: 12, color: '#64748B' }}>{it.keterangan}</div>
                      )}
                    </td>
                    {!unitOnly && (
                      <td><span className="p-badge">{it.unit}</span></td>
                    )}
                    <td>{it.jumlah}</td>
                    <td>{it.tahun}</td>
                    <td>
                      <span
                        className="p-badge"
                        style={{
                          background: it.kondisi === 'Baik' ? '#DCFCE7' : '#FEE2E2',
                          color: it.kondisi === 'Baik' ? '#166534' : '#991B1B',
                        }}
                      >
                        {it.kondisi}
                      </span>
                    </td>
                    <td>
                      {it.foto ? (
                        <a
                          href={it.foto}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: 'var(--accent)', fontWeight: 600, fontSize: 13 }}
                        >
                          Lihat Foto
                        </a>
                      ) : (
                        <span style={{ color: '#94A3B8' }}>-</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cards (Mobile HP) */}
      <div className="mobile-only-cards">
        {loading && items.length === 0 ? (
          <div className="p-card" style={{ textAlign: 'center', color: '#64748B', fontSize: 14 }}>
            Memuat data inventaris...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-card" style={{ textAlign: 'center', color: '#64748B', fontSize: 14 }}>
            Belum ada barang inventaris.
          </div>
        ) : (
          filtered.map((it) => (
            <div key={it.kodeBarang} className="m-item-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748B' }}>{it.kodeBarang}</div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{it.namaBarang}</div>
                </div>
                <span
                  className="p-badge"
                  style={{
                    background: it.kondisi === 'Baik' ? '#DCFCE7' : '#FEE2E2',
                    color: it.kondisi === 'Baik' ? '#166534' : '#991B1B',
                    flexShrink: 0,
                  }}
                >
                  {it.kondisi}
                </span>
              </div>
              {it.keterangan && it.keterangan !== '-' && (
                <div style={{ fontSize: 12, color: '#64748B' }}>{it.keterangan}</div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: '#475569' }}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  {!unitOnly && <span className="p-badge">{it.unit}</span>}
                  <span>Jumlah: <strong>{it.jumlah}</strong></span>
                  <span>• {it.tahun}</span>
                </div>
                {it.foto && (
                  <a
                    href={it.foto}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: 'var(--accent)', fontWeight: 700 }}
                  >
                    📷 Foto
                  </a>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Add Modal */}
      {showAdd && (
        <div
          className="p-modal-overlay"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.5)',
            zIndex: 60,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={() => !busy && setShowAdd(false)}
        >
          <div
            className="p-card p-modal"
            style={{ width: '100%', maxWidth: 460, maxHeight: '90dvh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 18 }}>Tambah Barang Inventaris</h3>
              <button
                type="button"
                onClick={() => !busy && setShowAdd(false)}
                style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={submitAdd} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Nama Barang</label>
                <input className="p-input" required value={namaBarang} onChange={(e) => setNamaBarang(e.target.value)} placeholder="Contoh: Tenda Dome Kapasitas 4" />
              </div>
              <div className="p-grid-2">
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Unit</label>
                  {unitOnly ? (
                    <input className="p-input" value={unitOnly} disabled />
                  ) : (
                    <select className="p-select" value={unit} onChange={(e) => setUnit(e.target.value)}>
                      {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                    </select>
                  )}
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Jumlah</label>
                  <input className="p-input" required value={jumlah} onChange={(e) => setJumlah(e.target.value)} />
                </div>
              </div>
              <div className="p-grid-2">
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Kondisi</label>
                  <select className="p-select" value={kondisi} onChange={(e) => setKondisi(e.target.value)}>
                    {KONDISI_LIST.map((k) => <option key={k} value={k}>{k}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Tahun</label>
                  <input className="p-input" value={tahun} onChange={(e) => setTahun(e.target.value)} />
                </div>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Sumber</label>
                <input className="p-input" value={sumber} onChange={(e) => setSumber(e.target.value)} />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Keterangan (Opsional)</label>
                <input className="p-input" value={keterangan} onChange={(e) => setKeterangan(e.target.value)} placeholder="Lokasi simpan atau catatan" />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Foto Barang (Opsional)</label>
                {previewUrl && (
                  <div style={{ margin: '6px 0 8px' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewUrl}
                      alt="Preview Foto Barang"
                      style={{ width: '100%', maxHeight: 180, objectFit: 'cover', borderRadius: 10, border: '1px solid #E2E8F0' }}
                    />
                  </div>
                )}
                <input
                  className="p-input"
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => handleSelectPhoto(e.target.files?.[0] || null)}
                />
              </div>
              <button type="submit" className="p-btn p-btn-primary" disabled={busy}>
                {busy ? 'Menyimpan...' : 'Simpan Barang'}
              </button>
            </form>
          </div>
        </div>
      )}
      {/* Floating Action Button (+) */}
      <button
        type="button"
        className="p-fab"
        onClick={() => cameraInputRef.current?.click()}
        aria-label={`Tambah barang ${unitOnly || ''}`}
        title={`Tambah barang ${unitOnly || ''}`}
      >
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
    </div>
  );
}
