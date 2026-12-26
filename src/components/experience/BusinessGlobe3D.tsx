'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Globe2, MapPin } from 'lucide-react';

export interface GlobePin {
  id: string;
  label: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
  kind: 'hq' | 'client' | 'partner' | 'event';
}

function latLngToVec3(lat: number, lng: number, radius: number): THREE.Vector3 {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lng + 180) * Math.PI) / 180;
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

export function BusinessGlobe3D({ pins }: { pins: GlobePin[] }) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    const host = mountRef.current;
    if (!host) return;
    let frameId = 0;
    let renderer: THREE.WebGLRenderer | null = null;

    try {
      const width = host.clientWidth || 320;
      const height = 280;
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
      camera.position.z = 3.2;

      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      host.innerHTML = '';
      host.appendChild(renderer.domElement);

      const group = new THREE.Group();
      scene.add(group);

      // Dark obsidian core sphere
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(1.0, 32, 32),
        new THREE.MeshBasicMaterial({ color: 0x0a0a0c })
      );
      group.add(core);

      // Subtle gold latitude/longitude wireframe
      const wire = new THREE.Mesh(
        new THREE.SphereGeometry(1.008, 24, 16),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, wireframe: true, transparent: true, opacity: 0.22 })
      );
      group.add(wire);

      // Equatorial gold halo
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(1.26, 0.008, 8, 64),
        new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.45 })
      );
      halo.rotation.x = Math.PI / 2.25;
      group.add(halo);

      // Glowing pins for real business locations
      const effectivePins = pins.length > 0 ? pins : [{ id: 'hq', label: 'India Hub', city: 'Chennai', country: 'India', lat: 13.0827, lng: 80.2707, kind: 'hq' as const }];
      for (const pin of effectivePins) {
        const pos = latLngToVec3(pin.lat, pin.lng, 1.035);
        const color = pin.kind === 'hq' ? 0xfbbf24 : pin.kind === 'partner' ? 0x38bdf8 : pin.kind === 'event' ? 0xf472b6 : 0x34d399;
        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(pin.kind === 'hq' ? 0.048 : 0.036, 12, 12),
          new THREE.MeshBasicMaterial({ color })
        );
        dot.position.copy(pos);
        group.add(dot);
      }

      let dragging = false;
      let prevX = 0;
      let prevY = 0;
      const onDown = (e: PointerEvent) => { dragging = true; prevX = e.clientX; prevY = e.clientY; };
      const onMove = (e: PointerEvent) => {
        if (!dragging) return;
        group.rotation.y += (e.clientX - prevX) * 0.008;
        group.rotation.x = Math.max(-0.9, Math.min(0.9, group.rotation.x + (e.clientY - prevY) * 0.006));
        prevX = e.clientX;
        prevY = e.clientY;
      };
      const onUp = () => { dragging = false; };
      const dom = renderer.domElement;
      dom.style.cursor = 'grab';
      dom.addEventListener('pointerdown', onDown);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);

      const render = () => {
        frameId = requestAnimationFrame(render);
        if (!dragging) group.rotation.y += 0.004;
        renderer?.render(scene, camera);
      };
      render();

      return () => {
        cancelAnimationFrame(frameId);
        dom.removeEventListener('pointerdown', onDown);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        renderer?.dispose();
      };
    } catch {
      setWebglError(true);
      renderer?.dispose();
    }
  }, [pins]);

  return (
    <div className="rounded-3xl border border-amber-500/30 bg-gradient-to-b from-zinc-950 to-black p-4 shadow-2xl">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
        <Globe2 className="h-4 w-4" />
        Interactive 3D Business Globe
      </div>
      {webglError ? (
        <div className="my-4 rounded-2xl border border-zinc-800 bg-zinc-950 p-6 text-center text-xs text-zinc-400">
          3D WebGL unavailable on this device — showing connected cities below.
        </div>
      ) : (
        <div ref={mountRef} className="my-2 h-[280px] w-full overflow-hidden rounded-2xl" />
      )}
      <div className="flex flex-wrap gap-1.5 text-[11px]">
        {pins.length === 0 ? (
          <span className="text-zinc-500">Add cities in Identity tab to plot your global network.</span>
        ) : (
          pins.map((p) => (
            <span key={p.id} className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-amber-100">
              <MapPin className="h-3 w-3 text-amber-400" />
              {p.label} ({p.city})
            </span>
          ))
        )}
      </div>
    </div>
  );
}
