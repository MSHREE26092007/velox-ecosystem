import { useId } from 'react';
import { CreditCard } from 'lucide-react';

// Illustrations for the two standard designs. Product photos always take priority.
export function CardIllustration({ name }: { name: string }) {
  const id = useId().replace(/:/g, '');
  const custom = name === 'Custom NFC card';
  if (!custom && name !== 'Classic NFC card') {
    return (
      <div className="flex aspect-[16/10] w-full items-center justify-center bg-gradient-to-br from-emerald-500/20 to-zinc-900">
        <CreditCard className="h-12 w-12 text-emerald-300" />
      </div>
    );
  }
  return (
    <svg viewBox="0 0 480 274" className="w-full" role="img" aria-label={name + ' design illustration'}>
      <defs>
        <linearGradient id={id+'bg'} x2="1" y2="1">
          <stop stopColor={custom ? '#0c3834' : '#30353b'} />
          <stop offset="1" stopColor={custom ? '#061d22' : '#141419'} />
        </linearGradient>
        <linearGradient id={id+'face'} x1="0" y1="0.3" x2="1" y2="0.65">
          <stop stopColor={custom ? '#dcfff4' : '#323437'} />
          <stop offset=".45" stopColor={custom ? '#b9f4e1' : '#191b1e'} />
          <stop offset="1" stopColor={custom ? '#70dcbf' : '#0b0c0d'} />
        </linearGradient>
        <filter id={id+'shadow'} x="-50%" width="200%" y="-50%" height="220%">
          <feGaussianBlur stdDeviation="12" />
        </filter>
        <clipPath id={id+'clip'}><rect width="302" height="190" rx="15" /></clipPath>
      </defs>
      <rect width="480" height="274" fill={'url(#'+id+'bg)'} />
      <g transform={custom ? 'translate(98 28) rotate(5.5)' : 'translate(80 59) rotate(-6.5)'}>
        <rect x="3" y="17" width="302" height="190" rx="17" filter={'url(#'+id+'shadow)'} fill="#000" opacity=".65" />
        <rect y="3" width="302" height="190" rx="15" fill={custom ? '#5c9f91' : '#09090b'} />
        <rect width="302" height="190" rx="15" fill={'url(#'+id+'face)'} stroke={custom ? '#e4fff7' : '#515457'} />
        <g clipPath={'url(#'+id+'clip)'} fill="none" stroke={custom ? '#056456' : '#8b9c9c'} opacity={custom ? '.3' : '.18'}>
          {Array.from({ length: 26 }, (_, i) => (
            <ellipse key={i} cx={330 - 3 * i} cy={170 + 2 * i} rx={63 + 4 * i} ry={45 + 2 * i} transform="rotate(-38 290 140)" strokeWidth=".8" />
          ))}
        </g>
        <g fill="none" stroke={custom ? '#075d4d' : '#65e9bc'} strokeLinecap="round" strokeWidth="2.2" transform="translate(253 19)">
          {[0, 1, 2, 3].map((i) => (
            <path key={i} d={`M${i * 4} ${9 - i * 2.6} q${2.6 + i * 1.6} ${4 + i * 2.6} 0 ${8 + i * 5.2}`} />
          ))}
        </g>
        {custom ? (
          <g fill="#073b37">
            <path d="M24 46 39 20h11L35 46zm17 0 10-17 10 17z" />
            <text x="24" y="142" fontSize="23" fontWeight="700" letterSpacing="-.6">Your name</text>
            <text x="25" y="163" fontSize="9" fontWeight="600" letterSpacing="2">YOUR COMPANY</text>
          </g>
        ) : (
          <g fill="#fff">
            <text x="23" y="45" fontSize="25" fontWeight="800" letterSpacing="-1">Velox</text>
            <text x="25" y="163" fontSize="9" fontWeight="600" letterSpacing="3.2" fill="#b4bfbd">CONNECT</text>
          </g>
        )}
      </g>
    </svg>
  );
}
