"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { BufferGeometry, DoubleSide, Float32BufferAttribute, MathUtils, type ShaderMaterial } from "three";

// One strip per orbit. The shader widens it towards the camera for a soft halo.
function createOrbits() {
  const vertices: number[] = [];
  const indices: number[] = [];
  const segments = 112;
  for (let orbit = 0; orbit < 4; orbit++) {
    for (let i = 0; i <= segments; i++) {
      const base = vertices.length / 3;
      const t = i / segments;
      vertices.push(t, -1, orbit, t, 1, orbit);
      if (i < segments) indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  return geometry;
}

const orbits = createOrbits();

const vertexShader = `
  uniform float spin;
  uniform float lift;
  varying vec2 ribbon;
  varying float band;
  void main() {
    band = position.z;
    ribbon = position.xy;
    float direction = mod(band, 2.) == 0. ? 1. : -1.;
    float angle = band * 2.4 + spin * direction * (1. + band * .14)
      + position.x * (5.75 - band * .48);
    vec2 radial = vec2(cos(angle), sin(angle));
    float radius = 2.11 + band * .215;
    float height = .56 + band * .105 + lift * (2.48 + band * .17);
    vec4 center = modelViewMatrix * vec4(radial.x * radius, height, radial.y * radius, 1.);
    vec3 tangent = mat3(modelViewMatrix) * vec3(-radial.y, 0., radial.x);
    vec3 normal = normalize(cross(tangent, center.xyz));
    center.xyz += normal * position.y * .125;
    gl_Position = projectionMatrix * center;
  }
`;

const fragmentShader = `
  uniform float energy;
  varying vec2 ribbon;
  varying float band;
  void main() {
    float taper = smoothstep(0., .15, min(ribbon.x, 1. - ribbon.x));
    float d = abs(ribbon.y);
    float aa = max(.015, fwidth(ribbon.y) * .55);
    float core = 1. - smoothstep(.14 * taper - aa, .14 * taper + aa, d);
    float halo = pow(max(0., 1. - d), 3.) * taper;
    vec3 neon = mix(vec3(.02, .92, 1.), vec3(.36, .24, 1.), band / 3.);
    vec3 color = mix(neon, vec3(.78, 1., 1.), core * .78);
    float alpha = (core * sqrt(taper) + halo * (.58 + .42 * energy));
    gl_FragColor = vec4(color, min(1., alpha));
    #include <colorspace_fragment>
  }
`;

export function CheckpointRings({ active, wind }: {
  active: boolean;
  wind: { value: number };
}) {
  const material = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(() => ({
    spin: { value: 0 }, lift: { value: 0 }, energy: { value: 0 },
  }), []);
  const lastTime = useRef(wind.value);
  const phase = useRef(0);
  useFrame(() => {
    const dt = Math.max(0, wind.value - lastTime.current);
    lastTime.current = wind.value;
    // Fiber copies incoming uniforms into the mounted material.
    if (!material.current) return;
    const { spin, lift, energy } = material.current.uniforms;
    energy.value = MathUtils.damp(energy.value, active ? 1 : 0, 7, dt);
    spin.value += dt * (2.35 + energy.value * 2.45);
    if (active) {
      phase.current += dt * 3.8;
      lift.value = (1 - Math.cos(phase.current)) * 0.5;
    } else {
      lift.value = MathUtils.damp(lift.value, 0, 6, dt);
      // Reacquiring a descending scan starts at its current height.
      phase.current = Math.acos(1 - 2 * lift.value);
    }
  });
  return (
    <mesh geometry={orbits} frustumCulled={false}>
      <shaderMaterial ref={material} uniforms={uniforms} vertexShader={vertexShader} fragmentShader={fragmentShader}
        transparent depthWrite={false} side={DoubleSide} forceSinglePass toneMapped={false} />
    </mesh>
  );
}
