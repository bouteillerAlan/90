# Garage scene

Everything the `GarageScene` component draws comes from this folder.

- `models/*.vox`: one MagicaVoxel model per object (open them in MagicaVoxel or Goxel).
- `scene.json`: models, lights, halos and the interactions.
- `cursors/*.svg`: hand cursors of the scene.

Units are voxels (about 3.5 cm): x and y on the floor, z up.

## Common edits

- Move an object: change its `position` (world position of the model's voxel 0, 0, 0).
- Change an object: edit its `.vox` file, keep the file name. Keep its corner in place or update `position`.
- Add an object: drop a `.vox` in `models/` and add an entry to `models` with `name`, `file`, `position` and
  `stage`.
- Remove an object: delete its entry (and the file).

## Model entries

| Key       | Meaning                                                                                       |
| --------- | --------------------------------------------------------------------------------------------- |
| `stage`   | Loading step at which it appears, 0 (floor) to 6 (last details)                                |
| `dynamic` | Moved by an interaction, kept out of the static room                                           |
| `effect`  | Animated material: `code` (screen), `neon`, `fairy`, `fan`, `led`, `vu`, `tube`, `window`, `bulb`, `platter` |

`code` screens read `seed` (which fake code is shown) and `columns` (`x` or `-y`, the direction text runs on screen).
`platter` reads `center`, the spindle position inside the model.

## Other sections

- `props`: models only used by animations (fedora, 3D print, print head, trash creature, street).
- `lighting`: `day`, `night` (lights off) and `street` light sets. A light adds
  `intensity / (1 + falloff * distance²)`.
- `glows`: additive halos over the scene. `flicker` is `steady`, `flame`, `neon` or `tube`; `switchable` ones go off
  with the light switch.
- `ambience`: mug steam and dust.
- `interactions`: hit boxes `[x0, x1, y0, y1, z0, z1]`, pivots and model names used by each interaction.

