'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { downloadCsv, printReport } from '@/lib/exportReport';

type PiketKategori = 'DKC' | 'Unit';

interface PiketJadwalItem {
  rowNumber: number;
  id: string;
  kategori: PiketKategori;
  unit: string;
  petugas: string;
  tanggal: string;
  jam: string;
  tugas: string;
}

interface PiketLaporanItem {
  rowNumber: number;
  id: string;
  kategori: PiketKategori;
  nama: string;
  unit: string;
  tanggal: string;
  jam: string;
  deskripsi: string;
  foto: string;
  poin: number;
}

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

const ALL_UNITS = ['DKC', 'CYJI', 'Paspanca', 'Ubaloka', 'UNPASA', 'UNPRADA'];
const UNIT_ONLY_LIST = ['CYJI', 'Paspanca', 'Ubaloka', 'UNPASA', 'UNPRADA'];

function getCurrentTimeHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export default function PiketPanel({
  userName = '',
  unitOnly = null,
  canManage = false,
}: {
  userName?: string;
  unitOnly?: 'CYJI' | 'Paspanca' | 'Ubaloka' | 'UNPASA' | 'UNPRADA' | null;
  canManage?: boolean;
}) {
  const [subTab, setSubTab] = useState<'jadwal' | 'laporan' | 'poin'>('jadwal');
  const [kategoriFilter, setKategoriFilter] = useState<'Semua' | PiketKategori>(
    unitOnly ? 'Unit' : 'Semua'
  );
  const [search, setSearch] = useState('');

  const [jadwal, setJadwal] = useState<PiketJadwalItem[]>([]);
  const [laporan, setLaporan] = useState<PiketLaporanItem[]>([]);
  const [byAnggota, setByAnggota] = useState<PiketPointAnggota[]>([]);
  const [byUnit, setByUnit] = useState<PiketPointUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // Modal Lapor Piket (Upload foto -> form nama, unit, tanggal, jam, deskripsi)
  const [showLaporModal, setShowLaporModal] = useState(false);
  const [laporKategori, setLaporKategori] = useState<PiketKategori>(unitOnly ? 'Unit' : 'DKC');
  const [laporNama, setLaporNama] = useState(userName || '');
  const [laporUnit, setLaporUnit] = useState<string>(unitOnly || 'DKC');
  const [laporTanggal, setLaporTanggal] = useState(() => new Date().toISOString().slice(0, 10));
  const [laporJam, setLaporJam] = useState(getCurrentTimeHHMM);
  const [laporDeskripsi, setLaporDeskripsi] = useState('');
  const [laporFile, setLaporFile] = useState<File | null>(null);
  const [laporPreview, setLaporPreview] = useState<string | null>(null);
  const quickPhotoRef = useRef<HTMLInputElement>(null);

  // Modal Jadwal Piket (Khusus DKC)
  const [showJadwalModal, setShowJadwalModal] = useState(false);
  const [editingJadwal, setEditingJadwal] = useState<PiketJadwalItem | null>(null);
  const [jdwKategori, setJdwKategori] = useState<PiketKategori>('DKC');
  const [jdwUnit, setJdwUnit] = useState('DKC');
  const [jdwPetugas, setJdwPetugas] = useState('');
  const [jdwTanggal, setJdwTanggal] = useState(() => new Date().toISOString().slice(0, 10));
  const [jdwJam, setJdwJam] = useState('08:00 - 16:00');
  const [jdwTugas, setJdwTugas] = useState('Piket Sanggar');

  const handleSelectPhoto = (file: File | null) => {
    setLaporFile(file);
    setLaporPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return file ? URL.createObjectURL(file) : null;
    });
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/piket');
      const json = await res.json();
      if (json.success && json.data) {
        setJadwal(json.data.jadwal || []);
        setLaporan(json.data.laporan || []);
        setByAnggota(json.data.leaderboard?.byAnggota || []);
        setByUnit(json.data.leaderboard?.byUnit || []);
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

  const filteredJadwal = useMemo(() => {
    return jadwal.filter((j) => {
      if (kategoriFilter !== 'Semua' && j.kategori !== kategoriFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        j.petugas.toLowerCase().includes(q) ||
        j.unit.toLowerCase().includes(q) ||
        j.tanggal.toLowerCase().includes(q) ||
        j.tugas.toLowerCase().includes(q)
      );
    });
  }, [jadwal, kategoriFilter, search]);

  const filteredLaporan = useMemo(() => {
    return laporan.filter((l) => {
      if (kategoriFilter !== 'Semua' && l.kategori !== kategoriFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        l.nama.toLowerCase().includes(q) ||
        l.unit.toLowerCase().includes(q) ||
        l.deskripsi.toLowerCase().includes(q) ||
        l.tanggal.toLowerCase().includes(q)
      );
    });
  }, [laporan, kategoriFilter, search]);

  const filteredLeaderboardAnggota = useMemo(() => {
    return byAnggota.filter((a) => kategoriFilter === 'Semua' || a.kategori === kategoriFilter);
  }, [byAnggota, kategoriFilter]);

  const filteredLeaderboardUnit = useMemo(() => {
    return byUnit.filter((u) => kategoriFilter === 'Semua' || u.kategori === kategoriFilter);
  }, [byUnit, kategoriFilter]);

  const stats = useMemo(() => {
    const totalPoin = filteredLaporan.reduce((acc, l) => acc + (l.poin || 0), 0);
    return {
      jadwalCount: filteredJadwal.length,
      laporanCount: filteredLaporan.length,
      totalPoin,
    };
  }, [filteredJadwal.length, filteredLaporan]);

  const openLaporWithDefaults = (pickedFile: File | null = null) => {
    setLaporKategori(unitOnly ? 'Unit' : kategoriFilter === 'Unit' ? 'Unit' : 'DKC');
    setLaporUnit(unitOnly || (kategoriFilter === 'Unit' ? 'CYJI' : 'DKC'));
    setLaporNama(userName || '');
    setLaporTanggal(new Date().toISOString().slice(0, 10));
    setLaporJam(getCurrentTimeHHMM());
    setLaporDeskripsi('');
    handleSelectPhoto(pickedFile);
    setShowLaporModal(true);
  };

  const submitLaporPiket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!laporFile) {
      setMsg('❌ Silakan upload foto bukti piket terlebih dahulu.');
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append('kategori', unitOnly ? 'Unit' : laporKategori);
      fd.append('nama', laporNama);
      fd.append('unit', unitOnly || laporUnit);
      fd.append('tanggal', laporTanggal);
      fd.append('jam', laporJam);
      fd.append('deskripsi', laporDeskripsi);
      fd.append('file', laporFile);

      const res = await fetch('/api/piket', { method: 'POST', body: fd });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);

      setMsg(`✅ ${json.message}`);
      handleSelectPhoto(null);
      setShowLaporModal(false);
      setSubTab('laporan');
      await loadData();
    } catch (err: any) {
      setMsg(`❌ ${err?.message || 'Gagal mencatat laporan piket'}`);
    } finally {
      setBusy(false);
    }
  };

  const openAddJadwal = () => {
    setEditingJadwal(null);
    const kat: PiketKategori = kategoriFilter === 'Unit' ? 'Unit' : 'DKC';
    setJdwKategori(kat);
    setJdwUnit(kat === 'DKC' ? 'DKC' : 'CYJI');
    setJdwPetugas('');
    setJdwTanggal(new Date().toISOString().slice(0, 10));
    setJdwJam('08:00 - 16:00');
    setJdwTugas('Piket Sanggar');
    setShowJadwalModal(true);
  };

  const openEditJadwal = (j: PiketJadwalItem) => {
    setEditingJadwal(j);
    setJdwKategori(j.kategori);
    setJdwUnit(j.unit);
    setJdwPetugas(j.petugas);
    setJdwTanggal(j.tanggal);
    setJdwJam(j.jam);
    setJdwTugas(j.tugas);
    setShowJadwalModal(true);
  };

  const submitJadwal = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const isEdit = Boolean(editingJadwal?.rowNumber);
      const res = await fetch('/api/piket', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_jadwal',
          target: 'jadwal',
          ...(isEdit ? { rowNumber: editingJadwal?.rowNumber } : {}),
          kategori: jdwKategori,
          unit: jdwKategori === 'DKC' ? 'DKC' : jdwUnit,
          petugas: jdwPetugas,
          tanggal: jdwTanggal,
          jam: jdwJam,
          tugas: jdwTugas,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);

      setMsg(`✅ ${json.message}`);
      setShowJadwalModal(false);
      setEditingJadwal(null);
      await loadData();
    } catch (err: any) {
      setMsg(`❌ ${err?.message || 'Gagal menyimpan jadwal piket'}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (target: 'jadwal' | 'laporan', rowNumber: number, label: string) => {
    if (!confirm(`Hapus ${target === 'jadwal' ? 'jadwal' : 'laporan'} piket "${label}"?`)) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/piket?target=${target}&rowNumber=${rowNumber}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setMsg(`✅ ${json.message}`);
      await loadData();
    } catch (err: any) {
      setMsg(`❌ ${err?.message || 'Gagal menghapus data piket'}`);
    } finally {
      setBusy(false);
    }
  };

  const handleEditPoin = async (item: PiketLaporanItem) => {
    const raw = prompt(`Ubah poin untuk ${item.nama} (${item.tanggal}):`, String(item.poin));
    if (raw === null) return;
    const poin = Number(raw);
    if (Number.isNaN(poin) || poin < 0) {
      alert('Masukkan angka poin yang valid.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/piket', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: 'poin', rowNumber: item.rowNumber, poin }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setMsg(`✅ Poin ${item.nama} diperbarui menjadi ${poin}.`);
      await loadData();
    } catch (err: any) {
      setMsg(`❌ ${err?.message || 'Gagal mengubah poin'}`);
    } finally {
      setBusy(false);
    }
  };

  const handleExportCsv = () => {
    if (subTab === 'jadwal') {
      downloadCsv(
        `jadwal-piket-${kategoriFilter.toLowerCase()}.csv`,
        ['ID', 'Kategori', 'Unit', 'Petugas', 'Tanggal', 'Jam', 'Tugas'],
        filteredJadwal.map((j) => [j.id, j.kategori, j.unit, j.petugas, j.tanggal, j.jam, j.tugas])
      );
      return;
    }
    if (subTab === 'poin') {
      downloadCsv(
        `poin-piket-${kategoriFilter.toLowerCase()}.csv`,
        ['Peringkat', 'Nama', 'Unit', 'Kategori', 'Jumlah Piket', 'Total Poin'],
        filteredLeaderboardAnggota.map((a, idx) => [idx + 1, a.nama, a.unit, a.kategori, a.jumlahPiket, a.totalPoin])
      );
      return;
    }
    downloadCsv(
      `riwayat-piket-${kategoriFilter.toLowerCase()}.csv`,
      ['ID', 'Kategori', 'Nama', 'Unit', 'Tanggal', 'Jam', 'Deskripsi Tugas', 'Poin', 'Foto'],
      filteredLaporan.map((l) => [l.id, l.kategori, l.nama, l.unit, l.tanggal, l.jam, l.deskripsi, l.poin, l.foto])
    );
  };

  const handlePrintPdf = () => {
    if (subTab === 'jadwal') {
      printReport({
        title: `Jadwal Piket (${kategoriFilter})`,
        subtitle: `Total ${filteredJadwal.length} jadwal piket`,
        headers: ['Tanggal', 'Jam', 'Kategori', 'Unit', 'Petugas', 'Tugas'],
        rows: filteredJadwal.map((j) => [j.tanggal, j.jam, j.kategori, j.unit, j.petugas, j.tugas]),
      });
      return;
    }
    if (subTab === 'poin') {
      printReport({
        title: `Klasemen Poin Piket (${kategoriFilter})`,
        subtitle: `Rekap keaktifan piket anggota`,
        headers: ['Rank', 'Nama', 'Unit', 'Kategori', 'Jumlah Piket', 'Total Poin'],
        rows: filteredLeaderboardAnggota.map((a, idx) => [
          `#${idx + 1}`,
          a.nama,
          a.unit,
          a.kategori,
          a.jumlahPiket,
          `${a.totalPoin} pts`,
        ]),
      });
      return;
    }
    printReport({
      title: `Laporan Pelaksanaan Piket (${kategoriFilter})`,
      subtitle: `Total ${filteredLaporan.length} laporan · ${stats.totalPoin} poin`,
      headers: ['Tanggal', 'Jam', 'Nama', 'Unit', 'Kategori', 'Deskripsi Tugas', 'Poin'],
      rows: filteredLaporan.map((l) => [l.tanggal, l.jam, l.nama, l.unit, l.kategori, l.deskripsi, `+${l.poin}`]),
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {msg && (
        <div className="p-card" style={{ padding: '12px 16px', fontSize: 14, fontWeight: 600 }}>
          {msg}
        </div>
      )}

      {/* Hidden quick photo picker: pilih foto langsung masuk form piket */}
      <input
        ref={quickPhotoRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={(e) => {
          const picked = e.target.files?.[0] || null;
          e.target.value = '';
          if (picked) openLaporWithDefaults(picked);
        }}
      />

      {/* CTA Utama: Upload Foto langsung masuk Form Piket */}
      <div
        className="p-card"
        style={{
          padding: 16,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          background: 'linear-gradient(135deg, var(--accent-soft) 0%, #FFFFFF 100%)',
          borderColor: 'var(--accent-border)',
        }}
      >
        <div>
          <div style={{ fontWeight: 800, fontSize: 15, color: 'var(--ink)' }}>
            Mau Piket Hari Ini?
          </div>
          <div style={{ fontSize: 12.5, color: '#475569', marginTop: 2 }}>
            Upload foto bukti piket, isi nama, unit, tanggal, jam & deskripsi tugas untuk dapat <strong>+10 poin</strong>.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="p-btn p-btn-primary"
            onClick={() => quickPhotoRef.current?.click()}
          >
            📸 Upload Foto & Piket
          </button>
          <button
            type="button"
            className="p-btn p-btn-outline"
            onClick={() => openLaporWithDefaults(null)}
          >
            Isi Form
          </button>
        </div>
      </div>

      {/* Compact Stats */}
      <div className="p-grid-stats compact-3" style={{ marginBottom: 0 }}>
        <div className="p-stat-card highlight">
          <div className="p-stat-label">Jadwal Piket</div>
          <div className="p-stat-value">{stats.jadwalCount}</div>
        </div>
        <div className="p-stat-card">
          <div className="p-stat-label" style={{ color: '#047857' }}>Piket Terlaksana</div>
          <div className="p-stat-value" style={{ color: '#047857' }}>{stats.laporanCount}</div>
        </div>
        <div className="p-stat-card">
          <div className="p-stat-label">Total Poin</div>
          <div className="p-stat-value">{stats.totalPoin}</div>
        </div>
      </div>

      {/* Sub-tabs & Kategori Filter */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ display: 'inline-flex', background: '#F1F5F9', padding: 4, borderRadius: 10, gap: 4, flexWrap: 'wrap' }}>
          {[
            { id: 'jadwal', label: 'Jadwal Piket' },
            { id: 'laporan', label: 'Riwayat Piket' },
            { id: 'poin', label: '🏆 Sistem Point' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as any)}
              className="p-btn"
              style={{
                minHeight: 34,
                padding: '6px 14px',
                fontSize: 13,
                background: subTab === t.id ? '#FFFFFF' : 'transparent',
                color: subTab === t.id ? 'var(--ink)' : '#64748B',
                boxShadow: subTab === t.id ? '0 1px 3px rgba(15,23,42,0.08)' : 'none',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* 2 Kategori: DKC dan Unit (+ Semua) */}
        <div style={{ display: 'inline-flex', background: '#F1F5F9', padding: 4, borderRadius: 10, gap: 4 }}>
          {(['Semua', 'DKC', 'Unit'] as const).map((kat) => (
            <button
              key={kat}
              type="button"
              onClick={() => setKategoriFilter(kat)}
              className="p-btn"
              style={{
                minHeight: 32,
                padding: '5px 12px',
                fontSize: 12,
                background: kategoriFilter === kat ? 'var(--accent)' : 'transparent',
                color: kategoriFilter === kat ? '#FFFFFF' : '#475569',
              }}
            >
              {kat}
            </button>
          ))}
        </div>
      </div>

      {/* Toolbar */}
      <div className="p-toolbar-pro">
        <div className="p-search-box">
          <input
            className="p-input"
            placeholder="Cari nama, unit, tanggal, atau tugas..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="p-action-group">
          {subTab === 'jadwal' && canManage && (
            <button type="button" className="p-btn p-btn-primary" onClick={openAddJadwal}>
              + Input Jadwal (DKC)
            </button>
          )}
          <button type="button" className="p-btn p-btn-outline" onClick={handleExportCsv}>
            ⬇ CSV
          </button>
          <button type="button" className="p-btn p-btn-outline" onClick={handlePrintPdf}>
            🖨 PDF
          </button>
          <button
            type="button"
            className="p-btn p-btn-outline"
            style={{ padding: '0 12px' }}
            onClick={loadData}
            disabled={loading}
            aria-label="Segarkan piket"
          >
            {loading ? '…' : '↻'}
          </button>
        </div>
      </div>

      {/* TAB 1: JADWAL PIKET */}
      {subTab === 'jadwal' && (
        <>
          <div className="p-card desktop-only-table" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="p-table-wrap">
              <table className="p-table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Jam</th>
                    <th>Kategori</th>
                    <th>Unit</th>
                    <th>Petugas</th>
                    <th>Tugas</th>
                    {canManage && <th style={{ textAlign: 'right' }}>Aksi</th>}
                  </tr>
                </thead>
                <tbody>
                  {loading && jadwal.length === 0 ? (
                    <tr><td colSpan={canManage ? 7 : 6} style={{ textAlign: 'center', padding: 32, color: '#64748B' }}>Memuat jadwal piket...</td></tr>
                  ) : filteredJadwal.length === 0 ? (
                    <tr><td colSpan={canManage ? 7 : 6} style={{ textAlign: 'center', padding: 32, color: '#64748B' }}>Belum ada jadwal piket. {canManage ? 'Klik "+ Input Jadwal (DKC)" untuk menambahkan.' : ''}</td></tr>
                  ) : (
                    filteredJadwal.map((j) => (
                      <tr key={j.id}>
                        <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{j.tanggal}</td>
                        <td style={{ whiteSpace: 'nowrap', fontSize: 13 }}>{j.jam}</td>
                        <td>
                          <span
                            className="p-badge"
                            style={{
                              background: j.kategori === 'DKC' ? '#DCFCE7' : '#DBEAFE',
                              color: j.kategori === 'DKC' ? '#166534' : '#1E40AF',
                            }}
                          >
                            {j.kategori}
                          </span>
                        </td>
                        <td><span className="p-badge">{j.unit}</span></td>
                        <td style={{ fontWeight: 700 }}>{j.petugas}</td>
                        <td style={{ fontSize: 13 }}>{j.tugas}</td>
                        {canManage && (
                          <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'inline-flex', gap: 6 }}>
                              <button type="button" className="p-btn p-btn-outline" style={{ padding: '4px 9px', fontSize: 12, minHeight: 28 }} onClick={() => openEditJadwal(j)} disabled={busy}>Edit</button>
                              <button type="button" className="p-btn p-btn-outline" style={{ padding: '4px 9px', fontSize: 12, minHeight: 28, color: '#B91C1C', borderColor: '#FECACA' }} onClick={() => handleDelete('jadwal', j.rowNumber, j.petugas)} disabled={busy}>Hapus</button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mobile-only-cards">
            {filteredJadwal.length === 0 ? (
              <div className="p-card" style={{ textAlign: 'center', color: '#64748B', fontSize: 14 }}>
                Belum ada jadwal piket.
              </div>
            ) : (
              filteredJadwal.map((j) => (
                <div key={j.id} className="m-item-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#64748B' }}>{j.tanggal} • {j.jam}</span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <span className="p-badge" style={{ background: j.kategori === 'DKC' ? '#DCFCE7' : '#DBEAFE', color: j.kategori === 'DKC' ? '#166534' : '#1E40AF' }}>{j.kategori}</span>
                      <span className="p-badge">{j.unit}</span>
                    </div>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{j.petugas}</div>
                  <div style={{ fontSize: 13, color: '#475569' }}>{j.tugas}</div>
                  {canManage && (
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                      <button type="button" onClick={() => openEditJadwal(j)} disabled={busy} style={{ background: 'none', border: 'none', color: '#0369A1', fontWeight: 700, fontSize: 12, cursor: 'pointer', padding: 0 }}>Edit</button>
                      <button type="button" onClick={() => handleDelete('jadwal', j.rowNumber, j.petugas)} disabled={busy} style={{ background: 'none', border: 'none', color: '#B91C1C', fontWeight: 700, fontSize: 12, cursor: 'pointer', padding: 0 }}>Hapus</button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </>
      )}

      {/* TAB 2: RIWAYAT / LAPORAN PIKET */}
      {subTab === 'laporan' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {filteredLaporan.length === 0 ? (
            <div className="p-card" style={{ textAlign: 'center', padding: 32, color: '#64748B' }}>
              Belum ada laporan piket. Klik &ldquo;📸 Upload Foto & Piket&rdquo; di atas untuk mencatat piket.
            </div>
          ) : (
            filteredLaporan.map((l) => (
              <div key={l.id} className="p-card" style={{ padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                      <span style={{ fontSize: 12, fontWeight: 700, color: '#64748B' }}>
                        {l.tanggal} • {l.jam} WIB
                      </span>
                      <span className="p-badge" style={{ background: l.kategori === 'DKC' ? '#DCFCE7' : '#DBEAFE', color: l.kategori === 'DKC' ? '#166534' : '#1E40AF' }}>
                        {l.kategori}
                      </span>
                      <span className="p-badge">{l.unit}</span>
                    </div>
                    <div style={{ fontWeight: 800, fontSize: 16 }}>{l.nama}</div>
                    <div style={{ fontSize: 13.5, color: '#334155', marginTop: 4, whiteSpace: 'pre-wrap' }}>
                      {l.deskripsi}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
                    <span className="p-badge" style={{ background: '#FEF3C7', color: '#92400E', fontWeight: 800, fontSize: 12 }}>
                      +{l.poin} Poin
                    </span>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      {l.foto && (
                        <a href={l.foto} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)', fontWeight: 700, fontSize: 12 }}>
                          📷 Foto Bukti
                        </a>
                      )}
                      {canManage && (
                        <>
                          <button type="button" onClick={() => handleEditPoin(l)} disabled={busy} style={{ background: 'none', border: 'none', color: '#0369A1', fontWeight: 700, fontSize: 12, cursor: 'pointer', padding: 0 }}>
                            Ubah Poin
                          </button>
                          <button type="button" onClick={() => handleDelete('laporan', l.rowNumber, l.nama)} disabled={busy} style={{ background: 'none', border: 'none', color: '#B91C1C', fontWeight: 700, fontSize: 12, cursor: 'pointer', padding: 0 }}>
                            Hapus
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 3: SISTEM POINT (LEADERBOARD) */}
      {subTab === 'poin' && (
        <div className="p-grid-2" style={{ alignItems: 'start' }}>
          {/* Klasemen Per Anggota */}
          <div className="p-card" style={{ padding: 16 }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 15 }}>🏆 Klasemen Poin Anggota</h3>
            {filteredLeaderboardAnggota.length === 0 ? (
              <div style={{ color: '#64748B', fontSize: 13 }}>Belum ada poin tercatat.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {filteredLeaderboardAnggota.map((a, idx) => (
                  <div
                    key={`${a.nama}-${a.unit}-${a.kategori}`}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: idx === 0 ? '#FEFCE8' : '#F8FAFC',
                      border: idx === 0 ? '1px solid #FDE047' : '1px solid #E2E8F0',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontWeight: 800, fontSize: 15, minWidth: 24 }}>
                        {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                      </span>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 14 }}>{a.nama}</div>
                        <div style={{ fontSize: 12, color: '#64748B' }}>
                          {a.kategori} · {a.unit} · {a.jumlahPiket}x piket
                        </div>
                      </div>
                    </div>
                    <span className="p-badge" style={{ background: '#DCFCE7', color: '#166534', fontWeight: 800 }}>
                      {a.totalPoin} pts
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Klasemen Per Unit / DKC */}
          <div className="p-card" style={{ padding: 16 }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 15 }}>🏅 Klasemen Poin Per Unit & DKC</h3>
            {filteredLeaderboardUnit.length === 0 ? (
              <div style={{ color: '#64748B', fontSize: 13 }}>Belum ada poin unit tercatat.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {filteredLeaderboardUnit.map((u, idx) => (
                  <div
                    key={`${u.unit}-${u.kategori}`}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>
                        #{idx + 1} {u.unit} ({u.kategori})
                      </div>
                      <div style={{ fontSize: 12, color: '#64748B' }}>{u.jumlahPiket}x piket terlaksana</div>
                    </div>
                    <span className="p-badge" style={{ background: '#DBEAFE', color: '#1E40AF', fontWeight: 800 }}>
                      {u.totalPoin} pts
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Lapor Piket (Upload Foto -> Form Nama, Unit, Tanggal, Jam, Deskripsi) */}
      {showLaporModal && (
        <div
          className="p-modal-overlay"
          style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.5)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
          onClick={() => !busy && setShowLaporModal(false)}
        >
          <div className="p-card p-modal" style={{ width: '100%', maxWidth: 480, maxHeight: '90dvh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 18 }}>Form Lapor Piket (+10 Poin)</h3>
              <button type="button" onClick={() => !busy && setShowLaporModal(false)} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}>✕</button>
            </div>
            <form onSubmit={submitLaporPiket} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Foto Bukti Piket *</label>
                {laporPreview && (
                  <div style={{ margin: '6px 0 8px' }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={laporPreview} alt="Preview Bukti Piket" style={{ width: '100%', maxHeight: 190, objectFit: 'cover', borderRadius: 10, border: '1px solid #E2E8F0' }} />
                  </div>
                )}
                <input
                  className="p-input"
                  type="file"
                  accept="image/*"
                  capture="environment"
                  required={!laporFile}
                  onChange={(e) => handleSelectPhoto(e.target.files?.[0] || null)}
                />
              </div>

              <div className="p-grid-2">
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Kategori</label>
                  {unitOnly ? (
                    <input className="p-input" value="Unit" disabled />
                  ) : (
                    <select
                      className="p-select"
                      value={laporKategori}
                      onChange={(e) => {
                        const next = e.target.value as PiketKategori;
                        setLaporKategori(next);
                        setLaporUnit(next === 'DKC' ? 'DKC' : 'CYJI');
                      }}
                    >
                      <option value="DKC">DKC</option>
                      <option value="Unit">Unit</option>
                    </select>
                  )}
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Unit</label>
                  {unitOnly ? (
                    <input className="p-input" value={unitOnly} disabled />
                  ) : (
                    <select className="p-select" value={laporUnit} onChange={(e) => setLaporUnit(e.target.value)}>
                      {(laporKategori === 'DKC' ? ['DKC'] : UNIT_ONLY_LIST).map((u) => (
                        <option key={u} value={u}>{u}</option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Nama Petugas</label>
                <input className="p-input" required value={laporNama} onChange={(e) => setLaporNama(e.target.value)} placeholder="Nama lengkap petugas piket" />
              </div>

              <div className="p-grid-2">
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Tanggal</label>
                  <input className="p-input" type="date" required value={laporTanggal} onChange={(e) => setLaporTanggal(e.target.value)} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Jam</label>
                  <input className="p-input" type="time" required value={laporJam} onChange={(e) => setLaporJam(e.target.value)} />
                </div>
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Deskripsi Tugas</label>
                <textarea
                  className="p-input"
                  rows={3}
                  required
                  value={laporDeskripsi}
                  onChange={(e) => setLaporDeskripsi(e.target.value)}
                  placeholder="Contoh: Membersihkan sanggar, menata arsip surat, mengecek inventaris"
                  style={{ resize: 'vertical', minHeight: 80 }}
                />
              </div>

              <button type="submit" className="p-btn p-btn-primary" disabled={busy}>
                {busy ? 'Mengunggah & Menyimpan...' : 'Kirim Laporan Piket'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Input / Edit Jadwal Piket (Khusus DKC) */}
      {showJadwalModal && canManage && (
        <div
          className="p-modal-overlay"
          style={{ position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.5)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
          onClick={() => !busy && setShowJadwalModal(false)}
        >
          <div className="p-card p-modal" style={{ width: '100%', maxWidth: 460, maxHeight: '90dvh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 18 }}>
                {editingJadwal ? `Edit Jadwal (${editingJadwal.id})` : 'Input Jadwal Piket (DKC)'}
              </h3>
              <button type="button" onClick={() => !busy && setShowJadwalModal(false)} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}>✕</button>
            </div>
            <form onSubmit={submitJadwal} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="p-grid-2">
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Kategori</label>
                  <select
                    className="p-select"
                    value={jdwKategori}
                    onChange={(e) => {
                      const next = e.target.value as PiketKategori;
                      setJdwKategori(next);
                      setJdwUnit(next === 'DKC' ? 'DKC' : 'CYJI');
                    }}
                  >
                    <option value="DKC">DKC</option>
                    <option value="Unit">Unit</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Unit</label>
                  <select className="p-select" value={jdwUnit} onChange={(e) => setJdwUnit(e.target.value)}>
                    {(jdwKategori === 'DKC' ? ['DKC'] : ALL_UNITS.filter((u) => u !== 'DKC')).map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Petugas / Penanggung Jawab</label>
                <input className="p-input" required value={jdwPetugas} onChange={(e) => setJdwPetugas(e.target.value)} placeholder="Contoh: Raka & Tim Cyber" />
              </div>
              <div className="p-grid-2">
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Tanggal</label>
                  <input className="p-input" type="date" required value={jdwTanggal} onChange={(e) => setJdwTanggal(e.target.value)} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Jam / Shift</label>
                  <input className="p-input" value={jdwJam} onChange={(e) => setJdwJam(e.target.value)} placeholder="08:00 - 16:00" />
                </div>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Tugas Piket</label>
                <input className="p-input" value={jdwTugas} onChange={(e) => setJdwTugas(e.target.value)} placeholder="Contoh: Piket Sanggar & Kebersihan" />
              </div>
              <button type="submit" className="p-btn p-btn-primary" disabled={busy}>
                {busy ? 'Menyimpan...' : editingJadwal ? 'Simpan Perubahan' : 'Simpan Jadwal'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
