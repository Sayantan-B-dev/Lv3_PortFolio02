import {
  Box3,
  Color,
  Float32BufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { CITY_MODELS } from "@/content/models";
import {
  CAMERA_START_ANGLE,
  GLOBE_RADIUS,
  isNearStopZone,
  ROAD_LATITUDE,
  ROAD_STOPS,
  STOP_CLEAR_ANGLE,
  stopLatitude,
  surfaceBasis,
  surfacePoint,
  wrapAngle,
} from "@/content/road";
import { ensureWorldModel, getModelScene } from "./assets";

/**
 * Scenery comes from the downloaded GLB packs instead of stacked boxes. Each
 * file is cut into reusable pieces, merged to one geometry per material, then
 * instanced along the road, so a whole city block costs a handful of draw
 * calls whatever the prop count.
 */
export type CityLayer =
  | "trees"
  | "city"
  | "maple"
  | "oldTree"
  | "bush-1"
  | "bush-2";

/** Trees and hedges line the road; buildings and larger trees sit behind them. */
export const CITY_LOAD_ORDER: readonly CityLayer[] = [
  "trees",
  "bush-1",
  "bush-2",
  "city",
  "oldTree",
  "maple",
];

/** Tree layers skipped on the `low` tier; the buildings always load. */
export const CITY_HEAVY_LAYERS: readonly CityLayer[] = ["oldTree", "maple"];

export type CityPieceKind = "house" | "tower";

export type CityPiecePart = {
  geometry: BufferGeometry;
  material: Material;
};

export type CityPiece = {
  id: string;
  kind: CityPieceKind;
  parts: CityPiecePart[];
  /** Metres, after baking the file's transforms and dropping it on y = 0. */
  size: Vector3;
  /** Direction of the widest facade, radians from local +Z toward +X. */
  front: number;
};

const FACADE_BINS = 16;

/**
 * Finds the widest vertical wall and returns the way it points. The street then
 * turns that wall to the road, so no building shows its back by accident.
 */
function facadeDirection(parts: CityPiecePart[], center: Vector3) {
  const bins = new Array<number>(FACADE_BINS).fill(0);
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const edge1 = new Vector3();
  const edge2 = new Vector3();
  const normal = new Vector3();
  const centroid = new Vector3();

  for (const part of parts) {
    const position = part.geometry.getAttribute("position");
    const normals = part.geometry.getAttribute("normal");
    if (!position) continue;

    for (let index = 0; index + 2 < position.count; index += 3) {
      a.fromBufferAttribute(position, index);
      b.fromBufferAttribute(position, index + 1);
      c.fromBufferAttribute(position, index + 2);

      edge1.subVectors(b, a);
      edge2.subVectors(c, a);
      normal.crossVectors(edge1, edge2);
      const area = normal.length() / 2;
      if (area <= 0) continue;
      normal.normalize();

      // Walls only: floors and roofs would otherwise win the vote.
      if (Math.abs(normal.y) > 0.8) continue;

      centroid
        .copy(a)
        .add(b)
        .add(c)
        .divideScalar(3)
        .sub(center);
      if (normal.dot(centroid) < 0) normal.negate();

      const angle = Math.atan2(normal.x, normal.z);
      const bin =
        Math.floor(((angle + Math.PI) / (Math.PI * 2)) * FACADE_BINS) %
        FACADE_BINS;
      bins[bin] += area;
    }
  }

  let best = 0;
  let bestArea = 0;
  for (let bin = 0; bin < FACADE_BINS; bin += 1) {
    const area = bins[bin] + bins[(bin + FACADE_BINS - 1) % FACADE_BINS] / 2 +
      bins[(bin + 1) % FACADE_BINS] / 2;
    if (area > bestArea) {
      bestArea = area;
      best = bin;
    }
  }

  return ((best + 0.5) / FACADE_BINS) * Math.PI * 2 - Math.PI;
}

type RowSpec = {
  /** Metres from the road centre line. */
  offset: number;
  /** Candidate slots per side; stops and gaps are filtered out of these. */
  count: number;
  fit: "width" | "height";
  target: number;
  /** Deterministic size variation, as a fraction of `target`. */
  spread: number;
  /** Optional angle placement within each slot; defaults to a half-slot jitter. */
  phase?: number;
  jitter?: number;
  turn: "facing" | "random";
  /** Radians of empty road kept either side of a stop on the same side. */
  stopClearance: number;
  /** Keep only slots whose index matches this test. */
  keep?: (index: number) => boolean;
  /** Metres the prop is pushed into the ground, hiding the base seam. */
  sink?: number;
  seed: number;
};

type LayerSpec = {
  url: string;
  pick: (scene: Object3D) => Object3D[];
  rows: RowSpec[];
};

type TreeLayer = Exclude<CityLayer, "city">;

const BUSH_SLOT_COUNT = 256;
const HEDGE_OFFSET = 6.55;
const HEDGE_STATION_HALF_SPAN = 8.3;
const HEDGE_STATION_DEPTH = 4.2;

function bushRow(variant: number): RowSpec {
  return {
    offset: HEDGE_OFFSET,
    count: BUSH_SLOT_COUNT,
    fit: "width",
    target: 2,
    spread: 0.025,
    phase: 0.5,
    jitter: 0,
    turn: "random",
    stopClearance: 0,
    sink: 0.65,
    keep: (index) =>
      Math.floor(index / (BUSH_SLOT_COUNT / 2)) === variant,
    seed: 71 + variant,
  };
}

function hedgeOffsetAt(angle: number, side: 1 | -1) {
  let nearestDistance = Number.POSITIVE_INFINITY;
  for (const stop of ROAD_STOPS) {
    if (stop.side !== side) continue;
    nearestDistance = Math.min(
      nearestDistance,
      Math.abs(wrapAngle(angle - stop.angle)) *
        GLOBE_RADIUS *
        Math.cos(stopLatitude(stop)),
    );
  }

  if (nearestDistance >= HEDGE_STATION_HALF_SPAN) return HEDGE_OFFSET;
  const progress = nearestDistance / HEDGE_STATION_HALF_SPAN;
  const curve = (1 + Math.cos(progress * Math.PI)) * 0.5;
  return HEDGE_OFFSET + HEDGE_STATION_DEPTH * curve;
}

const LAYERS: Record<TreeLayer, LayerSpec> = {
  trees: {
    url: CITY_MODELS.trees,
    pick: (scene) => {
      const found: Object3D[] = [];
      scene.traverse((node) => {
        const mesh = node as Mesh;
        // glTFLoader swaps spaces for underscores in node names.
        if (mesh.isMesh && /^Tree[ _]?[12]/.test(mesh.name)) found.push(mesh);
      });
      return found;
    },
    rows: [
      {
        // A dense street-tree line in the planting strip beyond the pavement.
        offset: 4.6,
        count: 36,
        fit: "height",
        target: 3.2,
        spread: 0.18,
        turn: "random",
        stopClearance: STOP_CLEAR_ANGLE,
        sink: 0.22,
        // Slots 2 and 5 of each group of six belong to the two big trees.
        keep: (index) => ![2, 5].includes(index % 6),
        seed: 11,
      },
    ],
  },
  maple: {
    url: CITY_MODELS.maple,
    pick: (scene) => [scene],
    rows: [
      {
        offset: 4.8,
        count: 36,
        fit: "height",
        target: 5,
        spread: 0.12,
        turn: "random",
        stopClearance: STOP_CLEAR_ANGLE,
        sink: 0.3,
        keep: (index) => index % 6 === 2,
        seed: 47,
      },
    ],
  },
  oldTree: {
    url: CITY_MODELS.oldTree,
    pick: (scene) => [scene],
    rows: [
      {
        offset: 4.8,
        count: 36,
        fit: "height",
        target: 4.4,
        spread: 0.14,
        turn: "random",
        stopClearance: STOP_CLEAR_ANGLE,
        sink: 0.24,
        keep: (index) => index % 6 === 5,
        seed: 53,
      },
    ],
  },
  "bush-1": {
    url: CITY_MODELS.bushes[0],
    pick: (scene) => [scene],
    rows: [bushRow(0)],
  },
  "bush-2": {
    url: CITY_MODELS.bushes[1],
    pick: (scene) => [scene],
    rows: [bushRow(1)],
  },
};

type BuildingSource = {
  url: string;
  kind: CityPieceKind;
  pick: (scene: Object3D) => Object3D[];
};

const CITY_BUILDING_SOURCES: BuildingSource[] = [
  {
    url: CITY_MODELS.building,
    kind: "house",
    pick: (scene) => [scene],
  },
  {
    url: CITY_MODELS.skyline,
    kind: "tower",
    pick: (scene) => {
      const root = scene.getObjectByName("GLTF_SceneRootNode");
      return root ? [...root.children] : [];
    },
  },
];

const UP = new Vector3(0, 1, 0);
const WHITE = new Color(1, 1, 1);
const ROAD_LIFT = 0.02;
const CITY_FRONT_OFFSET = 6.1;
const BUILDING_SINK = 0.85;
const ROW_ADVANCE = 4.5;
const STOP_ZONE_DEPTH = 13;
const MAX_CITY_LATITUDE = 1.46;
const MAX_BUILDING_HEIGHT = 38;
const TURN = Math.PI * 2;

function seeded(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

/** One attribute set for every part, so the parts can be merged. */
function mergeableGeometry(source: BufferGeometry) {
  const geometry = source.index ? source.toNonIndexed() : source.clone();

  for (const name of Object.keys(geometry.attributes)) {
    if (name !== "position" && name !== "normal" && name !== "uv") {
      geometry.deleteAttribute(name);
    }
  }

  if (!geometry.getAttribute("normal")) geometry.computeVertexNormals();
  if (!geometry.getAttribute("uv")) {
    const count = geometry.getAttribute("position").count;
    geometry.setAttribute(
      "uv",
      new Float32BufferAttribute(new Float32Array(count * 2), 2),
    );
  }

  geometry.clearGroups();
  geometry.morphAttributes = {};
  return geometry;
}

/**
 * Bakes a node into one geometry per material, using the file's own world
 * transforms so imported up-axis conversions survive. The result is centred on
 * the origin with its base at y = 0, ready to be instanced on the ground.
 */
const tweakedMaterials = new Map<Material, Material>();

/**
 * Foliage ships as a blended alpha card, which sorts badly outdoors. Cutting
 * on the alpha instead keeps the leaves crisp and lets the sun light them.
 */
function sceneryMaterial(source: Material, cache: Map<Material, Material>) {
  const material = source as Material & {
    transparent?: boolean;
    map?: unknown;
    alphaTest?: number;
    depthWrite?: boolean;
  };
  if (!material.transparent || !material.map) return source;

  const cached = cache.get(source);
  if (cached) return cached;

  const copy = source.clone() as typeof material;
  copy.transparent = false;
  copy.alphaTest = 0.4;
  copy.depthWrite = true;
  copy.needsUpdate = true;
  cache.set(source, copy);
  return copy;
}

function makePiece(
  id: string,
  kind: CityPieceKind,
  source: Object3D,
  scene: Object3D,
  materials: Map<Material, Material>,
) {
  scene.updateMatrixWorld(true);
  const toRoot = new Matrix4().copy(scene.matrixWorld).invert();
  const byMaterial = new Map<Material, BufferGeometry[]>();

  source.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;

    const sourceMaterial = Array.isArray(mesh.material)
      ? mesh.material[0]
      : mesh.material;
    if (!sourceMaterial) return;
    const material = sceneryMaterial(sourceMaterial, materials);

    const geometry = mergeableGeometry(mesh.geometry);
    geometry.applyMatrix4(
      new Matrix4().multiplyMatrices(toRoot, mesh.matrixWorld),
    );

    const parts = byMaterial.get(material) ?? [];
    parts.push(geometry);
    byMaterial.set(material, parts);
  });

  if (byMaterial.size === 0) return null;

  const parts: CityPiecePart[] = [];
  for (const [material, geometries] of byMaterial) {
    const merged = mergeGeometries(geometries, false);
    for (const geometry of geometries) {
      if (geometry !== merged) geometry.dispose();
    }
    if (!merged) continue;
    parts.push({ geometry: merged, material });
  }
  if (parts.length === 0) return null;

  const box = new Box3();
  for (const part of parts) {
    part.geometry.computeBoundingBox();
    if (part.geometry.boundingBox) box.union(part.geometry.boundingBox);
  }

  const size = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());
  if (size.x <= 0 || size.y <= 0 || size.z <= 0) return null;
  center.y = (box.min.y + box.max.y) / 2;

  const front = facadeDirection(parts, center);

  for (const part of parts) {
    part.geometry.translate(-center.x, -box.min.y, -center.z);
    part.geometry.computeBoundingSphere();
  }

  return { id, kind, parts, size, front } satisfies CityPiece;
}

