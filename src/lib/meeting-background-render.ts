import QRCode from 'qrcode';
import {
  BG_HEIGHT,
  BG_WIDTH,
  computeMeetingBgLayout,
  displayShortCardUrl,
  getMeetingBgDesign,
  normalizeBgText,
  type MeetingBgInput,
} from '@/lib/meeting-background';

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  fontWeight: number,
  initialSize: number,
  minSize: number,
  fontFamily: string
): { text: string; size: number } {
  for (let size = initialSize; size >= minSize; size -= 2) {
    ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
    if (ctx.measureText(text).width <= maxWidth) {
      return { text, size };
    }
  }
  ctx.font = `${fontWeight} ${minSize}px ${fontFamily}`;
  let trimmed = text;
  while (trimmed.length > 2 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1).trimEnd();
  }
  return { text: `${trimmed}…`, size: minSize };
}

function drawAmbientBackdrop(
  ctx: CanvasRenderingContext2D,
  design: ReturnType<typeof getMeetingBgDesign>,
  corner: MeetingBgInput['corner']
) {
  // Base studio gradient
  const baseGrad = ctx.createLinearGradient(0, 0, BG_WIDTH, BG_HEIGHT);
  baseGrad.addColorStop(0, design.bgStart);
  baseGrad.addColorStop(0.5, design.bgMid);
  baseGrad.addColorStop(1, design.bgEnd);
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, BG_WIDTH, BG_HEIGHT);

  // Subtle side studio key/rim lights framing the central speaker naturally
  const leftGlow = ctx.createRadialGradient(220, 320, 40, 220, 320, 760);
  leftGlow.addColorStop(0, design.glowPrimary);
  leftGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = leftGlow;
  ctx.fillRect(0, 0, BG_WIDTH, BG_HEIGHT);

  const rightGlow = ctx.createRadialGradient(BG_WIDTH - 240, 760, 40, BG_WIDTH - 240, 760, 820);
  rightGlow.addColorStop(0, design.glowSecondary);
  rightGlow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rightGlow;
  ctx.fillRect(0, 0, BG_WIDTH, BG_HEIGHT);

  // Soft center rim halo behind speaker silhouette
  const halo = ctx.createRadialGradient(BG_WIDTH / 2, 560, 120, BG_WIDTH / 2, 560, 620);
  halo.addColorStop(0, design.isLight ? 'rgba(255, 255, 255, 0.72)' : 'rgba(255, 255, 255, 0.045)');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, BG_WIDTH, BG_HEIGHT);

  // Design-specific architectural details (subtle so webcam edges stay clean)
  ctx.save();
  if (design.id === 'obsidian-gold') {
    // Architectural grid & diagonal brushed gold lines
    ctx.strokeStyle = design.gridColor;
    ctx.lineWidth = 1;
    for (let x = 120; x < BG_WIDTH; x += 120) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, BG_HEIGHT);
      ctx.stroke();
    }
    for (let y = 120; y < BG_HEIGHT; y += 120) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(BG_WIDTH, y);
      ctx.stroke();
    }

    // Diagonal light streak
    const streak = ctx.createLinearGradient(0, BG_HEIGHT, BG_WIDTH * 0.7, 0);
    streak.addColorStop(0, 'rgba(251, 191, 36, 0.09)');
    streak.addColorStop(0.5, 'rgba(251, 191, 36, 0.015)');
    streak.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = streak;
    ctx.beginPath();
    ctx.moveTo(0, BG_HEIGHT * 0.65);
    ctx.lineTo(BG_WIDTH * 0.42, BG_HEIGHT);
    ctx.lineTo(0, BG_HEIGHT);
    ctx.closePath();
    ctx.fill();

    // Fine gold corner brackets at bottom corners
    ctx.strokeStyle = design.accentSoft;
    ctx.lineWidth = 2.5;
    const bLen = 44;
    const pad = 42;
    ctx.beginPath();
    ctx.moveTo(pad, BG_HEIGHT - pad - bLen);
    ctx.lineTo(pad, BG_HEIGHT - pad);
    ctx.lineTo(pad + bLen, BG_HEIGHT - pad);
    ctx.moveTo(BG_WIDTH - pad, BG_HEIGHT - pad - bLen);
    ctx.lineTo(BG_WIDTH - pad, BG_HEIGHT - pad);
    ctx.lineTo(BG_WIDTH - pad - bLen, BG_HEIGHT - pad);
    ctx.stroke();
  } else if (design.id === 'emerald-studio') {
    // Concentric subtle radar/NFC wave arcs radiating from the QR corner
    const originX = corner === 'top-right' ? BG_WIDTH - 190 : 190;
    const originY = 205;
    ctx.strokeStyle = design.gridColor;
    ctx.lineWidth = 1.5;
    for (let r = 240; r <= 960; r += 110) {
      ctx.beginPath();
      ctx.arc(originX, originY, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Subtle horizontal acoustic slats on lower corners
    ctx.fillStyle = 'rgba(52, 211, 153, 0.045)';
    for (let i = 0; i < 6; i += 1) {
      const y = BG_HEIGHT - 84 - i * 24;
      ctx.fillRect(0, y, 360 - i * 32, 3);
      ctx.fillRect(BG_WIDTH - (360 - i * 32), y, 360 - i * 32, 3);
    }
  } else {
    // Executive Daylight: layered translucent architectural planes
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(BG_WIDTH * 0.62, 0);
    ctx.lineTo(BG_WIDTH * 0.34, BG_HEIGHT);
    ctx.lineTo(0, BG_HEIGHT);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = design.gridColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(BG_WIDTH * 0.62, 0);
    ctx.lineTo(BG_WIDTH * 0.34, BG_HEIGHT);
    ctx.stroke();

    // Soft daylight arc on lower-right
    ctx.strokeStyle = 'rgba(5, 150, 105, 0.11)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(BG_WIDTH - 140, BG_HEIGHT + 120, 560, Math.PI, Math.PI * 1.65);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(BG_WIDTH - 140, BG_HEIGHT + 120, 440, Math.PI, Math.PI * 1.65);
    ctx.stroke();
  }
  ctx.restore();

  // Top & bottom hairline rails
  const railGrad = ctx.createLinearGradient(0, 0, BG_WIDTH, 0);
  railGrad.addColorStop(0, 'rgba(0,0,0,0)');
  railGrad.addColorStop(0.25, design.accentSoft);
  railGrad.addColorStop(0.75, design.accentSoft);
  railGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = railGrad;
  ctx.fillRect(0, 0, BG_WIDTH, 4);
  ctx.fillRect(0, BG_HEIGHT - 4, BG_WIDTH, 4);
}

/**
 * Draws the full 1920x1080 virtual meeting backdrop directly onto the provided canvas.
 * Ensures pixel-sharp QR rendering on a solid white quiet zone for reliable phone scanning.
 */
export async function renderMeetingBackground(
  canvas: HTMLCanvasElement,
  input: MeetingBgInput
): Promise<void> {
  if (canvas.width !== BG_WIDTH) canvas.width = BG_WIDTH;
  if (canvas.height !== BG_HEIGHT) canvas.height = BG_HEIGHT;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const design = getMeetingBgDesign(input.design);
  const layout = computeMeetingBgLayout(input.corner);
  const fontFamily = '"Inter", "Segoe UI", system-ui, -apple-system, Arial, sans-serif';

  drawAmbientBackdrop(ctx, design, input.corner);

  // Subtle bottom-center/corner brand stamp (opposite QR corner edge, very low-key)
  ctx.save();
  ctx.font = `600 18px ${fontFamily}`;
  ctx.fillStyle = design.mutedColor;
  ctx.globalAlpha = design.isLight ? 0.72 : 0.62;
  ctx.textBaseline = 'alphabetic';
  const footerX = input.corner === 'top-right' ? layout.marginX : BG_WIDTH - layout.marginX;
  ctx.textAlign = input.corner === 'top-right' ? 'left' : 'right';
  ctx.fillText('VELOX CONNECT', footerX, BG_HEIGHT - 42);
  ctx.restore();

  // Identity panel (opposite top corner from QR code)
  const fullName = normalizeBgText(input.fullName, 56) || 'Velox Connect Member';
  const role = (input.showRole ?? true) ? normalizeBgText(input.role, 56) : '';
  const business = (input.showBusiness ?? true) ? normalizeBgText(input.business, 58) : '';
  const shortUrl = (input.showCardUrl ?? true) ? displayShortCardUrl(input.cardUrl) : '';

  const textPadX = 34;
  const maxTextWidth = layout.identityBox.width - textPadX * 2 - 18;
  const subtitleText = [role, business].filter(Boolean).join('  •  ');
  const cardHeight = 82 + (subtitleText ? 42 : 0) + (shortUrl ? 34 : 0) + 28;

  ctx.save();
  ctx.shadowColor = design.isLight ? 'rgba(15, 23, 42, 0.10)' : 'rgba(0, 0, 0, 0.42)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 12;
  roundRectPath(ctx, layout.identityBox.x, layout.identityBox.y, layout.identityBox.width, cardHeight, 24);
  ctx.fillStyle = design.badgeBg;
  ctx.fill();
  ctx.restore();

  roundRectPath(ctx, layout.identityBox.x, layout.identityBox.y, layout.identityBox.width, cardHeight, 24);
  ctx.strokeStyle = design.badgeBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Vertical accent stripe on outer edge
  const stripeW = 6;
  const stripeX =
    layout.textAlign === 'left'
      ? layout.identityBox.x + 2
      : layout.identityBox.x + layout.identityBox.width - stripeW - 2;
  roundRectPath(ctx, stripeX, layout.identityBox.y + 22, stripeW, cardHeight - 44, 3);
  ctx.fillStyle = design.accent;
  ctx.fill();

  const textX =
    layout.textAlign === 'left'
      ? layout.identityBox.x + textPadX + 10
      : layout.identityBox.x + layout.identityBox.width - textPadX - 10;

  ctx.save();
  ctx.textAlign = layout.textAlign;
  ctx.textBaseline = 'top';

  let cursorY = layout.identityBox.y + 30;
  const fittedName = fitText(ctx, fullName, maxTextWidth, 800, 46, 30, fontFamily);
  ctx.font = `800 ${fittedName.size}px ${fontFamily}`;
  ctx.fillStyle = design.nameColor;
  ctx.fillText(fittedName.text, textX, cursorY);
  cursorY += fittedName.size + 14;

  if (subtitleText) {
    const fittedSub = fitText(ctx, subtitleText, maxTextWidth, 600, 26, 18, fontFamily);
    ctx.font = `600 ${fittedSub.size}px ${fontFamily}`;
    if (role && business) {
      const sep = '  •  ';
      ctx.fillStyle = design.roleColor;
      const roleFits =
        ctx.measureText(role).width + ctx.measureText(sep).width + ctx.measureText(business).width <= maxTextWidth;
      if (roleFits && layout.textAlign === 'left') {
        ctx.fillText(role, textX, cursorY);
        const wRole = ctx.measureText(role).width;
        ctx.fillStyle = design.mutedColor;
        ctx.fillText(sep, textX + wRole, cursorY);
        const wSep = ctx.measureText(sep).width;
        ctx.fillStyle = design.businessColor;
        ctx.fillText(business, textX + wRole + wSep, cursorY);
      } else if (roleFits && layout.textAlign === 'right') {
        ctx.fillStyle = design.businessColor;
        ctx.fillText(business, textX, cursorY);
        const wBiz = ctx.measureText(business).width;
        ctx.fillStyle = design.mutedColor;
        ctx.fillText(sep, textX - wBiz, cursorY);
        const wSep = ctx.measureText(sep).width;
        ctx.fillStyle = design.roleColor;
        ctx.fillText(role, textX - wBiz - wSep, cursorY);
      } else {
        ctx.fillStyle = design.roleColor;
        ctx.fillText(fittedSub.text, textX, cursorY);
      }
    } else {
      ctx.fillStyle = role ? design.roleColor : design.businessColor;
      ctx.fillText(fittedSub.text, textX, cursorY);
    }
    cursorY += fittedSub.size + 14;
  }

  if (shortUrl) {
    const fittedUrl = fitText(ctx, shortUrl, maxTextWidth, 500, 21, 16, fontFamily);
    ctx.font = `500 ${fittedUrl.size}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillStyle = design.mutedColor;
    ctx.fillText(fittedUrl.text, textX, cursorY + 2);
  }
  ctx.restore();

  // Floating white QR card in selected top corner
  ctx.save();
  ctx.shadowColor = design.isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(0, 0, 0, 0.50)';
  ctx.shadowBlur = 36;
  ctx.shadowOffsetY = 14;
  roundRectPath(ctx, layout.qrCard.x, layout.qrCard.y, layout.qrCard.width, layout.qrCard.height, 24);
  ctx.fillStyle = design.qrCardBg;
  ctx.fill();
  ctx.restore();

  roundRectPath(ctx, layout.qrCard.x, layout.qrCard.y, layout.qrCard.width, layout.qrCard.height, 24);
  ctx.strokeStyle = design.qrCardBorder;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Generate razor-sharp QR matrix on an offscreen canvas
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, input.qrValue || input.cardUrl, {
    width: layout.qrImage.width * 2,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: design.qrDark,
      light: '#FFFFFF',
    },
  });

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qrCanvas, layout.qrImage.x, layout.qrImage.y, layout.qrImage.width, layout.qrImage.height);
  ctx.restore();

  // Caption strip beneath QR code
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 16px ${fontFamily}`;
  ctx.fillStyle = design.qrCaptionColor;
  const captionY = layout.qrImage.y + layout.qrImage.height + (layout.qrCard.y + layout.qrCard.height - (layout.qrImage.y + layout.qrImage.height)) / 2 - 4;
  ctx.fillText('SCAN FOR CARD', layout.qrCard.x + layout.qrCard.width / 2, captionY);

  // Small accent underline beneath caption
  const lineW = 44;
  ctx.fillStyle = design.accent;
  roundRectPath(ctx, layout.qrCard.x + (layout.qrCard.width - lineW) / 2, captionY + 14, lineW, 3, 2);
  ctx.fill();
  ctx.restore();
}
