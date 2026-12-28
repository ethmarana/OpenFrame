// The materials every place shares. Color comes from the geometry, so one brick
// texture serves every brick wall and a whole place needs only a few materials.
// `tile` is how many world units one texture covers. `grain` follows the longest
// side of a piece instead of standing upright.
export type Surface = {
  cut?: boolean; // the clear part of the picture is cut away
  shade?: false; // takes no shadows: foliage lets light through, and dapples on roofs read as holes
  both?: boolean; // seen from both sides, shaded the same
  texture?: string;
  tile?: number;
  grain?: boolean;
  bump?: number;
  rough: number;
  metal?: number;
  kind?: 'glass' | 'glow' | 'lit' | 'decal' | 'print' | 'screen';
  shadow?: false;
};
const surface = <T extends Record<string, Surface>>(all: T) => all as Record<keyof T, Surface>;
export const surfaces = surface({
  paint: { rough: 0.78 },
  satin: { rough: 0.42 },
  metal: { rough: 0.32, metal: 0.25 },
  plaster: { texture: 'plaster', tile: 4, rough: 0.95 },
  paper: { texture: 'paper', tile: 1.6, rough: 0.95 },
  brick: { texture: 'brick', tile: 2.4, bump: 1.6, rough: 0.92 },
  siding: { texture: 'siding', tile: 2.4, bump: 1.4, rough: 0.8 },
  stone: { texture: 'stone', tile: 3.2, bump: 1.6, rough: 0.92 },
  shingle: { texture: 'shingle', tile: 2.6, bump: 1.4, rough: 0.85, shade: false },
  boards: { texture: 'boards', tile: 4, bump: 0.5, rough: 0.5 },
  wood: { texture: 'wood', tile: 2.4, grain: true, bump: 0.3, rough: 0.6 },
  tile: { texture: 'tile', tile: 2.4, bump: 0.5, rough: 0.3 },
  terrazzo: { texture: 'terrazzo', tile: 4.5, rough: 0.3 },
  ceiling: { texture: 'ceiling', tile: 3.6, rough: 0.95 },
  carpet: { texture: 'carpet', tile: 1.6, bump: 1.2, rough: 1 },
  fabric: { texture: 'fabric', tile: 0.9, bump: 0.8, rough: 1 },
  asphalt: { texture: 'asphalt', tile: 5, bump: 0.8, rough: 0.9 },
  concrete: { texture: 'concrete', tile: 5, rough: 0.92 },
  paving: { texture: 'paving', tile: 4.8, bump: 1.2, rough: 0.88 },
  cobble: { texture: 'cobble', tile: 3, bump: 1.8, rough: 0.88 },
  grass: { texture: 'grass', tile: 6, bump: 1, rough: 1 },
  leaf: { texture: 'leaf', tile: 1.1, bump: 0.35, rough: 0.9 },
  petals: { texture: 'petals', rough: 0.9, both: true, cut: true, shade: false },
  foliage: { texture: 'foliage', rough: 0.85, both: true, cut: true, shade: false },
  blade: { rough: 0.85, both: true },
  bark: { texture: 'bark', tile: 1.6, bump: 2, rough: 1 },
  print: { kind: 'print', rough: 0.8, shadow: false },
  screen: { kind: 'screen', rough: 0.4, shadow: false },
  // `lit` is a window pane: its color is the light inside, which moods turn up
  // and down. `glaze` is a dark pane that never lights, `glass` is see-through.
  glass: { kind: 'glass', rough: 0.05, shadow: false },
  lit: { kind: 'lit', texture: 'pane', rough: 0.25 },
  glaze: { texture: 'pane', rough: 0.15 },
  glow: { kind: 'glow', rough: 1, shadow: false },
  // Soft darkening where things meet the floor and where walls meet.
  contact: { kind: 'decal', texture: 'contact', rough: 1, shadow: false },
  corner: { kind: 'decal', texture: 'corner', rough: 1, shadow: false },
});
export type SurfaceName = keyof typeof surfaces;
