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
import { ROAD_TEXTURE_URL } from "@/content/models";
import { NightSky } from "./NightSky";
import { ensureWorldImage, getImageTexture } from "./assets";
import { createShadeMap, receiveShade } from "./groundShade";
import { Roadside } from "./Roadside";
import { CheckpointRings } from "./CheckpointRings";
import { StopSculpture } from "./StopSculpture";
import { PaperProps } from "./PaperProps";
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

function buildBand(
  latitude: number,
  halfLatitude: number,
  radius: number,
  repeatU: number,
  segments = 256,
) {
  const positions: number[] = [];
  const uvs: number[] = [];
  const groundUV: number[] = [];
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
      groundUV.push(0.5 + segment / segments, 0.5 - lat / Math.PI);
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
  geometry.setAttribute("groundUV", new Float32BufferAttribute(groundUV, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function Globe({ lowQuality, shade }: { lowQuality: boolean; shade: ReturnType<typeof createShadeMap> }) {
  const detail = useMemo(() => lowQuality ? null : asphaltDetail(), [lowQuality]);
  useEffect(() => () => {
    detail?.normalMap.dispose();
    detail?.roughnessMap.dispose();
  }, [detail]);
  const [asphalt, setAsphalt] = useState<Texture | null>(null);
  const sphere = useMemo(() => {
    const globe = new SphereGeometry(GLOBE_RADIUS, 128, 96);
    const uv = globe.getAttribute("uv").clone();
    // Continuous longitude avoids interpolation across the shadow texture seam.
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + 0.25, 1 - uv.getY(i));
    globe.setAttribute("groundUV", uv);
    return globe;
  }, []);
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

  useMemo(() => {
    for (const material of [globeMaterial, pavementMaterial, roadMaterial]) {
      receiveShade(material, shade);
    }
  }, [globeMaterial, pavementMaterial, roadMaterial, shade]);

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
      const time = wind.value * 1.18;
      const phase = time * 1.45 + stop.index;
      const parts = model.children[0]?.children ?? [];
      model.rotation.y = 0.32 * Math.sin(phase);
      switch (stop.id) {
        case "home":
          model.rotation.y = time * 0.9;
          if (parts[1]) parts[1].rotation.x = 1.2 + 0.4 * Math.sin(phase);
          break;
        case "architect":
          if (parts[3]) {
            parts[3].rotation.set(time, time * 1.6, 0);
            parts[3].position.y = 1.55 + 0.36 * Math.sin(phase);
          }
          break;
        case "gallery":
          parts.forEach((panel, i) => {
            panel.position.y = 1.6 + 0.22 * Math.sin(phase * 2 + i * 1.8);
            panel.rotation.y = (1 - i) * 0.48 + 0.42 * Math.sin(phase + i);
          });
          break;
        case "core":
          parts.forEach((ring, i) => ring.rotation.y = time * (i % 2 ? 1 : -1) + i);
          break;
        case "journey":
          parts.forEach((step, i) => {
            if (i < 7) step.scale.y = 1 + 0.45 * (1 + Math.sin(phase * 2 - i));
            else step.rotation.y = time * 2;
          });
          break;
        case "playground":
          if (parts[0]) parts[0].rotation.set(time, time * 0.7, 0.4);
          break;
        case "gateway":
          if (parts[1]) parts[1].rotation.y = time * 1.6;
          if (parts[2]) parts[2].rotation.set(time, -time, 0);
          break;
      }
    }
    const target = focused ? 1.06 : 1;
    scaleRef.current = MathUtils.damp(
      scaleRef.current,
      target,
      6,
      Math.min(delta, 0.05),
    );
    sign.scale.setScalar(scaleRef.current);
  });

  useEffect(() => {
    if (!focused || !hovered) return;
    document.body.style.cursor = "pointer";
    return () => {
      document.body.style.cursor = "auto";
    };
  }, [focused, hovered]);

  const open = () => {
    if (focused) onOpen(stop.id);
  };

  return (
    <>
      <group position={pose.position} quaternion={pose.quaternion}>
        <mesh position={[0, 0.05, 0]}>
          <cylinderGeometry args={[2.85, 3.25, 0.65, 40]} />
          <meshStandardMaterial color="#787361" />
        </mesh>
        <mesh position={[0, 0.38, 0]}>
          <cylinderGeometry args={[2.83, 2.9, 0.12, 40]} />
          <meshStandardMaterial color={focused ? "#ffd47a" : "#d5c5a4"} />
        </mesh>
        <mesh position={[0, 0.45, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[4.5, 3.3]} />
          <meshBasicMaterial map={softDisc()} color="#302619" transparent
            opacity={0.55} depthWrite={false} />
        </mesh>
        <CheckpointRings active={focused} wind={wind} />
        <group ref={sculpture} position={[0, 0.44, 0]}>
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

function Clouds({ paused, lowQuality }: { paused: boolean; lowQuality: boolean }) {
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
    for (let index = 0; index < (lowQuality ? 14 : 25); index += 1) {
      const angle = index * 2.399963 + 0.4;
      list.push({
        angle,
        radius: 56 + ((index * 17) % 36),
        height: 24 + ((index * 11) % 22),
        speed: 0.015 + ((index * 7) % 8) * 0.002,
        phase: index * 1.37,
        width: 26 + ((index * 13) % 22),
        heightScale: 9 + ((index * 5) % 8),
        variant: index % maps.length,
        opacity: 0.72 + ((index * 3) % 5) * 0.045,
      });
    }
    return list;
  }, [maps.length, lowQuality]);

  useFrame((_, delta) => {
    if (!paused && !reduceMotion.current) {
      time.current += Math.min(delta, 0.05) * 1.5;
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
  const { dust, streaks, sizes, colors } = useMemo(() => {
    const sizes: number[] = [];
    const dust: number[] = [];
    const streaks: number[] = [];
    const colors: number[] = [];
    const count = lowQuality ? 540 : 1440;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const latitude = ROAD_LATITUDE + (Math.random() - 0.5) * 0.32;
      const radius = GLOBE_RADIUS + 0.55 + Math.random() * 4;
      const start = new Vector3().setFromSphericalCoords(radius, Math.PI / 2 - latitude, angle);
      dust.push(start.x, start.y, start.z);
      sizes.push(0.32 + Math.random() ** 3 * 1.65);
      if (i % 12 !== 0) continue;
      const opacity = Math.random() * 0.5;
      const length = 0.65 + Math.random() * 1.8;
      for (let segment = 0; segment <= 8; segment++) {
        const t = segment / 8;
        const point = new Vector3().setFromSphericalCoords(
          radius + 0.1 * Math.sin(t * 5 + i),
          Math.PI / 2 - latitude + 0.003 * Math.sin(t * 4),
          angle - t * length / radius,
        );
        if (segment > 0) {
          streaks.push(start.x, start.y, start.z, point.x, point.y, point.z);
          colors.push(1, 1, 1, opacity * Math.sin((t - 0.125) * Math.PI),
            1, 1, 1, opacity * Math.sin(t * Math.PI));
        }
        start.copy(point);
      }
    }
    return {
      sizes: new Float32Array(sizes), dust: new Float32Array(dust),
      streaks: new Float32Array(streaks), colors: new Float32Array(colors),
    };
  }, [lowQuality]);

  useFrame(() => {
    if (!stream.current) return;
    const time = wind.value;
    stream.current.rotation.y = -time * 0.15 - 0.025 * Math.sin(time * 1.6);
    stream.current.position.y = 0.14 * Math.sin(time * 1.4);
  });

  return (
    <group ref={stream}>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[dust, 3]} />
          <bufferAttribute attach="attributes-grain" args={[sizes, 1]} />
        </bufferGeometry>
        <pointsMaterial map={softDisc()} color="#ffedbc" size={0.036}
          onBeforeCompile={(shader) => {
            shader.uniforms.airTime = wind;
            shader.vertexShader = "attribute float grain; uniform float airTime;\n" +
              shader.vertexShader.replace("#include <begin_vertex>", `
                #include <begin_vertex>
                float phase = grain * 23. + position.y;
                transformed.y += .36 * sin(phase + airTime * (1. + grain));
                transformed.xz += .24 * vec2(sin(phase + airTime), cos(phase - airTime));
                float drift = airTime * .036 * (grain - 1.);
                transformed.xz = mat2(cos(drift), sin(drift), -sin(drift), cos(drift)) * transformed.xz;
              `).replace("gl_PointSize = size;", "gl_PointSize = size * grain;");
          }}
          transparent opacity={0.65} depthWrite={false} />
      </points>
      <lineSegments>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[streaks, 3]} />
          <bufferAttribute attach="attributes-color" args={[colors, 4]} />
        </bufferGeometry>
        <lineBasicMaterial color="#fff6dc" transparent vertexColors depthWrite={false} />
      </lineSegments>
    </group>
  );
}

