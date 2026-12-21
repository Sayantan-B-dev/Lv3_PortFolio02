import { ROOMS, ROOM_ORDER, type RoomId } from "./rooms";

/**
 * The paper world is one small planet with a single road wrapped around its
 * equator-ish latitude. The visitor walks the road; the stops are static, so
 * every lap returns the same seven paper dioramas.
 */
export const GLOBE_RADIUS = 34;
export const ROAD_LATITUDE = 0.5;
export const ROAD_WIDTH = 6.4;
export const EYE_HEIGHT = 1.62;
export const CAMERA_START_ANGLE = 0.08;
/** How far ahead of the start the home stop sits, in radians. */
export const HOME_OFFSET = 0.26;
export const RING_RADIUS = GLOBE_RADIUS * Math.cos(ROAD_LATITUDE);
export const LOOP_LENGTH = Math.PI * 2 * RING_RADIUS;
export const STOP_COUNT = ROOM_ORDER.length;
export const STOP_SPACING = LOOP_LENGTH / STOP_COUNT;
/** Distance the route map leaves before a stop so it is in view on arrival. */
export const APPROACH_DISTANCE = 7;
export const STOP_SIDE_OFFSET = ROAD_WIDTH / 2 + 3.6;
/** Keeps the walker from stepping off the paper road. */
export const ROAD_EDGE_MARGIN = 0.55;
export const MAX_LATERAL = ROAD_WIDTH / 2 - ROAD_EDGE_MARGIN;

export type Vec3 = readonly [number, number, number];

export type RoadBranch = {
  id: number;
  /** Longitude where the branch leaves the main road. */
  angle: number;
  /** Distance along the main road, in metres. */
  distance: number;
  side: 1 | -1;
  length: number;
  width: number;
};

const BRANCH_SPECS: readonly {
  fraction: number;
  side: 1 | -1;
  length: number;
  width: number;
}[] = [
  { fraction: 0.1, side: 1, length: 18, width: 3.4 },
  { fraction: 0.23, side: -1, length: 14, width: 3 },
  { fraction: 0.27, side: 1, length: 22, width: 3.4 },
  { fraction: 0.36, side: -1, length: 16, width: 3.2 },
  { fraction: 0.42, side: 1, length: 20, width: 3.4 },
  { fraction: 0.51, side: -1, length: 24, width: 3.8 },
  { fraction: 0.58, side: 1, length: 15, width: 3 },
  { fraction: 0.66, side: -1, length: 19, width: 3.4 },
  { fraction: 0.71, side: 1, length: 23, width: 3.6 },
  { fraction: 0.8, side: -1, length: 16, width: 3.2 },
  { fraction: 0.86, side: 1, length: 20, width: 3.4 },
  { fraction: 0.93, side: -1, length: 15, width: 3 },
  { fraction: 0.97, side: 1, length: 18, width: 3.4 },
];

export const ROAD_BRANCHES: readonly RoadBranch[] = BRANCH_SPECS.map(
  (spec, index) => {
    const distance = spec.fraction * LOOP_LENGTH;
    return {
      id: index,
      angle: CAMERA_START_ANGLE + distance / RING_RADIUS,
      distance,
      side: spec.side,
      length: spec.length,
      width: spec.width,
    };
  },
);

export function branchAt(
  travelled: number,
  side: 1 | -1,
  margin = 0,
): RoadBranch | null {
  let best: RoadBranch | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const branch of ROAD_BRANCHES) {
    if (branch.side !== side) continue;
    const delta = travelDelta(travelled, branch.distance);
    if (
      Math.abs(delta) <= branch.width / 2 + margin &&
      Math.abs(delta) < bestDistance
    ) {
      bestDistance = Math.abs(delta);
      best = branch;
    }
  }

  return best;
}

export type RoadStop = {
  id: RoomId;
  index: number;
  number: number;
  /** Longitude of the diorama on the globe. */
  angle: number;
  /** Distance from the start of the road, in metres. */
  distance: number;
  /** +1 is the visitor's right when facing forward, -1 the left. */
  side: 1 | -1;
  room: (typeof ROOMS)[RoomId];
};

export const ROAD_STOPS: readonly RoadStop[] = ROOM_ORDER.map((id, index) => {
  const distance = HOME_OFFSET * RING_RADIUS + index * STOP_SPACING;

  return {
    id,
    index,
    number: index + 1,
    angle: CAMERA_START_ANGLE + distance / RING_RADIUS,
    distance,
    side: index % 2 === 0 ? 1 : -1,
    room: ROOMS[id],
  };
});

