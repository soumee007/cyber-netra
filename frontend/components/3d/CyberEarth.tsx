"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";

export interface GlobeEventNode {
  id: string;
  region: string;
  country: string;
  lat: number;
  lng: number;
  event_type: string;
  severity: string;
  status: string;
  description: string;
}

const EMPTY_EVENTS: GlobeEventNode[] = [];
const worldMapSvg = `
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="512" viewBox="0 0 1024 512">
  <defs>
    <linearGradient id="ocean" x2="0" y2="1"><stop stop-color="#153d67"/><stop offset="1" stop-color="#071a33"/></linearGradient>
    <linearGradient id="land" x2="0.8" y2="1"><stop stop-color="#75d9bf"/><stop offset="1" stop-color="#168878"/></linearGradient>
    <pattern id="grid" width="64" height="64" patternUnits="userSpaceOnUse"><path d="M64 0H0V64" fill="none" stroke="#6bc8ed" stroke-opacity=".15" stroke-width="1"/></pattern>
  </defs>
  <rect width="1024" height="512" fill="url(#ocean)"/><rect width="1024" height="512" fill="url(#grid)"/>
  <g fill="url(#land)" stroke="#b6ffe5" stroke-opacity=".55" stroke-width="2">
    <path d="M92 88l34-29 36 7 12-15 45 13 13 23 37 10 17 26-18 17-28-6-15 23-25 5-12 30-24 13-7 32-28 14-11-18-27-4-10-25-30-15-6-30-24-11 13-28-7-17 26-15z"/>
    <path d="M250 232l27-14 28 11 8 24 20 18-3 35-18 27-4 42-19 38-20 41-17-20-4-42-17-24-1-40-18-20 11-30-10-28z"/>
    <path d="M450 119l28-18 31 5 17 16 31 2 15 21-20 14-24-4-17 15-26-5-14 15-20-10-5-21-19-9 2-17z"/>
    <path d="M475 190l31-13 30 12 23 31-9 37-22 24-9 47-20 42-18 20-15-29-3-38-21-26 8-39-15-25 15-25z"/>
    <path d="M548 105l50-22 55 5 26 19 63-3 39 22 58 2 35 27-23 23-46-5-27 21-41-10-29 16-36-14-26 13-27-21-39 4-23-23-38-3-13-25-25-7-7-24z"/>
    <path d="M703 235l26-16 31 8 13 24-16 20-32-3-20-13z"/>
    <path d="M784 322l31-15 38 7 24 24-11 28-33 10-39-15-20-20z"/>
    <path d="M911 180l20-13 18 9 2 24-18 11-20-10z"/>
  </g>
  <g fill="none" stroke="#c3fff0" stroke-opacity=".22" stroke-width="2"><path d="M0 256h1024M0 128h1024M0 384h1024"/><path d="M256 0v512M512 0v512M768 0v512"/></g>
</svg>`;
export const CYBER_EARTH_TEXTURE_URL = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(worldMapSvg)}`;
const worldMapTextureUrl = CYBER_EARTH_TEXTURE_URL;

function latLngToVec3(lat: number, lng: number, radius: number): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -(radius * Math.sin(phi) * Math.cos(theta)),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

function buildArc(start: GlobeEventNode, end: GlobeEventNode): THREE.Vector3[] {
  const from = latLngToVec3(start.lat, start.lng, 1).normalize();
  const to = latLngToVec3(end.lat, end.lng, 1).normalize();
  const points: THREE.Vector3[] = [];

  for (let step = 0; step <= 32; step += 1) {
    const progress = step / 32;
    points.push(from.clone().lerp(to, progress).normalize().multiplyScalar(1.68 + Math.sin(progress * Math.PI) * 0.18));
  }

  return points;
}

export default function CyberEarth({
  events = EMPTY_EVENTS,
  selectedId,
  onSelect,
  enabled = true,
  heightClass = "h-[430px]",
}: {
  events?: GlobeEventNode[];
  selectedId?: string;
  onSelect?: (event: GlobeEventNode) => void;
  enabled?: boolean;
  heightClass?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const selectedIdRef = useRef(selectedId);
  const onSelectRef = useRef(onSelect);
  const [motionAllowed, setMotionAllowed] = useState(true);
  const [graphicsError, setGraphicsError] = useState(false);

  selectedIdRef.current = selectedId;
  onSelectRef.current = onSelect;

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
      console.error("Unable to initialize the 3D Earth renderer.", error);
      setGraphicsError(true);
      return;
    }

    setGraphicsError(false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 100);
    camera.position.set(0, 0.55, 4.9);
    scene.add(new THREE.AmbientLight(0xb9e8ff, 1.1));

    const cyanLight = new THREE.PointLight(0x8de5ff, 2.2);
    cyanLight.position.set(6, 4, 6);
    scene.add(cyanLight);
    const violetLight = new THREE.PointLight(0x8b75ff, 1.3);
    violetLight.position.set(-6, -4, -5);
    scene.add(violetLight);

    const earthGroup = new THREE.Group();
    scene.add(earthGroup);
    const texture = new THREE.TextureLoader().load(worldMapTextureUrl);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(1.65, 64, 64),
      new THREE.MeshStandardMaterial({ map: texture, roughness: 0.88, metalness: 0.08 })
    );
    earthGroup.add(earth);

    const grid = new THREE.Mesh(
      new THREE.SphereGeometry(1.67, 48, 48),
      new THREE.MeshBasicMaterial({ color: 0x65d9ff, wireframe: true, transparent: true, opacity: 0.1 })
    );
    earthGroup.add(grid);

    const atmosphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.76, 48, 48),
      new THREE.MeshBasicMaterial({ color: 0x2a9ce9, transparent: true, opacity: 0.08, side: THREE.BackSide })
    );
    earthGroup.add(atmosphere);

    const orbit = new THREE.Mesh(
      new THREE.TorusGeometry(2, 0.008, 8, 160),
      new THREE.MeshBasicMaterial({ color: 0x55d5ff, transparent: true, opacity: 0.55 })
    );
    orbit.rotation.set(0.42, 0.1, -0.3);
    earthGroup.add(orbit);

    const routePairs: [number, number][] = [[0, 1], [1, 2], [2, 6], [3, 7], [5, 8], [6, 11]];
    for (const [fromIndex, toIndex] of routePairs) {
      const start = events[fromIndex];
      const end = events[toIndex];
      if (!start || !end) continue;
      const route = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(buildArc(start, end)),
        new THREE.LineBasicMaterial({ color: 0x69e8ee, transparent: true, opacity: 0.48 })
      );
      earthGroup.add(route);
    }

    const markerMeshes: { mesh: THREE.Mesh; event: GlobeEventNode }[] = [];
    for (const event of events) {
      const color = event.severity.toLowerCase() === "high"
        ? 0xff6e7c
        : event.status === "AVAILABLE"
          ? 0x65e8c3
          : 0xa78bfa;
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.064, 16, 16),
        new THREE.MeshBasicMaterial({ color })
      );
      marker.position.copy(latLngToVec3(event.lat, event.lng, 1.7));
      marker.userData.eventId = event.id;
      earthGroup.add(marker);

      const glow = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 12, 12),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, depthWrite: false })
      );
      glow.position.copy(marker.position);
      earthGroup.add(glow);
      markerMeshes.push({ mesh: marker, event });
    }

    const particlePositions: number[] = [];
    for (let index = 0; index < 280; index += 1) {
      const angle = index * 0.42;
      const latitude = Math.sin(index * 0.19) * Math.PI * 0.45;
      const radius = 2.25 + (index % 7) * 0.08;
      particlePositions.push(
        radius * Math.cos(angle) * Math.cos(latitude),
        radius * Math.sin(latitude),
        radius * Math.sin(angle) * Math.cos(latitude)
      );
    }
    const particlesGeometry = new THREE.BufferGeometry();
    particlesGeometry.setAttribute("position", new THREE.Float32BufferAttribute(particlePositions, 3));
    const particles = new THREE.Points(
      particlesGeometry,
      new THREE.PointsMaterial({ size: 0.025, color: 0x9cecff, transparent: true, opacity: 0.72, sizeAttenuation: true })
    );
    earthGroup.add(particles);

    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      const width = Math.max(bounds.width, 1);
      const height = Math.max(bounds.height, 1);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    resize();

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerStart: { x: number; y: number } | null = null;
    let moved = false;
    let animationFrame = 0;
    let previousTime = 0;

    const onPointerDown = (event: PointerEvent) => {
      pointerStart = { x: event.clientX, y: event.clientY };
      moved = false;
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = "grabbing";
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!pointerStart) return;
      const deltaX = event.clientX - pointerStart.x;
      const deltaY = event.clientY - pointerStart.y;
      if (Math.abs(deltaX) + Math.abs(deltaY) > 3) moved = true;
      earthGroup.rotation.y += deltaX * 0.006;
      earthGroup.rotation.x = THREE.MathUtils.clamp(earthGroup.rotation.x + deltaY * 0.006, -0.85, 0.85);
      pointerStart = { x: event.clientX, y: event.clientY };
    };
    const onPointerUp = (event: PointerEvent) => {
      if (!moved) {
        const bounds = canvas.getBoundingClientRect();
        pointer.set(
          ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
          -((event.clientY - bounds.top) / bounds.height) * 2 + 1
        );
        raycaster.setFromCamera(pointer, camera);
        const hit = raycaster.intersectObjects(markerMeshes.map(({ mesh }) => mesh), false)[0];
        const selected = hit && markerMeshes.find(({ mesh }) => mesh === hit.object);
        if (selected) onSelectRef.current?.(selected.event);
      }
      pointerStart = null;
      canvas.style.cursor = "grab";
    };

    canvas.style.cursor = "grab";
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);

    const render = (time: number) => {
      const delta = previousTime ? Math.min((time - previousTime) / 1000, 0.05) : 0;
      previousTime = time;
      if (motionAllowed && !pointerStart) earthGroup.rotation.y += delta * 0.055;
      for (const { mesh, event } of markerMeshes) {
        mesh.scale.setScalar(event.id === selectedIdRef.current ? 1.4 : 1);
      }
      renderer.render(scene, camera);
      animationFrame = window.requestAnimationFrame(render);
    };
    animationFrame = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
      texture.dispose();
      renderer.dispose();
    };
  }, [enabled, events, motionAllowed]);

  if (!enabled || graphicsError) {
    return (
      <div className={`${heightClass} w-full rounded-2xl glass-panel flex items-center justify-center p-6 text-center`}>
        <p className="max-w-md text-sm text-slate-300">
          {graphicsError
            ? "3D rendering is unavailable in this browser. Use the accessible environment list to explore every platform area."
            : "3D rendering is paused. Use the accessible environment list to explore every platform area."}
        </p>
      </div>
    );
  }

  return <div className={`${heightClass} w-full overflow-hidden rounded-2xl relative`}><canvas ref={canvasRef} aria-label="Interactive 3D Earth with selectable platform environments" /></div>;
}
