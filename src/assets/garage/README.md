# Garage scene

Everything the `GarageScene` component draws comes from this folder.

- `models/*.vox`: one MagicaVoxel model per object (open them in MagicaVoxel or Goxel).
- `scene.json`: where each model goes, the lights, the halos and the interactions.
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

## R21 export parts

The per-part export (French names) maps to these models. Parts with an animation or an interaction are split.

| Export part               | Models                                                                                  |
| ------------------------- | --------------------------------------------------------------------------------------- |
| affiche                   | dakar-poster                                                                            |
| ampli                     | amplifier, amplifier-vu                                                                 |
| barre_halteres            | barbell                                                                                 |
| bibliotheque              | bookcases                                                                               |
| bureau                    | desk                                                                                    |
| cables                    | skirting-cable, light-switch                                                            |
| cadres_vinyles            | album-frames                                                                            |
| caisse_outils_et_bottes   | toolbox, boots                                                                          |
| caisse_vinyles            | vinyl-crate                                                                             |
| canape                    | couch                                                                                   |
| casque_etabli             | helmet                                                                                  |
| chaise_bureau             | office-chair, office-chair-seat                                                         |
| clavier_souris            | keyboard-mouse                                                                          |
| compresseur               | compressor                                                                              |
| ecrans                    | monitor-main, monitor-main-screen, monitor-vertical, monitor-vertical-screen            |
| enceintes                 | speakers                                                                                |
| etabli                    | workbench                                                                               |
| etageres_murales          | wall-shelves                                                                            |
| frigo                     | fridge, fridge-door                                                                     |
| fut_huile                 | oil-drum                                                                                |
| guirlande                 | fairy-lights, fairy-lights-fairy                                                        |
| guitare                   | guitar                                                                                  |
| horloge                   | wall-clock                                                                              |
| imprimante_3d             | printer                                                                                 |
| jerricans                 | jerrycan-red, jerrycan-green                                                            |
| lampadaire                | floor-lamp, floor-lamp-bulb                                                             |
| lampe_bureau              | desk-lamp, desk-lamp-bulb                                                               |
| meuble_platine            | vinyl-cabinet                                                                           |
| moto                      | motorcycle                                                                              |
| murs                      | walls, post-its, tool-wall                                                              |
| neon_a2n                  | neon-a2n-neon                                                                           |
| neon_atelier              | shop-light, shop-light-tube                                                             |
| objets_bureau             | mug, desk-plant, nas, nas-led, headphones                                               |
| panneau_outils            | tool-wall-frame, wall-tools                                                             |
| plante                    | big-plant                                                                               |
| platine                   | turntable, turntable-platter                                                            |
| pneus                     | tyres                                                                                   |
| porte_garage              | garage-door-frame, garage-door, garage-door-window                                      |
| portemanteau_veste        | coat-stand                                                                              |
| poubelle                  | trash-can, trash-can-lid                                                                |
| servante                  | tool-chest                                                                              |
| sol                       | floor                                                                                   |
| table_basse               | coffee-table                                                                            |
| tableau_liege             | cork-board                                                                              |
| tabouret                  | stool                                                                                   |
| tapis                     | rug                                                                                     |
| tapis_caoutchouc          | rubber-mat                                                                              |
| tour_pc                   | pc-tower, pc-tower-fan, pc-tower-led                                                    |
| touret                    | bench-grinder                                                                           |

Animated models (`effect` in `scene.json`) keep their source colors: the export only holds one frame of the animation.
