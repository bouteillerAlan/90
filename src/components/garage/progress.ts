export const EASTER_EGGS = {
  fridge: 'Indiana',
  printer: 'Boat',
  trashCan: 'Monster',
  officeChair: 'Spin',
  motorcycle: 'R100GS',
  garageDoor: 'Street',
  lightSwitch: 'G\'night',
} as const;

export type EasterEgg = keyof typeof EASTER_EGGS;
export type GarageProgress = {
  shortcutsDismissed: boolean;
  discoveriesOpen: boolean;
  found: Record<EasterEgg, boolean>;
};

const STORAGE_KEY = 'garage-progress';

/**
 * Create initial panel states and an empty discovery checklist
 * @returns Fresh garage progress
 */
export function createProgress(): GarageProgress {
  return {
    shortcutsDismissed: false,
    discoveriesOpen: true,
    found: {
      fridge: false, printer: false, trashCan: false, officeChair: false,
      motorcycle: false, garageDoor: false, lightSwitch: false,
    },
  };
}

/**
 * Read saved progress, ignoring invalid values or unavailable storage
 * @returns Valid progress with defaults for missing entries
 */
export function readProgress(): GarageProgress {
  const progress = createProgress();
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (!saved || typeof saved !== 'object') return progress;
    progress.shortcutsDismissed = saved.shortcutsDismissed === true;
    progress.discoveriesOpen = saved.discoveriesOpen !== false;
    for (const key of Object.keys(EASTER_EGGS) as EasterEgg[]) {
      const count = saved.counts?.[key];
      // Preserve discoveries saved by the previous counter format
      progress.found[key] = saved.found?.[key] === true || (Number.isSafeInteger(count) && count > 0);
    }
  } catch {
    // The scene remains usable when storage is blocked or corrupted
  }
  return progress;
}

/**
 * Persist panel states and discovered Easter eggs
 * @param progress Current garage progress
 * @returns Nothing
 */
export function saveProgress(progress: GarageProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Storage may be blocked or full
  }
}