export function getStop(id: RoomId): RoadStop {
  return ROAD_STOPS.find((stop) => stop.id === id) ?? ROAD_STOPS[0];
}

export function wrapAngle(angle: number): number {
  const turn = Math.PI * 2;
  return ((((angle + Math.PI) % turn) + turn) % turn) - Math.PI;
}

/** Signed shortest distance from `from` to `to` along the loop. */
export function travelDelta(from: number, to: number): number {
  return wrapAngle((to - from) / RING_RADIUS) * RING_RADIUS;
}

export function signedDistanceTo(travelled: number, stop: RoadStop): number {
  return travelDelta(travelled, stop.distance);
}

export function nearestStop(travelled: number): RoadStop {
  let best = ROAD_STOPS[0];
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const stop of ROAD_STOPS) {
    const distance = Math.abs(signedDistanceTo(travelled, stop));
    if (distance < bestDistance) {
      bestDistance = distance;
      best = stop;
    }
  }

  return best;
}

export function lapNumber(travelled: number): number {
  return Math.max(0, Math.floor(travelled / LOOP_LENGTH));
}

export function clampLateral(lateral: number): number {
  return Math.min(MAX_LATERAL, Math.max(-MAX_LATERAL, lateral));
}

/** A point on the planet surface at a longitude and latitude. */
export function surfacePoint(
  angle: number,
  latitude = ROAD_LATITUDE,
  radius = GLOBE_RADIUS,
): Vec3 {
  const cosLat = Math.cos(latitude);

  return [
    radius * cosLat * Math.sin(angle),
    radius * Math.sin(latitude),
    radius * cosLat * Math.cos(angle),
  ];
}

/** Local road frame at a point: up is radial, forward follows the road. */
export function surfaceBasis(angle: number, latitude = ROAD_LATITUDE) {
  const cosLat = Math.cos(latitude);
  const sinLat = Math.sin(latitude);
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);

  const up: Vec3 = [cosLat * sin, sinLat, cosLat * cos];
  const forward: Vec3 = [cos, 0, -sin];
  // right = forward x up, the direction toward the equator.
  const right: Vec3 = [
    forward[1] * up[2] - forward[2] * up[1],
    forward[2] * up[0] - forward[0] * up[2],
    forward[0] * up[1] - forward[1] * up[0],
  ];

  return { up, forward, right };
}

export function stopLatitude(stop: RoadStop): number {
  // A positive side moves toward the equator, i.e. a smaller latitude.
  return ROAD_LATITUDE - (stop.side * STOP_SIDE_OFFSET) / GLOBE_RADIUS;
}

export function stopSurface(stop: RoadStop): Vec3 {
  return surfacePoint(stop.angle, stopLatitude(stop));
}

/** Centre of the billboard sign that floats above a diorama. */
export function stopSignAnchor(stop: RoadStop, height = 6.4): Vec3 {
  return surfacePoint(stop.angle, stopLatitude(stop), GLOBE_RADIUS + height);
}

/**
 * The diorama faces the road centre and leans back toward oncoming visitors,
 * the way a roadside sign is angled at traffic.
 */
export function stopFacing(stop: RoadStop): Vec3 {
  const { right, forward } = surfaceBasis(stop.angle, stopLatitude(stop));
  const x = -stop.side * right[0] * 0.78 - forward[0] * 0.62;
  const y = -stop.side * right[1] * 0.78 - forward[1] * 0.62;
  const z = -stop.side * right[2] * 0.78 - forward[2] * 0.62;
  const length = Math.hypot(x, y, z) || 1;

  return [x / length, y / length, z / length];
}

/** World position of the visitor's eye at a distance along the road. */
export function cameraPosition(travelled: number, lateral = 0): Vec3 {
  const angle = CAMERA_START_ANGLE + travelled / RING_RADIUS;
  const base = surfacePoint(angle);
  const { up, right } = surfaceBasis(angle);
  const side = clampLateral(lateral);

  return [
    base[0] + right[0] * side + up[0] * EYE_HEIGHT,
    base[1] + right[1] * side + up[1] * EYE_HEIGHT,
    base[2] + right[2] * side + up[2] * EYE_HEIGHT,
  ];
}

/** Camera basis at a distance along the road; the look offsets sit on top. */
export function cameraBasis(travelled: number) {
  const angle = CAMERA_START_ANGLE + travelled / RING_RADIUS;
  return surfaceBasis(angle);
}
