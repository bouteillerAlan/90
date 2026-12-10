import type { Rgb, Vec3 } from './types';

/** Voxels of a MagicaVoxel model, in model coordinates */
export interface VoxModel {
  size: Vec3;
  voxels: { x: number; y: number; z: number; color: Rgb }[];
}

/**
 * Read the first model of a MagicaVoxel (.vox) file
 * @param buffer Raw file content
 * @returns The model size and its voxels with their RGB color
 */
export function parseVox(buffer: ArrayBuffer): VoxModel {
  const view = new DataView(buffer);
  const tag = (offset: number) => String.fromCharCode(...new Uint8Array(buffer, offset, 4));
  if (tag(0) !== 'VOX ') throw new Error('Not a .vox file');

  let size: Vec3 = [0, 0, 0];
  let raw: Uint8Array | null = null;
  let palette: Rgb[] | null = null;

  // chunks follow the 8-byte header, MAIN only wraps the others so its children are read in place
  let offset = 8;
  while (offset + 12 <= buffer.byteLength) {
    const id = tag(offset);
    const contentSize = view.getInt32(offset + 4, true);
    const content = offset + 12;
    if (id === 'MAIN') {
      offset = content;
      continue;
    }
    if (id === 'SIZE' && !raw) {
      size = [view.getInt32(content, true), view.getInt32(content + 4, true), view.getInt32(content + 8, true)];
    }
    else if (id === 'XYZI' && !raw) raw = new Uint8Array(buffer, content + 4, view.getInt32(content, true) * 4);
    else if (id === 'RGBA') {
      // palette entry i describes color index i + 1
      palette = [];
      for (let i = 0; i < 255; i++) {
        const o = content + i * 4;
        palette.push([view.getUint8(o), view.getUint8(o + 1), view.getUint8(o + 2)]);
      }
    }
    offset = content + contentSize + view.getInt32(offset + 8, true);
  }
  if (!raw) throw new Error('The .vox file has no voxels');

  const voxels: VoxModel['voxels'] = [];
  for (let i = 0; i < raw.length; i += 4) {
    const index = raw[i + 3];
    // without an RGBA chunk MagicaVoxel uses its default palette, which this scene never relies on
    const color: Rgb = palette ? palette[index - 1] : [index, index, index];
    voxels.push({ x: raw[i], y: raw[i + 1], z: raw[i + 2], color });
  }
  return { size, voxels };
}
