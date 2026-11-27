import { useEffect, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import type { Mesh } from "three";
import { Sheet } from "./Sheet";

function Knot() {
  const knot = useRef<Mesh>(null);
  const rock = useRef<Mesh>(null);
  useFrame((_, delta) => {
    if (knot.current) knot.current.rotation.y += delta * 0.35;
    if (knot.current) knot.current.rotation.x += delta * 0.08;
    if (rock.current) rock.current.rotation.y -= delta * 0.2;
  });
  return (
    <group>
      <mesh ref={knot} position={[0, 0.15, 0]} castShadow>
        <torusKnotGeometry args={[0.68, 0.22, 240, 32]} />
        <meshStandardMaterial color="#c4622d" metalness={0.78} roughness={0.22} />
      </mesh>
      <mesh ref={rock} position={[-1.35, -0.15, 0.2]}>
        <icosahedronGeometry args={[0.42, 0]} />
        <meshStandardMaterial color="#1f6b4a" metalness={0.35} roughness={0.4} wireframe />
      </mesh>
      <mesh position={[0, -1.05, 0]} rotation={[0, 0.4, 0]}>
        <cylinderGeometry args={[1.2, 1.32, 0.16, 72]} />
        <meshStandardMaterial color="#14221c" metalness={0.25} roughness={0.55} />
      </mesh>
    </group>
  );
}

export function Sculpture({ onReady }: { onReady: () => void }) {
  const done = useRef(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (done.current) return;
      done.current = true;
      onReady();
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [onReady]);

  return (
    <Sheet id="sculpture" eyebrow="Object study">
      <div className="object-layout">
        <div className="object-copy">
          <h2>A knot, not a picture of one</h2>
          <p>
            three.js, rendered by React Three Fiber. On screen it keeps turning. The print harness freezes the canvas
            after the frame is drawn, because Chrome’s PDF writer often drops WebGL.
          </p>
          <ol>
            <li>Copper torus knot, metalness 0.78</li>
            <li>Pine wire icosahedron</li>
            <li>Ink plinth</li>
          </ol>
          <p className="object-caption">Study 04 · selectable caption</p>
        </div>
        <div className="object-stage" data-print-raster="webgl" data-print-label="Torus knot study">
          <Canvas
            gl={{ preserveDrawingBuffer: true, antialias: true, alpha: false }}
            camera={{ position: [3.2, 1.7, 3.5], fov: 34 }}
            dpr={[1.5, 2]}
            onCreated={() => {
              requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                  if (done.current) return;
                  done.current = true;
                  onReady();
                });
              });
            }}
          >
            <color attach="background" args={["#e7e1d6"]} />
            <ambientLight intensity={0.65} />
            <directionalLight position={[4, 6, 3]} intensity={1.8} />
            <directionalLight position={[-4, 1, -2]} intensity={0.4} color="#e4f59a" />
            <Knot />
          </Canvas>
        </div>
      </div>
    </Sheet>
  );
}
