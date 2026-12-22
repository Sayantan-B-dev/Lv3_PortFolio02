import {
  Box3,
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
  ROAD_LATITUDE,
  ROAD_STOPS,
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
  | "near"
  | "mid"
  | "skyline"
  | "maple"
  | "oldTree";

/** Light files first; the heavy packs fill in behind the visitor. */
export const CITY_LOAD_ORDER: readonly CityLayer[] = [
  "trees",
  "near",
  "oldTree",
  "skyline",
  "mid",
  "maple",
];

/** Layers skipped on the `low` tier: they are the biggest downloads. */
export const CITY_HEAVY_LAYERS: readonly CityLayer[] = [
  "oldTree",
  "skyline",
  "mid",
  "maple",
];

export type CityPiecePart = {
  geometry: BufferGeometry;
  material: Material;
};

export type CityPiece = {
  id: string;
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

const LAYERS: Record<CityLayer, LayerSpec> = {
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
        stopClearance: 0.05,
        sink: 0.22,
        // Slots 2 and 5 of each group of six belong to the two big trees.
        keep: (index) => ![2, 5].includes(index % 6),
        seed: 11,
      },
    ],
  },
  near: {
    url: CITY_MODELS.building,
    pick: (scene) => [scene],
    rows: [
      {
        // The front wall of the street: one house per slot, no gaps.
        offset: 8.6,
        count: 24,
        fit: "width",
        target: 7,
        spread: 0.08,
        turn: "facing",
        stopClearance: 0.17,
        sink: 0.05,
        seed: 31,
      },
    ],
  },
  mid: {
    url: CITY_MODELS.street,
    pick: (scene) => {
      const found: Object3D[] = [];
      scene.traverse((node) => {
        const mesh = node as Mesh;
        // Loader-sanitised name: "Cube.045_batiment1.008_0" -> "Cube045_...".
        if (
          mesh.isMesh &&
          /^Cube0(45|46|47)_batiment1(004|007|008)/.test(mesh.name)
        ) {
          found.push(mesh);
        }
      });
      return found;
    },
    rows: [
      {
        // Second wall behind the houses, closing the gaps between them.
        offset: 13,
        count: 18,
        fit: "width",
        target: 6.6,
        spread: 0.1,
        turn: "facing",
        stopClearance: 0.1,
        sink: 0.05,
        seed: 43,
      },
      {
        offset: 19.4,
        count: 12,
        fit: "width",
        target: 7.5,
        spread: 0.1,
        turn: "facing",
        stopClearance: 0.08,
        sink: 0.05,
        seed: 37,
      },
    ],
  },
  skyline: {
    url: CITY_MODELS.skyline,
    pick: (scene) => {
      const root = scene.getObjectByName("GLTF_SceneRootNode");
      return root ? [...root.children] : [];
    },
    rows: [
      {
        offset: 28.5,
        count: 10,
        fit: "width",
        target: 8,
        spread: 0.12,
        turn: "facing",
        stopClearance: 0.1,
        seed: 41,
      },
    ],
  },
  maple: {
    url: CITY_MODELS.maple,
    pick: (scene) => [scene],
    rows: [
      {
        offset: 5.6,
        count: 36,
        fit: "height",
        target: 5,
        spread: 0.12,
        turn: "random",
        stopClearance: 0.05,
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
        offset: 5.6,
        count: 36,
        fit: "height",
        target: 4.4,
        spread: 0.14,
        turn: "random",
        stopClearance: 0.05,
        sink: 0.24,
        keep: (index) => index % 6 === 5,
        seed: 53,
      },
    ],
  },
};

const UP = new Vector3(0, 1, 0);
const ROAD_LIFT = 0.02;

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

  return { id, parts, size, front } satisfies CityPiece;
}

const pieceCache = new Map<CityLayer, Promise<CityPiece[]>>();

export function loadCityLayer(layer: CityLayer): Promise<CityPiece[]> {
  const cached = pieceCache.get(layer);
  if (cached) return cached;

  const run = (async () => {
    const spec = LAYERS[layer];
    await ensureWorldModel(spec.url);
    const scene = getModelScene(spec.url);
    if (!scene) return [];

    const picked = spec.pick(scene);
    const pieces: CityPiece[] = [];
    for (const [index, node] of picked.entries()) {
      const piece = makePiece(`${layer}-${index}`, node, scene, tweakedMaterials);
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

function nearStop(angle: number, side: 1 | -1, clearance: number) {
  return ROAD_STOPS.some(
    (stop) =>
      stop.side === side &&
      Math.abs(wrapAngle(angle - stop.angle)) <= clearance,
  );
}

/**
 * Lays every piece on the road's fixed slots. Slots never move and each row
 * owns its own radius, so props cannot overlap; buildings keep a square
 * quarter turn and face the road.
 */
function buildRow(
  layer: CityLayer,
  pieces: CityPiece[],
  row: RowSpec,
  created: InstancedMesh[],
) {
  const random = seeded(row.seed);
  const matricesByPiece = new Map<number, Matrix4[]>();

  for (const side of [1, -1] as const) {
    for (let index = 0; index < row.count; index += 1) {
      if (row.keep && !row.keep(index)) continue;

      const angle =
        CAMERA_START_ANGLE + ((index + 0.5 + random() * 0.5) / row.count) * Math.PI * 2;
      if (nearStop(angle, side, row.stopClearance)) continue;

      // The far skyline has one landmark per slot, so every building appears.
      const pieceIndex =
        (index + (side === 1 ? 0 : row.count)) % pieces.length;
      const piece = pieces[pieceIndex];
      if (!piece) continue;

      const latitude = ROAD_LATITUDE - (side * row.offset) / GLOBE_RADIUS;
      const { up } = surfaceBasis(angle, latitude);
      const point = surfacePoint(angle, latitude);
      const position = new Vector3(...point).addScaledVector(
        new Vector3(...up),
        ROAD_LIFT - (row.sink ?? 0),
      );

      const quaternion = surfaceQuaternion(angle, latitude);
      // Local +X points left, +Z along the road. Turn the widest facade to the
      // road so every building faces it, never its back.
      const yaw =
        row.turn === "facing"
          ? side * (Math.PI / 2) - piece.front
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

      const list = matricesByPiece.get(pieceIndex) ?? [];
      list.push(matrix);
      matricesByPiece.set(pieceIndex, list);
    }
  }

  for (const [pieceIndex, matrices] of matricesByPiece) {
    if (matrices.length === 0) continue;
    const piece = pieces[pieceIndex];

    for (const part of piece.parts) {
      const mesh = new InstancedMesh(
        part.geometry,
        part.material,
        matrices.length,
      );
      matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.frustumCulled = false;
      mesh.name = `${piece.id}-${layer}`;
      created.push(mesh);
    }
  }
}

/** Ready-to-render instanced props for one loaded scenery layer. */
export function buildCityLayer(layer: CityLayer, pieces: CityPiece[]) {
  const created: InstancedMesh[] = [];
  if (pieces.length === 0) return created;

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

/** Kept for the map/tests: the farthest skyline row's distance from the road. */
export const CITY_SKYLINE_OFFSET = LAYERS.skyline.rows[0].offset;
