"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  MathUtils,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Points,
  Quaternion,
  RepeatWrapping,
  SphereGeometry,
  Vector3,
  type Sprite,
  type Texture,
} from "three";
import {
  GLOBE_RADIUS,
  LOOP_LENGTH,
  ROAD_LATITUDE,
  ROAD_STOPS,
  ROAD_WIDTH,
  STOP_SIDE_OFFSET,
  stopFacing,
  stopLatitude,
  stopSignAnchor,
  stopSurface,
  surfaceBasis,
  type RoadStop,
} from "@/content/road";
import type { RoomId } from "@/content/rooms";
import { MODELS, ROAD_TEXTURE_URL, type SpaceId } from "@/content/models";
import { ensureWorldImage, ensureWorldModel, getImageTexture, getPreparedModel } from "./assets";
import { Roadside } from "./Roadside";
import { StopSculpture } from "./StopSculpture";
import { PaperProps } from "./PaperProps";
import { RoadCats } from "./RoadCats";
import {
  asphaltDetail,
  softDisc,
  cloudTexture,
  globeTexture,
  routePaint,
  roadTexture,
  signTexture,
} from "./paperTextures";

const ROAD_HALF_LAT = ROAD_WIDTH / 2 / GLOBE_RADIUS;
const ROAD_LIFT = 0.26;
const ROAD_UV_REPEAT = LOOP_LENGTH / 6;
const TAP_TOLERANCE = 6;
const SKY_SIZE = 1500;
const SKY_CLEAR_RADIUS = GLOBE_RADIUS + 18;
const SKY_SPIN_SPEED = 0.006;