function cleanName(name: string | undefined, fallback: string) {
  const cleaned = (name ?? "").replace(/[^a-zA-Z0-9_-]/g, "-");
  return cleaned || fallback;
}

const pieceCache = new Map<CityLayer, Promise<CityPiece[]>>();

export function loadCityLayer(layer: CityLayer): Promise<CityPiece[]> {
  const cached = pieceCache.get(layer);
  if (cached) return cached;

  const run = (async () => {
    const pieces: CityPiece[] = [];

    if (layer === "city") {
      for (const source of CITY_BUILDING_SOURCES) {
        await ensureWorldModel(source.url);
        const scene = getModelScene(source.url);
        if (!scene) continue;

        for (const [index, node] of source.pick(scene).entries()) {
          const id = `${source.kind}-${cleanName(node.name, `piece-${index}`)}`;
          const piece = makePiece(
            id,
            source.kind,
            node,
            scene,
            tweakedMaterials,
          );
          if (piece) pieces.push(piece);
        }
      }
      return pieces;
    }

    const spec = LAYERS[layer];
    await ensureWorldModel(spec.url);
    const scene = getModelScene(spec.url);
    if (!scene) return pieces;

    for (const [index, node] of spec.pick(scene).entries()) {
      const piece = makePiece(`${layer}-${index}`, "house", node, scene, tweakedMaterials);
      if (piece) pieces.push(piece);
    }
    return pieces;
  })().catch((error) => {
    console.warn(`Could not build ${layer} scenery`, error);
    return [];
  });

  pieceCache.set(layer, run);
  return run;
}

