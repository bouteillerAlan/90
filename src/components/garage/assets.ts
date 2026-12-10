import sceneFile from '../../assets/garage/scene.json';
import { parseVox } from './vox';
import type { PlacedModel, SceneFile } from './types';

// every .vox of the garage, served by Vite as a URL
const MODEL_URLS = import.meta.glob('../../assets/garage/models/*.vox', {
  query: '?url',
  import: 'default',
  eager: true,
}) as Record<string, string>;

/** The scene description with its models and props loaded */
export interface LoadedScene {
  scene: SceneFile;
  models: PlacedModel[];
  props: Map<string, PlacedModel>;
}

/**
 * Find the URL Vite gives to a model file named in scene.json
 * @param file Path relative to src/assets/garage, for example "models/desk.vox"
 * @returns The URL to fetch
 */
function modelUrl(file: string): string {
  const url = MODEL_URLS[`../../assets/garage/${file}`];
  if (!url) throw new Error(`Unknown garage model: ${file}`);
  return url;
}

/**
 * Download a .vox file and move its voxels to their place in the scene
 * @param entry Name, file, position and stage of the model
 * @param signal Aborts the download when the scene unmounts
 * @returns The model in world coordinates
 */
async function loadModel(
  entry: { name: string; file: string; position: PlacedModel['position']; stage: number },
  signal: AbortSignal,
): Promise<PlacedModel> {
  const response = await fetch(modelUrl(entry.file), { signal });
  if (!response.ok) throw new Error(`Cannot load ${entry.file}: ${response.status}`);
  const vox = parseVox(await response.arrayBuffer());
  const [px, py, pz] = entry.position;
  return {
    name: entry.name,
    stage: entry.stage,
    size: vox.size,
    position: entry.position,
    voxels: vox.voxels.map((v) => ({ x: v.x + px, y: v.y + py, z: v.z + pz, color: v.color })),
  };
}

/**
 * Load every model and prop listed in scene.json
 * @param onProgress Called with the share of files loaded, from 0 to 1
 * @param signal Aborts the downloads when the scene unmounts
 * @returns The scene with its voxels
 */
export async function loadScene(onProgress: (share: number) => void, signal: AbortSignal): Promise<LoadedScene> {
  // JSON arrays are typed as number[], the file follows the tuple types of SceneFile
  const scene = sceneFile as unknown as SceneFile;
  const entries = [...scene.models, ...scene.props];
  let done = 0;
  const loaded = await Promise.all(entries.map(async (entry) => {
    const model = await loadModel(entry, signal);
    onProgress(++done / entries.length);
    return model;
  }));
  return {
    scene,
    models: loaded.slice(0, scene.models.length),
    props: new Map(loaded.slice(scene.models.length).map((m) => [m.name, m])),
  };
}