function Sun() {
  const group = useRef<Group>(null);
  const direction = useMemo(() => new Vector3(78, 58, -42).normalize(), []);
  useFrame(({ camera }) => {
    group.current?.position.copy(camera.position).addScaledVector(direction, 180);
  });
  return (
    <group ref={group}>
      <sprite scale={[89, 89, 1]}>
        <spriteMaterial map={softDisc()} color="#ffbc68" transparent opacity={0.22}
          depthWrite={false} fog={false} toneMapped={false} />
      </sprite>
      <sprite scale={[32, 32, 1]}>
        <spriteMaterial map={softDisc()} color="#ffdf9c" transparent opacity={0.65}
          depthWrite={false} fog={false} toneMapped={false} />
      </sprite>
      <sprite scale={[8, 8, 1]}>
        <spriteMaterial map={softDisc()} color="#fffae1" alphaTest={0.48}
          transparent={false} fog={false} toneMapped={false} />
      </sprite>
    </group>
  );
}

type PaperWorldProps = {
  lowQuality: boolean;
  focusedStopId: RoomId | null;
  onOpenStop: (id: RoomId) => void;
  paused: boolean;
  night: boolean;
};

export function PaperWorld({
  lowQuality,
  focusedStopId,
  onOpenStop,
  paused,
  night,
}: PaperWorldProps) {
  const shade = useMemo(createShadeMap, []);
  useEffect(() => () => shade.dispose(), [shade]);
  const wind = useMemo(() => ({ value: 0 }), []);
  const motion = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)"), []);
  useFrame((_, delta) => {
    if (!paused) wind.value += Math.min(delta, 0.05) * (motion.matches ? 0.12 : 1.4);
  }, -1);
  return (
    <>
      <color attach="background" args={[night ? "#060d25" : "#85b6d4"]} />
      <fogExp2 attach="fog" args={[night ? "#101b3b" : "#d9d9ce", 0.026]} />
      <hemisphereLight args={night ? ["#91afff", "#273255", 0.75] : ["#cfe9ff", "#879d63", 1.05]} />
      <ambientLight color={night ? "#98adfa" : "#fff3dc"} intensity={night ? 0.15 : 0.28} />
      <directionalLight position={night ? [160, 82, 40] : [78, 58, -42]}
        color={night ? "#a9ceff" : "#ffe8c2"} intensity={night ? 0.92 : 2.45} />
      <directionalLight position={[-48, 26, -44]} color="#9ec8ff" intensity={night ? 0.22 : 0.55} />
      {night ? <NightSky /> : <directionalLight position={[-24, 45, 52]} color="#fff7e2" intensity={0.45} />}
      <Globe lowQuality={lowQuality} shade={shade} />
      <Wind wind={wind} lowQuality={lowQuality} />
      <Roadside />
      <PaperProps wind={wind} shade={shade} />
      {!night && <Sun />}
      {!night && <Clouds paused={paused} lowQuality={lowQuality} />}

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
