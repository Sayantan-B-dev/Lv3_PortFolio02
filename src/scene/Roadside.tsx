import { useLayoutEffect, useRef } from "react";
import { Color, InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";
import { GLOBE_RADIUS, ROAD_LATITUDE, ROAD_WIDTH, surfacePoint } from "@/content/road";

const count = 240;
const colors = ["#46703b", "#92a552", "#608640", "#c7b65d"];

export function Roadside() {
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
      const angle = (i / count) * Math.PI * 4;
      const side = i % 2 ? 1 : -1;
      const offset = ROAD_WIDTH / 2 + 2.4 + 0.22 * Math.sin(i * 2.7);
      const latitude = ROAD_LATITUDE + side * offset / GLOBE_RADIUS;
      position.set(...surfacePoint(angle, latitude, GLOBE_RADIUS + 0.18));
      const size = 0.22 + 0.12 * Math.sin(i * 1.73);
      up.copy(position).normalize();
      matrix.makeRotationFromQuaternion(rotation.setFromUnitVectors(vertical, up));
      matrix.scale(scale.set(size * 1.7, size, size * 1.4)).setPosition(position);
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color.set(colors[(i * 7 + Math.floor(i / 5)) % colors.length]));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, []);

  return (
    <instancedMesh ref={plants} args={[undefined, undefined, count]}>
      <icosahedronGeometry args={[1, 0]} />
      <meshStandardMaterial roughness={1} flatShading />
    </instancedMesh>
  );
}
