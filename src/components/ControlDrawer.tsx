import React, { useState } from 'react';
import {
  BarChart3,
  Check,
  Copy,
  Download,
  Plus,
  Share2,
  Shuffle,
  Sliders,
  Target,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import {
  AimingSystem,
  BALL_COLORS,
  PlayerProfile,
  POCKET_SPECS,
  PocketDifficulty,
  SHAFT_SPECS,
  ShaftType,
  STANCE_PRESETS,
  standingEyeHeightAboveSlate,
  TABLE_SPECS,
  TableSize,
} from '../physics/constants';
import {
  DrillDefinition,
  RANDOM_FILTER_LABELS,
  RandomShotFilter,
} from '../drills/drills';
import { SVB_STAGE_META, SvbStageNumber } from '../aiming/aiming';
import {
  exportFullBackupJson,
  importFullBackupJson,
  TrainingStats,
} from '../store/storage';

type DrawerTab = 'drills' | 'table' | 'profile' | 'stats';

interface ControlDrawerProps {
  open: boolean;
  initialTab?: DrawerTab;
  onClose: () => void;
  // Drills & Random Trainer
  builtinDrills: DrillDefinition[];
  customDrills: DrillDefinition[];
  activeDrillId: string | null;
  randomFilter: RandomShotFilter;
  onChangeRandomFilter: (f: RandomShotFilter) => void;
  onGenerateRandomShot: (f?: RandomShotFilter) => void;
  onStartStageFocus: (stage: SvbStageNumber) => void;
  onStartQuiz: () => void;
  onSelectDrill: (drill: DrillDefinition) => void;
  onLoadFullRack: () => void;
  onSaveCustomDrill: (name: string) => void;
  onDeleteCustomDrill: (id: string) => void;
  onCopyShareLink: () => void;
  // Table & Ball Editor
  tableSize: TableSize;
  pocketDifficulty: PocketDifficulty;
  onChangeTableSize: (s: TableSize) => void;
  onChangePocketDifficulty: (p: PocketDifficulty) => void;
  editMode: boolean;
  onToggleEditMode: () => void;
  activeBallIds: number[];
  onToggleBallOnTable: (id: number) => void;
  // Profile
  profile: PlayerProfile;
  onUpdateProfile: (patch: Partial<PlayerProfile>) => void;
  // Stats & Sync
  stats: TrainingStats;
  onResetStats: () => void;
  onBackupImported: () => void;
}

export const ControlDrawer: React.FC<ControlDrawerProps> = ({
  open,
  initialTab = 'drills',
  onClose,
  builtinDrills,
  customDrills,
  activeDrillId,
  randomFilter,
  onChangeRandomFilter,
  onGenerateRandomShot,
  onStartStageFocus,
  onStartQuiz,
  onSelectDrill,
  onLoadFullRack,
  onSaveCustomDrill,
  onDeleteCustomDrill,
  onCopyShareLink,
  tableSize,
  pocketDifficulty,
  onChangeTableSize,
  onChangePocketDifficulty,
  editMode,
  onToggleEditMode,
  activeBallIds,
  onToggleBallOnTable,
  profile,
  onUpdateProfile,
  stats,
  onResetStats,
  onBackupImported,
}) => {
  const [tab, setTab] = useState<DrawerTab>(initialTab);
  const [newShotName, setNewShotName] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [backupText, setBackupText] = useState('');
  const [backupStatus, setBackupStatus] = useState<string | null>(null);

  if (!open) return null;

  const standingEyeFromSlateCm = Math.round(
    standingEyeHeightAboveSlate(profile.heightCm) * 100
  );
  const standingEyeFromFloorCm = Math.max(130, profile.heightCm - 11);

  const avgBlindError =
    stats.blindAttempts > 0
      ? (stats.totalBlindErrorDeg / stats.blindAttempts).toFixed(2)
      : '–';
  const potRate =
    stats.totalShots > 0
      ? Math.round((stats.pottedShots / stats.totalShots) * 100)
      : 0;

  const handleSaveShot = () => {
    const trimmed = newShotName.trim();
    if (!trimmed) return;
    onSaveCustomDrill(trimmed);
    setNewShotName('');
  };

  const handleShare = () => {
    onCopyShareLink();
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleExportCopy = async () => {
    const json = exportFullBackupJson();
    setBackupText(json);
    try {
      await navigator.clipboard.writeText(json);
      setBackupStatus('Backup in Zwischenablage kopiert!');
    } catch {
      setBackupStatus('Backup unten angezeigt – bitte manuell kopieren.');
    }
    setTimeout(() => setBackupStatus(null), 3000);
  };

  const handleImport = () => {
    if (!backupText.trim()) return;
    const ok = importFullBackupJson(backupText.trim());
    if (ok) {
      setBackupStatus('Profil, Stöße & Statistik erfolgreich importiert!');
      onBackupImported();
    } else {
      setBackupStatus('Ungültiges Backup-JSON.');
    }
    setTimeout(() => setBackupStatus(null), 3500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-md h-full bg-slate-950/95 border-l border-slate-800 flex flex-col shadow-2xl text-slate-100"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800">
          <div>
            <h2 className="text-sm font-bold tracking-wide text-white">
              9-Ball Simulator · Menü
            </h2>
            <p className="text-[11px] text-slate-400">
              {TABLE_SPECS[tableSize].shortLabel} · {profile.heightCm} cm ·{' '}
              {SHAFT_SPECS[profile.shaftType].shortLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="grid grid-cols-4 gap-1 p-2 border-b border-slate-800/80 bg-slate-900/50">
          {(
            [
              { id: 'drills', label: 'Drills', icon: Target },
              { id: 'table', label: 'Tisch', icon: Sliders },
              { id: 'profile', label: 'Profil', icon: User },
              { id: 'stats', label: 'Statistik', icon: BarChart3 },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex flex-col items-center gap-0.5 py-1.5 rounded-xl text-[11px] font-medium transition ${
                tab === id
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 touch-pan-y">
          {/* TAB 1: DRILLS & RANDOM TRAINER */}
          {tab === 'drills' && (
            <>
              {/* 10er-Fokus-Drill pro Stufe + Stufen-Quiz */}
              <div className="p-3.5 rounded-xl bg-gradient-to-br from-orange-500/15 to-pink-500/10 border border-orange-400/35 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Target className="w-3.5 h-3.5 text-orange-400" />
                      10er-Fokus-Drill pro Stufe
                    </div>
                    <div className="text-[11px] text-slate-300">
                      10 variierte Lagen genau für eine Stufe – perfekt zum Einschleifen
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onStartQuiz();
                      onClose();
                    }}
                    className="shrink-0 px-2.5 py-1.5 rounded-lg bg-violet-500 hover:bg-violet-400 text-white text-[11px] font-bold shadow transition"
                  >
                    Stufen-Quiz
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {SVB_STAGE_META.map((m) => (
                    <button
                      key={m.stage}
                      type="button"
                      onClick={() => {
                        onStartStageFocus(m.stage);
                        onClose();
                      }}
                      className={`p-2 rounded-xl border text-left transition ${
                        activeDrillId === `focus-stage-${m.stage}`
                          ? 'bg-orange-400/25 border-orange-300 text-white'
                          : m.targetZone === 'contact'
                            ? 'bg-slate-950/75 border-cyan-500/30 hover:border-cyan-400/70 text-slate-200'
                            : m.targetZone === 'cueball'
                              ? 'bg-slate-950/75 border-pink-500/30 hover:border-pink-400/70 text-slate-200'
                              : 'bg-slate-950/75 border-orange-500/30 hover:border-orange-400/70 text-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-bold">
                        <span
                          className={
                            m.targetZone === 'contact'
                              ? 'text-cyan-300'
                              : m.targetZone === 'cueball'
                                ? 'text-pink-300'
                                : 'text-orange-300'
                          }
                        >
                          {m.targetLabel}
                        </span>
                        <span className="text-slate-400 font-mono">
                          {m.angleRangeLabel}
                        </span>
                      </div>
                      <div className="text-[11px] font-semibold text-white mt-0.5">
                        {m.cuePositionLabel} · 10× Drill
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Endless Random Shot Trainer */}
              <div className="p-3.5 rounded-xl bg-gradient-to-br from-emerald-500/15 to-sky-500/10 border border-emerald-400/35 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Shuffle className="w-3.5 h-3.5 text-emerald-400" />
                      Zufalls-Winkel-Trainer (Taste N)
                    </div>
                    <div className="text-[11px] text-slate-300">
                      Immer neue Stöße + 9-Ball Ablage-Zone gegen Gewöhnungseffekt
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {(Object.keys(RANDOM_FILTER_LABELS) as RandomShotFilter[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => onChangeRandomFilter(f)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition ${
                        randomFilter === f
                          ? 'bg-emerald-400 text-slate-950 border-emerald-300'
                          : 'bg-slate-950/70 text-slate-300 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      {RANDOM_FILTER_LABELS[f]}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onGenerateRandomShot(randomFilter);
                    onClose();
                  }}
                  className="w-full py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 shadow transition"
                >
                  <Shuffle className="w-3.5 h-3.5" /> Neuen Zufallsstoß generieren
                </button>
              </div>

              {/* Quick Actions: Full 9-Ball Rack & Share Link */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onLoadFullRack();
                    onClose();
                  }}
                  className="py-2 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 text-xs font-semibold transition"
                >
                  9-Ball Rack aufbauen
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="py-2 px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" /> Kopiert!
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5" /> Stoß-Link teilen
                    </>
                  )}
                </button>
              </div>

              {/* Save Current Shot */}
              <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2">
                <div className="text-xs font-semibold text-slate-200">
                  Aktuelle Tischlage als Problemstoß speichern
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newShotName}
                    onChange={(e) => setNewShotName(e.target.value)}
                    placeholder="z. B. Dünner 9er im Verein..."
                    className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                  <button
                    type="button"
                    onClick={handleSaveShot}
                    disabled={!newShotName.trim()}
                    className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 text-xs font-bold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Speichern
                  </button>
                </div>
              </div>

              {/* Custom Drills */}
              {customDrills.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Deine gespeicherten Problemstöße
                  </h3>
                  {customDrills.map((d) => (
                    <div
                      key={d.id}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-2 transition cursor-pointer ${
                        activeDrillId === d.id
                          ? 'bg-sky-500/15 border-sky-400/50'
                          : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                      }`}
                      onClick={() => {
                        onSelectDrill(d);
                        onClose();
                      }}
                    >
                      <div>
                        <div className="text-xs font-semibold text-white">{d.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {d.balls.length} Kugeln · Zieltasche {d.targetPocketId}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteCustomDrill(d.id);
                        }}
                        className="p-1.5 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Built-in 9-Ball Drills */}
              <div className="space-y-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  9-Ball Trainings-Drills
                </h3>
                {builtinDrills.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      onSelectDrill(d);
                      onClose();
                    }}
                    className={`w-full text-left p-3 rounded-xl border transition ${
                      activeDrillId === d.id
                        ? 'bg-sky-500/15 border-sky-400/50'
                        : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-semibold text-white">{d.name}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-md font-medium ${
                          d.difficulty === 'Leicht'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : d.difficulty === 'Mittel'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {d.difficulty}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      {d.description}
                    </p>
                  </button>
                ))}
              </div>
            </>
          )}

          {/* TAB 2: TABLE & BALL EDITOR */}
          {tab === 'table' && (
            <>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-300">Tischgröße</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['7ft', '9ft'] as TableSize[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => onChangeTableSize(s)}
                      className={`p-3 rounded-xl border text-left transition ${
                        tableSize === s
                          ? 'bg-sky-500/20 border-sky-400 text-white'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <div className="text-xs font-bold">{TABLE_SPECS[s].shortLabel}</div>
                      <div className="text-[10px] opacity-80 mt-0.5">
                        {s === '7ft' ? '198 × 99 cm (Barbox)' : '254 × 127 cm (Turnier)'}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-300">
                  Taschen-Enge (Pocket Cut)
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['standard', 'brunswick', 'tight'] as PocketDifficulty[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => onChangePocketDifficulty(p)}
                      className={`p-2.5 rounded-xl border text-left transition ${
                        pocketDifficulty === p
                          ? 'bg-sky-500/20 border-sky-400 text-white'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <div className="text-xs font-bold">
                        {p === 'standard'
                          ? '4,75″'
                          : p === 'brunswick'
                            ? '4,5″'
                            : '4,25″'}
                      </div>
                      <div className="text-[10px] opacity-80 mt-0.5 leading-tight">
                        {p === 'standard'
                          ? 'Lokal'
                          : p === 'brunswick'
                            ? 'Brunswick'
                            : 'Pro-Cut'}
                      </div>
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-slate-400">
                  {POCKET_SPECS[pocketDifficulty].label} · Kugel-Ø 57,15 mm
                </p>
              </div>

              {/* Ball Placement Editor */}
              <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-white">
                      Kugeln frei positionieren
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Aktiviert Drag-and-Drop aller Kugeln in Top-Down/3D.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onToggleEditMode();
                      onClose();
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      editMode
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-sky-500 text-slate-950'
                    }`}
                  >
                    {editMode ? 'Beenden' : 'Starten'}
                  </button>
                </div>

                <div>
                  <div className="text-[11px] text-slate-400 mb-2">
                    Objektbälle auf dem Tisch (1–9 ein-/ausblenden):
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((id) => {
                      const active = activeBallIds.includes(id);
                      const info = BALL_COLORS[id];
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onToggleBallOnTable(id)}
                          className={`py-1.5 rounded-lg border text-xs font-bold flex items-center justify-center gap-1 transition ${
                            active
                              ? 'bg-slate-800 border-sky-400/70 text-white'
                              : 'bg-slate-950 border-slate-800 text-slate-500 opacity-60'
                          }`}
                        >
                          <span
                            className="w-3 h-3 rounded-full border border-white/30"
                            style={{ backgroundColor: info.color }}
                          />
                          {id}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* TAB 3: PROFILE (AIMING SYSTEM, BODY HEIGHT, STANCE, SHAFT, PHYSICS) */}
          {tab === 'profile' && (
            <>
              {/* Aiming System (SVB / Edge of Shaft vs. Ghost Ball) */}
              <div className="p-3.5 rounded-xl bg-gradient-to-br from-orange-500/15 via-slate-900 to-pink-500/10 border border-orange-400/35 space-y-2.5">
                <div>
                  <div className="text-xs font-bold text-white">
                    Zielsystem (Standard-Ansicht)
                  </div>
                  <div className="text-[10px] text-slate-300 mt-0.5">
                    Blauer Punkt = Kontaktpunkt · Orange = Ferrule-Kante · Pink (&gt;38°) = Weißen-Kante.
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'svb', label: 'SVB (6 Stufen)', sub: '0°–52° lückenlos' },
                      { id: 'ghost', label: 'Ghost Ball', sub: 'Klassisch' },
                      { id: 'both', label: 'Beide', sub: 'Vergleich' },
                    ] as { id: AimingSystem; label: string; sub: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateProfile({ aimingSystem: opt.id })}
                      className={`p-2 rounded-lg border text-left transition ${
                        (profile.aimingSystem ?? 'svb') === opt.id
                          ? 'bg-orange-500/25 border-orange-400 text-white'
                          : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <div className="text-[11px] font-bold">{opt.label}</div>
                      <div className="text-[9px] opacity-80">{opt.sub}</div>
                    </button>
                  ))}
                </div>

                {/* Calibrated 6-Stage Gapless SVB Cheat-Sheet for active shaft */}
                <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-2.5 space-y-1 text-[10px]">
                  <div className="font-semibold text-orange-300">
                    Deine 6 lückenlosen Stufen ({SHAFT_SPECS[profile.shaftType].shortLabel} ·{' '}
                    {(SHAFT_SPECS[profile.shaftType].tipDiameter * 1000).toFixed(0)} mm):
                  </div>
                  <div className="grid grid-cols-[54px_1fr] gap-y-0.5 text-slate-300">
                    <span className="font-mono text-sky-300">1 · 0–6°</span>
                    <span>Center → Contact Point</span>
                    <span className="font-mono text-orange-200">2 · 2–14°</span>
                    <span>Innenkante → Contact Point</span>
                    <span className="font-mono text-orange-200">3 · 16–22°</span>
                    <span>Außenkante → Außenkante</span>
                    <span className="font-mono text-sky-300">4 · 22–30°</span>
                    <span>Center → Außenkante</span>
                    <span className="font-mono text-orange-200">5 · 30–38°</span>
                    <span>Innenkante → Außenkante</span>
                    <span className="font-mono text-pink-300">6 · &gt;38°</span>
                    <span>Weißen-Kante (Überlappung)</span>
                  </div>
                </div>
              </div>

              {/* Body Height */}
              <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
                <div className="flex justify-between items-baseline">
                  <span className="text-xs font-semibold text-white">Körpergröße</span>
                  <span className="text-sm font-mono font-bold text-sky-300">
                    {profile.heightCm} cm
                  </span>
                </div>
                <input
                  type="range"
                  min={150}
                  max={210}
                  step={1}
                  value={profile.heightCm}
                  onChange={(e) => onUpdateProfile({ heightCm: Number(e.target.value) })}
                  className="w-full"
                />
                <div className="text-[11px] text-slate-400 flex justify-between">
                  <span>Steh-Augenhöhe: ~{standingEyeFromFloorCm} cm</span>
                  <span>Über Tuch: +{standingEyeFromSlateCm} cm</span>
                </div>
              </div>

              {/* Stance Height Presets & Sliders */}
              <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
                <div className="text-xs font-semibold text-white">
                  Stoß-Haltung (Queue-View)
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['low', 'medium', 'upright'] as const).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() =>
                        onUpdateProfile({
                          stancePreset: preset,
                          eyeHeightAboveCueCm: STANCE_PRESETS[preset].eyeHeightCm,
                          eyeDistanceBehindCueBallCm: STANCE_PRESETS[preset].eyeDistCm,
                        })
                      }
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border transition ${
                        profile.stancePreset === preset
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      {preset === 'low' ? 'Tief' : preset === 'medium' ? 'Mittel' : 'Aufrecht'}
                    </button>
                  ))}
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>Augenhöhe über Queue</span>
                    <span className="font-mono text-sky-300">
                      {profile.eyeHeightAboveCueCm} cm
                    </span>
                  </div>
                  <input
                    type="range"
                    min={7}
                    max={35}
                    step={1}
                    value={profile.eyeHeightAboveCueCm}
                    onChange={(e) =>
                      onUpdateProfile({
                        stancePreset: 'custom',
                        eyeHeightAboveCueCm: Number(e.target.value),
                      })
                    }
                    className="w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>Kopf-Abstand hinter Weißer</span>
                    <span className="font-mono text-sky-300">
                      {profile.eyeDistanceBehindCueBallCm} cm
                    </span>
                  </div>
                  <input
                    type="range"
                    min={45}
                    max={85}
                    step={1}
                    value={profile.eyeDistanceBehindCueBallCm}
                    onChange={(e) =>
                      onUpdateProfile({
                        stancePreset: 'custom',
                        eyeDistanceBehindCueBallCm: Number(e.target.value),
                      })
                    }
                    className="w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>Sichtfeld / Brennweite (FOV)</span>
                    <span className="font-mono text-sky-300">{profile.fovDeg}°</span>
                  </div>
                  <input
                    type="range"
                    min={30}
                    max={54}
                    step={1}
                    value={profile.fovDeg}
                    onChange={(e) => onUpdateProfile({ fovDeg: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>Seitlicher Augen-Versatz (Parallaxe-Test)</span>
                    <span className="font-mono text-amber-300">
                      {profile.eyeLateralOffsetMm > 0 ? '+' : ''}
                      {profile.eyeLateralOffsetMm} mm
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-20}
                    max={20}
                    step={1}
                    value={profile.eyeLateralOffsetMm}
                    onChange={(e) =>
                      onUpdateProfile({ eyeLateralOffsetMm: Number(e.target.value) })
                    }
                    className="w-full"
                  />
                </div>
              </div>

              {/* Shaft Type */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-300">
                  Queue-Oberteil (Deflection / Squirt)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['wood', 'low-deflection'] as ShaftType[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => onUpdateProfile({ shaftType: st })}
                      className={`p-2.5 rounded-xl border text-left transition ${
                        profile.shaftType === st
                          ? 'bg-sky-500/20 border-sky-400 text-white'
                          : 'bg-slate-900 border-slate-800 text-slate-400'
                      }`}
                    >
                      <div className="text-xs font-bold">{SHAFT_SPECS[st].shortLabel}</div>
                      <div className="text-[10px] opacity-80 mt-0.5">
                        {st === 'wood'
                          ? '13 mm Maple · Pro Taper'
                          : '12 mm Carbon · wenig Versatz'}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Realism & Training Toggles */}
              <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
                <div className="text-xs font-semibold text-white">
                  Physik, Hilfen &amp; Sound
                </div>
                {(
                  [
                    {
                      key: 'enableThrow',
                      label: 'Realer Throw (CIT & SIT)',
                      sub: 'Kugel-Reibung verschiebt Schnitte um bis zu ~4°',
                    },
                    {
                      key: 'enableSquirt',
                      label: 'Queue-Versatz (Squirt)',
                      sub: 'Seiteneffet lenkt die Weiße je nach Oberteil ab',
                    },
                    {
                      key: 'showShaftGuides',
                      label: '13 mm Shaft-Kanten-Vergleich (Orange)',
                      sub: 'Zeigt Oberteil-Kanten vs. Ghost Ball in der Queue-View',
                    },
                    {
                      key: 'showCuePathPreview',
                      label: 'Laufweg-Vorschau (9-Ball Ablage)',
                      sub: 'Zeigt Kurve durch Nachlauf, Rücklauf & Effet vorab',
                    },
                    {
                      key: 'showPositionZone',
                      label: 'Grüne 9-Ball Ablage-Zone',
                      sub: 'Trainiert gezielte Stellung der Weißen nach dem Treffer',
                    },
                    {
                      key: 'showMeaslesDots',
                      label: 'Rote Spin-Punkte (Aramith Pro-Cup)',
                      sub: 'Macht Nachlauf, Rücklauf & Effet direkt sichtbar',
                    },
                    {
                      key: 'soundEnabled',
                      label: 'Realistischer Billard-Sound',
                      sub: 'Kugel-Klack, Banden-Ton & Taschen-Fallen',
                    },
                  ] as const
                ).map(({ key, label, sub }) => (
                  <label
                    key={key}
                    className="flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div>
                      <div className="text-xs text-slate-200">{label}</div>
                      <div className="text-[10px] text-slate-400">{sub}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={profile[key]}
                      onChange={(e) => onUpdateProfile({ [key]: e.target.checked })}
                      className="w-4 h-4 accent-sky-400"
                    />
                  </label>
                ))}
              </div>
            </>
          )}

          {/* TAB 4: STATS & FREE CROSS-DEVICE BACKUP */}
          {tab === 'stats' && (
            <>
              <div className="grid grid-cols-3 gap-2">
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-center">
                  <div className="text-lg font-bold text-emerald-400">{potRate}%</div>
                  <div className="text-[10px] text-slate-400">
                    Versenkt ({stats.pottedShots}/{stats.totalShots})
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-center">
                  <div className="text-lg font-bold text-sky-300">{avgBlindError}°</div>
                  <div className="text-[10px] text-slate-400">
                    Ø Blind-Fehler ({stats.blindAttempts})
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-center">
                  <div className="text-lg font-bold text-amber-300">{stats.bestStreak}</div>
                  <div className="text-[10px] text-slate-400">Beste Serie</div>
                </div>
              </div>

              {/* Breakdown by cut angle */}
              <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
                <div className="text-xs font-semibold text-white">
                  Trefferquote nach Schnittwinkel
                </div>
                {(
                  [
                    ['straight', 'Gerade (0–15°)'],
                    ['medium', 'Mittel (15–35°)'],
                    ['cut', 'Schnitt (35–55°)'],
                    ['thin', 'Dünn (55°+)'],
                  ] as const
                ).map(([bucket, label]) => {
                  const s = stats.byAngle[bucket];
                  const pct = s.attempts > 0 ? Math.round((s.potted / s.attempts) * 100) : 0;
                  return (
                    <div key={bucket} className="space-y-1">
                      <div className="flex justify-between text-[11px] text-slate-300">
                        <span>{label}</span>
                        <span className="font-mono text-slate-400">
                          {s.potted}/{s.attempts} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-sky-400 rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={onResetStats}
                  className="mt-2 text-[11px] text-rose-400 hover:text-rose-300"
                >
                  Statistik zurücksetzen
                </button>
              </div>

              {/* Free MacBook <-> Smartphone Sync via Backup JSON */}
              <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
                <div>
                  <div className="text-xs font-semibold text-white">
                    MacBook ↔ Smartphone Sync (100 % kostenlos)
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Übertrage Profil, gespeicherte Problemstöße &amp; Statistik per
                    Zwischenablage zwischen deinen Geräten.
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleExportCopy}
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium flex items-center justify-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" /> Export kopieren
                  </button>
                  <button
                    type="button"
                    onClick={handleImport}
                    disabled={!backupText.trim()}
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-40 border border-sky-400/40 text-sky-200 text-xs font-medium flex items-center justify-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" /> Importieren
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={backupText}
                  onChange={(e) => setBackupText(e.target.value)}
                  placeholder="Exportierten Sync-Code hier einfügen..."
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 p-2 text-[10px] font-mono text-slate-300 focus:outline-none focus:border-sky-400"
                />
                {backupStatus && (
                  <div className="text-[11px] text-emerald-300 flex items-center gap-1">
                    <Download className="w-3 h-3" /> {backupStatus}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