function buildBand(
  latitude: number,
  halfLatitude: number,
  radius: number,
  repeatU: number,
  segments = 256,
) {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let segment = 0; segment <= segments; segment += 1) {
    const angle = (segment / segments) * Math.PI * 2;
    for (let edge = 0; edge <= 1; edge += 1) {
      const lat = edge === 0 ? latitude + halfLatitude : latitude - halfLatitude;
      const cosLat = Math.cos(lat);
      positions.push(
        radius * cosLat * Math.sin(angle),
        radius * Math.sin(lat),
        radius * cosLat * Math.cos(angle),
      );
      // U runs across the road, V along it, matching the asphalt tile: lane
      // lines on the edges and dashes down the middle.
      uvs.push(edge, (segment / segments) * repeatU);
    }
  }

  for (let segment = 0; segment < segments; segment += 1) {
    const a = segment * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function Globe({ lowQuality }: { lowQuality: boolean }) {
  const detail = useMemo(() => lowQuality ? null : asphaltDetail(), [lowQuality]);
  useEffect(() => () => {
    detail?.normalMap.dispose();
    detail?.roughnessMap.dispose();
  }, [detail]);
  const [asphalt, setAsphalt] = useState<Texture | null>(null);
  const sphere = useMemo(
    () => new SphereGeometry(GLOBE_RADIUS, 128, 96),
    [],
  );
  const road = useMemo(
    () =>
      buildBand(
        ROAD_LATITUDE,
        ROAD_HALF_LAT,
        GLOBE_RADIUS + ROAD_LIFT,
        ROAD_UV_REPEAT,
      ),
    [],
  );
  const arrows = useMemo(() => buildBand(
    ROAD_LATITUDE, ROAD_HALF_LAT, GLOBE_RADIUS + ROAD_LIFT + 0.012,
    Math.round(LOOP_LENGTH / 8),
  ), []);
  const edgeNorth = useMemo(
    () => buildBand(ROAD_LATITUDE + ROAD_HALF_LAT, 0.006,
      GLOBE_RADIUS + ROAD_LIFT + 0.008, ROAD_UV_REPEAT),
    [],
  );
  const edgeSouth = useMemo(
    () => buildBand(ROAD_LATITUDE - ROAD_HALF_LAT, 0.006,
      GLOBE_RADIUS + ROAD_LIFT + 0.008, ROAD_UV_REPEAT),
    [],
  );
  const pavementHalf = 1.2 / GLOBE_RADIUS;
  const pavementOffset = (ROAD_WIDTH / 2 + 1.2) / GLOBE_RADIUS;
  const pavementNorth = useMemo(
    () =>
      buildBand(
        ROAD_LATITUDE + pavementOffset,
        pavementHalf,
        GLOBE_RADIUS + ROAD_LIFT - 0.015,
        1,
      ),
    [pavementHalf, pavementOffset],
  );
  const pavementSouth = useMemo(
    () =>
      buildBand(
        ROAD_LATITUDE - pavementOffset,
        pavementHalf,
        GLOBE_RADIUS + ROAD_LIFT - 0.015,
        1,
      ),
    [pavementHalf, pavementOffset],
  );
  const globeMaterial = useMemo(() => {
    const map = globeTexture();
    map.repeat.set(6, 3);
    return new MeshStandardMaterial({
      map,
      color: "#ffffff",
      roughness: 1,
      metalness: 0,
    });
  }, []);

  const roadMaterial = useMemo(
    () =>
      new MeshStandardMaterial({
        map: asphalt ?? roadTexture(),
        ...detail,
        roughness: detail ? 0.88 : 0.98,
        metalness: 0,
        side: DoubleSide,
      }),
    [asphalt, detail],
  );

  // The road tile comes from the downloaded road pack. Until it arrives the
  // procedural asphalt keeps the band readable.
  useEffect(() => {
    let active = true;
    void ensureWorldImage(ROAD_TEXTURE_URL).then(() => {
      if (!active) return;
      const texture = getImageTexture(ROAD_TEXTURE_URL);
      if (!texture) return;
      texture.wrapS = RepeatWrapping;
      texture.wrapT = RepeatWrapping;
      texture.anisotropy = 4;
      texture.needsUpdate = true;
      setAsphalt(texture);
    });
    return () => {
      active = false;
    };
  }, []);

  const edgeMaterial = useMemo(
    () => new MeshBasicMaterial({ color: "#e6c58c", side: DoubleSide }),
    [],
  );

  const pavementMaterial = useMemo(
    () =>
      new MeshStandardMaterial({
        color: "#aaa287",
        roughness: 1,
        metalness: 0,
        side: DoubleSide,
      }),
    [],
  );

  useEffect(
    () => () => {
      sphere.dispose();
      road.dispose();
      arrows.dispose();
      edgeNorth.dispose();
      edgeSouth.dispose();
      pavementNorth.dispose();
      pavementSouth.dispose();
      globeMaterial.dispose();
      roadMaterial.dispose();
      edgeMaterial.dispose();
      pavementMaterial.dispose();
    },
    [
      arrows,
      edgeMaterial,
      edgeNorth,
      edgeSouth,
      globeMaterial,
      pavementMaterial,
      pavementNorth,
      pavementSouth,
      road,
      roadMaterial,
      sphere,
    ],
  );

  return (
    <group>
      <mesh geometry={sphere} material={globeMaterial} />
      <mesh geometry={pavementNorth} material={pavementMaterial} />
      <mesh geometry={pavementSouth} material={pavementMaterial} />
      <mesh geometry={road} material={roadMaterial} />
      <mesh geometry={arrows}>
        <meshBasicMaterial map={routePaint()} transparent opacity={0.92}
          depthWrite={false} side={DoubleSide} />
      </mesh>
      <mesh geometry={edgeNorth} material={edgeMaterial} />
      <mesh geometry={edgeSouth} material={edgeMaterial} />
    </group>
  );
}

function PaperStop({
  wind,
  stop,
  focused,
  onOpen,
}: {
  wind: { value: number };
  stop: RoadStop;
  focused: boolean;
  onOpen: (id: RoomId) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const sculpture = useRef<Group>(null);
  const signRef = useRef<Group>(null);
  const scaleRef = useRef(1);
  const camera = useThree((state) => state.camera);

  const pose = useMemo(() => {
    const position = new Vector3(...stopSurface(stop));
    const latitude = stopLatitude(stop);
    const { up } = surfaceBasis(stop.angle, latitude);
    const face = new Vector3(...stopFacing(stop));
    const upVector = new Vector3(...up);
    const side = new Vector3().crossVectors(upVector, face).normalize();
    const quaternion = new Quaternion().setFromRotationMatrix(
      new Matrix4().makeBasis(side, upVector, face),
    );
    const anchor = new Vector3(...stopSignAnchor(stop));

    return { position, quaternion, anchor };
  }, [stop]);

  const signMap = useMemo(
    () => signTexture(stop.number, stop.room.title, stop.room.intro),
    [stop],
  );

  useFrame((_, delta) => {
    const sign = signRef.current;
    if (!sign) return;

    sign.quaternion.copy(camera.quaternion);
    const model = sculpture.current;
    if (model) {
      const time = wind.value;
      const phase = time * 1.45 + stop.index;
      const rotating = ["home", "core", "playground"].includes(stop.id);
      model.rotation.y = rotating ? time * (0.32 + stop.index * 0.04) : 0.24 * Math.sin(phase);
      model.position.y = 0.5 + (rotating ? 0.13 : 0.05) * (1 + Math.sin(phase));
    }
    const target = focused ? 1.06 : hovered ? 1.03 : 1;
    scaleRef.current = MathUtils.damp(
      scaleRef.current,
      target,
      6,
      Math.min(delta, 0.05),
    );
    sign.scale.setScalar(scaleRef.current);
  });

  useEffect(() => {
    if (!hovered) return;
    document.body.style.cursor = "pointer";
    return () => {
      document.body.style.cursor = "auto";
    };
  }, [hovered]);

  const open = () => onOpen(stop.id);

  return (
    <>
      <group position={pose.position} quaternion={pose.quaternion}>
        <mesh position={[0, 0.05, 0]}>
          <cylinderGeometry args={[2.85, 3.25, 0.65, 40]} />
          <meshStandardMaterial color="#787361" />
        </mesh>
        <mesh position={[0, 0.38, 0]}>
          <cylinderGeometry args={[2.83, 2.9, 0.12, 40]} />
          <meshStandardMaterial color={focused || hovered ? "#ffd47a" : "#d5c5a4"} />
        </mesh>
        <mesh position={[0, 0.45, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[4.5, 3.3]} />
          <meshBasicMaterial map={softDisc()} color="#302619" transparent
            opacity={0.55} depthWrite={false} />
        </mesh>
        <group ref={sculpture} position={[0, 0.5, 0]}>
          <StopSculpture id={stop.id} />
        </group>

        <mesh
          position={[0, 2.3, 0.3]}
          userData={{ stopId: stop.id }}
          onClick={(event) => {
            event.stopPropagation();
            if (event.delta > TAP_TOLERANCE) return;
            open();
          }}
          onPointerOver={(event) => {
            event.stopPropagation();
            setHovered(true);
          }}
          onPointerOut={() => setHovered(false)}
        >
          <boxGeometry args={[7.2, 5.4, 1.6]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>

      <group
        ref={signRef}
        position={pose.anchor}
        onClick={(event) => {
          event.stopPropagation();
          if (event.delta > TAP_TOLERANCE) return;
          open();
        }}
        onPointerOver={(event) => {
          event.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
      >
        <mesh userData={{ stopId: stop.id }}>
          <planeGeometry args={[4.8, 1.5]} />
          <meshBasicMaterial map={signMap} transparent depthWrite={false} toneMapped={false} />
        </mesh>
      </group>
    </>
  );
}

function clearPointsInsideGlobe(model: Group) {
  model.updateMatrixWorld(true);
  const world = new Vector3();

  model.traverse((node) => {
    const points = node as Points;
    if (!points.isPoints) return;

    const source = points.geometry;
    const position = source.getAttribute("position");
    if (!position) return;

    const color = source.getAttribute("color");
    const keptPositions: number[] = [];
    const keptColors: number[] = [];

    for (let index = 0; index < position.count; index += 1) {
      world
        .fromBufferAttribute(position, index)
        .applyMatrix4(points.matrixWorld);

      if (world.length() < SKY_CLEAR_RADIUS) continue;

      keptPositions.push(
        position.getX(index),
        position.getY(index),
        position.getZ(index),
      );
      if (color) {
        for (let channel = 0; channel < color.itemSize; channel += 1) {
          keptColors.push(color.getComponent(index, channel));
        }
      }
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute(
      "position",
      new Float32BufferAttribute(keptPositions, 3),
    );
    if (color) {
      geometry.setAttribute(
        "color",
        new Float32BufferAttribute(keptColors, color.itemSize),
      );
    }
    geometry.computeBoundingSphere();
    points.geometry = geometry;
  });
}

function Sky({ sky }: { sky: SpaceId }) {
  const group = useRef<Group>(null);
  const camera = useThree((state) => state.camera);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    setReady(false);
    ensureWorldModel(MODELS[sky]).then(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
    };
  }, [sky]);

  const backdrop = useMemo(() => {
    if (!ready) return null;
    const model = getPreparedModel(MODELS[sky], {
      size: SKY_SIZE,
      fit: "height",
      shadows: false,
    });
    if (!model) return null;
    model.position.y -= SKY_SIZE / 2;
    clearPointsInsideGlobe(model as Group);
    model.traverse((node) => {
      const material = (node as Points).material;
      if (!material) return;
      for (const item of Array.isArray(material) ? material : [material]) {
        if (!("fog" in item)) continue;
        item.fog = false;
        item.needsUpdate = true;
      }
    });
    return model;
  }, [ready, sky]);

  // The sky is a dome around the visitor, not around the globe: follow the
  // player so it is always centred above them, and turn only around the
  // vertical axis so it stays upright.
  useFrame((_, delta) => {
    const backdropGroup = group.current;
    if (!backdropGroup) return;
    backdropGroup.position.copy(camera.position);
    backdropGroup.rotation.x = 0;
    backdropGroup.rotation.z = 0;
    backdropGroup.rotation.y += Math.min(delta, 0.05) * SKY_SPIN_SPEED;
  });

  if (!backdrop) return null;

  return (
    <group ref={group}>
      <primitive object={backdrop} dispose={null} />
    </group>
  );
}

type CloudSpec = {
  angle: number;
  radius: number;
  height: number;
  speed: number;
  phase: number;
  width: number;
  heightScale: number;
  variant: number;
  opacity: number;
};

function Clouds({ paused }: { paused: boolean }) {
  const sprites = useRef<Array<Sprite | null>>([]);
  const time = useRef(0);
  const reduceMotion = useRef(false);

  useEffect(() => {
    reduceMotion.current = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
  }, []);

  const maps = useMemo(
    () => [cloudTexture(0), cloudTexture(1), cloudTexture(2)],
    [],
  );

  const clouds = useMemo<CloudSpec[]>(() => {
    const list: CloudSpec[] = [];
    for (let index = 0; index < 14; index += 1) {
      const angle = index * 2.399963 + 0.4;
      list.push({
        angle,
        radius: 56 + ((index * 17) % 36),
        height: 24 + ((index * 11) % 22),
        speed: 0.004 + ((index * 7) % 8) * 0.0009,
        phase: index * 1.37,
        width: 26 + ((index * 13) % 22),
        heightScale: 9 + ((index * 5) % 8),
        variant: index % maps.length,
        opacity: 0.72 + ((index * 3) % 5) * 0.045,
      });
    }
    return list;
  }, [maps.length]);

  useFrame((_, delta) => {
    if (!paused && !reduceMotion.current) {
      time.current += Math.min(delta, 0.05);
    }

    clouds.forEach((cloud, index) => {
      const sprite = sprites.current[index];
      if (!sprite) return;
      const angle = cloud.angle + time.current * cloud.speed;
      const radius = cloud.radius + Math.sin(time.current * 0.03 + cloud.phase) * 1.5;
      sprite.position.set(
        Math.cos(angle) * radius,
        cloud.height + Math.sin(time.current * 0.07 + cloud.phase) * 0.8,
        Math.sin(angle) * radius,
      );
    });
  });

  return (
    <group>
      {clouds.map((cloud, index) => (
        <sprite
          key={`cloud-${index}`}
          ref={(node) => {
            sprites.current[index] = node;
          }}
          position={[
            Math.cos(cloud.angle) * cloud.radius,
            cloud.height,
            Math.sin(cloud.angle) * cloud.radius,
          ]}
          scale={[cloud.width, cloud.heightScale, 1]}
        >
          <spriteMaterial
            fog={false}
            map={maps[cloud.variant]}
            transparent
            opacity={cloud.opacity}
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>
      ))}
    </group>
  );
}

function Wind({ wind, lowQuality }: { wind: { value: number }; lowQuality: boolean }) {
  const stream = useRef<Group>(null);
  const { dust, streaks } = useMemo(() => {
    const dust: number[] = [];
    const streaks: number[] = [];
    const count = lowQuality ? 360 : 960;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const latitude = ROAD_LATITUDE + (Math.random() - 0.5) * 0.32;
      const radius = GLOBE_RADIUS + 0.55 + Math.random() * 4;
      const start = new Vector3().setFromSphericalCoords(radius, Math.PI / 2 - latitude, angle);
      dust.push(start.x, start.y, start.z);
      if (i % 12 !== 0) continue;
      const length = 0.65 + Math.random() * 1.8;
      for (let segment = 0; segment <= 8; segment++) {
        const t = segment / 8;
        const point = new Vector3().setFromSphericalCoords(
          radius + 0.1 * Math.sin(t * 5 + i),
          Math.PI / 2 - latitude + 0.003 * Math.sin(t * 4),
          angle - t * length / radius,
        );
        if (segment > 0) streaks.push(start.x, start.y, start.z, point.x, point.y, point.z);
        start.copy(point);
      }
    }
    return { dust: new Float32Array(dust), streaks: new Float32Array(streaks) };
  }, [lowQuality]);

  useFrame(() => {
    if (!stream.current) return;
    const time = wind.value;
    stream.current.rotation.y = -time * 0.105 - 0.025 * Math.sin(time * 1.6);
    stream.current.position.y = 0.14 * Math.sin(time * 1.4);
  });

  return (
    <group ref={stream}>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[dust, 3]} />
        </bufferGeometry>
        <pointsMaterial map={softDisc()} color="#ffedbc" size={0.07}
          transparent opacity={0.65} depthWrite={false} />
      </points>
      <lineSegments>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[streaks, 3]} />
        </bufferGeometry>
        <lineBasicMaterial color="#fff6dc" transparent opacity={0.24} depthWrite={false} />
      </lineSegments>
    </group>
  );
}

function Sun() {
  const group = useRef<Group>(null);
  const camera = useThree((state) => state.camera);

  useFrame(() => {
    group.current?.quaternion.copy(camera.quaternion);
  });

  return (
    <group ref={group} position={[78, 58, -42]}>
      <sprite scale={[58, 58, 1]}>
        <spriteMaterial map={softDisc()} color="#ffcf83" transparent
          opacity={0.36} depthWrite={false} fog={false} />
      </sprite>
      <mesh position={[0, 0, -0.08]}>
        <circleGeometry args={[10.2, 64]} />
        <meshBasicMaterial fog={false} color="#ffd75e" />
      </mesh>
      <mesh>
        <circleGeometry args={[8.4, 64]} />
        <meshBasicMaterial fog={false} color="#fff4bd" />
      </mesh>
      <mesh position={[0, 0, 0.02]}>
        <ringGeometry args={[5.2, 5.7, 64]} />
        <meshBasicMaterial fog={false} color="#ffb347" side={DoubleSide} />
      </mesh>
      <mesh position={[0, 0, 0.03]}>
        <ringGeometry args={[3.1, 3.4, 64]} />
        <meshBasicMaterial fog={false} color="#ffd75e" side={DoubleSide} />
      </mesh>
    </group>
  );
}

type PaperWorldProps = {
  lowQuality: boolean;
  focusedStopId: RoomId | null;
  onOpenStop: (id: RoomId) => void;
  paused: boolean;
  sky: SpaceId;
};

export function PaperWorld({
  lowQuality,
  focusedStopId,
  onOpenStop,
  paused,
  sky,
}: PaperWorldProps) {
  const wind = useMemo(() => ({ value: 0 }), []);
  const motion = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)"), []);
  useFrame((_, delta) => {
    if (!paused && !motion.matches) wind.value += Math.min(delta, 0.05);
  }, -1);
  return (
    <>
      <color attach="background" args={["#8fc3e8"]} />
      <fogExp2 attach="fog" args={["#e5d8b9", 0.026]} />
      <hemisphereLight args={["#cfe9ff", "#879d63", 1.05]} />
      <ambientLight color="#fff3dc" intensity={0.28} />
      <directionalLight
        position={[78, 58, -42]}
        color="#ffe2ac"
        intensity={2.1}
      />
      <directionalLight
        position={[-48, 26, -44]}
        color="#9ec8ff"
        intensity={0.55}
      />

      <directionalLight position={[-24, 45, 52]} color="#fff7e2" intensity={0.45} />
      <Sky sky={sky} />
      <Globe lowQuality={lowQuality} />
      <Wind wind={wind} lowQuality={lowQuality} />
      <Roadside />
      <PaperProps wind={wind} />
      <RoadCats />
      <Sun />
      <Clouds paused={paused} />

      {ROAD_STOPS.map((stop) => (
        <PaperStop
          key={stop.id}
          wind={wind}
          stop={stop}
          focused={focusedStopId === stop.id}
          onOpen={onOpenStop}
        />
      ))}
    </>
  );
}

/** Distance from the road centre to a stop's sign, for the focus test. */
export function stopSignPosition(stop: RoadStop) {
  return new Vector3(...stopSignAnchor(stop));
}

/** Exposed for tests and the route map copy. */
export const STOP_SIDE_DISTANCE = STOP_SIDE_OFFSET;