/** Surface frame: local Y is up, local Z runs along the road. */
function surfaceQuaternion(angle: number, latitude: number) {
  const { up, forward } = surfaceBasis(angle, latitude);
  const upVector = new Vector3(...up);
  const forwardVector = new Vector3(...forward);
  const leftVector = new Vector3()
    .crossVectors(upVector, forwardVector)
    .normalize();
  return new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(leftVector, upVector, forwardVector),
  );
}

function facingYaw(piece: CityPiece, side: 1 | -1) {
  return side * (Math.PI / 2) - piece.front;
}

/** Footprint after turning the piece's widest facade toward the road. */
function facingFootprint(piece: CityPiece, side: 1 | -1) {
  const yaw = facingYaw(piece, side);
  const cos = Math.abs(Math.cos(yaw));
  const sin = Math.abs(Math.sin(yaw));
  return {
    width: piece.size.x * sin + piece.size.z * cos,
    depth: piece.size.x * cos + piece.size.z * sin,
  };
}

type BuildingFit = {
  pieceIndex: number;
  piece: CityPiece;
  scale: number;
  width: number;
  depth: number;
};

function buildingHeight(piece: CityPiece, random: () => number) {
  if (piece.kind === "house") return 6.4 + random() * 3;
  if (/flatiron/i.test(piece.id)) return 8 + random() * 2.6;
  if (/^tower-b[1-6]/i.test(piece.id)) return 10.5 + random() * 5.5;
  if (/^tower-g[1-6]/i.test(piece.id)) return 15 + random() * 8;
  return 20 + random() * 11;
}

