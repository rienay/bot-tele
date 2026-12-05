'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { downloadCsv, printReport } from '@/lib/exportReport';

interface SuratItem {
  rowNumber?: number;
  kodeArsip: string;
  jenis: 'Surat Masuk' | 'Surat Keluar' | 'SPPD' | 'Nota Dinas';
  nomorSurat: string;
  tanggalSurat: string;
  pengirim: string;
  tujuan: string;
  perihal: string;
  kategori: string;
  sifat: string;
  ringkasan: string;
  berkas: string;
}

const KATEGORI = ['Undangan', 'Permohonan', 'Pemberitahuan', 'Mandat / Tugas', 'Keputusan', 'Rekomendasi', 'Edaran', 'Lain-lain'];
const SIFAT = ['Biasa', 'Penting', 'Segera', 'Sangat Segera', 'Rahasia'];

export default function SuratPanel({
  mode = 'Surat',
  userName = 'Staff DKC',
  refreshTrigger = 0,
}: {
  mode?: 'Surat' | 'SPPD' | 'Nota Dinas';
  userName?: string;
  refreshTrigger?: number;
}) {
  const isFixedMode = mode === 'SPPD' || mode === 'Nota Dinas';
  const [items, setItems] = useState<SuratItem[]>([]);
  const [stats, setStats] = useState({ totalSurat: 0, totalMasuk: 0, totalKeluar: 0, totalPenting: 0 });
  const [loading, setLoading] = useState(true);
  const [jenisFilter, setJenisFilter] = useState(isFixedMode ? mode : 'Semua');
  const [tahunFilter, setTahunFilter] = useState('Semua');
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [editingItem, setEditingItem] = useState<SuratItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // Form
  const [jenis, setJenis] = useState<'Surat Masuk' | 'Surat Keluar' | 'SPPD' | 'Nota Dinas'>(
    isFixedMode ? mode : 'Surat Masuk'
  );
  const [nomorSurat, setNomorSurat] = useState('');
  const [tanggalSurat, setTanggalSurat] = useState(() => new Date().toISOString().slice(0, 10));
  const [pengirim, setPengirim] = useState('');
  const [tujuan, setTujuan] = useState('DKC Cilacap');
  const [perihal, setPerihal] = useState('');
  const [kategori, setKategori] = useState('Undangan');
  const [sifat, setSifat] = useState('Biasa');
  const [ringkasan, setRingkasan] = useState('');
  const [berkas, setBerkas] = useState('');
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/surat?jenis=${encodeURIComponent(jenisFilter)}`);
      const json = await res.json();
      if (json.success && json.data) {
        setItems(json.data.items || []);
        if (json.data.stats) setStats(json.data.stats);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [jenisFilter]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshTrigger]);

  const availableYears = useMemo(() => {
    const years = new Set<string>([String(new Date().getFullYear())]);
    items.forEach((it) => {
      const m = String(it.tanggalSurat || '').match(/^(\d{4})/);
      if (m) years.add(m[1]);
    });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [items]);

  const filtered = useMemo(() => {
    return items.filter((it) => {
      if (tahunFilter !== 'Semua' && !String(it.tanggalSurat || '').startsWith(tahunFilter)) {
        return false;
      }
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        it.perihal.toLowerCase().includes(q) ||
        it.nomorSurat.toLowerCase().includes(q) ||
        it.pengirim.toLowerCase().includes(q) ||
        it.kodeArsip.toLowerCase().includes(q)
      );
    });
  }, [items, tahunFilter, search]);

  const latestNomor = useMemo(() => {
    const first = filtered[0];
    if (!first) return '-';
    return first.nomorSurat && first.nomorSurat !== '-' ? first.nomorSurat : first.kodeArsip;
  }, [filtered]);

  const handleScanFile = async (file: File) => {
    setScanning(true);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/surat/scan', { method: 'POST', body: fd });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);

      if (json.fileUrl) setBerkas(json.fileUrl);
      if (json.parsed) {
        const p = json.parsed;
        if (!isFixedMode && p.jenis) setJenis(p.jenis);
        if (p.nomorSurat) setNomorSurat(p.nomorSurat);
        if (p.tanggalSurat) setTanggalSurat(p.tanggalSurat);
        if (p.pengirim) setPengirim(p.pengirim);
        if (p.tujuan) setTujuan(p.tujuan);
        if (p.perihal) setPerihal(p.perihal);
        if (p.kategori) setKategori(p.kategori);
        if (p.sifat) setSifat(p.sifat);
        if (p.ringkasan) setRingkasan(p.ringkasan);
      }
      setMsg('✅ Berkas berhasil dipindai AI! Periksa isian di bawah lalu klik Simpan.');
    } catch (err: any) {
      setMsg(`❌ ${err?.message || 'Gagal memindai berkas surat'}`);
    } finally {
      setScanning(false);
    }
  };

  const openAddModal = () => {
    setEditingItem(null);
    setJenis(isFixedMode ? mode : 'Surat Masuk');
    setNomorSurat('');
    setTanggalSurat(new Date().toISOString().slice(0, 10));
    setPengirim('');
    setTujuan('DKC Cilacap');
    setPerihal('');
    setKategori('Undangan');
    setSifat('Biasa');
    setRingkasan('');
    setBerkas('');
    setShowAdd(true);
  };

  const openEditModal = (s: SuratItem) => {
    setEditingItem(s);
    setJenis(s.jenis);
    setNomorSurat(s.nomorSurat === '-' ? '' : s.nomorSurat);
    setTanggalSurat(s.tanggalSurat || new Date().toISOString().slice(0, 10));
    setPengirim(s.pengirim === '-' ? '' : s.pengirim);
    setTujuan(s.tujuan === '-' ? '' : s.tujuan);
    setPerihal(s.perihal || '');
    setKategori(s.kategori || 'Lain-lain');
    setSifat(s.sifat || 'Biasa');
    setRingkasan(s.ringkasan === '-' ? '' : s.ringkasan);
    setBerkas(s.berkas || '');
    setShowAdd(true);
  };

  const handleDeleteSurat = async (s: SuratItem) => {
    if (!s.rowNumber) return;
    if (!confirm(`Hapus arsip "${s.perihal}" (${s.kodeArsip})?`)) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/surat?rowNumber=${s.rowNumber}`, { method: 'DELETE' });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setMsg(`✅ Arsip ${s.kodeArsip} berhasil dihapus.`);
      await loadData();
    } catch (err: any) {
      setMsg(`❌ ${err?.message || 'Gagal menghapus surat'}`);
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = () => {
    downloadCsv(
      `arsip-${mode.toLowerCase().replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Kode Arsip', 'Jenis', 'Nomor Surat', 'Tanggal', 'Pengirim', 'Tujuan', 'Perihal', 'Kategori', 'Sifat', 'Berkas'],
      filtered.map((s) => [
        s.kodeArsip,
        s.jenis,
        s.nomorSurat,
        s.tanggalSurat,
        s.pengirim,
        s.tujuan,
        s.perihal,
        s.kategori,
        s.sifat,
        s.berkas || '',
      ])
    );
  };

  const handlePrintPdf = () => {
    printReport({
      title: `Laporan Arsip ${isFixedMode ? mode : 'Persuratan'}`,
      subtitle: `Total ${filtered.length} arsip terfilter`,
      summaryItems: [
        { label: 'Total Arsip', value: String(filtered.length) },
        { label: 'Surat Masuk', value: String(stats.totalMasuk) },
        { label: 'Surat Keluar', value: String(stats.totalKeluar) },
      ],
      headers: ['Kode', 'Jenis', 'Tanggal', 'Nomor Surat', 'Perihal', 'Pengirim / Tujuan'],
      rows: filtered.map((s) => [
        s.kodeArsip,
        s.jenis,
        s.tanggalSurat,
        s.nomorSurat,
        s.perihal,
        `${s.pengirim} → ${s.tujuan}`,
      ]),
    });
  };

  const submitSurat = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const isEdit = Boolean(editingItem?.rowNumber);
      const res = await fetch('/api/surat', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isEdit ? { rowNumber: editingItem?.rowNumber } : {}),
          jenis,
          nomorSurat: nomorSurat || '-',
          tanggalSurat,
          tanggalDiterima: tanggalSurat,
          pengirim: pengirim || '-',
          tujuan: tujuan || '-',
          perihal,
          kategori,
          sifat,
          ringkasan: ringkasan || '-',
          berkas,
          pic: userName,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);

      setMsg(
        isEdit
          ? `✅ Arsip ${editingItem?.kodeArsip || ''} berhasil diperbarui.`
          : `✅ Surat berhasil diarsipkan (${json.item?.kodeArsip || ''}).`
      );
      setEditingItem(null);
      setNomorSurat('');
      setPengirim('');
      setPerihal('');
      setRingkasan('');
      setBerkas('');
      setShowAdd(false);
      await loadData();
    } catch (err: any) {
      setMsg(`❌ ${err?.message || 'Gagal menyimpan surat'}`);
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
        accept="image/*,.pdf"
        capture="environment"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) {
            setShowAdd(true);
            handleScanFile(f);
          }
        }}
      />

      {/* Compact Stats */}
      <div className="p-grid-stats compact-3" style={{ marginBottom: 0 }}>
        <div className="p-stat-card highlight">
          <div className="p-stat-label">Total {isFixedMode ? mode : 'Surat'}</div>
          <div className="p-stat-value">{filtered.length}</div>
        </div>
        <div className="p-stat-card">
          <div className="p-stat-label">Masuk / Keluar</div>
          <div className="p-stat-value">{stats.totalMasuk} / {stats.totalKeluar}</div>
        </div>
        <div className="p-stat-card">
          <div className="p-stat-label">
            No. Terakhir {mode === 'Nota Dinas' ? 'Nota Dinas' : mode === 'SPPD' ? 'SPPD' : 'Surat'}
          </div>
          <div
            className="p-stat-value"
            style={{ fontSize: 'clamp(13px, 3.4vw, 18px)', wordBreak: 'break-word', lineHeight: 1.25 }}
          >
            {latestNomor}
          </div>
        </div>
      </div>

      {/* Unified Clean Toolbar (Desktop: single clean bar, Mobile: stacked neatly) */}
      <div className="p-toolbar-pro">
        <div className="p-search-box">
          <input
            className="p-input"
            placeholder="Cari perihal, nomor surat, atau pengirim..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="p-filter-group">
          {!isFixedMode && (
            <select className="p-select" style={{ fontWeight: 600 }} value={jenisFilter} onChange={(e) => setJenisFilter(e.target.value)}>
              <option value="Semua">Jenis</option>
              <option value="Surat Masuk">Surat Masuk</option>
              <option value="Surat Keluar">Surat Keluar</option>
              <option value="SPPD">SPPD</option>
              <option value="Nota Dinas">Nota Dinas</option>
            </select>
          )}
          <select className="p-select" style={{ fontWeight: 600 }} value={tahunFilter} onChange={(e) => setTahunFilter(e.target.value)}>
            <option value="Semua">Tahun</option>
            {availableYears.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>

        <div className="p-action-group">
          <button
            type="button"
            className="p-btn p-btn-outline"
            onClick={openAddModal}
          >
            Input Manual
          </button>
          <button
            type="button"
            className="p-btn p-btn-outline"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
          >
            ⬇ CSV
          </button>
          <button
            type="button"
            className="p-btn p-btn-outline"
            onClick={handlePrintPdf}
            disabled={filtered.length === 0}
          >
            🖨 PDF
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
                <th>Jenis</th>
                <th>Tanggal</th>
                <th>Perihal & Nomor</th>
                <th>Pengirim / Tujuan</th>
                <th>Berkas</th>
                <th style={{ textAlign: 'right' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 32, color: '#64748B' }}>
                    Memuat arsip persuratan...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 32, color: '#64748B' }}>
                    Belum ada arsip surat.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr key={s.kodeArsip}>
                    <td style={{ fontWeight: 700, fontSize: 13 }}>{s.kodeArsip}</td>
                    <td>
                      <span
                        className="p-badge"
                        style={{
                          background: s.jenis === 'Surat Masuk' ? '#DBEAFE' : '#DCFCE7',
                          color: s.jenis === 'Surat Masuk' ? '#1E40AF' : '#166534',
                        }}
                      >
                        {s.jenis}
                      </span>
                    </td>
                    <td style={{ whiteSpace: 'nowrap', fontSize: 13 }}>{s.tanggalSurat}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{s.perihal}</div>
                      <div style={{ fontSize: 12, color: '#64748B' }}>No: {s.nomorSurat} • {s.kategori}</div>
                    </td>
                    <td style={{ fontSize: 13 }}>
                      <div>Dari: {s.pengirim}</div>
                      <div style={{ color: '#64748B' }}>Ke: {s.tujuan}</div>
                    </td>
                    <td>
                      {s.berkas ? (
                        <a
                          href={s.berkas.split('\n')[0]}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: 'var(--accent)', fontWeight: 600, fontSize: 13 }}
                        >
                          Buka
                        </a>
                      ) : (
                        <span style={{ color: '#94A3B8' }}>-</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {s.rowNumber ? (
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button
                            type="button"
                            className="p-btn p-btn-outline"
                            style={{ padding: '4px 9px', fontSize: 12, minHeight: 28 }}
                            onClick={() => openEditModal(s)}
                            disabled={busy}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="p-btn p-btn-outline"
                            style={{ padding: '4px 9px', fontSize: 12, minHeight: 28, color: '#B91C1C', borderColor: '#FECACA' }}
                            onClick={() => handleDeleteSurat(s)}
                            disabled={busy}
                          >
                            Hapus
                          </button>
                        </div>
                      ) : (
                        <span style={{ color: '#94A3B8', fontSize: 12 }}>-</span>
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
            Memuat arsip persuratan...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-card" style={{ textAlign: 'center', color: '#64748B', fontSize: 14 }}>
            Belum ada arsip surat.
          </div>
        ) : (
          filtered.map((s) => (
            <div key={s.kodeArsip} className="m-item-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#64748B' }}>{s.kodeArsip} • {s.tanggalSurat}</span>
                <span
                  className="p-badge"
                  style={{
                    background: s.jenis === 'Surat Masuk' ? '#DBEAFE' : '#DCFCE7',
                    color: s.jenis === 'Surat Masuk' ? '#1E40AF' : '#166534',
                  }}
                >
                  {s.jenis}
                </span>
              </div>
              <div style={{ fontWeight: 700, fontSize: 15, lineHeight: 1.35 }}>{s.perihal}</div>
              <div style={{ fontSize: 12, color: '#64748B' }}>
                No: {s.nomorSurat} • Dari: {s.pengirim}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {s.berkas ? (
                  <a
                    href={s.berkas.split('\n')[0]}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ color: 'var(--accent)', fontWeight: 700, fontSize: 13 }}
                  >
                    📄 Buka Berkas Surat
                  </a>
                ) : <span />}
                {s.rowNumber && (
                  <div style={{ display: 'flex', gap: 10 }}>
                    <button
                      type="button"
                      onClick={() => openEditModal(s)}
                      disabled={busy}
                      style={{ background: 'none', border: 'none', color: '#0369A1', fontWeight: 700, fontSize: 12, cursor: 'pointer', padding: 0 }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSurat(s)}
                      disabled={busy}
                      style={{ background: 'none', border: 'none', color: '#B91C1C', fontWeight: 700, fontSize: 12, cursor: 'pointer', padding: 0 }}
                    >
                      Hapus
                    </button>
                  </div>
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
            style={{ width: '100%', maxWidth: 500, maxHeight: '90dvh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 18 }}>
                {editingItem ? `Edit Arsip (${editingItem.kodeArsip})` : 'Catat / Scan Surat Baru'}
              </h3>
              <button
                type="button"
                onClick={() => !busy && setShowAdd(false)}
                style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            {!editingItem && (
              <div
                style={{
                  padding: 12,
                  borderRadius: 10,
                  background: 'var(--accent-soft)',
                  border: '1px dashed var(--accent-border)',
                  marginBottom: 14,
                }}
              >
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>
                  📷 Scan Otomatis dengan AI (Opsional)
                </div>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  disabled={scanning}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleScanFile(f);
                  }}
                />
                {scanning && <div style={{ fontSize: 12, marginTop: 6, fontWeight: 600 }}>Sedang membaca isi surat...</div>}
              </div>
            )}

            <form onSubmit={submitSurat} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="p-grid-2">
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Jenis Surat</label>
                  {isFixedMode ? (
                    <input className="p-input" value={mode} disabled />
                  ) : (
                    <select className="p-select" value={jenis} onChange={(e) => setJenis(e.target.value as any)}>
                      <option value="Surat Masuk">Surat Masuk</option>
                      <option value="Surat Keluar">Surat Keluar</option>
                      <option value="SPPD">SPPD</option>
                      <option value="Nota Dinas">Nota Dinas</option>
                    </select>
                  )}
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Tanggal Surat</label>
                  <input className="p-input" type="date" value={tanggalSurat} onChange={(e) => setTanggalSurat(e.target.value)} />
                </div>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Perihal</label>
                <input className="p-input" required value={perihal} onChange={(e) => setPerihal(e.target.value)} placeholder="Perihal surat" />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Nomor Surat</label>
                <input className="p-input" value={nomorSurat} onChange={(e) => setNomorSurat(e.target.value)} placeholder="Nomor surat" />
              </div>
              <div className="p-grid-2">
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Pengirim</label>
                  <input className="p-input" value={pengirim} onChange={(e) => setPengirim(e.target.value)} placeholder="Asal surat" />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Tujuan</label>
                  <input className="p-input" value={tujuan} onChange={(e) => setTujuan(e.target.value)} placeholder="Tujuan surat" />
                </div>
              </div>
              <div className="p-grid-2">
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Kategori</label>
                  <select className="p-select" value={kategori} onChange={(e) => setKategori(e.target.value)}>
                    {KATEGORI.map((k) => <option key={k} value={k}>{k}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Sifat</label>
                  <select className="p-select" value={sifat} onChange={(e) => setSifat(e.target.value)}>
                    {SIFAT.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>
              <button type="submit" className="p-btn p-btn-primary" disabled={busy || scanning}>
                {busy ? 'Menyimpan...' : 'Simpan Arsip Surat'}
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
        aria-label={`Scan / Catat ${isFixedMode ? mode : 'Surat'}`}
        title={`Scan / Catat ${isFixedMode ? mode : 'Surat'}`}
      >
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
    </div>
  );
}
