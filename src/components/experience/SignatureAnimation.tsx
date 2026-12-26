'use client';

import { motion } from 'framer-motion';

export function SignatureAnimation({
  text,
  style = 'script',
}: {
  text: string;
  style?: 'script' | 'crest' | 'monogram';
}) {
  const clean = text.trim() || 'Velox';
  if (style === 'monogram') {
    const initials = clean
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('');
    return (
      <div className="inline-flex flex-col items-center gap-1" aria-label={`Signature ${clean}`}>
        <svg viewBox="0 0 120 120" className="h-20 w-20">
          <motion.circle
            cx="60"
            cy="60"
            r="52"
            fill="none"
            stroke="#f59e0b"
            strokeWidth="2.5"
            strokeDasharray={330}
            initial={{ strokeDashoffset: 330 }}
            animate={{ strokeDashoffset: 0 }}
            transition={{ duration: 1.1, ease: 'easeOut' }}
          />
          <text x="60" y="70" textAnchor="middle" fill="#fde68a" fontSize="34" fontWeight="700" fontFamily="Georgia, serif">
            {initials}
          </text>
        </svg>
        <span className="text-[10px] uppercase tracking-[0.28em] text-amber-300/80">{clean}</span>
      </div>
    );
  }

  return (
    <div className="inline-flex flex-col items-center" aria-label={`Signature ${clean}`}>
      <svg viewBox="0 0 340 80" className="h-16 w-64">
        <defs>
          <linearGradient id="veloxGoldSig" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#fde68a" />
            <stop offset="50%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>
        </defs>
        <motion.text
          x="170"
          y="46"
          textAnchor="middle"
          fill="none"
          stroke="url(#veloxGoldSig)"
          strokeWidth="1.6"
          fontSize="36"
          fontStyle="italic"
          fontFamily="Georgia, 'Times New Roman', serif"
          initial={{ strokeDasharray: 480, strokeDashoffset: 480, opacity: 0.4 }}
          animate={{ strokeDashoffset: 0, opacity: 1 }}
          transition={{ duration: 1.4, ease: 'easeInOut' }}
        >
          {clean.slice(0, 22)}
        </motion.text>
        <motion.path
          d="M 45 60 Q 170 72 295 56"
          fill="none"
          stroke="url(#veloxGoldSig)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={260}
          initial={{ strokeDashoffset: 260 }}
          animate={{ strokeDashoffset: 0 }}
          transition={{ duration: 0.9, delay: 0.55, ease: 'easeOut' }}
        />
      </svg>
      {style === 'crest' ? (
        <span className="rounded-full border border-amber-400/40 bg-amber-500/10 px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.22em] text-amber-200">
          Authorized Signatory
        </span>
      ) : null}
    </div>
  );
}