function fitBuilding(
  pieceIndex: number,
  piece: CityPiece,
  side: 1 | -1,
  random: () => number,
): BuildingFit {
  const footprint = facingFootprint(piece, side);
  const height = buildingHeight(piece, random);
  let scale = height / Math.max(piece.size.y, 0.001);
  const minWidth = piece.kind === "house" ? 4.4 : 3.4;
  const maxWidth = piece.kind === "house" ? 8.2 : 8.6;

  if (footprint.width * scale < minWidth) {
    scale = Math.min(
      minWidth / Math.max(footprint.width, 0.001),
      MAX_BUILDING_HEIGHT / Math.max(piece.size.y, 0.001),
    );
  }
  if (footprint.width * scale > maxWidth) {
    scale = maxWidth / Math.max(footprint.width, 0.001);
  }

  return {
    pieceIndex,
    piece,
    scale,
    width: footprint.width * scale,
    depth: footprint.depth * scale,
  };
}

function fittedMetrics(
  fit: BuildingFit,
  side: 1 | -1,
  factor: number,
  frontOffset: number,
) {
  const width = fit.width * factor;
  const depth = fit.depth * factor;
  const centerOffset = frontOffset + depth / 2;
  const latitude = ROAD_LATITUDE - (side * centerOffset) / GLOBE_RADIUS;
  return {
    width,
    depth,
    latitude,
    step:
      width /
      Math.max(GLOBE_RADIUS * Math.cos(latitude), 0.001),
  };
}

