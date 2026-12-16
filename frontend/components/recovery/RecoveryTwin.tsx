"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { HardDrive, Server } from "lucide-react";
import * as THREE from "three";

type TwinService = {
  id: string;
  name: string;
  priority: string;
  dependencies: string[];
};

type TwinBackup = {
  id: string;
  name: string;
  verification_status: string;
};

type TwinNode = {
  id: string;
  name: string;
  kind: string;
  status: string;
  detail: string;
  icon: typeof Server;
};

export default function RecoveryTwin({
  services,
  backups,
  emptyLabel = "NO INVENTORY",
  emptyMessage = "No recovery services or backup records are registered yet. Add account records in RecoveryOS to populate this live twin.",
}: {
  services: TwinService[];
  backups: TwinBackup[];
  emptyLabel?: string;
  emptyMessage?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nodes: TwinNode[] = useMemo(
    () => [
      ...services.slice(0, 4).map((service) => ({
        id: service.id,
        name: service.name,
        kind: "REGISTERED SERVICE",
        status: service.priority.toUpperCase(),
        detail: service.dependencies.length
          ? `Declared dependencies: ${service.dependencies.join(", ")}`
          : "No dependency metadata recorded.",
        icon: Server,
      })),
      ...backups.slice(0, 4).map((backup) => ({
        id: backup.id,
        name: backup.name,
        kind: "BACKUP RECORD",
        status: backup.verification_status.toUpperCase(),
        detail: "User-entered backup metadata only; no live storage connection.",
        icon: HardDrive,
      })),
    ],
    [backups, services]
  );
  const [selectedId, setSelectedId] = useState(nodes[0]?.id ?? "");
  const selectedNode = nodes.find((node) => node.id === selectedId) ?? nodes[0];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch (error) {
      console.error("Unable to initialize the RecoveryOS 3D twin.", error);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x020617, 0);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 30);
    camera.position.set(0, 0.35, 6);
    scene.add(new THREE.AmbientLight(0x93dfff, 1.15));
    const cyanLight = new THREE.PointLight(0x22d3ee, 2.4);
    cyanLight.position.set(3, 3, 5);
    scene.add(cyanLight);
    const violetLight = new THREE.PointLight(0x8b5cf6, 1.5);
    violetLight.position.set(-4, -2, 1);
    scene.add(violetLight);

    const world = new THREE.Group();
    scene.add(world);
    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.52, 1),
      new THREE.MeshStandardMaterial({ color: 0x14284d, emissive: 0x0e7490, emissiveIntensity: 0.6, wireframe: true })
    );
    world.add(core);
    const orbit = new THREE.Mesh(
      new THREE.TorusGeometry(0.85, 0.008, 8, 96),
      new THREE.MeshBasicMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.52 })
    );
    orbit.rotation.set(0.5, 0.15, 0);
    world.add(orbit);

    const positions = nodes.map((_, index) => {
      const angle = (index / Math.max(nodes.length, 3)) * Math.PI * 2 - Math.PI / 2;
      return new THREE.Vector3(Math.cos(angle) * 1.75, Math.sin(angle) * 1.02, (index % 2 === 0 ? 0.16 : -0.16));
    });
    const nodeObjects: { mesh: THREE.Mesh; nodeId: string; baseColor: number }[] = [];
    for (let index = 0; index < nodes.length; index += 1) {
      const position = positions[index];
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), position]),
        new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.42 })
      );
      world.add(line);
      if (nodes.length > 1) {
        const nextPosition = positions[(index + 1) % positions.length];
        const arc = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([position, new THREE.Vector3().lerpVectors(position, nextPosition, 0.5).add(new THREE.Vector3(0, 0.12, 0)), nextPosition]),
          new THREE.LineBasicMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.3 })
        );
        world.add(arc);
      }

      const node = nodes[index];
      const backupNode = node.kind === "BACKUP";
      const geometry = backupNode
        ? new THREE.CylinderGeometry(0.18, 0.18, 0.34, 20)
        : node.kind === "REGISTERED SERVICE"
          ? new THREE.BoxGeometry(0.34, 0.34, 0.34)
          : new THREE.OctahedronGeometry(0.24, 1);
      const baseColor = backupNode && node.status !== "HASHES_MATCH" ? 0xfbbf24 : 0x22d3ee;
      const mesh = new THREE.Mesh(
        geometry,
        new THREE.MeshStandardMaterial({ color: baseColor, emissive: baseColor, emissiveIntensity: 0.34, metalness: 0.5, roughness: 0.35 })
      );
      mesh.position.copy(position);
      mesh.userData.nodeId = node.id;
      world.add(mesh);
      nodeObjects.push({ mesh, nodeId: node.id, baseColor });

      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.34, 16, 16),
        new THREE.MeshBasicMaterial({ color: baseColor, transparent: true, opacity: 0.1, depthWrite: false })
      );
      halo.position.copy(position);
      world.add(halo);
    }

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

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onCanvasClick = (event: PointerEvent) => {
      const bounds = canvas.getBoundingClientRect();
      pointer.set(
        ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
        -((event.clientY - bounds.top) / bounds.height) * 2 + 1
      );
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObjects(nodeObjects.map((item) => item.mesh), false)[0];
      if (hit?.object.userData.nodeId) setSelectedId(String(hit.object.userData.nodeId));
    };
    canvas.addEventListener("pointerup", onCanvasClick);

    let frameId = 0;
    let motionAllowed = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => { motionAllowed = !motionPreference.matches; };
    motionPreference.addEventListener("change", updateMotion);
    const renderFrame = (time: number) => {
      const seconds = time / 1000;
      world.rotation.y = Math.sin(seconds * 0.2) * 0.12;
      nodeObjects.forEach(({ mesh }, index) => {
        mesh.position.z = positions[index].z + Math.sin(seconds * 1.2 + index) * 0.055;
        const selected = nodes[index].id === selectedNode?.id;
        mesh.scale.setScalar(selected ? 1.25 : 1);
      });
      renderer.render(scene, camera);
      if (motionAllowed) frameId = window.requestAnimationFrame(renderFrame);
    };
    if (motionAllowed) frameId = window.requestAnimationFrame(renderFrame);
    else renderer.render(scene, camera);

    return () => {
      window.cancelAnimationFrame(frameId);
      motionPreference.removeEventListener("change", updateMotion);
      canvas.removeEventListener("pointerup", onCanvasClick);
      resizeObserver.disconnect();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
      renderer.dispose();
    };
  }, [nodes, selectedId]);

  return (
    <section className="glass-panel rounded-2xl p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="font-mono text-[9px] uppercase tracking-[0.16em] text-cyan-300">Digital Recovery Twin</div>
          <h2 className="mt-1 text-sm font-semibold text-white">Service and backup inventory view</h2>
        </div>
        <span className={`rounded border px-2 py-1 font-mono text-[9px] ${nodes.length ? "border-cyan-400/25 bg-cyan-500/10 text-cyan-200" : "border-slate-700 bg-slate-900 text-slate-400"}`}>
          {nodes.length ? "LIVE ACCOUNT RECORDS" : emptyLabel}
        </span>
      </div>
      <p className="mt-2 text-[10px] leading-5 text-slate-400">
        Account records refresh from the API. This view does not connect to infrastructure, measure node health, or trigger failover.
      </p>
      <div className="mt-4 overflow-hidden rounded-xl border border-slate-800 bg-[radial-gradient(ellipse_at_center,rgba(8,47,73,0.55),rgba(2,6,23,0.9))]">
        <canvas ref={canvasRef} className="h-56 w-full touch-pan-y" aria-label="Interactive 3D recovery inventory twin; select a node to inspect its details." />
      </div>
      {nodes.length === 0 && (
        <p className="mt-4 rounded-xl border border-dashed border-slate-700 p-4 text-center text-xs text-slate-400">
          {emptyMessage}
        </p>
      )}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {nodes.map((node, index) => {
          const Icon = node.icon;
          const selected = node.id === selectedNode?.id;
          return (
            <button
              key={node.id}
              type="button"
              onClick={() => setSelectedId(node.id)}
              aria-pressed={selected}
              className={`group rounded-xl border p-3 text-left transition hover:-translate-y-0.5 ${
                selected ? "border-cyan-400/60 bg-cyan-500/10" : "border-slate-800 bg-slate-950/60 hover:border-cyan-400/30"
              }`}
              style={{ transform: `perspective(900px) rotateY(${index % 2 === 0 ? "-4deg" : "4deg"}) rotateX(2deg)` }}
            >
              <span className="flex items-center justify-between gap-2">
                <Icon size={16} className="text-cyan-300" />
                <span className="font-mono text-[8px] text-slate-500">{node.kind}</span>
              </span>
              <span className="mt-3 block truncate text-xs font-semibold text-white">{node.name}</span>
              <span className="mt-1 block font-mono text-[9px] text-cyan-200">{node.status}</span>
            </button>
          );
        })}
      </div>
      {selectedNode && (
        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/70 p-3" aria-live="polite">
          <div className="font-mono text-[9px] text-cyan-300">{selectedNode.kind} · {selectedNode.status}</div>
          <p className="mt-1 text-xs text-slate-300">{selectedNode.name}</p>
          <p className="mt-1 text-[10px] leading-5 text-slate-500">{selectedNode.detail}</p>
        </div>
      )}
    </section>
  );
}
