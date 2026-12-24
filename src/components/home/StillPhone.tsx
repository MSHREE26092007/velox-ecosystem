'use client';

import { useEffect, useRef } from 'react';
import { drawScreen, OWNER, SCREEN_HEIGHT, SCREEN_WIDTH, type ScreenId } from '@/lib/home3d/screens';

const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

/** The still picture of the story: a phone drawn in CSS with the story screen, and a Velox card resting on its top. */
export default function StillPhone({ screen }: { screen: ScreenId }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const context = canvasRef.current?.getContext('2d');
    if (context) drawScreen(context, screen);
  }, [screen]);

  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[radial-gradient(closest-side,rgba(16,185,129,0.15),transparent)]">
      <div className="relative aspect-[0.485/1] h-[64%] translate-y-[9%]">
        {/* NFC rings where the card meets the phone */}
        <svg className="absolute left-1/2 top-0 w-[170%] -translate-x-1/2 -translate-y-1/2 overflow-visible" viewBox="0 0 300 110">
          {[0, 1, 2].map((ring) => (
            <ellipse
              key={ring}
              cx="150"
              cy="55"
              rx={46 + ring * 36}
              ry={13 + ring * 11}
              fill="none"
              stroke="#34d399"
              strokeOpacity={0.6 - ring * 0.18}
              strokeWidth="1.4"
            />
          ))}
        </svg>

        {/* the phone */}
        <div className="absolute inset-0 rounded-[15%/7.3%] bg-gradient-to-br from-zinc-500 via-zinc-800 to-zinc-600 p-[1.8%] shadow-[0_50px_90px_-30px_rgba(0,0,0,0.9)]">
          <div className="relative h-full w-full overflow-hidden rounded-[13.7%/6.5%] bg-black p-[3%]">
            <canvas
              ref={canvasRef}
              data-still-screen
              data-screen={screen}
              width={SCREEN_WIDTH}
              height={SCREEN_HEIGHT}
              className="block h-full w-full rounded-[11.3%/5.2%]"
            />
            <div className="absolute inset-0 bg-gradient-to-br from-white/[0.07] via-transparent to-transparent" />
          </div>
        </div>
        <span className="absolute -left-[1.1%] top-[17%] h-[4.5%] w-[1.3%] rounded-l-sm bg-zinc-600" />
        <span className="absolute -left-[1.1%] top-[24%] h-[8%] w-[1.3%] rounded-l-sm bg-zinc-600" />
        <span className="absolute -left-[1.1%] top-[34%] h-[8%] w-[1.3%] rounded-l-sm bg-zinc-600" />
        <span className="absolute -right-[1.1%] top-[26%] h-[12%] w-[1.3%] rounded-r-sm bg-zinc-600" />

        {/* the Velox card, resting on the top of the phone */}
        <svg
          className="absolute bottom-[96%] left-1/2 w-[94%] -translate-x-[42%] -rotate-[11deg] drop-shadow-[0_18px_30px_rgba(0,0,0,0.7)]"
          viewBox="0 0 856 540"
        >
          <defs>
            <linearGradient id="velox-still-card" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#1c1c20" />
              <stop offset="0.55" stopColor="#09090b" />
              <stop offset="1" stopColor="#063b2d" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="848" height="532" rx="46" fill="url(#velox-still-card)" stroke="#10b981" strokeOpacity="0.55" strokeWidth="5" />
          <text x="66" y="128" fill="#fafafa" fontFamily={FONT} fontSize="70" fontWeight="800" letterSpacing="12">
            VELOX
          </text>
          <text x="68" y="178" fill="#34d399" fontFamily={FONT} fontSize="28" fontWeight="700" letterSpacing="9">
            CONNECT
          </text>
          {[0, 1, 2].map((arc) => (
            <path
              key={arc}
              d={`M ${716 + arc * 26} ${222 - arc * 30} a ${60 + arc * 36} ${60 + arc * 36} 0 0 1 0 ${96 + arc * 60}`}
              fill="none"
              stroke="#34d399"
              strokeWidth="14"
              strokeLinecap="round"
              strokeOpacity={0.95 - arc * 0.2}
            />
          ))}
          <rect x="66" y="252" width="104" height="80" rx="16" fill="#a1a1aa" />
          <rect x="74" y="260" width="88" height="64" rx="12" fill="#d4d4d8" />
          <text x="66" y="458" fill="#e4e4e7" fontFamily={FONT} fontSize="38" fontWeight="600">
            {OWNER.name}
          </text>
          <text x="66" y="498" fill="#a1a1aa" fontFamily={FONT} fontSize="24" fontWeight="500">
            {`${OWNER.role} · ${OWNER.business}, ${OWNER.city}`}
          </text>
        </svg>
      </div>
    </div>
  );
}
