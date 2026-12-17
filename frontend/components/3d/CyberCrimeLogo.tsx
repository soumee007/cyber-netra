"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ShieldCheck } from "lucide-react";
import * as THREE from "three";
import { CYBER_EARTH_TEXTURE_URL } from "./CyberEarth";

export default function CyberCrimeLogo() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [graphicsError, setGraphicsError] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch (error) {
      console.error("Unable to initialize the 3D cyber defence emblem.", error);
      setGraphicsError(true);
      return;
    }

    setGraphicsError(false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x020817, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 40);
    camera.position.set(0, 0, 5.2);
    scene.add(new THREE.AmbientLight(0xbdeeff, 1.25));

    const globe = new THREE.Group();
    globe.position.z = -0.72;
    scene.add(globe);
    const earthTexture = new THREE.TextureLoader().load(CYBER_EARTH_TEXTURE_URL);
    earthTexture.colorSpace = THREE.SRGBColorSpace;
    globe.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(1.28, 64, 48),
        new THREE.MeshStandardMaterial({
          map: earthTexture,
          emissive: 0x0b2947,
          emissiveIntensity: 0.24,
          metalness: 0.18,
          roughness: 0.72,
        })
      )
    );
    globe.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(1.3, 48, 32),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          wireframe: true,
          transparent: true,
          opacity: 0.18,
        })
      )
    );
    globe.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(1.34, 48, 32),
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.11,
          side: THREE.BackSide,
        })
      )
    );

    const toGlobePoint = (latitude: number, longitude: number, radius: number) => {
      const phi = (90 - latitude) * (Math.PI / 180);
      const theta = (longitude + 180) * (Math.PI / 180);
      return new THREE.Vector3(
        -(radius * Math.sin(phi) * Math.cos(theta)),
        radius * Math.cos(phi),
        radius * Math.sin(phi) * Math.sin(theta)
      );
    };
    const networkNodes = [
      { latitude: 42, longitude: -104 },
      { latitude: 13, longitude: -72 },
      { latitude: 49, longitude: 12 },
      { latitude: 8, longitude: 38 },
      { latitude: 32, longitude: 82 },
      { latitude: -18, longitude: 132 },
    ];
    const networkNodeGeometry = new THREE.SphereGeometry(0.035, 12, 12);
    const networkNodeMaterial = new THREE.MeshBasicMaterial({ color: 0x80eaff });
    const routeMaterial = new THREE.LineBasicMaterial({
      color: 0x55d5ff,
      transparent: true,
      opacity: 0.42,
    });
    const routePairs: [number, number][] = [[0, 2], [1, 3], [2, 4], [4, 5]];
    for (const [startIndex, endIndex] of routePairs) {
      const start = networkNodes[startIndex];
      const end = networkNodes[endIndex];
      if (!start || !end) continue;

      const from = toGlobePoint(start.latitude, start.longitude, 1.3);
      const to = toGlobePoint(end.latitude, end.longitude, 1.3);
      const control = from.clone().add(to).normalize().multiplyScalar(1.55);
      const points = new THREE.QuadraticBezierCurve3(from, control, to).getPoints(32);
      globe.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), routeMaterial));
    }
    for (const node of networkNodes) {
      const marker = new THREE.Mesh(networkNodeGeometry, networkNodeMaterial);
      marker.position.copy(toGlobePoint(node.latitude, node.longitude, 1.31));
      globe.add(marker);
    }

    const equator = new THREE.Mesh(
      new THREE.TorusGeometry(1.305, 0.008, 8, 128),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.46 })
    );
    equator.rotation.x = Math.PI / 2;
    globe.add(equator);

    const cyanLight = new THREE.PointLight(0xa855f7, 2.8);
    cyanLight.position.set(2.5, 2, 4);
    scene.add(cyanLight);
    const violetLight = new THREE.PointLight(0x8b5cf6, 2);
    violetLight.position.set(-3, -1.5, 2);
    scene.add(violetLight);

    const emblem = new THREE.Group();
    emblem.position.z = 0.52;
    emblem.scale.setScalar(0.78);
    scene.add(emblem);

    const shieldShape = new THREE.Shape();
    shieldShape.moveTo(0, 1.28);
    shieldShape.lineTo(0.9, 0.94);
    shieldShape.lineTo(0.76, -0.08);
    shieldShape.quadraticCurveTo(0.62, -0.84, 0, -1.24);
    shieldShape.quadraticCurveTo(-0.62, -0.84, -0.76, -0.08);
    shieldShape.lineTo(-0.9, 0.94);
    shieldShape.closePath();

    const shieldGeometry = new THREE.ExtrudeGeometry(shieldShape, {
      depth: 0.18,
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 1,
      bevelSize: 0.045,
      bevelThickness: 0.05,
    });
    const shield = new THREE.Mesh(
      shieldGeometry,
      new THREE.MeshPhysicalMaterial({
        color: 0x21133f,
        emissive: 0x6d28d9,
        emissiveIntensity: 0.46,
        metalness: 0.72,
        roughness: 0.27,
        clearcoat: 0.85,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      })
    );
    emblem.add(shield);

    const shieldEdges = new THREE.LineSegments(
      new THREE.EdgesGeometry(shieldGeometry, 18),
      new THREE.LineBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.78 })
    );
    emblem.add(shieldEdges);

    const lockShackle = new THREE.Mesh(
      new THREE.TorusGeometry(0.19, 0.045, 12, 32, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0xd8b4fe, emissive: 0x7e22ce, emissiveIntensity: 0.9, metalness: 0.72, roughness: 0.25 })
    );
    lockShackle.position.set(0, 0.12, 0.27);
    emblem.add(lockShackle);

    const lockBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.43, 0.13),
      new THREE.MeshStandardMaterial({ color: 0x4c1d95, emissive: 0x7e22ce, emissiveIntensity: 0.7, metalness: 0.66, roughness: 0.3 })
    );
    lockBody.position.set(0, -0.16, 0.29);
    emblem.add(lockBody);

    const keyhole = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.095, 1),
      new THREE.MeshBasicMaterial({ color: 0xf3e8ff })
    );
    keyhole.position.set(0, -0.17, 0.38);
    emblem.add(keyhole);

    const orbitGroup = new THREE.Group();
    scene.add(orbitGroup);
    const orbitOne = new THREE.Mesh(
      new THREE.TorusGeometry(1.55, 0.009, 8, 120),
      new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.58 })
    );
    orbitOne.scale.set(1.08, 0.62, 1);
    orbitOne.rotation.set(0.78, 0.18, 0.25);
    orbitGroup.add(orbitOne);
    const orbitTwo = new THREE.Mesh(
      new THREE.TorusGeometry(1.38, 0.006, 8, 120),
      new THREE.MeshBasicMaterial({ color: 0x8b5cf6, transparent: true, opacity: 0.42 })
    );
    orbitTwo.scale.set(0.72, 1.04, 1);
    orbitTwo.rotation.set(0.24, 0.72, -0.35);
    orbitGroup.add(orbitTwo);

    const nodeGeometry = new THREE.SphereGeometry(0.045, 12, 12);
    for (let index = 0; index < 8; index += 1) {
      const angle = (index / 8) * Math.PI * 2;
      const node = new THREE.Mesh(
        nodeGeometry,
        new THREE.MeshBasicMaterial({ color: index % 2 === 0 ? 0xc084fc : 0x67e8f9 })
      );
      node.position.set(Math.cos(angle) * 1.52, Math.sin(angle) * 0.92, 0);
      orbitGroup.add(node);
    }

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

    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let motionAllowed = !motionPreference.matches;
    const updateMotion = () => {
      motionAllowed = !motionPreference.matches;
    };
    motionPreference.addEventListener("change", updateMotion);

    let frameId = 0;
    const renderFrame = (time: number) => {
      const seconds = time / 1000;
      globe.rotation.y = -Math.PI / 2 + seconds * 0.09;
      globe.rotation.x = Math.sin(seconds * 0.16) * 0.035;
      emblem.rotation.y = Math.sin(seconds * 0.42) * 0.16;
      emblem.rotation.x = Math.sin(seconds * 0.3) * 0.035;
      orbitGroup.rotation.z = seconds * 0.12;
      renderer.render(scene, camera);
      if (motionAllowed) frameId = window.requestAnimationFrame(renderFrame);
    };
    if (motionAllowed) frameId = window.requestAnimationFrame(renderFrame);
    else renderer.render(scene, camera);

    return () => {
      window.cancelAnimationFrame(frameId);
      motionPreference.removeEventListener("change", updateMotion);
      resizeObserver.disconnect();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
      renderer.dispose();
      earthTexture.dispose();
    };
  }, []);

  return (
    <div className="trustrail-hero-art cyber-logo-stage">
      <div className="cyber-logo-orb">
        {graphicsError ? (
          <div className="cyber-logo-fallback" aria-label="Cyber defence shield logo">
            <ShieldCheck size={72} strokeWidth={1.2} />
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            className="h-full w-full"
            aria-label="Animated 3D Earth with an illuminated Cyber NETRA shield and illustrative network routes."
          />
        )}
        <Image
          src="/cyber-netra/images/vajra-netra-emblem.png"
          alt="Cyber NETRA"
          width={2048}
          height={832}
          priority
          className="cyber-logo-wordmark"
        />
      </div>
      <span className="cyber-logo-label cyber-logo-label-top">CYBER THREAT DEFENCE</span>
      <span className="cyber-logo-label cyber-logo-label-bottom">VISUAL ONLY</span>
    </div>
  );
}
