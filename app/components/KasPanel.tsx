'use client';

import { useState, useEffect, useCallback } from 'react';
import { downloadCsv, printReport } from '@/lib/exportReport';

interface KasMatrixRow {
  nama: string;
  jabatan: string;
  bulanLunas: Record<string, boolean>;
  totalBayar: number;
  targetTahunan: number;
  kurang: number;
}

interface KasData {
  matrix: {
    tahun: number;
    rows: KasMatrixRow[];
    totalTerkumpul: number;
    totalTunggakan: number;
    lunasSemuaCount: number;
  };
  nominalDefault: number;
}

const BULAN_SHORT: { full: string; short: string }[] = [
  { full: 'Januari', short: 'Jan' },
  { full: 'Februari', short: 'Feb' },
  { full: 'Maret', short: 'Mar' },
  { full: 'April', short: 'Apr' },
  { full: 'Mei', short: 'Mei' },
  { full: 'Juni', short: 'Jun' },
  { full: 'Juli', short: 'Jul' },
  { full: 'Agustus', short: 'Agu' },
  { full: 'September', short: 'Sep' },
  { full: 'Oktober', short: 'Okt' },
  { full: 'November', short: 'Nov' },
  { full: 'Desember', short: 'Des' },
];

export default function KasPanel({
  readOnly = false,
  refreshTrigger = 0,
}: {
  readOnly?: boolean;
  refreshTrigger?: number;
}) {
  const now = new Date();
  const [tahun, setTahun] = useState(now.getFullYear());
  const [data, setData] = useState<KasData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [newNama, setNewNama] = useState('');
  const [newJabatan, setNewJabatan] = useState('Anggota');
  const [msg, setMsg] = useState<string | null>(null);

  const loadKas = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/kas?tahun=${tahun}`);
      const json = await res.json();
      if (json.success) setData(json.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [tahun]);

  useEffect(() => {
    loadKas();
  }, [loadKas, refreshTrigger]);

  const toggleBulan = async (nama: string, bulan: string, currentlyPaid: boolean) => {
    if (readOnly) return;
    const key = `${nama}::${bulan}`;
    setBusyKey(key);
    setMsg(null);
    try {
      const res = await fetch('/api/kas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: currentlyPaid ? 'batal_bayar' : 'bayar',
          nama,
          bulan,
          tahun,
          nominal: data?.nominalDefault || 10000,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.message || json.error);
      await loadKas();
    } catch (err: any) {
      setMsg(`❌ ${err?.message || 'Gagal memperbarui kas'}`);
    } finally {
      setBusyKey(null);
    }
  };

  const tambahAnggota = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !newNama.trim()) return;
    setBusyKey('__add__');
    setMsg(null);
    try {
      const res = await fetch('/api/kas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'tambah_anggota',
          nama: newNama.trim(),
          jabatan: newJabatan.trim(),
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      setMsg(`✅ ${json.message}`);
      setNewNama('');
      await loadKas();
    } catch (err: any) {
      setMsg(`❌ ${err?.message || 'Gagal menambah anggota'}`);
    } finally {
      setBusyKey(null);
    }
  };

  const nonaktifkanAnggota = async (nama: string) => {
    if (readOnly) return;
    if (!window.confirm(`Nonaktifkan "${nama}" dari daftar kas aktif?`)) return;
    setBusyKey(`__del__${nama}`);
    setMsg(null);
    try {
      const res = await fetch('/api/kas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'ubah_status', nama, status: 'Nonaktif' }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.message || json.error);
      setMsg(`✅ ${json.message}`);
      await loadKas();
    } catch (err: any) {
      setMsg(`❌ ${err?.message || 'Gagal menonaktifkan anggota'}`);
    } finally {
      setBusyKey(null);
    }
  };

  const mx = data?.matrix;
  const rows = mx?.rows || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {msg && (
        <div className="p-card" style={{ padding: '10px 14px', fontSize: 13, fontWeight: 600 }}>
          {msg}
        </div>
      )}

      {/* Compact Stats */}
      <div className="p-grid-stats compact-3" style={{ marginBottom: 0 }}>
        <div className="p-stat-card highlight">
          <div className="p-stat-label">Terkumpul ({tahun})</div>
          <div
            className="p-stat-value"
            style={{ fontSize: 'clamp(11px, 3vw, 18px)', whiteSpace: 'nowrap' }}
          >
            Rp{(mx?.totalTerkumpul || 0).toLocaleString('id-ID')}
          </div>
        </div>
        <div className="p-stat-card">
          <div className="p-stat-label" style={{ color: '#B91C1C' }}>Total Kurang</div>
          <div
            className="p-stat-value"
            style={{ color: '#B91C1C', fontSize: 'clamp(11px, 3vw, 18px)', whiteSpace: 'nowrap' }}
          >
            Rp{(mx?.totalTunggakan || 0).toLocaleString('id-ID')}
          </div>
        </div>
        <div className="p-stat-card">
          <div className="p-stat-label" style={{ color: '#047857' }}>Lunas 12 Bln</div>
          <div
            className="p-stat-value"
            style={{ color: '#047857', fontSize: 'clamp(12px, 3.2vw, 18px)', whiteSpace: 'nowrap' }}
          >
            {mx?.lunasSemuaCount || 0} / {rows.length}
          </div>
        </div>
      </div>

      {/* Filter Tahun & Segarkan */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <select
            className="p-select"
            style={{
              width: 'auto',
              fontWeight: 600,
              fontSize: 12,
              padding: '5px 8px',
              minHeight: 34,
              height: 34,
              borderRadius: 9,
            }}
            value={tahun}
            onChange={(e) => setTahun(Number(e.target.value) || now.getFullYear())}
          >
            {[
              now.getFullYear() + 1,
              now.getFullYear(),
              now.getFullYear() - 1,
              now.getFullYear() - 2,
              now.getFullYear() - 3,
            ].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="p-btn p-btn-outline"
            style={{ padding: '0 10px', minHeight: 34, height: 34, fontSize: 13 }}
            onClick={loadKas}
            disabled={loading}
            aria-label="Segarkan kas"
          >
            {loading ? '…' : '↻'}
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {!readOnly && (
            <span style={{ fontSize: 12, color: '#64748B', fontWeight: 600 }}>
              Centang bulan untuk mencatat lunas (Rp10rb/bln)
            </span>
          )}
          <button
            type="button"
            className="p-btn p-btn-outline"
            style={{ padding: '0 10px', minHeight: 34, height: 34, fontSize: 12 }}
            disabled={!data || data.matrix.rows.length === 0}
            onClick={() => {
              if (!data) return;
              downloadCsv(
                `laporan-kas-dkc-${tahun}.csv`,
                ['Nama', 'Jabatan', ...BULAN_SHORT.map((b) => b.full), 'Total Bayar', 'Kurang'],
                data.matrix.rows.map((r) => [
                  r.nama,
                  r.jabatan,
                  ...BULAN_SHORT.map((b) => (r.bulanLunas[b.full] ? 'Lunas' : '-')),
                  r.totalBayar,
                  r.kurang,
                ])
              );
            }}
          >
            ⬇ CSV
          </button>
          <button
            type="button"
            className="p-btn p-btn-outline"
            style={{ padding: '0 10px', minHeight: 34, height: 34, fontSize: 12 }}
            disabled={!data || data.matrix.rows.length === 0}
            onClick={() => {
              if (!data) return;
              const rp = (n: number) => `Rp${n.toLocaleString('id-ID')}`;
              printReport({
                title: `Laporan Kas Anggota DKC (${tahun})`,
                subtitle: `${data.matrix.rows.length} anggota terdaftar`,
                summaryItems: [
                  { label: `Terkumpul (${tahun})`, value: rp(data.matrix.totalTerkumpul) },
                  { label: 'Total Kurang', value: rp(data.matrix.totalTunggakan) },
                  { label: 'Lunas 12 Bulan', value: `${data.matrix.lunasSemuaCount} / ${data.matrix.rows.length}` },
                ],
                headers: ['Nama', 'Jabatan', ...BULAN_SHORT.map((b) => b.short), 'Total', 'Kurang'],
                rows: data.matrix.rows.map((r) => [
                  r.nama,
                  r.jabatan,
                  ...BULAN_SHORT.map((b) => (r.bulanLunas[b.full] ? '✓' : '-')),
                  rp(r.totalBayar),
                  rp(r.kurang),
                ]),
              });
            }}
          >
            🖨 PDF
          </button>
        </div>
      </div>

      {/* Tabel Checklist 12 Bulan */}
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
                {BULAN_SHORT.map((b) => (
                  <th key={b.full} style={{ textAlign: 'center', padding: '10px 4px', minWidth: 36 }}>
                    {b.short}
                  </th>
                ))}
                <th style={{ textAlign: 'right', whiteSpace: 'nowrap', minWidth: 96 }}>Kas Kurang</th>
                {!readOnly && <th style={{ textAlign: 'center', width: 56 }}>Aksi</th>}
              </tr>
            </thead>
            <tbody>
              {loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={15} style={{ textAlign: 'center', padding: 28, color: '#64748B' }}>
                    Memuat tabel kas anggota...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={15} style={{ textAlign: 'center', padding: 28, color: '#64748B' }}>
                    Belum ada anggota kas.
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => (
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
                      <div style={{ fontWeight: 700, fontSize: 13, lineHeight: 1.25 }}>{r.nama}</div>
                      <div style={{ fontSize: 11, color: '#64748B' }}>{r.jabatan}</div>
                    </td>
                    {BULAN_SHORT.map((b) => {
                      const paid = Boolean(r.bulanLunas[b.full]);
                      const isBusy = busyKey === `${r.nama}::${b.full}`;
                      return (
                        <td key={b.full} style={{ textAlign: 'center', padding: '6px 3px' }}>
                          {readOnly ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                width: 20,
                                height: 20,
                                borderRadius: 5,
                                fontSize: 12,
                                fontWeight: 800,
                                background: paid ? '#DCFCE7' : '#F1F5F9',
                                color: paid ? '#15803D' : '#CBD5E1',
                              }}
                              title={`${b.full}: ${paid ? 'Lunas' : 'Belum'}`}
                            >
                              {paid ? '✓' : '·'}
                            </span>
                          ) : (
                            <input
                              type="checkbox"
                              checked={paid}
                              disabled={isBusy || busyKey !== null}
                              onChange={() => toggleBulan(r.nama, b.full, paid)}
                              aria-label={`${r.nama} - ${b.full}`}
                              style={{
                                width: 17,
                                height: 17,
                                cursor: isBusy ? 'wait' : 'pointer',
                                accentColor: 'var(--accent)',
                              }}
                            />
                          )}
                        </td>
                      );
                    })}
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 700, padding: '8px 12px' }}>
                      {r.kurang === 0 ? (
                        <span className="p-badge" style={{ background: '#DCFCE7', color: '#166534' }}>
                          Lunas
                        </span>
                      ) : (
                        <span style={{ color: '#B91C1C' }}>
                          Rp{r.kurang.toLocaleString('id-ID')}
                        </span>
                      )}
                    </td>
                    {!readOnly && (
                      <td style={{ textAlign: 'center', padding: '6px 8px' }}>
                        <button
                          type="button"
                          onClick={() => nonaktifkanAnggota(r.nama)}
                          disabled={busyKey !== null}
                          title={`Nonaktifkan ${r.nama}`}
                          style={{
                            background: 'none',
                            border: '1px solid #FECACA',
                            color: '#B91C1C',
                            borderRadius: 6,
                            padding: '3px 7px',
                            fontSize: 11,
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                        >
                          Hapus
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tambah Anggota (Hanya Bendahara / Admin) */}
      {!readOnly && (
        <div className="p-card">
          <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>Tambah Anggota Kas Baru</h3>
          <form onSubmit={tambahAnggota} style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <input
              className="p-input"
              style={{ flex: '1 1 200px' }}
              placeholder="Nama anggota"
              value={newNama}
              onChange={(e) => setNewNama(e.target.value)}
              required
            />
            <input
              className="p-input"
              style={{ flex: '1 1 160px' }}
              placeholder="Jabatan (cth: Anggota)"
              value={newJabatan}
              onChange={(e) => setNewJabatan(e.target.value)}
            />
            <button type="submit" className="p-btn p-btn-primary" disabled={busyKey === '__add__'}>
              {busyKey === '__add__' ? 'Menambah...' : '+ Tambah Anggota'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
