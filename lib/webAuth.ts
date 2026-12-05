import { createHash, timingSafeEqual } from 'crypto';
export type WebRoleKey = 'semua' | 'bendahara' | 'dkc' | 'cyber' | 'paspanca' | 'ubaloka' | 'unpasa' | 'unprada';

export interface RoleTheme {
  id: string;
  primary: string;
  primaryDark: string;
  primarySoft: string;
  border: string;
  bgPage: string;
  textHeadline: string;
  badgeBg: string;
  badgeText: string;
}

export interface WebRolePermissions {
  finance: boolean;
  kas: boolean;
  kasEdit: boolean;
  inventaris: boolean;
  surat: boolean;
  piket: boolean;
  piketManage: boolean;
  unitOnly: 'CYJI' | 'Paspanca' | 'Ubaloka' | 'UNPASA' | 'UNPRADA' | null;
}

export interface WebRoleConfig {
  key: WebRoleKey;
  label: string;
  shortLabel: string;
  subtitle: string;
  theme: RoleTheme;
  permissions: WebRolePermissions;
}

export const WEB_ROLES: Record<WebRoleKey, WebRoleConfig> = {
  semua: {
    key: 'semua',
    label: 'Akses Semua (Admin)',
    shortLabel: 'Semua',
    subtitle: 'Akses penuh keuangan, kas, inventaris & persuratan',
    theme: {
      id: 'blue',
      primary: '#1D4ED8',
      primaryDark: '#1E40AF',
      primarySoft: '#EFF6FF',
      border: '#BFDBFE',
      bgPage: '#F8FAFC',
      textHeadline: '#0F172A',
      badgeBg: '#DBEAFE',
      badgeText: '#1E40AF',
    },
    permissions: {
      finance: true,
      kas: true,
      kasEdit: true,
      inventaris: true,
      surat: true,
      piket: true,
      piketManage: true,
      unitOnly: null,
    },
  },
  bendahara: {
    key: 'bendahara',
    label: 'Bendahara',
    shortLabel: 'Bendahara',
    subtitle: 'Semua fitur keuangan, kas anggota & rekap pos',
    theme: {
      id: 'blue',
      primary: '#1D4ED8',
      primaryDark: '#1E40AF',
      primarySoft: '#EFF6FF',
      border: '#BFDBFE',
      bgPage: '#F8FAFC',
      textHeadline: '#0F172A',
      badgeBg: '#DBEAFE',
      badgeText: '#1E40AF',
    },
    permissions: {
      finance: true,
      kas: true,
      kasEdit: true,
      inventaris: false,
      surat: false,
      piket: true,
      piketManage: false,
      unitOnly: null,
    },
  },
  dkc: {
    key: 'dkc',
    label: 'Sekretaris (DKC)',
    shortLabel: 'Sekretaris',
    subtitle: 'Inventaris semua unit & arsip persuratan',
    theme: {
      id: 'green',
      primary: '#15803D',
      primaryDark: '#166534',
      primarySoft: '#F0FDF4',
      border: '#BBF7D0',
      bgPage: '#F7FBF8',
      textHeadline: '#052E16',
      badgeBg: '#DCFCE7',
      badgeText: '#166534',
    },
    permissions: {
      finance: false,
      kas: true,
      kasEdit: false,
      inventaris: true,
      surat: true,
      piket: true,
      piketManage: true,
      unitOnly: null,
    },
  },
  cyber: {
    key: 'cyber',
    label: 'Unit Cyber (CYJI)',
    shortLabel: 'Cyber',
    subtitle: 'Inventaris & asisten khusus unit Cyber / CYJI',
    theme: {
      id: 'navy',
      primary: '#1E3A8A',
      primaryDark: '#172554',
      primarySoft: '#EFF6FF',
      border: '#93C5FD',
      bgPage: '#F1F5F9',
      textHeadline: '#0F172A',
      badgeBg: '#DBEAFE',
      badgeText: '#172554',
    },
    permissions: {
      finance: false,
      kas: false,
      kasEdit: false,
      inventaris: true,
      surat: false,
      piket: true,
      piketManage: false,
      unitOnly: 'CYJI',
    },
  },
  paspanca: {
    key: 'paspanca',
    label: 'Unit Paspanca',
    shortLabel: 'Paspanca',
    subtitle: 'Inventaris & asisten khusus unit Paspanca',
    theme: {
      id: 'red',
      primary: '#DC2626',
      primaryDark: '#B91C1C',
      primarySoft: '#FEF2F2',
      border: '#FECACA',
      bgPage: '#FFF9F9',
      textHeadline: '#450A0A',
      badgeBg: '#FEE2E2',
      badgeText: '#991B1B',
    },
    permissions: {
      finance: false,
      kas: false,
      kasEdit: false,
      inventaris: true,
      surat: false,
      piket: true,
      piketManage: false,
      unitOnly: 'Paspanca',
    },
  },
  ubaloka: {
    key: 'ubaloka',
    label: 'Unit Ubaloka',
    shortLabel: 'Ubaloka',
    subtitle: 'Inventaris & asisten khusus unit Ubaloka',
    theme: {
      id: 'orange',
      primary: '#EA580C',
      primaryDark: '#C2410C',
      primarySoft: '#FFF7ED',
      border: '#FED7AA',
      bgPage: '#FFFBF7',
      textHeadline: '#431407',
      badgeBg: '#FFEDD5',
      badgeText: '#9A3412',
    },
    permissions: {
      finance: false,
      kas: false,
      kasEdit: false,
      inventaris: true,
      surat: false,
      piket: true,
      piketManage: false,
      unitOnly: 'Ubaloka',
    },
  },
  unpasa: {
    key: 'unpasa',
    label: 'Unit UNPASA',
    shortLabel: 'UNPASA',
    subtitle: 'Inventaris & asisten khusus unit UNPASA',
    theme: {
      id: 'yellow',
      primary: '#CA8A04',
      primaryDark: '#A16207',
      primarySoft: '#FEFCE8',
      border: '#FDE047',
      bgPage: '#FEFDF5',
      textHeadline: '#422006',
      badgeBg: '#FEF08A',
      badgeText: '#854D0E',
    },
    permissions: {
      finance: false,
      kas: false,
      kasEdit: false,
      inventaris: true,
      surat: false,
      piket: true,
      piketManage: false,
      unitOnly: 'UNPASA',
    },
  },
  unprada: {
    key: 'unprada',
    label: 'Unit UNPRADA',
    shortLabel: 'UNPRADA',
    subtitle: 'Inventaris, piket & asisten khusus unit UNPRADA',
    theme: {
      id: 'pink',
      primary: '#BE185D',
      primaryDark: '#9D174D',
      primarySoft: '#FDF2F8',
      border: '#FBCFE8',
      bgPage: '#FFF9FC',
      textHeadline: '#500724',
      badgeBg: '#FCE7F3',
      badgeText: '#9D174D',
    },
    permissions: {
      finance: false,
      kas: false,
      kasEdit: false,
      inventaris: true,
      surat: false,
      piket: true,
      piketManage: false,
      unitOnly: 'UNPRADA',
    },
  },
};

