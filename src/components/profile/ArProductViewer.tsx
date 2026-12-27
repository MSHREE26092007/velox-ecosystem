'use client';

import { useEffect, useRef, useState } from 'react';
import { Box, RotateCw, Smartphone, Sparkles } from 'lucide-react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

type Finish = 'obsidian' | 'emerald' | 'gold';

const FINISHES: Record<Finish, { label: string; color: string; metalness: number; roughness: number; accent: string }> = {
  obsidian: { label: 'Matte Black', color: '#141418', metalness: 0.72, roughness: 0.35, accent: '#34d399' },
  emerald: { label: 'Emerald Glass', color: '#064e3b', metalness: 0.55, roughness: 0.2, accent: '#6ee7b7' },
  gold: { label: 'Brushed Gold', color: '#926c15', metalness: 0.9, roughness: 0.28, accent: '#fbbf24' },
};

export function ArProductViewer({
  name,
  business,
  price,
  imageUrl,
  demoUrl,
}: {
  name: string;
  business: string;
  price: number;
  imageUrl: string | null;
  demoUrl: string | null;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [finish, setFinish] = useState<Finish>('obsidian');
  const [autoSpin, setAutoSpin] = useState(true);
  const [status, setStatus] = useState<string>('');
  const finishRef = useRef<Finish>(finish);
  const spinRef = useRef(autoSpin);

  finishRef.current = finish;
  spinRef.current = autoSpin;

  const isGlb = Boolean(demoUrl && /\.(glb|gltf)(\?|$)/i.test(demoUrl));
  const isUsdz = Boolean(demoUrl && /\.usdz(\?|$)/i.test(demoUrl));
  const androidSceneViewerUrl =
    isGlb && demoUrl
      ? `intent://arvr.google.com/scene-viewer/1.0?file=${encodeURIComponent(demoUrl)}&mode=ar_preferred#Intent;scheme=https;package=com.google.ar.core;action=android.intent.action.VIEW;end;`
      : null;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const width = el.clientWidth || 360;
    const height = Math.max(360, Math.min(500, Math.round(window.innerHeight * 0.54)));

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 100);
    camera.position.set(0, 0.4, 4.4);

    scene.add(new THREE.AmbientLight('#ffffff', 0.9));
    const key = new THREE.DirectionalLight('#ffffff', 1.8);
    key.position.set(3, 5, 4);
    const rim = new THREE.DirectionalLight('#34d399', 1.6);
    rim.position.set(-4, 2, -3);
    scene.add(key, rim);

    const group = new THREE.Group();
    scene.add(group);

    let cardMat: THREE.MeshStandardMaterial | null = null;
    let ringMat: THREE.MeshBasicMaterial | null = null;
    let raf = 0;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let rotY = 0.25;
    let rotX = 0.12;

    if (isGlb && demoUrl) {
      setStatus('Loading 3D GLB model...');
      const loader = new GLTFLoader();
      loader.load(
        demoUrl,
        (gltf) => {
          const model = gltf.scene;
          const box = new THREE.Box3().setFromObject(model);
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z) || 1;
          model.scale.setScalar(2.2 / maxDim);
          model.position.sub(center.multiplyScalar(2.2 / maxDim));
          group.add(model);
          setStatus('Interactive GLB model loaded — drag to rotate');
        },
        undefined,
        () => {
          setStatus('Could not load remote GLB — showing 3D Velox preview');
        },
      );
    } else {
      // Procedural sleek 3D NFC card & product pedestal
      const bodyGeo = new THREE.BoxGeometry(2.35, 1.48, 0.08);
      cardMat = new THREE.MeshStandardMaterial({
        color: FINISHES.obsidian.color,
        metalness: FINISHES.obsidian.metalness,
        roughness: FINISHES.obsidian.roughness,
      });
      const body = new THREE.Mesh(bodyGeo, cardMat);
      group.add(body);

      // Canvas face label texture
      const faceCanvas = document.createElement('canvas');
      faceCanvas.width = 512;
      faceCanvas.height = 320;
      const fctx = faceCanvas.getContext('2d');
      if (fctx) {
        fctx.fillStyle = '#09090b';
        fctx.fillRect(0, 0, 512, 320);
        fctx.strokeStyle = '#34d399';
        fctx.lineWidth = 6;
        fctx.strokeRect(14, 14, 484, 292);
        fctx.fillStyle = '#34d399';
        fctx.font = 'bold 20px sans-serif';
        fctx.fillText('VELOX 3D SHOWCASE', 36, 56);
        fctx.fillStyle = '#ffffff';
        fctx.font = 'bold 34px sans-serif';
        fctx.fillText(name.slice(0, 22), 36, 150);
        fctx.fillStyle = '#a1a1aa';
        fctx.font = '22px sans-serif';
        fctx.fillText(business.slice(0, 28), 36, 192);
        fctx.fillStyle = '#fbbf24';
        fctx.font = 'bold 30px monospace';
        fctx.fillText(`₹${price.toLocaleString('en-IN')}`, 36, 260);
      }
      const faceTex = new THREE.CanvasTexture(faceCanvas);
      faceTex.colorSpace = THREE.SRGBColorSpace;
      const frontPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(2.2, 1.35),
        new THREE.MeshBasicMaterial({ map: faceTex }),
      );
      frontPlane.position.z = 0.044;
      group.add(frontPlane);

      if (imageUrl) {
        const texLoader = new THREE.TextureLoader();
        texLoader.setCrossOrigin('anonymous');
        texLoader.load(imageUrl, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          const backImg = new THREE.Mesh(
            new THREE.PlaneGeometry(1.3, 1.3),
            new THREE.MeshBasicMaterial({ map: tex }),
          );
          backImg.rotation.y = Math.PI;
          backImg.position.z = -0.045;
          group.add(backImg);
        });
      }

      ringMat = new THREE.MeshBasicMaterial({ color: '#34d399', transparent: true, opacity: 0.45 });
      const halo = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.018, 12, 64), ringMat);
      halo.rotation.x = Math.PI * 0.46;
      halo.position.y = -0.95;
      group.add(halo);
    }

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      rotY += (e.clientX - lastX) * 0.012;
      rotX = Math.max(-0.9, Math.min(0.9, rotX + (e.clientY - lastY) * 0.01));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onUp = () => {
      dragging = false;
    };

    const canvas = renderer.domElement;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    let last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!dragging && spinRef.current) rotY += dt * 0.45;
      group.rotation.y = rotY;
      group.rotation.x = rotX;
      if (cardMat && ringMat) {
        const f = FINISHES[finishRef.current];
        cardMat.color.set(f.color);
        cardMat.metalness = f.metalness;
        cardMat.roughness = f.roughness;
        ringMat.color.set(f.accent);
      }
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      renderer.dispose();
    };
  }, [name, business, price, imageUrl, demoUrl, isGlb]);

  return (
    <div className="space-y-4">
      <div
        ref={containerRef}
        className="w-full overflow-hidden rounded-3xl border border-emerald-500/30 bg-[radial-gradient(circle_at_50%_40%,rgba(16,185,129,0.18),rgba(9,9,11,0.95))] shadow-2xl"
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(FINISHES) as Finish[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setFinish(key)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${finish === key ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200' : 'border-zinc-700 bg-zinc-900 text-zinc-400'}`}
            >
              {FINISHES[key].label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setAutoSpin((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-300"
        >
          <RotateCw className={`h-3.5 w-3.5 ${autoSpin ? 'text-emerald-400' : ''}`} />
          {autoSpin ? 'Auto-Rotate On' : 'Paused'}
        </button>
      </div>
      {status ? <p className="text-xs text-zinc-400">{status}</p> : null}
      <div className="flex flex-wrap gap-2">
        {isUsdz && demoUrl ? (
          <a rel="ar" href={demoUrl} className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-bold text-zinc-950">
            <Smartphone className="h-4 w-4" />
            Open in iPhone AR Quick Look
          </a>
        ) : null}
        {androidSceneViewerUrl ? (
          <a href={androidSceneViewerUrl} className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-zinc-950">
            <Box className="h-4 w-4" />
            View in Android AR
          </a>
        ) : null}
        {!isUsdz && !isGlb ? (
          <p className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3.5 py-2 text-xs text-zinc-400">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            Drag to rotate in 3D. Upload a <code className="text-white">.glb</code> or <code className="text-white">.usdz</code> URL on this product&apos;s Demo URL field to launch native mobile AR.
          </p>
        ) : null}
      </div>
    </div>
  );
}
