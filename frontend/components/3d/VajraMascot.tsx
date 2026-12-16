"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";

export type MascotState = "idle" | "thinking" | "speaking" | "alert";

const STATE_COLORS: Record<MascotState, number> = {
  idle: 0x38bdf8,
  thinking: 0xa855f7,
  speaking: 0x22d3ee,
  alert: 0xf43f5e,
};

function StaticMascot({ state, heightClass }: { state: MascotState; heightClass: string }) {
  return (
    <div className={`${heightClass} flex w-full flex-col items-center justify-center rounded-xl border border-cyan-400/20 bg-slate-950/70`}>
      <div className="grid h-16 w-16 place-items-center rounded-full border border-cyan-300/50 bg-cyan-400/10 font-mono text-xs text-cyan-200 shadow-[0_0_32px_rgba(34,211,238,0.2)]">
        CYBER NETRA
      </div>
      <span className="mt-3 text-[10px] uppercase tracking-wider text-slate-400">CYBER NETRA · {state}</span>
    </div>
  );
}

export default function VajraMascot({
  state = "idle",
  enabled = true,
  heightClass = "h-56",
}: {
  state?: MascotState;
  enabled?: boolean;
  heightClass?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [motionAllowed, setMotionAllowed] = useState(true);
  const [graphicsError, setGraphicsError] = useState(false);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => setMotionAllowed(!preference.matches);
    updatePreference();
    preference.addEventListener("change", updatePreference);
    return () => preference.removeEventListener("change", updatePreference);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!enabled || !canvas) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch (error) {
      console.error("Unable to initialize the Cyber NETRA mascot renderer.", error);
      setGraphicsError(true);
      return;
    }

    setGraphicsError(false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 20);
    camera.position.set(0, 0, 4.1);
    scene.add(new THREE.AmbientLight(0xb9e8ff, 1));

    const cyanLight = new THREE.PointLight(0x22d3ee, 2.2);
    cyanLight.position.set(3, 3, 4);
    scene.add(cyanLight);
    const violetLight = new THREE.PointLight(0x8b5cf6, 1.5);
    violetLight.position.set(-3, -3, 2);
    scene.add(violetLight);

    const mascot = new THREE.Group();
    scene.add(mascot);
    const color = STATE_COLORS[state];
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.82, 1),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.65, wireframe: true })
    );
    mascot.add(core);

    const rings = [
      new THREE.Mesh(
        new THREE.TorusGeometry(1.2, 0.025, 12, 72),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.72 })
      ),
      new THREE.Mesh(
        new THREE.TorusGeometry(1.4, 0.02, 12, 72),
        new THREE.MeshBasicMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.6 })
      ),
    ];
    rings[1].rotation.set(Math.PI / 3, 0, 0);
    mascot.add(...rings);

    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      const width = Math.max(bounds.width, 1);
      const height = Math.max(bounds.height, 1);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    resize();

    let frameId = 0;
    const renderFrame = (time: number) => {
      const seconds = time / 1000;
      mascot.rotation.y = seconds * (state === "alert" ? 1.35 : state === "thinking" ? 1.1 : 0.45);
      mascot.rotation.x = Math.sin(seconds * 0.8) * 0.16;
      const pulse = state === "speaking" ? 1 + Math.sin(seconds * 7) * 0.06 : 1 + Math.sin(seconds * 1.6) * 0.025;
      core.scale.setScalar(pulse);
      rings[0].rotation.z = seconds * 0.55;
      rings[1].rotation.x = Math.PI / 3 - seconds * 0.45;
      renderer.render(scene, camera);
      if (motionAllowed) frameId = window.requestAnimationFrame(renderFrame);
    };
    if (motionAllowed) frameId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
      renderer.dispose();
    };
  }, [enabled, motionAllowed, state]);

  if (!enabled || graphicsError) return <StaticMascot state={state} heightClass={heightClass} />;

  return (
    <div className={`${heightClass} relative w-full overflow-hidden rounded-xl`}>
      <canvas ref={canvasRef} className="h-full w-full" aria-label="Animated 3D Cyber NETRA assistant" />
      <div className="absolute bottom-2 right-3 rounded-full border border-cyan-400/30 bg-slate-950/80 px-2.5 py-0.5 text-[10px] font-mono uppercase text-cyan-300">
        CYBER NETRA · {state}
      </div>
    </div>
  );
}
