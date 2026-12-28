"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { CanvasTexture, Group, SRGBColorSpace, Vector3 } from "three";
import { softDisc } from "./paperTextures";

function moonTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff9da";
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = "destination-out";
  ctx.beginPath();
  ctx.arc(167, 97, 104, 0, Math.PI * 2);
  ctx.fill();
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

export function NightSky() {
  const dome = useRef<Group>(null);
  const moon = useMemo(moonTexture, []);
  useEffect(() => () => moon.dispose(), [moon]);
  const stars = useMemo(() => {
    const faint: number[] = [];
    const bright: number[] = [];
    const lines: number[] = [];
    const point = new Vector3();
    for (let i = 0; i < 4200; i++) {
      point.randomDirection().multiplyScalar(350);
      faint.push(point.x, point.y, point.z);
    }
    for (let i = 0; i < 32; i++) {
      let angle = i * 2.39996;
      let polar = Math.acos(Math.random() * 1.8 - 0.9);
      const previous = new Vector3();
      for (let j = 0; j < 6; j++) {
        angle += 0.055 + Math.random() * 0.085;
        polar += (Math.random() - 0.5) * 0.22;
        point.setFromSphericalCoords(345, polar, angle);
        bright.push(point.x, point.y, point.z);
        if (j) lines.push(previous.x, previous.y, previous.z, point.x, point.y, point.z);
        previous.copy(point);
      }
    }
    return { faint: new Float32Array(faint), bright: new Float32Array(bright), lines: new Float32Array(lines) };
  }, []);
  useFrame(({ camera }) => dome.current?.position.copy(camera.position));
  return (
    <group ref={dome}>
      {[stars.faint, stars.bright].map((positions, i) => (
        <points key={i}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[positions, 3]} />
          </bufferGeometry>
          <pointsMaterial size={i ? 4 : 1.6} sizeAttenuation={false} map={softDisc()}
            color={i ? "#fff1cb" : "#cfdeff"} transparent depthWrite={false}
            toneMapped={false} fog={false} />
        </points>
      ))}
      <lineSegments>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[stars.lines, 3]} />
        </bufferGeometry>
        <lineBasicMaterial color="#869cff" opacity={0.22} transparent depthWrite={false} fog={false} />
      </lineSegments>
      <group position={[160, 82, 40]}>
        <sprite scale={[90, 90, 1]}>
          <spriteMaterial map={softDisc()} color="#9dc3ff" transparent opacity={0.24}
            depthWrite={false} fog={false} toneMapped={false} />
        </sprite>
        <sprite scale={[27, 27, 1]}>
          <spriteMaterial map={moon} transparent depthWrite={false} fog={false} toneMapped={false} />
        </sprite>
      </group>
    </group>
  );
}
