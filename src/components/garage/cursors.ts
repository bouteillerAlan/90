import type { CursorKind } from './engine';

/** Pixel art hand cursors of the scene, with their hotspot and a native fallback */
export const CURSORS: Record<CursorKind, string> = {
  open: 'var(--cursor-open)',
  grab: 'var(--cursor-grab)',
  point: 'var(--cursor-point)',
};
