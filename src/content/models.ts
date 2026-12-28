/**
 * Every model the experience loads, in one place. Rooms reference these keys,
 * and the loader resolves each URL through the active tier, so an asset can
 * never be preloaded under one URL and requested under another.
 */
export const MODELS = {
  frame: "/models/frame.glb",
  floor: "/models/floor.glb",
  rug: "/models/rug.glb",
  ceilingTiles: "/models/ceiling-tiles.glb",
  bookcase: "/models/bookcase.glb",
  classicTable: "/models/classic-table.glb",
  chair: "/models/chair.glb",
  books: "/models/books.glb",
  roundTable: "/models/cake-table.glb",
  victorianTable: "/models/victorian-table.glb",
  player: "/models/player.glb",
  cat: "/models/cat.glb",
  catBox: "/models/cat-box.glb",
  limcaCat: "/models/limca-cat.glb",
} as const;

export type ModelKey = keyof typeof MODELS;

/**
 * World scenery files, all included in the intro preload for the active road
 * scene so scenery does not appear in pieces after the visitor starts moving.
 */
export const CITY_MODELS = {
  trees: "/models/tree_low_poly_lowpoly.glb",
  building: "/models/low_poly_building.glb",
  skyline: "/models/new_york_buildings.glb",
  oldTree: "/models/low_poly_big_old_tree_3d_model_free.glb",
  maple: "/models/maple_tree.glb",
  bushes: [
    "/models/bush.glb",
    "/models/stylized_bush.glb",
    "/models/stylized_bush_v1.glb",
  ],
} as const;

/** Asphalt tile lifted from `low_road.glb`, used on the globe's road band. */
export const ROAD_TEXTURE_URL = "/images/road-asphalt.jpg";

/**
 * Smaller exports for slow connections and touch devices. Every URL must also
 * exist on disk; the file index gives these entries the `low` tier.
 */
export const LOW_MODEL_VARIANTS = {
  books: "/models/books-low.glb",
  classicTable: "/models/classic-table-low.glb",
  victorianTable: "/models/victorian-table-low.glb",
} as const satisfies Partial<Record<ModelKey, string>>;

const LOW_BY_MODEL = new Map<string, string>(
  Object.entries(LOW_MODEL_VARIANTS).map(([key, url]) => [
    MODELS[key as ModelKey],
    url,
  ]),
);

export const LOW_MODEL_URLS: readonly string[] = [
  ...new Set(Object.values(LOW_MODEL_VARIANTS)),
];

/** Maps a logical model URL to its reduced file when the tier asks for one. */
export function getModelUrlForTier(url: string, low: boolean) {
  return low ? (LOW_BY_MODEL.get(url) ?? url) : url;
}

export const MODEL_URLS: readonly string[] = Object.values(MODELS);