function buildingTint() {
  return new Color().setHSL(
    Math.random(),
    0.08 + Math.random() * 0.22,
    0.8 + Math.random() * 0.18,
  );
}

function modTurn(angle: number) {
  return ((angle % TURN) + TURN) % TURN;
}

function stopFreeIntervals(side: 1 | -1) {
  const blocked: [number, number][] = [];

  for (const stop of ROAD_STOPS) {
    if (stop.side !== side) continue;
    const center = modTurn(stop.angle);
    const start = center - STOP_CLEAR_ANGLE;
    const end = center + STOP_CLEAR_ANGLE;

    if (start < 0) {
      blocked.push([0, end]);
      blocked.push([start + TURN, TURN]);
    } else if (end > TURN) {
      blocked.push([start, TURN]);
      blocked.push([0, end - TURN]);
    } else {
      blocked.push([start, end]);
    }
  }

  blocked.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const interval of blocked) {
    const last = merged[merged.length - 1];
    if (last && interval[0] <= last[1]) {
      last[1] = Math.max(last[1], interval[1]);
    } else {
      merged.push([...interval] as [number, number]);
    }
  }

  const allowed: [number, number][] = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor + 1e-6) allowed.push([cursor, start]);
    cursor = Math.max(cursor, end);
  }
  if (cursor < TURN - 1e-6) allowed.push([cursor, TURN]);

  return allowed;
}

function makeDeck(count: number) {
  return Array.from({ length: count }, (_, index) => index);
}

function shuffle<T>(list: T[]) {
  for (let index = list.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [list[index], list[swap]] = [list[swap], list[index]];
  }
}

function takeFromDeck(deck: number[], count: number) {
  if (deck.length === 0) {
    deck.push(...makeDeck(count));
    shuffle(deck);
  }
  return deck.pop() as number;
}

function takeAvoiding(
  deck: number[],
  count: number,
  banned: Set<number> | number | null,
) {
  if (count <= 0) return null;

  for (let attempt = 0; attempt < count * 3; attempt += 1) {
    const index = takeFromDeck(deck, count);
    const blocked =
      typeof banned === "number"
        ? index === banned
        : banned !== null && banned.has(index);
    if (!blocked) return index;
  }
  return null;
}

type CityInstance = {
  matrix: Matrix4;
  tint: Color | undefined;
};

type CityIntervalArgs = {
  side: 1 | -1;
  frontOffset: number;
  start: number;
  end: number;
  pieces: CityPiece[];
  deck: number[];
  instancesByPiece: Map<number, CityInstance[]>;
  previousPiece: number | null;
  wrapFirstPiece: number | null;
};

type CityIntervalResult = {
  firstPiece: number | null;
  lastPiece: number | null;
};

