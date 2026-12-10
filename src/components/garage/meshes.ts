import * as THREE from 'three';
import { lightAtVoxel, shade } from './lighting';
import type { LightSet, Rgb, Vec3 } from './types';
import type { FaceBuffer } from './world';

/** Uniforms shared by every mesh of the scene */
export interface SharedUniforms {
  /** Current loading stage */
  uS: { value: number };
  /** 0 = lights on, 1 = lights off */
  uNight: { value: number };
  /** Size of the drawing buffer in pixels */
  uRes: { value: THREE.Vector2 };
}

/** Uniforms of a mesh made from baked faces */
export interface BakedUniforms extends SharedUniforms {
  /** Fragments above this height are cut (the garage door slides into the ceiling) */
  uClipZ: { value: number };
  /** Extra transform applied on screen, in pixels (the motorcycle leans and shakes) */
  uScreen: { value: THREE.Matrix3 };
}

/** Uniforms of a free voxel mesh */
export interface VoxelMeshUniforms extends SharedUniforms {
  /** Number of voxels shown, in their order (the 3D print grows one voxel at a time) */
  uCount: { value: number };
  /** Stage the mesh appears at */
  uSt: { value: number };
  /** Color multiplier */
  uTint: { value: THREE.Vector3 };
  /** Fragments below this height are cut (the creature hides in the trash can) */
  uClipBelowZ: { value: number };
}

export type BakedMesh = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> & { uniforms: BakedUniforms };
export type VoxelMesh = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> & { uniforms: VoxelMeshUniforms };
export type GlowMesh = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> & {
  uniforms: { uS: { value: number }; uA: { value: number }; uC: { value: THREE.Vector3 }; uSt: { value: number } };
};

const BAKED_VERTEX = /* glsl */ `
attribute vec3 c1;
attribute vec3 c0;
attribute vec3 sa;
attribute vec3 nr;
uniform float uNight;
uniform mat3 uScreen;
uniform vec2 uRes;
varying vec3 vC1;
varying vec3 vC0;
varying vec3 vS;
varying float vZ;
void main() {
  vec3 k = mix(vec3(1.0), nr, uNight);
  vC1 = c1 * k;
  vC0 = c0 * k;
  vS = sa;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vZ = world.z;
  vec4 clip = projectionMatrix * viewMatrix * world;
  // the camera is orthographic (w = 1): go to pixels, apply the screen transform, come back
  vec2 px = vec2((clip.x + 1.0) * 0.5 * uRes.x, (1.0 - clip.y) * 0.5 * uRes.y);
  px = (uScreen * vec3(px, 1.0)).xy;
  clip.xy = vec2(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0);
  gl_Position = clip;
}`;

const BAKED_FRAGMENT = /* glsl */ `
uniform float uS;
uniform float uClipZ;
varying vec3 vC1;
varying vec3 vC0;
varying vec3 vS;
varying float vZ;
void main() {
  // vS: stage the face appears at, stage it gets covered at, stage its corners get their final shading at
  if (uS < vS.x - 0.5 || uS > vS.y - 0.5 || vZ > uClipZ + 0.001) discard;
  gl_FragColor = vec4(uS < vS.z - 0.5 ? vC0 : vC1, 1.0);
}`;

/**
 * Build a mesh from baked faces
 * @param faces Faces and their colors
 * @param shared Uniforms shared by the whole scene
 * @param dynamicColors Set when the colors change every frame
 * @returns The mesh, its uniforms are on mesh.uniforms
 */
export function createBakedMesh(faces: FaceBuffer, shared: SharedUniforms, dynamicColors = false): BakedMesh {
  const n = faces.count;
  const geometry = new THREE.BufferGeometry();
  const attr = (array: Float32Array | Uint8Array, normalized: boolean) => {
    const a = new THREE.BufferAttribute(array.subarray(0, n * 12), 3, normalized);
    if (dynamicColors) a.setUsage(THREE.DynamicDrawUsage);
    return a;
  };
  geometry.setAttribute('position', attr(faces.positions, false));
  geometry.setAttribute('c1', attr(faces.colors, true));
  geometry.setAttribute('c0', attr(faces.earlyColors, true));
  geometry.setAttribute('sa', attr(faces.stages, false));
  geometry.setAttribute('nr', attr(faces.night, true));
  const index = new Uint32Array(n * 6);
  for (let f = 0; f < n; f++) index.set([f * 4, f * 4 + 1, f * 4 + 2, f * 4, f * 4 + 2, f * 4 + 3], f * 6);
  geometry.setIndex(new THREE.BufferAttribute(index, 1));

  const uniforms: BakedUniforms = {
    ...shared,
    uClipZ: { value: 1e9 },
    uScreen: { value: new THREE.Matrix3() },
  };
  const material = new THREE.ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, THREE.IUniform>,
    side: THREE.DoubleSide,
    vertexShader: BAKED_VERTEX,
    fragmentShader: BAKED_FRAGMENT,
  });
  const mesh = new THREE.Mesh(geometry, material) as unknown as BakedMesh;
  mesh.uniforms = uniforms;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  return mesh;
}

