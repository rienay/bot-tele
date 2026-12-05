'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { downloadCsv, printReport } from '@/lib/exportReport';

interface InventarisItem {
  rowNumber?: number;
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

interface PeminjamanItem {
  rowNumber: number;
  id: string;
  namaBarang: string;
  unit: string;
  jumlah: string;
  peminjam: string;
  tglPinjam: string;
  rencanaKembali: string;
  status: 'Dipinjam' | 'Dikembalikan';
  keterangan: string;
}

const UNITS = ['DKC', 'CYJI', 'Paspanca', 'Ubaloka', 'UNPASA', 'UNPRADA'];
const KONDISI_LIST = ['Baik', 'Rusak Ringan', 'Rusak Berat', 'Hilang'];

export default function InventarisPanel({
  unitOnly = null,
  refreshTrigger = 0,
}: {
  unitOnly?: 'CYJI' | 'Paspanca' | 'Ubaloka' | 'UNPASA' | 'UNPRADA' | null;
  refreshTrigger?: number;
}) {
  const [subTab, setSubTab] = useState<'barang' | 'peminjaman'>('barang');
  const [items, setItems] = useState<InventarisItem[]>([]);
  const [loans, setLoans] = useState<PeminjamanItem[]>([]);
  const [loadingLoans, setLoadingLoans] = useState(false);
  const [loading, setLoading] = useState(true);
  const [unitFilter, setUnitFilter] = useState<string>(unitOnly || 'Semua');
  const [kondisiFilter, setKondisiFilter] = useState('Semua');
  const [tahunFilter, setTahunFilter] = useState('Semua');
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [editingItem, setEditingItem] = useState<InventarisItem | null>(null);
  const [showAddLoan, setShowAddLoan] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // Add/Edit Barang form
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

  // Peminjaman form
  const [loanBarang, setLoanBarang] = useState('');
  const [loanUnit, setLoanUnit] = useState<string>(unitOnly || 'DKC');
  const [loanJumlah, setLoanJumlah] = useState('1');
  const [loanPeminjam, setLoanPeminjam] = useState('');
  const [loanTgl, setLoanTgl] = useState(() => new Date().toISOString().slice(0, 10));
  const [loanKembali, setLoanKembali] = useState('');
  const [loanKet, setLoanKet] = useState('');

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

  const loadLoans = useCallback(async () => {
    setLoadingLoans(true);
    try {
      const targetUnit = unitOnly || unitFilter;
      const res = await fetch(`/api/peminjaman?unit=${encodeURIComponent(targetUnit)}`);
      const json = await res.json();
      if (json.success && json.data) {
        setLoans(json.data.items || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingLoans(false);
    }
  }, [unitOnly, unitFilter]);

  useEffect(() => {
    loadData();
    loadLoans();
  }, [loadData, loadLoans, refreshTrigger]);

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

  const openAddBarang = () => {
    setEditingItem(null);
    setNamaBarang('');
    setUnit(unitOnly || 'DKC');
    setJumlah('1');
    setTahun(String(new Date().getFullYear()));
    setSumber('Pembelian Kas');
    setKondisi('Baik');
    setKeterangan('');
    handleSelectPhoto(null);
    setShowAdd(true);
  };

  const openEditBarang = (it: InventarisItem) => {
    setEditingItem(it);
    setNamaBarang(it.namaBarang);
    setUnit(it.unit);
    setJumlah(String(it.jumlah || '1'));
    setTahun(String(it.tahun || new Date().getFullYear()));
    setSumber(it.sumber || '-');
    setKondisi(it.kondisi || 'Baik');
    setKeterangan(it.keterangan === '-' ? '' : it.keterangan);
    handleSelectPhoto(null);
    setShowAdd(true);
  };

  const handleDeleteBarang = async (it: InventarisItem) => {
    if (!it.rowNumber) return;
    if (!confirm(`Hapus barang "${it.namaBarang}" (${it.kodeBarang})?`)) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/inventaris?rowNumber=${it.rowNumber}`, { method: 'DELETE' });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setMsg(`✅ Barang "${it.namaBarang}" berhasil dihapus.`);
      await loadData();
    } catch (err: any) {
      setMsg(`❌ ${err?.message || 'Gagal menghapus barang'}`);
    } finally {
      setBusy(false);
    }
  };

  const submitAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      if (editingItem?.rowNumber) {
        const res = await fetch('/api/inventaris', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rowNumber: editingItem.rowNumber,
            namaBarang,
            unit: unitOnly || unit,
            jumlah,
            tahun,
            sumber,
            kondisi,
            keterangan: keterangan || '-',
          }),
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error);
        setMsg(`✅ Barang "${namaBarang}" berhasil diperbarui.`);
        setEditingItem(null);
        setShowAdd(false);
        await loadData();
        return;
      }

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
      setMsg(`❌ ${err?.message || 'Gagal menyimpan barang'}`);
    } finally {
      setBusy(false);
    }
  };

  const submitAddLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/peminjaman', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          namaBarang: loanBarang,
          unit: unitOnly || loanUnit,
          jumlah: loanJumlah,
          peminjam: loanPeminjam,
          tglPinjam: loanTgl,
          rencanaKembali: loanKembali || '-',
          keterangan: loanKet || '-',
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setMsg(`✅ Peminjaman "${loanBarang}" oleh ${loanPeminjam} dicatat.`);
      setLoanBarang('');
      setLoanPeminjam('');
      setLoanJumlah('1');
      setLoanKembali('');
      setLoanKet('');
      setShowAddLoan(false);
      await loadLoans();
    } catch (err: any) {
      setMsg(`❌ ${err?.message || 'Gagal mencatat peminjaman'}`);
    } finally {
      setBusy(false);
    }
  };

  const handleReturnLoan = async (loan: PeminjamanItem) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/peminjaman', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rowNumber: loan.rowNumber }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setMsg(`✅ "${loan.namaBarang}" ditandai sudah dikembalikan.`);
      await loadLoans();
    } catch (err: any) {
      setMsg(`❌ ${err?.message || 'Gagal memperbarui peminjaman'}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteLoan = async (loan: PeminjamanItem) => {
    if (!confirm(`Hapus catatan peminjaman "${loan.namaBarang}" oleh ${loan.peminjam}?`)) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/peminjaman?rowNumber=${loan.rowNumber}`, { method: 'DELETE' });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setMsg(`✅ Catatan peminjaman ${loan.id} dihapus.`);
      await loadLoans();
    } catch (err: any) {
      setMsg(`❌ ${err?.message || 'Gagal menghapus peminjaman'}`);
    } finally {
      setBusy(false);
    }
  };

  const loanStats = useMemo(() => {
    const dipinjam = loans.filter((l) => l.status === 'Dipinjam').length;
    const kembali = loans.filter((l) => l.status === 'Dikembalikan').length;
    return { total: loans.length, dipinjam, kembali };
  }, [loans]);

  const handleExportCsv = () => {
    if (subTab === 'peminjaman') {
      downloadCsv(
        `peminjaman-inventaris-${unitOnly || unitFilter}-${new Date().toISOString().slice(0, 10)}.csv`,
        ['ID', 'Nama Barang', 'Unit', 'Jumlah', 'Peminjam', 'Tgl Pinjam', 'Rencana Kembali', 'Status', 'Keterangan'],
        loans.map((l) => [l.id, l.namaBarang, l.unit, l.jumlah, l.peminjam, l.tglPinjam, l.rencanaKembali, l.status, l.keterangan])
      );
      return;
    }
    downloadCsv(
      `inventaris-${unitOnly || unitFilter}-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Kode', 'Nama Barang', 'Unit', 'Jumlah', 'Tahun', 'Sumber', 'Kondisi', 'Keterangan', 'Foto'],
      filtered.map((it) => [it.kodeBarang, it.namaBarang, it.unit, it.jumlah, it.tahun, it.sumber, it.kondisi, it.keterangan, it.foto || ''])
    );
  };

  const handlePrintPdf = () => {
    if (subTab === 'peminjaman') {
      printReport({
        title: `Laporan Peminjaman Inventaris (${unitOnly || unitFilter})`,
        subtitle: `Total ${loans.length} riwayat peminjaman`,
        summaryItems: [
          { label: 'Sedang Dipinjam', value: String(loanStats.dipinjam) },
          { label: 'Sudah Kembali', value: String(loanStats.kembali) },
          { label: 'Total Riwayat', value: String(loanStats.total) },
        ],
        headers: ['ID', 'Barang', 'Unit', 'Jml', 'Peminjam', 'Tgl Pinjam', 'Status'],
        rows: loans.map((l) => [l.id, l.namaBarang, l.unit, l.jumlah, l.peminjam, l.tglPinjam, l.status]),
      });
      return;
    }
    printReport({
      title: `Laporan Inventaris Barang (${unitOnly || unitFilter})`,
      subtitle: `Total ${filtered.length} barang terfilter`,
      summaryItems: [
        { label: 'Total Barang', value: String(stats.total) },
        { label: 'Kondisi Baik', value: String(stats.baik) },
        { label: 'Rusak / Hilang', value: String(stats.rusak) },
      ],
      headers: ['Kode', 'Nama Barang', 'Unit', 'Jumlah', 'Tahun', 'Kondisi', 'Keterangan'],
      rows: filtered.map((it) => [it.kodeBarang, it.namaBarang, it.unit, it.jumlah, it.tahun, it.kondisi, it.keterangan]),
    });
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

      {/* Sub-tab Daftar Barang vs Peminjaman */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'inline-flex', background: '#F1F5F9', padding: 4, borderRadius: 10, gap: 4 }}>
          <button
            type="button"
            onClick={() => setSubTab('barang')}
            className="p-btn"
            style={{
              minHeight: 34,
              padding: '6px 14px',
              fontSize: 13,
              background: subTab === 'barang' ? '#FFFFFF' : 'transparent',
              color: subTab === 'barang' ? 'var(--ink)' : '#64748B',
              boxShadow: subTab === 'barang' ? '0 1px 3px rgba(15,23,42,0.08)' : 'none',
            }}
          >
            Daftar Barang
          </button>
          <button
            type="button"
            onClick={() => setSubTab('peminjaman')}
            className="p-btn"
            style={{
              minHeight: 34,
              padding: '6px 14px',
              fontSize: 13,
              background: subTab === 'peminjaman' ? '#FFFFFF' : 'transparent',
              color: subTab === 'peminjaman' ? 'var(--ink)' : '#64748B',
              boxShadow: subTab === 'peminjaman' ? '0 1px 3px rgba(15,23,42,0.08)' : 'none',
            }}
          >
            Peminjaman {loanStats.dipinjam > 0 ? `(${loanStats.dipinjam})` : ''}
          </button>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" className="p-btn p-btn-outline" style={{ minHeight: 34, fontSize: 12, padding: '6px 10px' }} onClick={handleExportCsv}>
            ⬇ CSV
          </button>
          <button type="button" className="p-btn p-btn-outline" style={{ minHeight: 34, fontSize: 12, padding: '6px 10px' }} onClick={handlePrintPdf}>
            🖨 PDF
          </button>
        </div>
      </div>

      {subTab === 'peminjaman' ? (
        <>
          <div className="p-grid-stats compact-3" style={{ marginBottom: 0 }}>
            <div className="p-stat-card highlight">
              <div className="p-stat-label">Sedang Dipinjam</div>
              <div className="p-stat-value">{loanStats.dipinjam}</div>
            </div>
            <div className="p-stat-card">
              <div className="p-stat-label" style={{ color: '#047857' }}>Dikembalikan</div>
              <div className="p-stat-value" style={{ color: '#047857' }}>{loanStats.kembali}</div>
            </div>
            <div className="p-stat-card">
              <div className="p-stat-label">Total Riwayat</div>
              <div className="p-stat-value">{loanStats.total}</div>
            </div>
          </div>

          <div className="p-toolbar-pro">
            <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--ink)' }}>
              Catatan Peminjaman Barang {unitOnly ? `(${unitOnly})` : ''}
            </div>
            <div className="p-action-group">
              <button type="button" className="p-btn p-btn-primary" onClick={() => setShowAddLoan(true)}>
                + Catat Peminjaman
              </button>
              <button
                type="button"
                className="p-btn p-btn-outline"
                style={{ padding: '0 12px' }}
                onClick={loadLoans}
                disabled={loadingLoans}
              >
                {loadingLoans ? '…' : '↻'}
              </button>
            </div>
          </div>

          <div className="p-card desktop-only-table" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="p-table-wrap">
              <table className="p-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Barang</th>
                    {!unitOnly && <th>Unit</th>}
                    <th>Jml</th>
                    <th>Peminjam</th>
                    <th>Tgl Pinjam</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingLoans && loans.length === 0 ? (
                    <tr><td colSpan={unitOnly ? 7 : 8} style={{ textAlign: 'center', padding: 32, color: '#64748B' }}>Memuat data peminjaman...</td></tr>
                  ) : loans.length === 0 ? (
                    <tr><td colSpan={unitOnly ? 7 : 8} style={{ textAlign: 'center', padding: 32, color: '#64748B' }}>Belum ada catatan peminjaman barang.</td></tr>
                  ) : (
                    loans.map((l) => (
                      <tr key={l.id}>
                        <td style={{ fontWeight: 700, fontSize: 13 }}>{l.id}</td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{l.namaBarang}</div>
                          {l.keterangan && l.keterangan !== '-' && <div style={{ fontSize: 12, color: '#64748B' }}>{l.keterangan}</div>}
                        </td>
                        {!unitOnly && <td><span className="p-badge">{l.unit}</span></td>}
                        <td>{l.jumlah}</td>
                        <td style={{ fontWeight: 600 }}>{l.peminjam}</td>
                        <td style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                          <div>{l.tglPinjam}</div>
                          {l.rencanaKembali && l.rencanaKembali !== '-' && <div style={{ color: '#64748B' }}>Kembali: {l.rencanaKembali}</div>}
                        </td>
                        <td>
                          <span
                            className="p-badge"
                            style={{
                              background: l.status === 'Dikembalikan' ? '#DCFCE7' : '#FEF3C7',
                              color: l.status === 'Dikembalikan' ? '#166534' : '#92400E',
                            }}
                          >
                            {l.status}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            {l.status === 'Dipinjam' && (
                              <button
                                type="button"
                                className="p-btn p-btn-outline"
                                style={{ padding: '4px 9px', fontSize: 12, minHeight: 28, color: '#047857', borderColor: '#A7F3D0' }}
                                onClick={() => handleReturnLoan(l)}
                                disabled={busy}
                              >
                                Kembalikan
                              </button>
                            )}
                            <button
                              type="button"
                              className="p-btn p-btn-outline"
                              style={{ padding: '4px 9px', fontSize: 12, minHeight: 28, color: '#B91C1C', borderColor: '#FECACA' }}
                              onClick={() => handleDeleteLoan(l)}
                              disabled={busy}
                            >
                              Hapus
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mobile-only-cards">
            {loans.length === 0 ? (
              <div className="p-card" style={{ textAlign: 'center', color: '#64748B', fontSize: 14 }}>
                Belum ada catatan peminjaman barang.
              </div>
            ) : (
              loans.map((l) => (
                <div key={l.id} className="m-item-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#64748B' }}>{l.id} • {l.tglPinjam}</span>
                    <span
                      className="p-badge"
                      style={{
                        background: l.status === 'Dikembalikan' ? '#DCFCE7' : '#FEF3C7',
                        color: l.status === 'Dikembalikan' ? '#166534' : '#92400E',
                      }}
                    >
                      {l.status}
                    </span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{l.namaBarang} ({l.jumlah})</div>
                  <div style={{ fontSize: 12, color: '#475569' }}>Peminjam: <strong>{l.peminjam}</strong> {!unitOnly ? `• ${l.unit}` : ''}</div>
                  <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 4 }}>
                    {l.status === 'Dipinjam' && (
                      <button type="button" onClick={() => handleReturnLoan(l)} disabled={busy} style={{ background: 'none', border: 'none', color: '#047857', fontWeight: 700, fontSize: 12, cursor: 'pointer', padding: 0 }}>
                        ✓ Kembalikan
                      </button>
                    )}
                    <button type="button" onClick={() => handleDeleteLoan(l)} disabled={busy} style={{ background: 'none', border: 'none', color: '#B91C1C', fontWeight: 700, fontSize: 12, cursor: 'pointer', padding: 0 }}>
                      Hapus
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      ) : (
        <>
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
              <option value="Semua">Unit</option>
              {UNITS.map((u) => (
                <option key={u} value={u}>{u === 'CYJI' ? 'CYJI' : u}</option>
              ))}
            </select>
          )}
          <select
            className="p-select"
            value={kondisiFilter}
            onChange={(e) => setKondisiFilter(e.target.value)}
          >
            <option value="Semua">Kondisi</option>
            {KONDISI_LIST.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
          <select
            className="p-select"
            value={tahunFilter}
            onChange={(e) => setTahunFilter(e.target.value)}
          >
            <option value="Semua">Tahun</option>
            {availableYears.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>

        <div className="p-action-group">
          <button
            type="button"
            className="p-btn p-btn-outline"
            onClick={openAddBarang}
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
                <th style={{ textAlign: 'right' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={unitOnly ? 7 : 8} style={{ textAlign: 'center', padding: 32, color: '#64748B' }}>
                    Memuat data inventaris...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={unitOnly ? 7 : 8} style={{ textAlign: 'center', padding: 32, color: '#64748B' }}>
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
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      {it.rowNumber ? (
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button
                            type="button"
                            className="p-btn p-btn-outline"
                            style={{ padding: '4px 9px', fontSize: 12, minHeight: 28 }}
                            onClick={() => openEditBarang(it)}
                            disabled={busy}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="p-btn p-btn-outline"
                            style={{ padding: '4px 9px', fontSize: 12, minHeight: 28, color: '#B91C1C', borderColor: '#FECACA' }}
                            onClick={() => handleDeleteBarang(it)}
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
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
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
                  {it.rowNumber && (
                    <>
                      <button type="button" onClick={() => openEditBarang(it)} disabled={busy} style={{ background: 'none', border: 'none', color: '#0369A1', fontWeight: 700, fontSize: 12, cursor: 'pointer', padding: 0 }}>
                        Edit
                      </button>
                      <button type="button" onClick={() => handleDeleteBarang(it)} disabled={busy} style={{ background: 'none', border: 'none', color: '#B91C1C', fontWeight: 700, fontSize: 12, cursor: 'pointer', padding: 0 }}>
                        Hapus
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
        </>
      )}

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
              <h3 style={{ margin: 0, fontSize: 18 }}>
                {editingItem ? `Edit Barang (${editingItem.kodeBarang})` : 'Tambah Barang Inventaris'}
              </h3>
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
              {!editingItem && (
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
              )}
              <button type="submit" className="p-btn p-btn-primary" disabled={busy}>
                {busy ? 'Menyimpan...' : editingItem ? 'Simpan Perubahan' : 'Simpan Barang'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Peminjaman Modal */}
      {showAddLoan && (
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
          onClick={() => !busy && setShowAddLoan(false)}
        >
          <div
            className="p-card p-modal"
            style={{ width: '100%', maxWidth: 460, maxHeight: '90dvh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 18 }}>Catat Peminjaman Barang</h3>
              <button type="button" onClick={() => !busy && setShowAddLoan(false)} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}>✕</button>
            </div>
            <form onSubmit={submitAddLoan} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Nama Barang</label>
                <input
                  list="inventaris-barang-list"
                  className="p-input"
                  required
                  value={loanBarang}
                  onChange={(e) => setLoanBarang(e.target.value)}
                  placeholder="Pilih atau ketik nama barang"
                />
                <datalist id="inventaris-barang-list">
                  {items.map((it) => (
                    <option key={it.kodeBarang} value={it.namaBarang}>{it.kodeBarang} ({it.unit})</option>
                  ))}
                </datalist>
              </div>
              <div className="p-grid-2">
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Peminjam</label>
                  <input className="p-input" required value={loanPeminjam} onChange={(e) => setLoanPeminjam(e.target.value)} placeholder="Nama peminjam / kegiatan" />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Jumlah</label>
                  <input className="p-input" required value={loanJumlah} onChange={(e) => setLoanJumlah(e.target.value)} />
                </div>
              </div>
              <div className="p-grid-2">
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Tgl Pinjam</label>
                  <input className="p-input" type="date" required value={loanTgl} onChange={(e) => setLoanTgl(e.target.value)} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Rencana Kembali</label>
                  <input className="p-input" type="date" value={loanKembali} onChange={(e) => setLoanKembali(e.target.value)} />
                </div>
              </div>
              {!unitOnly && (
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Unit Pemilik</label>
                  <select className="p-select" value={loanUnit} onChange={(e) => setLoanUnit(e.target.value)}>
                    {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Keterangan (Opsional)</label>
                <input className="p-input" value={loanKet} onChange={(e) => setLoanKet(e.target.value)} placeholder="Keperluan atau catatan" />
              </div>
              <button type="submit" className="p-btn p-btn-primary" disabled={busy}>
                {busy ? 'Menyimpan...' : 'Simpan Peminjaman'}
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
