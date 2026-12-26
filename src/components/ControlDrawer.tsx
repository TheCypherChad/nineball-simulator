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
  POCKET_DISPLAY_LABELS,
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
  // PWA Install
  canInstallPwa?: boolean;
  onInstallPwa?: () => void;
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
  canInstallPwa,
  onInstallPwa,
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
      setBackupStatus('Backup copied to clipboard!');
    } catch {
      setBackupStatus('Backup shown below — please copy manually.');
    }
    setTimeout(() => setBackupStatus(null), 3000);
  };

  const handleImport = () => {
    if (!backupText.trim()) return;
    const ok = importFullBackupJson(backupText.trim());
    if (ok) {
      setBackupStatus('Profile, shots & stats imported successfully!');
      onBackupImported();
    } else {
      setBackupStatus('Invalid backup JSON.');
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
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-800">
          <div>
            <h2 className="text-base font-bold tracking-wide text-white">
              9-Ball Simulator · Menu
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {TABLE_SPECS[tableSize].shortLabel} · {profile.heightCm} cm ·{' '}
              {SHAFT_SPECS[profile.shaftType].shortLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800"
            aria-label="Close Menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Optional 1-Tap Android/Desktop PWA Install Banner */}
        {canInstallPwa && onInstallPwa && (
          <div className="px-4 py-2.5 bg-emerald-500/15 border-b border-emerald-500/35 flex items-center justify-between gap-2">
            <div className="leading-tight">
              <div className="text-sm font-bold text-emerald-200">
                Install as App
              </div>
              <div className="text-xs text-emerald-300/80">
                Fullscreen &amp; offline on your home screen
              </div>
            </div>
            <button
              type="button"
              onClick={onInstallPwa}
              className="shrink-0 h-9 px-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow transition"
            >
              <Download className="w-4 h-4" />
              <span>Install</span>
            </button>
          </div>
        )}

        {/* Tab Bar */}
        <div className="grid grid-cols-4 gap-1.5 p-2.5 border-b border-slate-800/80 bg-slate-900/50">
          {(
            [
              { id: 'drills', label: 'Drills', icon: Target },
              { id: 'table', label: 'Table', icon: Sliders },
              { id: 'profile', label: 'Profile', icon: User },
              { id: 'stats', label: 'Stats', icon: BarChart3 },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex flex-col items-center gap-1 py-2 rounded-xl text-xs font-semibold transition ${
                tab === id
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 pb-8 space-y-4 touch-pan-y">
          {/* TAB 1: DRILLS & RANDOM TRAINER */}
          {tab === 'drills' && (
            <>
              {/* 10-Shot Stage Focus Drill + Stage Quiz */}
              <div className="p-3.5 rounded-xl bg-gradient-to-br from-orange-500/15 to-pink-500/10 border border-orange-400/35 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font- text-white flex items-center gap-1.5">
                      <Target className="w-3.5 h-3.5 text-orange-400" />
                      10-Shot Focus Drill per Stage
                    </div>
                    <div className="text-xs text-slate-300">
                      10 varied layouts for one exact stage — built for muscle memory
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onStartQuiz();
                      onClose();
                    }}
                    className="shrink-0 px-2.5 py-2 rounded-lg bg-violet-500 hover:bg-violet-400 text-white text-xs font-bold shadow transition"
                  >
                    Stage Quiz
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
                      <div className="flex items-center justify-between text-xs font-bold">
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
                      <div className="text-xs font-semibold text-white mt-0.5">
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
                    <div className="text-sm font- text-white flex items-center gap-1.5">
                      <Shuffle className="w-3.5 h-3.5 text-emerald-400" />
                      Random Angle Trainer (Key N)
                    </div>
                    <div className="text-xs text-slate-300">
                      Fresh layouts + 9-ball leave zone every time
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1">
                  {(Object.keys(RANDOM_FILTER_LABELS) as RandomShotFilter[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => onChangeRandomFilter(f)}
                      className={`px-2 py-1 rounded-lg text-xs font-semibold border transition ${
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
                  className="w-full py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-sm font- flex items-center justify-center gap-1.5 shadow transition"
                >
                  <Shuffle className="w-3.5 h-3.5" /> Generate Random Shot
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
                  className="py-2 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 text-sm font- transition"
                >
                  Rack Full 9-Ball
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="py-2 px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-200 text-sm font- flex items-center justify-center gap-1.5 transition"
                >
                  {copiedLink ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" /> Copied!
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3.5 h-3.5" /> Share Shot Link
                    </>
                  )}
                </button>
              </div>

              {/* Save Current Shot */}
              <div className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2">
                <div className="text-sm font- text-slate-200">
                  Save current layout as custom drill
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newShotName}
                    onChange={(e) => setNewShotName(e.target.value)}
                    placeholder="e.g. Thin 9-ball in league..."
                    className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                  <button
                    type="button"
                    onClick={handleSaveShot}
                    disabled={!newShotName.trim()}
                    className="px-3 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 text-sm font- flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Save
                  </button>
                </div>
              </div>

              {/* Custom Drills */}
              {customDrills.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Your Saved Shots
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
                        <div className="text-sm font- text-white">{d.name}</div>
                        <div className="text-xs text-slate-400">
                          {d.balls.length} balls · {POCKET_DISPLAY_LABELS[d.targetPocketId]}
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
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  9-Ball Training Drills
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
                      <span className="text-sm font- text-white">{d.name}</span>
                      <span
                        className={`text-xs px-1.5 py-0.5 rounded-md font-medium ${
                          d.difficulty === 'Easy'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : d.difficulty === 'Medium'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {d.difficulty}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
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
                <label className="text-sm font- text-slate-300">Table Size</label>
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
                      <div className="text-sm font-">{TABLE_SPECS[s].shortLabel}</div>
                      <div className="text-xs opacity-80 mt-0.5">
                        {s === '7ft' ? '198 × 99 cm (Barbox)' : '254 × 127 cm (Tournament)'}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font- text-slate-300">
                  Pocket Cut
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
                      <div className="text-sm font-">
                        {p === 'standard'
                          ? '4.75″'
                          : p === 'brunswick'
                            ? '4.5″'
                            : '4.25″'}
                      </div>
                      <div className="text-xs opacity-80 mt-0.5 leading-tight">
                        {p === 'standard'
                          ? 'League'
                          : p === 'brunswick'
                            ? 'Brunswick'
                            : 'Pro-Cut'}
                      </div>
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-400">
                  {POCKET_SPECS[pocketDifficulty].label} · Ball Ø 57.15 mm
                </p>
              </div>

              {/* Ball Placement Editor */}
              <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font- text-white">
                      Free Ball Placement
                    </div>
                    <div className="text-xs text-slate-400">
                      Enables drag-and-drop for all balls in Top-Down / 3D view.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onToggleEditMode();
                      onClose();
                    }}
                    className={`px-3 py-2 rounded-lg text-sm font- ${
                      editMode
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-sky-500 text-slate-950'
                    }`}
                  >
                    {editMode ? 'Done' : 'Edit'}
                  </button>
                </div>

                <div>
                  <div className="text-xs text-slate-400 mb-2">
                    Object balls on table (toggle 1–9):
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
                          className={`py-2 rounded-lg border text-sm font- flex items-center justify-center gap-1 transition ${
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
                  <div className="text-sm font- text-white">
                    Aiming System (Default Overlay)
                  </div>
                  <div className="text-xs text-slate-300 mt-0.5">
                    Cyan dot = Contact Point · Orange = Ferrule Edge · Pink (&gt;39°) = Cue Ball Edge.
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'svb', label: 'Shaft Aiming', sub: '6 stages · 0°–52°' },
                      { id: 'ghost', label: 'Ghost Ball', sub: 'Classic' },
                      { id: 'both', label: 'Both', sub: 'Compare' },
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
                      <div className="text-xs font-bold">{opt.label}</div>
                      <div className="text-xs opacity-80">{opt.sub}</div>
                    </button>
                  ))}
                </div>

                {/* Calibrated 6-Stage Gapless SVB Cheat-Sheet for active shaft */}
                <div className="rounded-lg bg-slate-950/80 border border-slate-800 p-2.5 space-y-1 text-xs">
                  <div className="font-semibold text-orange-300">
                    Your 6 Gapless Stages ({SHAFT_SPECS[profile.shaftType].shortLabel} ·{' '}
                    {(SHAFT_SPECS[profile.shaftType].tipDiameter * 1000).toFixed(0)} mm):
                  </div>
                  <div className="grid grid-cols-[54px_1fr] gap-y-0.5 text-slate-300">
                    <span className="font-mono text-cyan-300">1 · 0–4°</span>
                    <span>Center → Contact Point</span>
                    <span className="font-mono text-cyan-200">2 · 4–15°</span>
                    <span>Inside Edge → Contact Point</span>
                    <span className="font-mono text-orange-200">3 · 15–23°</span>
                    <span>Outside Edge → Outer Edge</span>
                    <span className="font-mono text-orange-300">4 · 23–31°</span>
                    <span>Center → Outer Edge</span>
                    <span className="font-mono text-orange-200">5 · 31–39°</span>
                    <span>Inside Edge → Outer Edge</span>
                    <span className="font-mono text-pink-300">6 · &gt;39°</span>
                    <span>Cue Ball Edge (Overlap %)</span>
                  </div>
                </div>
              </div>

              {/* Body Height */}
              <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
                <div className="flex justify-between items-baseline">
                  <span className="text-sm font- text-white">Player Height</span>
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
                <div className="text-xs text-slate-400 flex justify-between">
                  <span>Standing eye height: ~{standingEyeFromFloorCm} cm</span>
                  <span>Above cloth: +{standingEyeFromSlateCm} cm</span>
                </div>
              </div>

              {/* Stance Height Presets & Sliders */}
              <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
                <div className="text-sm font- text-white">
                  Shooting Stance (Cue View)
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
                      className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition ${
                        profile.stancePreset === preset
                          ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      {preset === 'low' ? 'Low' : preset === 'medium' ? 'Medium' : 'Upright'}
                    </button>
                  ))}
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs text-slate-300">
                    <span>Eye height above cue</span>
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
                  <div className="flex justify-between text-xs text-slate-300">
                    <span>Head distance behind cue ball</span>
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
                  <div className="flex justify-between text-xs text-slate-300">
                    <span>Field of View (FOV)</span>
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
                  <div className="flex justify-between text-xs text-slate-300">
                    <span>Lateral eye offset (Parallax test)</span>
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
                <label className="text-sm font- text-slate-300">
                  Cue Shaft (Deflection / Squirt)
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
                      <div className="text-sm font-">{SHAFT_SPECS[st].shortLabel}</div>
                      <div className="text-xs opacity-80 mt-0.5">
                        {st === 'wood'
                          ? '13 mm Maple · Pro Taper'
                          : '12 mm Carbon · Low Deflection'}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Realism & Training Toggles */}
              <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
                <div className="text-sm font- text-white">
                  Physics, Visuals &amp; Audio
                </div>
                {(
                  [
                    {
                      key: 'enableThrow',
                      label: 'Realistic Throw (CIT & SIT)',
                      sub: 'Ball-to-ball friction shifts cut angles by up to ~4°',
                    },
                    {
                      key: 'enableSquirt',
                      label: 'Cue Deflection (Squirt)',
                      sub: 'Side english deflects the cue ball based on shaft type',
                    },
                    {
                      key: 'showShaftGuides',
                      label: '13 mm Shaft-Edge Guides (Orange)',
                      sub: 'Shows shaft edge rails vs. Ghost Ball in Cue View',
                    },
                    {
                      key: 'showCuePathPreview',
                      label: 'Cue-Ball Path Preview (9-Ball Shape)',
                      sub: 'Previews curve from follow, draw & side spin before shooting',
                    },
                    {
                      key: 'showPositionZone',
                      label: 'Green 9-Ball Leave Zone',
                      sub: 'Trains target cue-ball position after pocketing',
                    },
                    {
                      key: 'showShotTraces',
                      label: 'Post-Shot Trace Lines',
                      sub: 'Draws cue & object ball paths on the cloth after each shot',
                    },
                    {
                      key: 'showMeaslesDots',
                      label: 'Red Spin Dots (Aramith Pro-Cup)',
                      sub: 'Makes topspin, backspin & english clearly visible',
                    },
                    {
                      key: 'soundEnabled',
                      label: 'Realistic Billiard Audio',
                      sub: 'Ball clicks, cushion thuds & pocket drops',
                    },
                  ] as const
                ).map(({ key, label, sub }) => (
                  <label
                    key={key}
                    className="flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div>
                      <div className="text-xs text-slate-200">{label}</div>
                      <div className="text-xs text-slate-400">{sub}</div>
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
                  <div className="text-xs text-slate-400">
                    Potted ({stats.pottedShots}/{stats.totalShots})
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-center">
                  <div className="text-lg font-bold text-sky-300">{avgBlindError}°</div>
                  <div className="text-xs text-slate-400">
                    Avg Blind Error ({stats.blindAttempts})
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-center">
                  <div className="text-lg font-bold text-amber-300">{stats.bestStreak}</div>
                  <div className="text-xs text-slate-400">Best Streak</div>
                </div>
              </div>

              {/* Breakdown by cut angle */}
              <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
                <div className="text-sm font- text-white">
                  Pot Rate by Cut Angle
                </div>
                {(
                  [
                    ['straight', 'Straight (0–15°)'],
                    ['medium', 'Medium (15–35°)'],
                    ['cut', 'Cut (35–55°)'],
                    ['thin', 'Thin (55°+)'],
                  ] as const
                ).map(([bucket, label]) => {
                  const s = stats.byAngle[bucket];
                  const pct = s.attempts > 0 ? Math.round((s.potted / s.attempts) * 100) : 0;
                  return (
                    <div key={bucket} className="space-y-1">
                      <div className="flex justify-between text-xs text-slate-300">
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
                  className="mt-2 text-xs text-rose-400 hover:text-rose-300"
                >
                  Reset Stats
                </button>
              </div>

              {/* Free MacBook <-> Smartphone Sync via Backup JSON */}
              <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
                <div>
                  <div className="text-sm font- text-white">
                    MacBook ↔ Smartphone Sync (100% Free)
                  </div>
                  <div className="text-xs text-slate-400">
                    Transfer your profile, saved shots &amp; stats via clipboard between devices.
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleExportCopy}
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium flex items-center justify-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy Export
                  </button>
                  <button
                    type="button"
                    onClick={handleImport}
                    disabled={!backupText.trim()}
                    className="flex-1 py-1.5 px-2.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-40 border border-sky-400/40 text-sky-200 text-xs font-medium flex items-center justify-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" /> Import
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={backupText}
                  onChange={(e) => setBackupText(e.target.value)}
                  placeholder="Paste exported sync JSON here..."
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 p-2 text-xs font-mono text-slate-300 focus:outline-none focus:border-sky-400"
                />
                {backupStatus && (
                  <div className="text-xs text-emerald-300 flex items-center gap-1">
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