/**
 * Tell the GPU that the colors of a baked mesh changed (its attributes share memory with the face buffer)
 * @param mesh Mesh created with dynamicColors
 * @returns Nothing
 */
export function refreshColors(mesh: BakedMesh): void {
  (mesh.geometry.getAttribute('c1') as THREE.BufferAttribute).needsUpdate = true;
  (mesh.geometry.getAttribute('c0') as THREE.BufferAttribute).needsUpdate = true;
}

/** A voxel of a free mesh: position, color and optional order of appearance */
export type FreeVoxel = [number, number, number, Rgb, number?];

/** How a free voxel mesh is lit */
export interface VoxelMeshOptions {
  stage: number;
  day: LightSet;
  night: LightSet;
  /** Light every voxel as if it stood here (small props would look patchy otherwise) */
  lightAt?: Vec3;
  /** Use the colors as they are */
  emissive?: boolean;
}

// the six faces of a cube: normal and corners
const CUBE_FACES: [number, number, number, number[][]][] = [
  [0, 0, 1, [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]],
  [0, 0, -1, [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]],
  [0, 1, 0, [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]],
  [0, -1, 0, [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]]],
  [1, 0, 0, [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]]],
  [-1, 0, 0, [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]]],
];

const VOXEL_VERTEX = /* glsl */ `
attribute vec3 nrm;
attribute vec3 cd;
attribute vec3 cn;
attribute float ord;
uniform float uNight;
uniform vec3 uTint;
varying vec3 vC;
varying float vO;
varying float vZ;
void main() {
  // the faces are shaded by where they point once the mesh has moved, like the room: top, then +x, then +y
  vec3 n = normalize(mat3(modelMatrix) * nrm);
  float f = max(n.z, 0.0) + max(n.y, 0.0) * 0.62 + max(n.x, 0.0) * 0.8
    + max(-n.x, 0.0) * 0.5 + max(-n.y, 0.0) * 0.5 + max(-n.z, 0.0) * 0.35;
  vC = mix(cd, cn, uNight) * f * uTint;
  vO = ord;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vZ = world.z;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const VOXEL_FRAGMENT = /* glsl */ `
