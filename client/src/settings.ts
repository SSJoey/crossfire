import { TUNING } from '@crossfire/shared/tuning';
import { isNumberSize, type NumberSize } from './hud/numbers';
import { isCameraMode, type CameraMode } from './render/camera';
import { DEFAULT_TIER, resolveTier, saveTier, type Store, type Tier } from './render/tiers';

/**
 * The player's settings (stage 1f.2), saved in the browser. The tier keeps its own key from
 * stage 1a (`crossfire.gfx`), so a tier saved before 1f.2 still applies.
 */
export interface Settings {
  tier: Tier;
  /** Aim assist; the server needs it too (`MSG.settings`). */
  assist: boolean;
  /** The basic attack repeats while standing (the trackpad workaround, 1a). */
  autoFire: boolean;
  /** Camera shake on a combo fuse and the boss slam. */
  shake: boolean;
  /** Sound volume 0–1, and mute (stage 1g.2; M toggles it in game). */
  volume: number;
  muted: boolean;
  /** Stage 2a.2: the controls list in the corner is open (the "? Controls" tab when not). */
  helpOpen: boolean;
  /** Stage 2h.2: floating damage numbers; hides them on this client only (the server still sends). */
  damageNumbers: boolean;
  /** Stage 3f: Close (today's camera) or Overview (the whole ring); V switches it in game. */
  camera: CameraMode;
  /** Stage 3l: the minimap in the bottom right (on by default). */
  minimap: boolean;
  /** Stage P1a: a switch per floating panel (the minimap, damage numbers and controls list have theirs above). */
  hudKit: boolean;
  hudXp: boolean;
  hudTeam: boolean;
  hudCitadel: boolean;
  hudCombo: boolean;
  /** Stage P1a: the damage numbers' size. */
  numberSize: NumberSize;
}

export const SETTINGS_KEY = 'crossfire.settings';

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  tier: DEFAULT_TIER,
  assist: true,
  autoFire: false,
  shake: true,
  volume: TUNING.client.sound.defaultVolume,
  muted: false,
  helpOpen: true,
  damageNumbers: true,
  camera: 'close',
  minimap: true,
  hudKit: true,
  hudXp: true,
  hudTeam: true,
  hudCitadel: true,
  hudCombo: true,
  numberSize: 'medium',
});

function flag(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

export function loadSettings(search: string, store: Store | undefined): Settings {
  const s: Settings = { ...DEFAULT_SETTINGS, tier: resolveTier(search, store) };
  try {
    const raw = store?.getItem(SETTINGS_KEY);
    const v: unknown = raw ? JSON.parse(raw) : null;
    if (typeof v === 'object' && v !== null) {
      const o = v as Record<string, unknown>;
      s.assist = flag(o.assist, s.assist);
      s.autoFire = flag(o.autoFire, s.autoFire);
      s.shake = flag(o.shake, s.shake);
      s.muted = flag(o.muted, s.muted);
      s.helpOpen = flag(o.helpOpen, s.helpOpen);
      s.damageNumbers = flag(o.damageNumbers, s.damageNumbers);
      s.minimap = flag(o.minimap, s.minimap);
      s.hudKit = flag(o.hudKit, s.hudKit);
      s.hudXp = flag(o.hudXp, s.hudXp);
      s.hudTeam = flag(o.hudTeam, s.hudTeam);
      s.hudCitadel = flag(o.hudCitadel, s.hudCitadel);
      s.hudCombo = flag(o.hudCombo, s.hudCombo);
      if (isNumberSize(o.numberSize)) s.numberSize = o.numberSize;
      if (isCameraMode(o.camera)) s.camera = o.camera;
      if (typeof o.volume === 'number' && Number.isFinite(o.volume))
        s.volume = Math.max(0, Math.min(1, o.volume));
    }
  } catch {
    // Corrupt or blocked: the defaults apply.
  }
  return s;
}

export function saveSettings(store: Store | undefined, s: Settings): void {
  saveTier(store, s.tier);
  try {
    store?.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        assist: s.assist,
        autoFire: s.autoFire,
        shake: s.shake,
        volume: s.volume,
        muted: s.muted,
        helpOpen: s.helpOpen,
        damageNumbers: s.damageNumbers,
        camera: s.camera,
        minimap: s.minimap,
        hudKit: s.hudKit,
        hudXp: s.hudXp,
        hudTeam: s.hudTeam,
        hudCitadel: s.hudCitadel,
        hudCombo: s.hudCombo,
        numberSize: s.numberSize,
      }),
    );
  } catch {
    // Not saved; the defaults apply next time.
  }
}
