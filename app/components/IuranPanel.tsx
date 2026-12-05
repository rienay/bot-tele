'use client';

import { useState, useEffect, useCallback } from 'react';
import { downloadCsv, printReport } from '@/lib/exportReport';

type IuranMode = 'Sekali' | 'Cicilan';

interface IuranKegiatan {
  id: string;
  nama: string;
  nominal: number;
  mode: IuranMode;
  aktif: boolean;
  createdAt: string;
}

interface IuranMemberRow {
  nama: string;
  jabatan: string;
  totalBayar: number;
  target: number;
  kurang: number;
  isLunas: boolean;
}

interface IuranDetail {
  kegiatan: IuranKegiatan;
  rows: IuranMemberRow[];
  totalTerkumpul: number;
  totalKurang: number;
  lunasCount: number;
}

export default function IuranPanel({
  readOnly = false,
  onDataChange,
}: {
  readOnly?: boolean;
  onDataChange?: (activeCount: number) => void;
}) {
  const [kegiatanList, setKegiatanList] = useState<IuranKegiatan[]>([]);
  const [details, setDetails] = useState<Record<string, IuranDetail>>({});
  const [selectedId, setSelectedId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  // Create / Edit modal
  const [showCreate, setShowCreate] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formNama, setFormNama] = useState('');
  const [formNominal, setFormNominal] = useState('');
  const [formMode, setFormMode] = useState<IuranMode>('Sekali');

  // Cicilan modal
  const [cicilTarget, setCicilTarget] = useState<IuranMemberRow | null>(null);
  const [cicilAmount, setCicilAmount] = useState('');

  const loadIuran = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/iuran');
      const json = await res.json();
      if (json.success && json.data) {
        const list: IuranKegiatan[] = json.data.kegiatanList || [];
        setKegiatanList(list);
        setDetails(json.data.details || {});
        if (list.length > 0) {
          setSelectedId((prev) => (list.some((k) => k.id === prev) ? prev : list[0].id));
        } else {
          setSelectedId('');
        }
        onDataChange?.(list.filter((k) => k.aktif).length);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [onDataChange]);

  useEffect(() => {
    loadIuran();
  }, [loadIuran]);

  const currentDetail = selectedId ? details[selectedId] : undefined;
  const currentKeg = currentDetail?.kegiatan;

  const submitKegiatan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    setBusyKey('__save_keg__');
    setMsg(null);
    try {
      const res = await fetch('/api/iuran', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          editingId
            ? { action: 'update', id: editingId, nama: formNama, nominal: Number(formNominal), mode: formMode }
            : { action: 'create', nama: formNama, nominal: Number(formNominal), mode: formMode }
        ),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setMsg(`✅ ${json.message}`);
      setShowCreate(false);
      setEditingId(null);
      setFormNama('');
      setFormNominal('');
      setFormMode('Sekali');
      if (json.item?.id) setSelectedId(json.item.id);
      await loadIuran();
    } catch (err: any) {
      setMsg(`❌ ${err?.message || 'Gagal menyimpan kegiatan'}`);
    } finally {
      setBusyKey(null);
    }
  };

  const toggleAktif = async (keg: IuranKegiatan) => {
    if (readOnly) return;
    setBusyKey(`__toggle__${keg.id}`);
    setMsg(null);
    try {
      const res = await fetch('/api/iuran', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggle', id: keg.id, aktif: !keg.aktif }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setMsg(`✅ ${json.message}`);
      await loadIuran();
    } catch (err: any) {
      setMsg(`❌ ${err?.message || 'Gagal mengubah status'}`);
    } finally {
      setBusyKey(null);
    }
  };

  const toggleSekali = async (row: IuranMemberRow) => {
    if (readOnly || !currentKeg) return;
    setBusyKey(row.nama);
    setMsg(null);
    try {
      const res = await fetch('/api/iuran', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          row.isLunas
            ? { action: 'batal_bayar', kegiatanId: currentKeg.id, namaAnggota: row.nama }
            : {
                action: 'bayar',
                kegiatanId: currentKeg.id,
                namaAnggota: row.nama,
                nominal: currentKeg.nominal,
              }
        ),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      await loadIuran();
    } catch (err: any) {
      setMsg(`❌ ${err?.message || 'Gagal memperbarui iuran'}`);
    } finally {
      setBusyKey(null);
    }
  };

  const submitCicilan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !currentKeg || !cicilTarget) return;
    const amt = Number(cicilAmount || 0);
    if (!amt || amt <= 0) return;

    setBusyKey(cicilTarget.nama);
    setMsg(null);
    try {
      const res = await fetch('/api/iuran', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'bayar',
          kegiatanId: currentKeg.id,
          namaAnggota: cicilTarget.nama,
          nominal: amt,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setCicilTarget(null);
      setCicilAmount('');
      await loadIuran();
    } catch (err: any) {
      setMsg(`❌ ${err?.message || 'Gagal mencatat cicilan'}`);
    } finally {
      setBusyKey(null);
    }
  };

  const resetBayar = async (nama: string) => {
    if (readOnly || !currentKeg) return;
    if (!window.confirm(`Reset pembayaran "${nama}" pada kegiatan ini?`)) return;
    setBusyKey(nama);
    setMsg(null);
    try {
      const res = await fetch('/api/iuran', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'batal_bayar', kegiatanId: currentKeg.id, namaAnggota: nama }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      await loadIuran();
    } catch (err: any) {
      setMsg(`❌ ${err?.message || 'Gagal mereset pembayaran'}`);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {msg && (
        <div className="p-card" style={{ padding: '10px 14px', fontSize: 13, fontWeight: 600 }}>
          {msg}
        </div>
      )}

      {/* Top Bar: Pilih Kegiatan + Buat Iuran */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', flex: 1 }}>
          {kegiatanList.map((k) => {
            const active = k.id === selectedId;
            return (
              <button
                key={k.id}
                type="button"
                onClick={() => setSelectedId(k.id)}
                style={{
                  padding: '7px 12px',
                  borderRadius: 9999,
                  border: active ? '1px solid var(--accent)' : '1px solid #CBD5E1',
                  background: active ? 'var(--accent)' : '#FFFFFF',
                  color: active ? '#FFFFFF' : '#334155',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  opacity: k.aktif ? 1 : 0.6,
                }}
              >
                {k.nama} {!k.aktif ? '(OFF)' : ''}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {!readOnly && (
            <button
              type="button"
              className="p-btn p-btn-primary"
              style={{ padding: '8px 14px', fontSize: 13 }}
              onClick={() => {
                setEditingId(null);
                setFormNama('');
                setFormNominal('');
                setFormMode('Sekali');
                setShowCreate(true);
              }}
            >
              + Buat Iuran
            </button>
          )}
          {currentDetail && currentKeg && (
            <>
              <button
                type="button"
                className="p-btn p-btn-outline"
                style={{ padding: '0 10px', minHeight: 36, height: 36, fontSize: 12 }}
                onClick={() => {
                  downloadCsv(
                    `iuran-${currentKeg.nama.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`,
                    ['Nama', 'Jabatan', 'Target', 'Sudah Bayar', 'Kurang', 'Status'],
                    currentDetail.rows.map((r) => [
                      r.nama,
                      r.jabatan,
                      r.target,
                      r.totalBayar,
                      r.kurang,
                      r.isLunas ? 'Lunas' : 'Belum Lunas',
                    ])
                  );
                }}
              >
                ⬇ CSV
              </button>
              <button
                type="button"
                className="p-btn p-btn-outline"
                style={{ padding: '0 10px', minHeight: 36, height: 36, fontSize: 12 }}
                onClick={() => {
                  const rp = (n: number) => `Rp${n.toLocaleString('id-ID')}`;
                  printReport({
                    title: `Laporan Iuran: ${currentKeg.nama}`,
                    subtitle: `Skema ${currentKeg.mode} · Target ${rp(currentKeg.nominal)}/anggota`,
                    summaryItems: [
                      { label: 'Terkumpul', value: rp(currentDetail.totalTerkumpul) },
                      { label: 'Total Kurang', value: rp(currentDetail.totalKurang) },
                      { label: 'Sudah Lunas', value: `${currentDetail.lunasCount} / ${currentDetail.rows.length}` },
                    ],
                    headers: ['Nama', 'Jabatan', 'Target', 'Sudah Bayar', 'Kurang', 'Status'],
                    rows: currentDetail.rows.map((r) => [
                      r.nama,
                      r.jabatan,
                      rp(r.target),
                      rp(r.totalBayar),
                      rp(r.kurang),
                      r.isLunas ? 'Lunas' : 'Belum Lunas',
                    ]),
                  });
                }}
              >
                🖨 PDF
              </button>
            </>
          )}
          <button
            type="button"
            className="p-btn p-btn-outline"
            style={{ padding: '0 10px', minHeight: 36, height: 36 }}
            onClick={loadIuran}
            disabled={loading}
            aria-label="Segarkan"
          >
            {loading ? '…' : '↻'}
          </button>
        </div>
      </div>

      {loading && kegiatanList.length === 0 ? (
        <div className="p-card" style={{ textAlign: 'center', padding: 32, color: '#64748B' }}>
          Memuat data iuran kegiatan...
        </div>
      ) : !currentKeg || !currentDetail ? (
        <div className="p-card" style={{ textAlign: 'center', padding: 32, color: '#64748B' }}>
          {readOnly
            ? 'Belum ada iuran kegiatan yang aktif saat ini.'
            : 'Belum ada iuran kegiatan. Klik "+ Buat Iuran" untuk membuat daftar iuran baru.'}
        </div>
      ) : (
        <>
          {/* Pengaturan Kegiatan (Bendahara) */}
          {!readOnly && (
            <div
              className="p-card"
              style={{
                padding: '12px 14px',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
              }}
            >
              <div style={{ fontSize: 13 }}>
                <strong>{currentKeg.nama}</strong> • Rp{currentKeg.nominal.toLocaleString('id-ID')}/anak •{' '}
                <span className="p-badge">
                  {currentKeg.mode === 'Cicilan' ? 'Bisa Cicil' : 'Sekali Bayar'}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="p-btn p-btn-outline"
                  style={{ padding: '5px 10px', fontSize: 12, minHeight: 32 }}
                  onClick={() => {
                    setEditingId(currentKeg.id);
                    setFormNama(currentKeg.nama);
                    setFormNominal(String(currentKeg.nominal));
                    setFormMode(currentKeg.mode);
                    setShowCreate(true);
                  }}
                >
                  Atur
                </button>
                <button
                  type="button"
                  className="p-btn"
                  disabled={busyKey === `__toggle__${currentKeg.id}`}
                  onClick={() => toggleAktif(currentKeg)}
                  style={{
                    padding: '5px 12px',
                    fontSize: 12,
                    minHeight: 32,
                    background: currentKeg.aktif ? '#DCFCE7' : '#FEE2E2',
                    color: currentKeg.aktif ? '#166534' : '#991B1B',
                    border: currentKeg.aktif ? '1px solid #86EFAC' : '1px solid #FECACA',
                  }}
                >
                  {currentKeg.aktif ? 'Status: ON' : 'Status: OFF'}
                </button>
              </div>
            </div>
          )}

          {/* Compact Stats */}
          <div className="p-grid-stats compact-3" style={{ marginBottom: 0 }}>
            <div className="p-stat-card highlight">
              <div className="p-stat-label">Terkumpul</div>
              <div className="p-stat-value" style={{ fontSize: 'clamp(11px, 3vw, 18px)', whiteSpace: 'nowrap' }}>
                Rp{currentDetail.totalTerkumpul.toLocaleString('id-ID')}
              </div>
            </div>
            <div className="p-stat-card">
              <div className="p-stat-label" style={{ color: '#B91C1C' }}>Total Kurang</div>
              <div className="p-stat-value" style={{ color: '#B91C1C', fontSize: 'clamp(11px, 3vw, 18px)', whiteSpace: 'nowrap' }}>
                Rp{currentDetail.totalKurang.toLocaleString('id-ID')}
              </div>
            </div>
            <div className="p-stat-card">
              <div className="p-stat-label" style={{ color: '#047857' }}>Lunas</div>
              <div className="p-stat-value" style={{ color: '#047857', fontSize: 'clamp(12px, 3.2vw, 18px)', whiteSpace: 'nowrap' }}>
                {currentDetail.lunasCount} / {currentDetail.rows.length}
              </div>
            </div>
          </div>

          {/* Tabel Checklist / Cicilan */}
          <div className="p-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="p-table-wrap">
              <table className="p-table" style={{ fontSize: 13 }}>
                <thead>
                  <tr>
                    <th style={{ width: 38, textAlign: 'center', padding: '10px 6px' }}>No</th>
                    <th
                      style={{
                        minWidth: 130,
                        position: 'sticky',
                        left: 0,
                        background: '#F8FAFC',
                        zIndex: 2,
                        borderRight: '1px solid #E2E8F0',
                      }}
                    >
                      Nama
                    </th>
                    <th style={{ textAlign: 'center', minWidth: currentKeg.mode === 'Cicilan' ? 120 : 60 }}>
                      {currentKeg.mode === 'Cicilan' ? 'Bayar / Cicil' : 'Ceklist'}
                    </th>
                    {currentKeg.mode === 'Cicilan' && (
                      <th style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>Terbayar</th>
                    )}
                    <th style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>Kurang</th>
                  </tr>
                </thead>
                <tbody>
                  {currentDetail.rows.map((r, idx) => {
                    const isBusy = busyKey === r.nama;
                    return (
                      <tr key={r.nama}>
                        <td style={{ textAlign: 'center', padding: '8px 6px', color: '#64748B', fontWeight: 600 }}>
                          {idx + 1}
                        </td>
                        <td
                          style={{
                            position: 'sticky',
                            left: 0,
                            background: '#FFFFFF',
                            zIndex: 1,
                            borderRight: '1px solid #E2E8F0',
                            padding: '8px 10px',
                          }}
                        >
                          <div style={{ fontWeight: 700, fontSize: 13 }}>{r.nama}</div>
                          <div style={{ fontSize: 11, color: '#64748B' }}>{r.jabatan}</div>
                        </td>
                        <td style={{ textAlign: 'center', padding: '6px 8px' }}>
                          {currentKeg.mode === 'Sekali' ? (
                            readOnly ? (
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  width: 22,
                                  height: 22,
                                  borderRadius: 6,
                                  fontSize: 12,
                                  fontWeight: 800,
                                  background: r.isLunas ? '#DCFCE7' : '#F1F5F9',
                                  color: r.isLunas ? '#15803D' : '#CBD5E1',
                                }}
                              >
                                {r.isLunas ? '✓' : '·'}
                              </span>
                            ) : (
                              <input
                                type="checkbox"
                                checked={r.isLunas}
                                disabled={isBusy || busyKey !== null}
                                onChange={() => toggleSekali(r)}
                                aria-label={`${r.nama}`}
                                style={{ width: 18, height: 18, cursor: 'pointer', accentColor: 'var(--accent)' }}
                              />
                            )
                          ) : readOnly ? (
                            <span
                              className="p-badge"
                              style={{
                                background: r.isLunas ? '#DCFCE7' : '#FEF3C7',
                                color: r.isLunas ? '#166534' : '#92400E',
                              }}
                            >
                              {r.isLunas ? 'Lunas' : r.totalBayar > 0 ? 'Dicicil' : 'Belum'}
                            </span>
                          ) : (
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              {!r.isLunas && (
                                <button
                                  type="button"
                                  className="p-btn p-btn-primary"
                                  style={{ padding: '4px 10px', fontSize: 11, minHeight: 28 }}
                                  disabled={busyKey !== null}
                                  onClick={() => {
                                    setCicilTarget(r);
                                    setCicilAmount(String(r.kurang));
                                  }}
                                >
                                  + Bayar
                                </button>
                              )}
                              {r.totalBayar > 0 && (
                                <button
                                  type="button"
                                  className="p-btn p-btn-outline"
                                  style={{ padding: '4px 8px', fontSize: 11, minHeight: 28, color: '#B91C1C' }}
                                  disabled={busyKey !== null}
                                  onClick={() => resetBayar(r.nama)}
                                >
                                  Reset
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                        {currentKeg.mode === 'Cicilan' && (
                          <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 600, color: '#047857' }}>
                            Rp{r.totalBayar.toLocaleString('id-ID')}
                          </td>
                        )}
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 700, padding: '8px 12px' }}>
                          {r.isLunas ? (
                            <span className="p-badge" style={{ background: '#DCFCE7', color: '#166534' }}>
                              Lunas
                            </span>
                          ) : (
                            <span style={{ color: '#B91C1C' }}>
                              Rp{r.kurang.toLocaleString('id-ID')}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Modal Buat / Edit Kegiatan Iuran */}
      {showCreate && (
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
          onClick={() => !busyKey && setShowCreate(false)}
        >
          <div className="p-card p-modal" style={{ width: '100%', maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 17 }}>{editingId ? 'Atur Iuran Kegiatan' : 'Buat Iuran Kegiatan Baru'}</h3>
              <button type="button" onClick={() => !busyKey && setShowCreate(false)} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}>
                ✕
              </button>
            </div>
            <form onSubmit={submitKegiatan} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Nama Kegiatan</label>
                <input
                  className="p-input"
                  required
                  value={formNama}
                  onChange={(e) => setFormNama(e.target.value)}
                  placeholder="Contoh: Jaket DKC / Kemah Cabang"
                />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Nominal Iuran Per Anak (Rp)</label>
                <input
                  className="p-input"
                  type="number"
                  min="1"
                  required
                  value={formNominal}
                  onChange={(e) => setFormNominal(e.target.value)}
                  placeholder="100000"
                />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Sistem Pembayaran</label>
                <select className="p-select" value={formMode} onChange={(e) => setFormMode(e.target.value as IuranMode)}>
                  <option value="Sekali">Sekali Bayar (Ceklist Langsung)</option>
                  <option value="Cicilan">Bisa Cicil (Input Nominal Bertahap)</option>
                </select>
              </div>
              <button type="submit" className="p-btn p-btn-primary" disabled={busyKey === '__save_keg__'}>
                {busyKey === '__save_keg__' ? 'Menyimpan...' : 'Simpan Iuran'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Input Cicilan */}
      {cicilTarget && currentKeg && (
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
          onClick={() => !busyKey && setCicilTarget(null)}
        >
          <div className="p-card p-modal" style={{ width: '100%', maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>Bayar / Cicil — {cicilTarget.nama}</h3>
              <button type="button" onClick={() => !busyKey && setCicilTarget(null)} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer' }}>
                ✕
              </button>
            </div>
            <p style={{ fontSize: 13, color: '#64748B', margin: '0 0 12px' }}>
              Sisa kurang: <strong style={{ color: '#B91C1C' }}>Rp{cicilTarget.kurang.toLocaleString('id-ID')}</strong>
            </p>
            <form onSubmit={submitCicilan} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <input
                className="p-input"
                type="number"
                min="1"
                max={cicilTarget.kurang}
                required
                value={cicilAmount}
                onChange={(e) => setCicilAmount(e.target.value)}
                placeholder="Nominal bayar"
              />
              <button type="submit" className="p-btn p-btn-primary" disabled={busyKey !== null}>
                {busyKey ? 'Menyimpan...' : 'Simpan Pembayaran'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
