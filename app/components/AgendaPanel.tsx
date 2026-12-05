'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { downloadCsv, printReport } from '@/lib/exportReport';

interface AgendaItem {
  rowNumber: number;
  id: string;
  judul: string;
  tanggal: string;
  waktu: string;
  lokasi: string;
  pic: string;
  status: 'Terjadwal' | 'Selesai';
  notulen: string;
  berkas?: string;
  dokumentasi?: string;
}

export default function AgendaPanel({
  userName = 'DKC Cilacap',
  refreshTrigger = 0,
}: {
  userName?: string;
  refreshTrigger?: number;
}) {
  const [items, setItems] = useState<AgendaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'Semua' | 'Terjadwal' | 'Selesai'>('Semua');
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<AgendaItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // Form
  const [judul, setJudul] = useState('');
  const [tanggal, setTanggal] = useState(() => new Date().toISOString().slice(0, 10));
  const [waktu, setWaktu] = useState('');
  const [lokasi, setLokasi] = useState('');
  const [pic, setPic] = useState(userName);
  const [status, setStatus] = useState<'Terjadwal' | 'Selesai'>('Terjadwal');
  const [notulen, setNotulen] = useState('');
  const [berkasUrl, setBerkasUrl] = useState('');
  const [berkasFile, setBerkasFile] = useState<File | null>(null);
  const [dokUrl, setDokUrl] = useState('');
  const [dokFiles, setDokFiles] = useState<File[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/agenda');
      const json = await res.json();
      if (json.success && json.data) {
        setItems(json.data.items || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData, refreshTrigger]);

  const filtered = useMemo(() => {
    return items.filter((it) => {
      if (statusFilter !== 'Semua' && it.status !== statusFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        it.judul.toLowerCase().includes(q) ||
        it.lokasi.toLowerCase().includes(q) ||
        it.pic.toLowerCase().includes(q) ||
        it.notulen.toLowerCase().includes(q)
      );
    });
  }, [items, statusFilter, search]);

  const stats = useMemo(() => {
    const terjadwal = items.filter((it) => it.status === 'Terjadwal').length;
    const selesai = items.filter((it) => it.status === 'Selesai').length;
    const bernotulen = items.filter((it) => Boolean(it.notulen?.trim())).length;
    return { terjadwal, selesai, bernotulen };
  }, [items]);

  const openAdd = () => {
    setEditing(null);
    setJudul('');
    setTanggal(new Date().toISOString().slice(0, 10));
    setWaktu('');
    setLokasi('');
    setPic(userName);
    setStatus('Terjadwal');
    setNotulen('');
    setBerkasUrl('');
    setBerkasFile(null);
    setDokUrl('');
    setDokFiles([]);
    setShowModal(true);
  };

  const openEdit = (it: AgendaItem) => {
    setEditing(it);
    setJudul(it.judul);
    setTanggal(it.tanggal);
    setWaktu(it.waktu === '-' ? '' : it.waktu);
    setLokasi(it.lokasi === '-' ? '' : it.lokasi);
    setPic(it.pic === '-' ? userName : it.pic);
    setStatus(it.status);
    setNotulen(it.notulen || '');
    setBerkasUrl(it.berkas || '');
    setBerkasFile(null);
    setDokUrl(it.dokumentasi || '');
    setDokFiles([]);
    setShowModal(true);
  };

  const submitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const isEdit = Boolean(editing?.rowNumber);
      const fd = new FormData();
      if (isEdit && editing?.rowNumber) {
        fd.append('rowNumber', String(editing.rowNumber));
      }
      fd.append('judul', judul);
      fd.append('tanggal', tanggal);
      fd.append('waktu', waktu || '-');
      fd.append('lokasi', lokasi || '-');
      fd.append('pic', pic || userName);
      fd.append('status', status);
      fd.append('notulen', notulen);
      fd.append('berkas', berkasUrl);
      if (berkasFile) {
        fd.append('file', berkasFile);
      }
      fd.append('dokumentasi', dokUrl);
      for (const df of dokFiles) {
        fd.append('dokumentasiFiles', df);
      }

      const res = await fetch('/api/agenda', {
        method: isEdit ? 'PUT' : 'POST',
        body: fd,
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setMsg(isEdit ? '✅ Agenda & notulen diperbarui.' : '✅ Agenda kegiatan ditambahkan.');
      setShowModal(false);
      setEditing(null);
      await loadData();
    } catch (err: any) {
      setMsg(`❌ ${err?.message || 'Gagal menyimpan agenda'}`);
    } finally {
      setBusy(false);
    }
  };

  const toggleStatus = async (it: AgendaItem) => {
    setBusy(true);
    setMsg(null);
    try {
      const nextStatus = it.status === 'Selesai' ? 'Terjadwal' : 'Selesai';
      const res = await fetch('/api/agenda', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rowNumber: it.rowNumber, status: nextStatus }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      await loadData();
    } catch (err: any) {
      setMsg(`❌ ${err?.message || 'Gagal memperbarui status'}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (it: AgendaItem) => {
    if (!confirm(`Hapus agenda "${it.judul}"?`)) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/agenda?rowNumber=${it.rowNumber}`, { method: 'DELETE' });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setMsg(`✅ Agenda "${it.judul}" dihapus.`);
      await loadData();
    } catch (err: any) {
      setMsg(`❌ ${err?.message || 'Gagal menghapus agenda'}`);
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

      {/* Compact Stats */}
      <div className="p-grid-stats compact-3" style={{ marginBottom: 0 }}>
        <div className="p-stat-card highlight">
          <div className="p-stat-label">Terjadwal</div>
          <div className="p-stat-value">{stats.terjadwal}</div>
        </div>
        <div className="p-stat-card">
          <div className="p-stat-label" style={{ color: '#047857' }}>Selesai</div>
          <div className="p-stat-value" style={{ color: '#047857' }}>{stats.selesai}</div>
        </div>
        <div className="p-stat-card">
          <div className="p-stat-label">Bernotulen</div>
          <div className="p-stat-value">{stats.bernotulen}</div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="p-toolbar-pro">
        <div className="p-search-box">
          <input
            className="p-input"
            placeholder="Cari judul rapat, lokasi, atau isi notulen..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="p-filter-group">
          <select
            className="p-select"
            style={{ fontWeight: 600 }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
          >
            <option value="Semua">Semua Status</option>
            <option value="Terjadwal">Terjadwal</option>
            <option value="Selesai">Selesai</option>
          </select>
        </div>
        <div className="p-action-group">
          <button type="button" className="p-btn p-btn-primary" onClick={openAdd}>
            + Tambah Agenda
          </button>
          <button
            type="button"
            className="p-btn p-btn-outline"
            disabled={filtered.length === 0}
            onClick={() =>
              downloadCsv(
                `agenda-notulen-dkc-${new Date().toISOString().slice(0, 10)}.csv`,
                ['ID', 'Judul', 'Tanggal', 'Waktu', 'Lokasi', 'PIC', 'Status', 'Notulen'],
                filtered.map((a) => [a.id, a.judul, a.tanggal, a.waktu, a.lokasi, a.pic, a.status, a.notulen])
              )
            }
          >
            ⬇ CSV
          </button>
          <button
            type="button"
            className="p-btn p-btn-outline"
            disabled={filtered.length === 0}
            onClick={() =>
              printReport({
                title: 'Laporan Agenda Kegiatan & Notulen Rapat',
                subtitle: `Total ${filtered.length} agenda`,
                summaryItems: [
                  { label: 'Terjadwal', value: String(stats.terjadwal) },
                  { label: 'Selesai', value: String(stats.selesai) },
                  { label: 'Bernotulen', value: String(stats.bernotulen) },
                ],
                headers: ['Tanggal', 'Judul Kegiatan', 'Waktu & Lokasi', 'PIC', 'Status', 'Notulen'],
                rows: filtered.map((a) => [
                  a.tanggal,
                  a.judul,
                  `${a.waktu} · ${a.lokasi}`,
                  a.pic,
                  a.status,
                  a.notulen || '-',
                ]),
              })
            }
          >
            🖨 PDF
          </button>
          <button
            type="button"
            className="p-btn p-btn-outline"
            style={{ padding: '0 12px' }}
            onClick={loadData}
            disabled={loading}
            aria-label="Segarkan agenda"
          >
            {loading ? '…' : '↻'}
          </button>
        </div>
      </div>

      {/* Agenda Cards */}
      {loading && items.length === 0 ? (
        <div className="p-card" style={{ textAlign: 'center', padding: 32, color: '#64748B' }}>
          Memuat agenda & notulen...
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-card" style={{ textAlign: 'center', padding: 32, color: '#64748B' }}>
          Belum ada agenda kegiatan atau notulen rapat.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {filtered.map((it) => (
            <div key={it.id} className="p-card" style={{ padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#64748B' }}>
                      {it.id} • {it.tanggal} {it.waktu && it.waktu !== '-' ? `(${it.waktu})` : ''}
                    </span>
                    <span
                      className="p-badge"
                      style={{
                        background: it.status === 'Selesai' ? '#DCFCE7' : '#DBEAFE',
                        color: it.status === 'Selesai' ? '#166534' : '#1E40AF',
                      }}
                    >
                      {it.status}
                    </span>
                  </div>
                  <div style={{ fontWeight: 800, fontSize: 16, color: 'var(--ink)' }}>{it.judul}</div>
                  <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                    📍 {it.lokasi} • 👤 PIC: {it.pic}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="p-btn p-btn-outline"
                    style={{ padding: '4px 10px', fontSize: 12, minHeight: 30 }}
                    onClick={() => toggleStatus(it)}
                    disabled={busy}
                  >
                    {it.status === 'Selesai' ? 'Buka Lagi' : '✓ Selesai'}
                  </button>
                  <button
                    type="button"
                    className="p-btn p-btn-outline"
                    style={{ padding: '4px 10px', fontSize: 12, minHeight: 30 }}
                    onClick={() => openEdit(it)}
                    disabled={busy}
                  >
                    Edit / Notulen
                  </button>
                  <button
                    type="button"
                    className="p-btn p-btn-outline"
                    style={{ padding: '4px 10px', fontSize: 12, minHeight: 30, color: '#B91C1C', borderColor: '#FECACA' }}
                    onClick={() => handleDelete(it)}
                    disabled={busy}
                  >
                    Hapus
                  </button>
                </div>
              </div>

              {(it.notulen || it.berkas || it.dokumentasi) && (
                <div
                  style={{
                    marginTop: 12,
                    padding: '10px 12px',
                    background: '#F8FAFC',
                    borderRadius: 10,
                    border: '1px solid #E2E8F0',
                    fontSize: 13,
                    color: '#334155',
                    whiteSpace: 'pre-wrap',
                    lineHeight: 1.5,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: it.notulen ? 4 : 0 }}>
                    <span style={{ fontSize: 11, fontWeight: 800, color: '#64748B', textTransform: 'uppercase' }}>
                      Notulen &amp; Dokumentasi
                    </span>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      {it.berkas && (
                        <a
                          href={it.berkas}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: 'var(--accent)', fontWeight: 700, fontSize: 12 }}
                        >
                          📄 File Notulen
                        </a>
                      )}
                      {it.dokumentasi &&
                        it.dokumentasi
                          .split('\n')
                          .filter(Boolean)
                          .map((url, idx, arr) => (
                            <a
                              key={url + idx}
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ color: '#047857', fontWeight: 700, fontSize: 12 }}
                            >
                              📸 Dokumentasi{arr.length > 1 ? ` ${idx + 1}` : ''}
                            </a>
                          ))}
                    </div>
                  </div>
                  {it.notulen}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal Add / Edit */}
      {showModal && (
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
          onClick={() => !busy && setShowModal(false)}
        >
          <div
            className="p-card p-modal"
            style={{ width: '100%', maxWidth: 500, maxHeight: '90dvh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 18 }}>
                {editing ? `Edit Agenda (${editing.id})` : 'Tambah Agenda & Notulen'}
              </h3>
              <button
                type="button"
                onClick={() => !busy && setShowModal(false)}
                style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>
            <form onSubmit={submitForm} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Judul Kegiatan / Rapat</label>
                <input className="p-input" required value={judul} onChange={(e) => setJudul(e.target.value)} placeholder="Contoh: Rapat Pleno Bulanan DKC" />
              </div>
              <div className="p-grid-2">
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Tanggal</label>
                  <input className="p-input" type="date" required value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Waktu</label>
                  <input className="p-input" value={waktu} onChange={(e) => setWaktu(e.target.value)} placeholder="Contoh: 15.30 WIB" />
                </div>
              </div>
              <div className="p-grid-2">
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Lokasi</label>
                  <input className="p-input" value={lokasi} onChange={(e) => setLokasi(e.target.value)} placeholder="Sanggar Pramuka / Zoom" />
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>PIC / Penanggung Jawab</label>
                  <input className="p-input" value={pic} onChange={(e) => setPic(e.target.value)} />
                </div>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Status</label>
                <select className="p-select" value={status} onChange={(e) => setStatus(e.target.value as any)}>
                  <option value="Terjadwal">Terjadwal</option>
                  <option value="Selesai">Selesai</option>
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Notulen / Catatan Hasil Rapat (Opsional)</label>
                <textarea
                  className="p-input"
                  rows={5}
                  value={notulen}
                  onChange={(e) => setNotulen(e.target.value)}
                  placeholder="Tulis poin keputusan rapat, tindak lanjut, atau catatan penting..."
                  style={{ resize: 'vertical', minHeight: 100 }}
                />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Upload File Notulen (PDF / Word / Foto - Opsional)</label>
                <input
                  className="p-input"
                  type="file"
                  accept=".pdf,.doc,.docx,image/*"
                  onChange={(e) => setBerkasFile(e.target.files?.[0] || null)}
                />
                {berkasFile ? (
                  <div style={{ fontSize: 12, color: '#047857', marginTop: 4, fontWeight: 600 }}>
                    File dipilih: {berkasFile.name}
                  </div>
                ) : berkasUrl ? (
                  <div style={{ fontSize: 12, marginTop: 4 }}>
                    File saat ini:{' '}
                    <a href={berkasUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)', fontWeight: 700 }}>
                      Lihat File Notulen
                    </a>
                  </div>
                ) : null}
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Upload Dokumentasi (Foto / Video - Bisa pilih banyak)</label>
                <input
                  className="p-input"
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  onChange={(e) => setDokFiles(Array.from(e.target.files || []))}
                />
                {dokFiles.length > 0 ? (
                  <div style={{ fontSize: 12, color: '#047857', marginTop: 4, fontWeight: 600 }}>
                    {dokFiles.length} file dokumentasi dipilih
                  </div>
                ) : dokUrl ? (
                  <div style={{ fontSize: 12, marginTop: 4, color: '#475569' }}>
                    Sudah ada {dokUrl.split('\n').filter(Boolean).length} dokumentasi terunggah
                  </div>
                ) : null}
              </div>
              <button type="submit" className="p-btn p-btn-primary" disabled={busy}>
                {busy ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Simpan Agenda'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