function addCityInterval({
  side,
  frontOffset,
  start,
  end,
  pieces,
  deck,
  instancesByPiece,
  previousPiece,
  wrapFirstPiece,
}: CityIntervalArgs): CityIntervalResult {
  const span = end - start;
  if (span <= 0) return { firstPiece: null, lastPiece: null };

  const fullRing = Math.abs(span - TURN) < 1e-4;
  const items: BuildingFit[] = [];
  let total = 0;
  let guard = 0;
  let previous = previousPiece;
  let first: number | null = null;

  while (total < span && guard < 500) {
    guard += 1;
    const pieceIndex = takeAvoiding(deck, pieces.length, previous);
    if (pieceIndex === null) break;
    const piece = pieces[pieceIndex];
    if (!piece) continue;
    const fit = fitBuilding(pieceIndex, piece, side, Math.random);
    items.push(fit);
    if (first === null) first = pieceIndex;
    previous = pieceIndex;
    total += fittedMetrics(fit, side, 1, frontOffset).step;
  }
  if (items.length === 0) return { firstPiece: null, lastPiece: null };

  const wrapTarget = wrapFirstPiece ?? (fullRing ? first : null);
  if (
    wrapTarget !== null &&
    items.length > 1 &&
    items[items.length - 1].pieceIndex === wrapTarget
  ) {
    const banned = new Set<number>([wrapTarget]);
    const beforeLast = items[items.length - 2]?.pieceIndex;
    if (beforeLast !== undefined) banned.add(beforeLast);
    const replacement = takeAvoiding(deck, pieces.length, banned);
    if (replacement !== null) {
      items[items.length - 1] = fitBuilding(
        replacement,
        pieces[replacement],
        side,
        Math.random,
      );
    }
  }

  // A hair of overlap hides seams between differently sized blocks.
  const targetSpan = span * 1.001;
  let factor = 1;
  for (let iteration = 0; iteration < 6; iteration += 1) {
    let sum = 0;
    for (const item of items) {
      sum += fittedMetrics(item, side, factor, frontOffset).step;
    }
    if (sum <= 0) break;
    factor *= targetSpan / sum;
  }

  let cursor = start;
  for (const item of items) {
    const metrics = fittedMetrics(item, side, factor, frontOffset);
    const angle = cursor + metrics.step / 2;
    cursor += metrics.step;
    const scale = item.scale * factor;
    const { up } = surfaceBasis(angle, metrics.latitude);
    const position = new Vector3(
      ...surfacePoint(angle, metrics.latitude),
    ).addScaledVector(
      new Vector3(...up),
      ROAD_LIFT - BUILDING_SINK,
    );
    const quaternion = surfaceQuaternion(angle, metrics.latitude).multiply(
      new Quaternion().setFromAxisAngle(UP, facingYaw(item.piece, side)),
    );
    const matrix = new Matrix4().compose(
      position,
      quaternion,
      new Vector3(scale, scale, scale),
    );

    const list = instancesByPiece.get(item.pieceIndex) ?? [];
    list.push({ matrix, tint: buildingTint() });
    instancesByPiece.set(item.pieceIndex, list);
  }

  return {
    firstPiece: items[0]?.pieceIndex ?? null,
    lastPiece: items[items.length - 1]?.pieceIndex ?? null,
  };
}

