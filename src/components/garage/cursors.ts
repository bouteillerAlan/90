import grabCursor from '../../assets/garage/cursors/grab.svg';
import openCursor from '../../assets/garage/cursors/open.svg';
import pointCursor from '../../assets/garage/cursors/point.svg';
import type { CursorKind } from './engine';

/** Pixel art hand cursors of the scene, with their hotspot and a native fallback */
export const CURSORS: Record<CursorKind, string> = {
  open: `url("${openCursor}") 12 12, grab`,
  grab: `url("${grabCursor}") 12 12, grabbing`,
  point: `url("${pointCursor}") 8 2, pointer`,
};
