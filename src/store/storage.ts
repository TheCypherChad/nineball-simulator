import {
  DEFAULT_PLAYER_PROFILE,
  PlayerProfile,
  PocketDifficulty,
  TableSize,
} from '../physics/constants';
import { BallState } from '../physics/engine';
import { PocketId, TableGeometry } from '../physics/geometry';
import { DrillDefinition, NormalizedBallPlacement } from '../drills/drills';

const STORAGE_KEYS = {
  profile: 'nineball_sim_profile_v1',
  customDrills: 'nineball_sim_custom_drills_v1',
  stats: 'nineball_sim_stats_v1',
  tablePrefs: 'nineball_sim_table_v1',
} as const;

export interface AngleBucketStat {
  attempts: number;
  potted: number;
  totalErrorDeg: number;
}

export interface TrainingStats {
  totalShots: number;
  pottedShots: number;
  blindAttempts: number;
  blindPerfect: number;
  blindGood: number;
  totalBlindErrorDeg: number;
  currentStreak: number;
  bestStreak: number;
  byAngle: {
    straight: AngleBucketStat; // 0-15°
    medium: AngleBucketStat; // 15-35°
    cut: AngleBucketStat; // 35-55°
    thin: AngleBucketStat; // 55°+
  };
}

export const EMPTY_STATS: TrainingStats = {
  totalShots: 0,
  pottedShots: 0,
  blindAttempts: 0,
  blindPerfect: 0,
  blindGood: 0,
  totalBlindErrorDeg: 0,
  currentStreak: 0,
  bestStreak: 0,
  byAngle: {
    straight: { attempts: 0, potted: 0, totalErrorDeg: 0 },
    medium: { attempts: 0, potted: 0, totalErrorDeg: 0 },
    cut: { attempts: 0, potted: 0, totalErrorDeg: 0 },
    thin: { attempts: 0, potted: 0, totalErrorDeg: 0 },
  },
};

export interface TablePreferences {
  tableSize: TableSize;
  pocketDifficulty: PocketDifficulty;
}

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.profile);
    if (!raw) return { ...DEFAULT_PLAYER_PROFILE };
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const merged: PlayerProfile = { ...DEFAULT_PLAYER_PROFILE, ...parsed };
    // One-time migration for older saved profiles: hide green leave zone & post-shot traces by default
    if (parsed.showShotTraces === undefined) {
      merged.showPositionZone = false;
      merged.showShotTraces = false;
    }
    if (
      merged.aimingSystem !== 'svb' &&
      merged.aimingSystem !== 'ghost' &&
      merged.aimingSystem !== 'both'
    ) {
      merged.aimingSystem = 'svb';
    }
    return merged;
  } catch {
    return { ...DEFAULT_PLAYER_PROFILE };
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadTablePrefs(): TablePreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.tablePrefs);
    if (!raw) return { tableSize: '7ft', pocketDifficulty: 'brunswick' };
    const parsed = JSON.parse(raw);
    const pd: PocketDifficulty =
      parsed.pocketDifficulty === 'tight'
        ? 'tight'
        : parsed.pocketDifficulty === 'standard'
          ? 'standard'
          : 'brunswick';
    return {
      tableSize: parsed.tableSize === '9ft' ? '9ft' : '7ft',
      pocketDifficulty: pd,
    };
  } catch {
    return { tableSize: '7ft', pocketDifficulty: 'brunswick' };
  }
}

export function saveTablePrefs(prefs: TablePreferences): void {
  try {
    localStorage.setItem(STORAGE_KEYS.tablePrefs, JSON.stringify(prefs));
  } catch {
    // Ignore
  }
}

export function loadCustomDrills(): DrillDefinition[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.customDrills);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomDrills(drills: DrillDefinition[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.customDrills, JSON.stringify(drills));
  } catch {
    // Ignore
  }
}

export function loadStats(): TrainingStats {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.stats);
    if (!raw) return structuredClone(EMPTY_STATS);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(EMPTY_STATS),
      ...parsed,
      byAngle: {
        ...structuredClone(EMPTY_STATS.byAngle),
        ...(parsed.byAngle || {}),
      },
    };
  } catch {
    return structuredClone(EMPTY_STATS);
  }
}

export function saveStats(stats: TrainingStats): void {
  try {
    localStorage.setItem(STORAGE_KEYS.stats, JSON.stringify(stats));
  } catch {
    // Ignore
  }
}

export function getAngleBucket(cutAngleDeg: number): keyof TrainingStats['byAngle'] {
  if (cutAngleDeg < 15) return 'straight';
  if (cutAngleDeg < 35) return 'medium';
  if (cutAngleDeg < 55) return 'cut';
  return 'thin';
}

// --- Zero-cost Cross-Device Share Link (MacBook <-> Smartphone via URL hash) ---
export interface SharedShotPayload {
  t: TableSize;
  p: PocketDifficulty;
  k: PocketId;
  b: Array<[number, number, number]>; // [id, nx, nz] rounded to 4 decimals
}

export function encodeShotShareUrl(
  balls: BallState[],
  table: TableGeometry,
  targetPocketId: PocketId
): string {
  const maxX = table.halfL - 0.0414;
  const maxZ = table.halfW - 0.0414;
  const payload: SharedShotPayload = {
    t: table.size,
    p: table.difficulty,
    k: targetPocketId,
    b: balls
      .filter((ball) => !ball.pocketed)
      .map((ball) => [
        ball.id,
        Math.round((ball.x / maxX) * 10000) / 10000,
        Math.round((ball.z / maxZ) * 10000) / 10000,
      ]),
  };

  const encoded = btoa(JSON.stringify(payload))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  const url = new URL(window.location.href);
  url.hash = `shot=${encoded}`;
  return url.toString();
}

export function decodeShotFromHash(): {
  tableSize: TableSize;
  pocketDifficulty: PocketDifficulty;
  targetPocketId: PocketId;
  balls: NormalizedBallPlacement[];
} | null {
  try {
    const hash = window.location.hash;
    if (!hash.startsWith('#shot=')) return null;
    let b64 = hash.slice(6).replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const data = JSON.parse(atob(b64)) as SharedShotPayload;
    if (!Array.isArray(data.b) || data.b.length < 2) return null;
    const pd: PocketDifficulty =
      data.p === 'tight' ? 'tight' : data.p === 'standard' ? 'standard' : 'brunswick';
    return {
      tableSize: data.t === '9ft' ? '9ft' : '7ft',
      pocketDifficulty: pd,
      targetPocketId: data.k,
      balls: data.b.map(([id, nx, nz]) => ({ id, nx, nz })),
    };
  } catch {
    return null;
  }
}

export function exportFullBackupJson(): string {
  return JSON.stringify(
    {
      version: 1,
      profile: loadProfile(),
      tablePrefs: loadTablePrefs(),
      customDrills: loadCustomDrills(),
      stats: loadStats(),
    },
    null,
    2
  );
}

export function importFullBackupJson(raw: string): boolean {
  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return false;
    if (data.profile) saveProfile({ ...DEFAULT_PLAYER_PROFILE, ...data.profile });
    if (data.tablePrefs) saveTablePrefs(data.tablePrefs);
    if (Array.isArray(data.customDrills)) saveCustomDrills(data.customDrills);
    if (data.stats) saveStats(data.stats);
    return true;
  } catch {
    return false;
  }
}
