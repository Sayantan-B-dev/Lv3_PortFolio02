"use client";

import type { Group } from "three";

function BlockHand() {
  return (
    <group>
      <mesh position={[0, -0.345, 0.674]} rotation={[0.5, 0, 0]}>
        <boxGeometry args={[0.139, 0.135, 1.41]} />
        <meshStandardMaterial color="#28415e" />
      </mesh>
      <mesh position={[0, -0.007, 0.079]} rotation={[0.26, 0, 0]}>
        <boxGeometry args={[0.144, 0.14, 0.042]} />
        <meshStandardMaterial color="#509b9b" />
      </mesh>
      <mesh>
        <boxGeometry args={[0.13, 0.108, 0.155]} />
        <meshStandardMaterial color="#d69b74" roughness={0.8} />
      </mesh>
    </group>
  );
}

export function CatHands({ hands, right }: {
  hands: { current: Group | null };
  right: { current: Group | null };
}) {
  return (
    <group ref={hands} visible={false}>
      <group position={[-0.135, -0.037, 0.025]} rotation={[0, -0.42, 0]}>
        <BlockHand />
      </group>
      <group ref={right}>
        <BlockHand />
      </group>
    </group>
  );
}