const ENV_CODE_VAR: Record<WebRoleKey, string> = {
  semua: 'WEB_ACCESS_SEMUA',
  bendahara: 'WEB_ACCESS_BENDAHARA',
  dkc: 'WEB_ACCESS_DKC',
  cyber: 'WEB_ACCESS_CYBER',
  paspanca: 'WEB_ACCESS_PASPANCA',
  ubaloka: 'WEB_ACCESS_UBALOKA',
  unpasa: 'WEB_ACCESS_UNPASA',
  unprada: 'WEB_ACCESS_UNPRADA',
};

const DEFAULT_ACCESS_CODES: Record<WebRoleKey, string[]> = {
  semua: ['semua', 'admin'],
  bendahara: ['bendahara'],
  dkc: ['sekretaris', 'dkc'],
  cyber: ['cyber', 'cyji'],
  paspanca: ['paspanca'],
  ubaloka: ['ubaloka'],
  unpasa: ['unpasa'],
  unprada: ['unprada'],
};

export function mapTelegramRoleToWebRole(role: string | null | undefined): WebRoleKey {
  const r = String(role || '').trim().toLowerCase();
  if (r === 'admin' || r === 'semua') return 'semua';
  if (r === 'inventaris' || r === 'unit') return 'dkc';
  if (r === 'cyber' || r === 'cyji') return 'cyber';
  if (r === 'paspanca') return 'paspanca';
  if (r === 'ubaloka') return 'ubaloka';
  if (r === 'unpasa') return 'unpasa';
  if (r === 'unprada') return 'unprada';
  return 'bendahara';
}

/** Daftar kode akses sebuah role (dari env, atau nama default jika env kosong). */
export function getAccessCodes(key: WebRoleKey): string[] {
  const raw = String(process.env[ENV_CODE_VAR[key]] || '')
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
  return raw.length > 0 ? raw : DEFAULT_ACCESS_CODES[key];
}

function sha(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

export function resolveRoleByAccessCode(rawCode: string): WebRoleConfig | null {
  const code = String(rawCode || '').trim().toLowerCase();
  if (!code) return null;

  const given = sha(code);
  let found: WebRoleKey | null = null;

  // Periksa SEMUA kode (tanpa berhenti di yang cocok) dengan perbandingan konstan-waktu
  for (const key of Object.keys(ENV_CODE_VAR) as WebRoleKey[]) {
    for (const valid of getAccessCodes(key)) {
      if (timingSafeEqual(given, sha(valid.toLowerCase())) && !found) {
        found = key;
      }
    }
  }

  return found ? WEB_ROLES[found] : null;
}

export function getRoleConfig(roleKey: string | null | undefined): WebRoleConfig | null {
  if (!roleKey) return null;
  const k = roleKey.toLowerCase() as WebRoleKey;
  return WEB_ROLES[k] || null;
}
