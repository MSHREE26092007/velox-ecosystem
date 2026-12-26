/**
 * Ambient 3D floating Velox NFC cards rendered purely with GPU-accelerated CSS 3D transforms.
 * Keeps Android Chrome Web NFC fast and responsive while adding depth behind glass panels.
 */
export function FloatingNfcCards({ variant = 'studio' }: { variant?: 'studio' | 'profile' }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Subtle ambient glow pools */}
      <div className="absolute -left-24 top-16 h-80 w-80 rounded-full bg-emerald-500/10 blur-[110px]" />
      <div className="absolute -right-24 top-1/3 h-96 w-96 rounded-full bg-cyan-500/10 blur-[120px]" />
      <div className="absolute bottom-10 left-1/3 h-72 w-72 rounded-full bg-emerald-600/10 blur-[120px]" />

      {/* 3D perspective stage */}
      <div className="velox-float-stage absolute inset-0">
        {/* Card 1: Top-right Obsidian Emerald */}
        <div
          className={`velox-nfc-float-1 absolute right-[-3.5rem] top-[7%] w-[210px] sm:right-[2%] sm:w-[270px] lg:right-[3%] lg:w-[300px] ${
            variant === 'profile' ? 'opacity-[0.34] sm:opacity-[0.42]' : 'opacity-[0.26] sm:opacity-[0.34]'
          }`}
        >
          <div className="relative aspect-[1.586] rounded-2xl border border-emerald-400/35 bg-gradient-to-br from-zinc-800/95 via-zinc-950/95 to-emerald-950/90 p-4 shadow-[0_24px_60px_-15px_rgba(16,185,129,0.3)] sm:p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-black tracking-[0.22em] text-white sm:text-base">VELOX</p>
                <p className="text-[9px] font-semibold tracking-[0.34em] text-emerald-400">CONNECT</p>
              </div>
              <svg viewBox="0 0 24 24" className="h-5 w-5 text-emerald-300/90 sm:h-6 sm:w-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
                <path d="M8.5 16.5a6.4 6.4 0 0 1 0-9" />
                <path d="M12 19a10 10 0 0 1 0-14" />
                <path d="M15.5 21a13.5 13.5 0 0 1 0-18" />
              </svg>
            </div>
            <div className="mt-4 h-7 w-9 rounded-md border border-amber-300/40 bg-gradient-to-br from-amber-200/50 via-amber-400/30 to-amber-600/20 sm:mt-6 sm:h-8 sm:w-11" />
            <div className="absolute bottom-3.5 left-4 right-4 flex items-center justify-between text-[9px] font-mono tracking-widest text-zinc-400/80 sm:bottom-4 sm:left-5 sm:right-5">
              <span>NTAG • 13.56MHz</span>
              <span className="text-emerald-300/80">NFC</span>
            </div>
            <div className="pointer-events-none absolute inset-0 rounded-2xl bg-gradient-to-tr from-transparent via-white/[0.06] to-transparent" />
          </div>
        </div>

        {/* Card 2: Left-side Stealth Titanium */}
        <div
          className={`velox-nfc-float-2 absolute left-[-4rem] top-[44%] w-[190px] sm:left-[1%] sm:w-[240px] lg:left-[2%] lg:w-[270px] ${
            variant === 'profile' ? 'opacity-[0.3] sm:opacity-[0.38]' : 'opacity-[0.22] sm:opacity-[0.28]'
          }`}
        >
          <div className="relative aspect-[1.586] rounded-2xl border border-cyan-400/30 bg-gradient-to-br from-slate-800/90 via-zinc-950/95 to-cyan-950/85 p-4 shadow-[0_24px_55px_-15px_rgba(34,211,238,0.22)] sm:p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-black tracking-[0.22em] text-zinc-100 sm:text-sm">VELOX</p>
                <p className="text-[8px] font-semibold tracking-[0.32em] text-cyan-300">SMART CARD</p>
              </div>
              <svg viewBox="0 0 24 24" className="h-5 w-5 text-cyan-300/80" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
                <path d="M8.5 16.5a6.4 6.4 0 0 1 0-9" />
                <path d="M12 19a10 10 0 0 1 0-14" />
                <path d="M15.5 21a13.5 13.5 0 0 1 0-18" />
              </svg>
            </div>
            <div className="absolute bottom-3.5 left-4 right-4 flex items-center justify-between text-[9px] font-mono text-zinc-400/75 sm:bottom-4 sm:left-5 sm:right-5">
              <span>TAP TO CONNECT</span>
              <span className="h-2.5 w-2.5 rounded-full bg-cyan-400/60" />
            </div>
            <div className="pointer-events-none absolute inset-0 rounded-2xl bg-gradient-to-tr from-transparent via-cyan-200/[0.06] to-transparent" />
          </div>
        </div>

        {/* Card 3: Bottom-right Glass/Carbon (slightly blurred for depth) */}
        <div
          className={`velox-nfc-float-3 hidden sm:block absolute bottom-[6%] right-[6%] w-[210px] blur-[0.6px] lg:w-[240px] ${
            variant === 'profile' ? 'opacity-[0.26]' : 'opacity-[0.2]'
          }`}
        >
          <div className="relative aspect-[1.586] rounded-2xl border border-zinc-500/35 bg-gradient-to-tr from-zinc-900/95 via-zinc-800/70 to-emerald-900/50 p-4 shadow-[0_20px_50px_-15px_rgba(16,185,129,0.2)]">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold tracking-[0.25em] text-zinc-200">VELOX</span>
              <span className="rounded border border-emerald-400/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[8px] text-emerald-300">
                QR + NFC
              </span>
            </div>
            <div className="mt-6 h-px w-full bg-gradient-to-r from-emerald-400/35 via-cyan-300/20 to-transparent" />
            <div className="mt-2 h-1.5 w-20 rounded-full bg-zinc-700/70" />
            <div className="mt-1.5 h-1.5 w-12 rounded-full bg-zinc-700/40" />
          </div>
        </div>
      </div>
    </div>
  );
}
