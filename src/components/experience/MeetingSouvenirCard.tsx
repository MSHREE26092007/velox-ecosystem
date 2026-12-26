'use client';

import { useState } from 'react';
import QRCode from 'qrcode';
import { Download } from 'lucide-react';

export function MeetingSouvenirCard({
  ownerName,
  businessName,
  visitorName,
  cardUrl,
}: {
  ownerName: string;
  businessName?: string | null;
  visitorName?: string;
  cardUrl: string;
}) {
  const [busy, setBusy] = useState(false);

  const downloadPng = async () => {
    setBusy(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Black & gold luxury gradient backdrop
      const grad = ctx.createLinearGradient(0, 0, 1080, 1350);
      grad.addColorStop(0, '#09090b');
      grad.addColorStop(0.5, '#18130a');
      grad.addColorStop(1, '#050507');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1080, 1350);

      // Gold double frame
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 6;
      ctx.strokeRect(48, 48, 984, 1254);
      ctx.strokeStyle = 'rgba(253,230,138,0.4)';
      ctx.lineWidth = 2;
      ctx.strokeRect(68, 68, 944, 1214);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde68a';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText('VELOX CONNECT • MEETING SOUVENIR', 540, 190);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 64px Georgia, serif';
      ctx.fillText(visitorName ? `Connected with ${visitorName}` : 'A Memorable Connection', 540, 340);

      ctx.fillStyle = '#f59e0b';
      ctx.font = 'italic 52px Georgia, serif';
      ctx.fillText(ownerName, 540, 460);

      if (businessName) {
        ctx.fillStyle = '#d4d4d8';
        ctx.font = '34px sans-serif';
        ctx.fillText(businessName, 540, 525);
      }

      const qrDataUrl = await QRCode.toDataURL(cardUrl, { width: 420, margin: 2 });
      const qrImg = new Image();
      await new Promise<void>((resolve, reject) => {
        qrImg.onload = () => resolve();
        qrImg.onerror = reject;
        qrImg.src = qrDataUrl;
      });
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(320, 620, 440, 440);
      ctx.drawImage(qrImg, 330, 630, 420, 420);

      const dateStr = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
      ctx.fillStyle = '#a1a1aa';
      ctx.font = '28px sans-serif';
      ctx.fillText(dateStr, 540, 1140);
      ctx.fillStyle = '#fde68a';
      ctx.font = '24px monospace';
      ctx.fillText(cardUrl.replace(/^https?:\/\//, ''), 540, 1200);

      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `velox-souvenir-${ownerName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
      a.click();
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      disabled={busy}
      onClick={downloadPng}
      className="inline-flex items-center gap-2 rounded-xl border border-amber-400/50 bg-gradient-to-r from-amber-500/20 to-yellow-600/20 px-4 py-2.5 text-xs font-bold text-amber-200 hover:border-amber-300"
    >
      <Download className="h-4 w-4" />
      {busy ? 'Rendering souvenir…' : 'Download Meeting Souvenir (PNG)'}
    </button>
  );
}