uniform float uS;
uniform float uSt;
uniform float uCount;
uniform float uClipBelowZ;
varying vec3 vC;
varying float vO;
varying float vZ;
void main() {
  if (uS < uSt - 0.5 || vO > uCount - 0.5 || vZ < uClipBelowZ - 0.001) discard;
  gl_FragColor = vec4(vC, 1.0);
}`;

/**
 * Build a mesh that can move and rotate: every face of every voxel, lit for the day and for the night
 * @param voxels Voxels in world coordinates
 * @param options Stage and lighting
 * @param shared Uniforms shared by the whole scene
 * @returns The mesh, its uniforms are on mesh.uniforms
 */
export function createVoxelMesh(voxels: FreeVoxel[], options: VoxelMeshOptions, shared: SharedUniforms): VoxelMesh {
  const filled = new Set(voxels.map((v) => `${v[0]},${v[1]},${v[2]}`));
  const P: number[] = [], N: number[] = [], CD: number[] = [], CN: number[] = [], OR: number[] = [], I: number[] = [];
  const lit = (color: Rgb, light: Rgb) => shade(color, light).map((q) => Math.max(0, Math.min(255, Math.round(q))));
  let n = 0;
  voxels.forEach(([x, y, z, color, order], index) => {
    const at = options.lightAt ?? [x, y, z];
    const day = options.emissive ? color : lit(color, lightAtVoxel(options.day, at[0], at[1], at[2]));
    const night = options.emissive ? color : lit(color, lightAtVoxel(options.night, at[0], at[1], at[2]));
    for (const [nx, ny, nz, corners] of CUBE_FACES) {
      if (filled.has(`${x + nx},${y + ny},${z + nz}`)) continue;
      for (const c of corners) {
        P.push(x + c[0], y + c[1], z + c[2]);
        N.push(nx, ny, nz);
        CD.push(...day);
        CN.push(...night);
        OR.push(order ?? index);
      }
      I.push(n, n + 1, n + 2, n, n + 2, n + 3);
      n += 4;
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
  geometry.setAttribute('nrm', new THREE.BufferAttribute(new Float32Array(N), 3));
  geometry.setAttribute('cd', new THREE.BufferAttribute(new Uint8Array(CD), 3, true));
  geometry.setAttribute('cn', new THREE.BufferAttribute(new Uint8Array(CN), 3, true));
  geometry.setAttribute('ord', new THREE.BufferAttribute(new Float32Array(OR), 1));
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(I), 1));

  const uniforms: VoxelMeshUniforms = {
    ...shared,
    uCount: { value: 1e9 },
    uSt: { value: options.stage },
    uTint: { value: new THREE.Vector3(1, 1, 1) },
    uClipBelowZ: { value: -1e9 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, THREE.IUniform>,
    side: THREE.DoubleSide,
    vertexShader: VOXEL_VERTEX,
    fragmentShader: VOXEL_FRAGMENT,
  });
  const mesh = new THREE.Mesh(geometry, material) as unknown as VoxelMesh;
  mesh.uniforms = uniforms;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  return mesh;
}

/** Vertex shader of a flat quad that passes its texture coordinates on */
const UV_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/**
 * Build a soft round glow that always faces the camera, hidden by what stands in front of it
 * @param radius Half width in voxels
 * @param color Color, 0 to 1 per channel
 * @param stage Stage it appears at
 * @param shared Uniforms shared by the whole scene
 * @returns The glow mesh, its opacity is uniforms.uA
 */
export function createGlowQuad(radius: number, color: Rgb, stage: number, shared: SharedUniforms): GlowMesh {
  // u goes right and v goes up on screen for the isometric camera
  const u = [1, -1, 0], v = [-1, -1, 2], a = radius, b = (radius * 2) / 3;
  const corner = (su: number, sv: number) => [0, 1, 2].map((i) => su * a * u[i] + sv * b * v[i]);
  const positions = new Float32Array([...corner(-1, -1), ...corner(1, -1), ...corner(1, 1), ...corner(-1, 1)]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const uniforms = {
    uS: shared.uS, uA: { value: 0 }, uC: { value: new THREE.Vector3(...color) }, uSt: { value: stage },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: UV_VERTEX,
    fragmentShader: `uniform float uA; uniform float uS; uniform float uSt; uniform vec3 uC; varying vec2 vUv;
      void main() { if (uS < uSt) discard; float d = length(vUv - 0.5) * 2.0;
      float k = max(0.0, 1.0 - d); k = k * k * uA; gl_FragColor = vec4(uC * k, 1.0); }`,
  });
  const mesh = new THREE.Mesh(geometry, material) as unknown as GlowMesh;
  mesh.uniforms = uniforms;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = 10;
  return mesh;
}

/**
 * Build the lit back wall of the fridge, seen when its door opens
 * @param center Center of the panel in world coordinates
 * @param size Width along x and height along z
 * @param shared Uniforms shared by the whole scene
 * @returns The panel, hidden until the door opens
 */
export function createFridgeInside(center: Vec3, size: [number, number], shared: SharedUniforms): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    uniforms: { uS: shared.uS, uH: { value: size[1] } },
    side: THREE.DoubleSide,
    vertexShader: UV_VERTEX,
    // cold white light, two shelves and darker side edges
    fragmentShader: `uniform float uH; varying vec2 vUv; void main() { float z = vUv.y * uH;
      vec3 c = mix(vec3(0.62, 0.7, 0.78), vec3(0.93, 0.97, 1.0), vUv.y);
      if (abs(z - uH / 3.0) < 0.6 || abs(z - uH * 2.0 / 3.0) < 0.6) c = vec3(0.55, 0.6, 0.66);
      if (vUv.x < 0.04 || vUv.x > 0.96) c *= 0.7; gl_FragColor = vec4(c, 1.0); }`,
  });
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), material);
  panel.rotation.x = Math.PI / 2;
  panel.position.set(...center);
  panel.updateMatrix();
  panel.matrixAutoUpdate = false;
  panel.frustumCulled = false;
  panel.visible = false;
  return panel;
}
