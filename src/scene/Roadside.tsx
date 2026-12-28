import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { mineralSurface } from "./paperTextures";
import { Color, IcosahedronGeometry, InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";
import { GLOBE_RADIUS, ROAD_LATITUDE, ROAD_WIDTH, surfacePoint } from "@/content/road";

const count = 240;
const pebbleCount = 420;
const colors = ["#46703b", "#92a552", "#608640", "#c7b65d"];

export function Roadside() {
  const stone = useMemo(() => mineralSurface("stone"), []);
  const rock = useMemo(() => {
    const geometry = new IcosahedronGeometry(1, 1);
    const vertices = geometry.getAttribute("position");
    const point = new Vector3();
    for (let i = 0; i < vertices.count; i++) {
      point.fromBufferAttribute(vertices, i);
      const bulge = 1 + 0.11 * Math.sin(4 * point.x + 3 * point.z) * Math.cos(5 * point.y);
      vertices.setXYZ(i, point.x * bulge, point.y * bulge, point.z * bulge);
    }
    return geometry;
  }, []);
  useEffect(() => () => {
    rock.dispose();
    stone.dispose();
  }, [rock, stone]);
  const pebbles = useRef<InstancedMesh>(null);
  const plants = useRef<InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = plants.current;
    if (!mesh) return;
    const matrix = new Matrix4();
    const position = new Vector3();
    const color = new Color();
    const up = new Vector3();
    const vertical = new Vector3(0, 1, 0);
    const rotation = new Quaternion();
    const scale = new Vector3();
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 4 + (Math.random() - 0.5) * 0.05;
      const side = i % 2 ? 1 : -1;
      const offset = ROAD_WIDTH / 2 + 2.4 + Math.random() * 0.42;
      const latitude = ROAD_LATITUDE + side * offset / GLOBE_RADIUS;
      position.set(...surfacePoint(angle, latitude, GLOBE_RADIUS + 0.18));
      const size = 0.095 + Math.random() * 0.22;
      up.copy(position).normalize();
      matrix.makeRotationFromQuaternion(rotation.setFromUnitVectors(vertical, up));
      matrix.scale(scale.set(size * 1.7, size, size * 1.4)).setPosition(position);
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color.set(colors[Math.floor(Math.random() * colors.length)]));
    }
    const stones = pebbles.current;
    if (!stones) return;
    const palette = ["#675b4e", "#b3a18c", "#736d60", "#857c70", "#c2af95"];
    let angle = 0;
    let side = 1;
    let centreOffset = 0;
    let remaining = 0;
    let scatter = 0;
    const spin = new Quaternion();
    for (let i = 0; i < pebbleCount; i++) {
      if (remaining-- <= 0) {
        angle = Math.random() * Math.PI * 2;
        side = Math.random() < 0.5 ? -1 : 1;
        centreOffset = Math.random() * 2.15 - 0.08;
        scatter = 0.05 + Math.random() ** 2 * 0.65;
        remaining = Math.random() < 0.6 ? 0 : 1 + Math.floor(Math.random() * 5);
      }
      const direction = Math.random() * Math.PI * 2;
      const distance = Math.sqrt(Math.random()) * scatter;
      const longitude = angle + Math.cos(direction) * distance / GLOBE_RADIUS;
      const offset = Math.min(ROAD_WIDTH / 2 + 2.34,
        ROAD_WIDTH / 2 + centreOffset + Math.sin(direction) * distance);
      const pavement = offset > ROAD_WIDTH / 2;
      const centre = pavement ? ROAD_WIDTH / 2 + 1.2 : 0;
      const latitude = ROAD_LATITUDE + side * centre / GLOBE_RADIUS;
      const radius = (GLOBE_RADIUS + (pavement ? 0.245 : 0.26)) *
        Math.cos((pavement ? 1.2 : ROAD_WIDTH / 2) / GLOBE_RADIUS);
      up.set(...surfacePoint(longitude, latitude, 1));
      position.copy(up).multiplyScalar(radius - 0.004);
      position.addScaledVector(vertical, side * (offset - centre) / Math.cos(latitude));
      position.addScaledVector(up, -side * (offset - centre) * Math.tan(latitude));
      const size = (pavement ? 0.085 : 0.045) * (0.32 + Math.random() ** 2 * 1.1);
      rotation.setFromUnitVectors(vertical, up);
      rotation.multiply(spin.random());
      scale.set(size * (0.75 + Math.random()), size * (0.5 + Math.random() * 0.45), size);
      matrix.compose(position, rotation, scale);
      stones.setMatrixAt(i, matrix);
      stones.setColorAt(i, color.set(palette[Math.floor(Math.random() * palette.length)]));
    }
    stones.instanceMatrix.needsUpdate = true;
    if (stones.instanceColor) stones.instanceColor.needsUpdate = true;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, []);

  return (
    <>
      <instancedMesh ref={pebbles} args={[rock, undefined, pebbleCount]}>
        <meshStandardMaterial map={stone} bumpMap={stone} bumpScale={0.0012} roughness={0.84} />
      </instancedMesh>
      <instancedMesh ref={plants} args={[undefined, undefined, count]}>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial map={stone} roughness={1} />
      </instancedMesh>
    </>
  );
}