function instantiate(
  layer: CityLayer,
  pieces: CityPiece[],
  instancesByPiece: Map<number, CityInstance[]>,
  created: InstancedMesh[],
) {
  for (const [pieceIndex, instances] of instancesByPiece) {
    if (instances.length === 0) continue;
    const piece = pieces[pieceIndex];
    if (!piece) continue;
    const tinted = instances.some((instance) => instance.tint !== undefined);

    for (const part of piece.parts) {
      const mesh = new InstancedMesh(
        part.geometry,
        part.material,
        instances.length,
      );
      instances.forEach((instance, index) => {
        mesh.setMatrixAt(index, instance.matrix);
        if (tinted) mesh.setColorAt(index, instance.tint ?? WHITE);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (tinted && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.frustumCulled = false;
      mesh.name = `${piece.id}-${layer}`;
      if (part === piece.parts[0]) {
        mesh.userData.footprint = piece.size;
        mesh.userData.isTree = layer !== "city";
        mesh.userData.thinTree = layer === "trees";
      }
      created.push(mesh);
    }
  }
}

function buildCityStreet(pieces: CityPiece[], created: InstancedMesh[]) {
  const instancesByPiece = new Map<number, CityInstance[]>();

  for (const side of [1, -1] as const) {
    const deck = makeDeck(pieces.length);
    shuffle(deck);
    const maxOffset =
      side === 1
        ? (ROAD_LATITUDE + MAX_CITY_LATITUDE) * GLOBE_RADIUS
        : (MAX_CITY_LATITUDE - ROAD_LATITUDE) * GLOBE_RADIUS;

    for (
      let frontOffset = CITY_FRONT_OFFSET;
      frontOffset + 2.6 <= maxOffset;
      frontOffset += ROW_ADVANCE
    ) {
      const phase = Math.random() * TURN;
      const intervals: [number, number][] =
        frontOffset < STOP_ZONE_DEPTH
          ? stopFreeIntervals(side)
          : [[phase, phase + TURN]];

      let previousPiece: number | null = null;
      let seamFirst: number | null = null;

      for (const [start, end] of intervals) {
        const wrapsToSeam =
          seamFirst !== null &&
          end >= TURN - 1e-6 &&
          end - start < TURN - 1e-3;
        const result = addCityInterval({
          side,
          frontOffset,
          start,
          end,
          pieces,
          deck,
          instancesByPiece,
          previousPiece,
          wrapFirstPiece: wrapsToSeam ? seamFirst : null,
        });
        if (result.firstPiece !== null && seamFirst === null && start <= 1e-6) {
          seamFirst = result.firstPiece;
        }
        previousPiece = result.lastPiece;
      }
    }
  }

  instantiate("city", pieces, instancesByPiece, created);
}

/**
 * Lays every tree piece on the road's fixed slots. Slots never move and each
 * row owns its own radius, so trees cannot overlap a stop or each other.
 */
function buildRow(
  layer: TreeLayer,
  pieces: CityPiece[],
  row: RowSpec,
  created: InstancedMesh[],
) {
  const random = seeded(row.seed);
  const instancesByPiece = new Map<number, CityInstance[]>();

  for (const side of [1, -1] as const) {
    for (let index = 0; index < row.count; index += 1) {
      if (row.keep && !row.keep(index)) continue;

      const angle = CAMERA_START_ANGLE +
        ((index + (row.phase ?? 0.5) + random() * (row.jitter ?? 0.5)) /
          row.count) *
          TURN;
      const hedge = layer === "bush-1" || layer === "bush-2";
      if (!hedge && isNearStopZone(angle, side, row.stopClearance)) continue;

      const pieceIndex =
        (index + (side === 1 ? 0 : row.count)) % pieces.length;
      const piece = pieces[pieceIndex];
      if (!piece) continue;

      const offset = hedge ? hedgeOffsetAt(angle, side) : row.offset;
      const latitude = ROAD_LATITUDE - (side * offset) / GLOBE_RADIUS;
      const { up } = surfaceBasis(angle, latitude);
      const point = surfacePoint(angle, latitude);
      const position = new Vector3(...point).addScaledVector(
        new Vector3(...up),
        ROAD_LIFT - (row.sink ?? 0),
      );

      const quaternion = surfaceQuaternion(angle, latitude);
      const yaw =
        row.turn === "facing"
          ? facingYaw(piece, side)
          : random() * Math.PI * 2;
      quaternion.multiply(new Quaternion().setFromAxisAngle(UP, yaw));

      const base =
        row.fit === "width"
          ? Math.max(piece.size.x, piece.size.z)
          : piece.size.y;
      const scale =
        (row.target * (1 + (random() * 2 - 1) * row.spread)) / base;

      const matrix = new Matrix4().compose(
        position,
        quaternion,
        new Vector3(scale, scale, scale),
      );

      const list = instancesByPiece.get(pieceIndex) ?? [];
      list.push({ matrix, tint: undefined });
      instancesByPiece.set(pieceIndex, list);
    }
  }

  instantiate(layer, pieces, instancesByPiece, created);
}

/** Ready-to-render instanced props for one loaded scenery layer. */
export function buildCityLayer(layer: CityLayer, pieces: CityPiece[]) {
  const created: InstancedMesh[] = [];
  if (pieces.length === 0) return created;

  if (layer === "city") {
    buildCityStreet(pieces, created);
    return created;
  }

  for (const row of LAYERS[layer].rows) {
    buildRow(layer, pieces, row, created);
  }

  return created;
}

export function disposeCityLayer(meshes: InstancedMesh[]) {
  for (const mesh of meshes) {
    mesh.dispose();
    mesh.removeFromParent();
    // Geometry and material belong to the cached piece, so they stay shared.
  }
}
