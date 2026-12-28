import { sculptureReflection } from "./paperTextures";
import type { RoomId } from "@/content/rooms";

const brass = "#d49b49";
const ivory = "#fff2d4";
const jade = "#267469";
const coral = "#c15e43";
const blue = "#315d8a";

export function StopSculpture({ id }: { id: RoomId }) {
  const metal = {
    envMap: sculptureReflection(),
    envMapIntensity: 1.35,
    metalness: 0.72,
    roughness: 0.23,
  };
  switch (id) {
    case "home":
      return (
        <group>
          <mesh position={[0, 1.55, 0]}>
            <sphereGeometry args={[1.15, 24, 16]} />
            <meshStandardMaterial {...metal} color={blue} />
          </mesh>
          <mesh position={[0, 1.55, 0]} rotation={[1.2, 0.3, -0.4]}>
            <torusGeometry args={[1.8, 0.09, 8, 48]} />
            <meshStandardMaterial {...metal} color={brass} />
          </mesh>
          <mesh position={[1.65, 2.15, 0]}>
            <sphereGeometry args={[0.32, 12, 8]} />
            <meshStandardMaterial {...metal} color={ivory} />
          </mesh>
        </group>
      );
    case "architect":
      return (
        <group>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[side * 1.3, 1.15, 0]}>
              <cylinderGeometry args={[0.19, 0.28, 2.3, 12]} />
              <meshStandardMaterial {...metal} color={ivory} />
            </mesh>
          ))}
          <mesh position={[0, 2.3, 0]}>
            <torusGeometry args={[1.3, 0.22, 10, 32, Math.PI]} />
            <meshStandardMaterial {...metal} color={coral} />
          </mesh>
          <mesh position={[0, 1.55, 0]} rotation={[0.25, 0.6, 0]}>
            <boxGeometry args={[0.95, 0.95, 0.95]} />
            <meshStandardMaterial {...metal} color={brass} />
          </mesh>
        </group>
      );
    case "gallery":
      return (
        <group>
          {[blue, coral, jade].map((color, index) => (
            <group key={color} position={[(index - 1) * 1.25, 1.55, index === 1 ? 0.5 : 0]}
              rotation={[0, (1 - index) * 0.48, 0]}>
              <mesh>
                <boxGeometry args={[1.14, 2.7, 0.18]} />
                <meshStandardMaterial {...metal} color={color} />
              </mesh>
              <mesh position={[0, 0.2, 0.14]}>
                {index === 0 && <torusGeometry args={[0.36, 0.055, 8, 24]} />}
                {index === 1 && <torusGeometry args={[0.29, 0.06, 8, 24]} />}
                {index === 2 && <boxGeometry args={[0.62, 0.88, 0.04]} />}
                <meshStandardMaterial {...metal} color={ivory} />
              </mesh>
              <mesh position={[0, index === 0 ? 0.2 : -0.25, 0.18]}>
                {index === 0 && <sphereGeometry args={[0.17, 12, 8]} />}
                {index === 1 && <torusGeometry args={[0.29, 0.06, 8, 24]} />}
                {index === 2 && <boxGeometry args={[0.42, 0.05, 0.04]} />}
                <meshStandardMaterial {...metal} color={brass} />
              </mesh>
            </group>
          ))}
        </group>
      );
    case "core":
      return (
        <group position={[0, 1.8, 0]}>
          <mesh>
            <icosahedronGeometry args={[0.78, 0]} />
            <meshStandardMaterial {...metal} color={jade} emissive="#103a2e" />
          </mesh>
          {[0, Math.PI / 3, -Math.PI / 3].map((angle) => (
            <mesh key={angle} rotation={[0, 0, angle]} scale={[1, 0.42, 1]}>
              <torusGeometry args={[1.58, 0.055, 8, 48]} />
              <meshStandardMaterial {...metal} color={brass} />
            </mesh>
          ))}
        </group>
      );
    case "journey":
      return (
        <group>
          {Array.from({ length: 7 }, (_, index) => (
            <mesh key={index} position={[(index - 3) * 0.48, 0.18 + index * 0.37, 0]}>
              <boxGeometry args={[0.48, 0.36, 1.45]} />
              <meshStandardMaterial {...metal} color={index % 2 ? ivory : jade} />
            </mesh>
          ))}
          <mesh position={[1.44, 2.95, 0]}>
            <octahedronGeometry args={[0.42]} />
            <meshStandardMaterial {...metal} color={brass} />
          </mesh>
        </group>
      );
    case "playground":
      return (
        <group position={[0, 1.74, 0]}>
          <mesh rotation={[0.48, 0.3, 0.4]}>
            <torusKnotGeometry args={[0.96, 0.24, 72, 10]} />
            <meshStandardMaterial {...metal} color={coral} roughness={0.38} />
          </mesh>
          <mesh position={[1.55, 1.12, 0]}>
            <sphereGeometry args={[0.34, 12, 8]} />
            <meshStandardMaterial {...metal} color={brass} />
          </mesh>
        </group>
      );
    case "gateway":
      return (
        <group position={[0, 1.78, 0]}>
          <mesh>
            <torusGeometry args={[1.55, 0.19, 12, 48]} />
            <meshStandardMaterial {...metal} color={jade} />
          </mesh>
          <mesh>
            <torusGeometry args={[1.28, 0.045, 8, 48]} />
            <meshStandardMaterial {...metal} color={brass} emissive="#70401b" />
          </mesh>
          <mesh rotation={[0, 0.4, 0]}>
            <octahedronGeometry args={[0.7]} />
            <meshStandardMaterial {...metal} color={ivory} />
          </mesh>
        </group>
      );
  }
}
