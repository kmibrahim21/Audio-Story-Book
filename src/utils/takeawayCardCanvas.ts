import { toBengaliDigits } from './bengali';

export interface TakeawayCardOptions {
  bookTitle: string;
  author: string;
  porboNumber: number;
  porboTitle: string;
  takeawayBn: string;
  categoryLabel?: string;
}

const CARD_WIDTH = 1080;
const CARD_HEIGHT = 1350;
const WATERMARK_DOMAIN = 'storybook.deenora.app';
const SHARE_BASE_URL = 'https://storybook.deenora.app/';

function wrapBengaliLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];

  const words = cleaned.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
      }
      current = word;
      if (lines.length >= maxLines - 1) {
        break;
      }
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  // Add ellipsis if remaining text exceeded maxLines
  const consumedWords = lines.join(' ').split(' ').length;
  if (consumedWords < words.length && lines.length > 0) {
    let last = lines[lines.length - 1];
    while (
      last.length > 4 &&
      ctx.measureText(`${last}…`).width > maxWidth
    ) {
      last = last.slice(0, -1).trimEnd();
    }
    lines[lines.length - 1] = `${last}…`;
  }

  return lines;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawCornerFiligree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  flipX: number,
  flipY: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flipX, flipY);

  ctx.strokeStyle = '#B88435';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, 44);
  ctx.lineTo(0, 0);
  ctx.lineTo(44, 0);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(184, 132, 53, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(10, 34);
  ctx.lineTo(10, 10);
  ctx.lineTo(34, 10);
  ctx.stroke();

  // Small archival diamond motif inside corner
  ctx.fillStyle = '#C99642';
  ctx.beginPath();
  ctx.moveTo(20, 14);
  ctx.lineTo(26, 20);
  ctx.lineTo(20, 26);
  ctx.lineTo(14, 20);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawOrnamentalDivider(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  y: number,
  halfSpan: number
) {
  ctx.save();
  const grad = ctx.createLinearGradient(
    centerX - halfSpan,
    y,
    centerX + halfSpan,
    y
  );
  grad.addColorStop(0, 'rgba(176, 127, 54, 0)');
  grad.addColorStop(0.25, 'rgba(176, 127, 54, 0.65)');
  grad.addColorStop(0.5, 'rgba(176, 127, 54, 0.9)');
  grad.addColorStop(0.75, 'rgba(176, 127, 54, 0.65)');
  grad.addColorStop(1, 'rgba(176, 127, 54, 0)');

  ctx.strokeStyle = grad;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(centerX - halfSpan, y);
  ctx.lineTo(centerX - 18, y);
  ctx.moveTo(centerX + 18, y);
  ctx.lineTo(centerX + halfSpan, y);
  ctx.stroke();

  // Center diamond
  ctx.fillStyle = '#B88435';
  ctx.beginPath();
  ctx.moveTo(centerX, y - 7);
  ctx.lineTo(centerX + 7, y);
  ctx.lineTo(centerX, y + 7);
  ctx.lineTo(centerX - 7, y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBookCrest(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number
) {
  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.strokeStyle = '#9D6D27';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Left page arc
  ctx.beginPath();
  ctx.moveTo(0, 12);
  ctx.quadraticCurveTo(-12, 6, -26, 10);
  ctx.lineTo(-26, -12);
  ctx.quadraticCurveTo(-12, -16, 0, -9);
  ctx.stroke();

  // Right page arc
  ctx.beginPath();
  ctx.moveTo(0, 12);
  ctx.quadraticCurveTo(12, 6, 26, 10);
  ctx.lineTo(26, -12);
  ctx.quadraticCurveTo(12, -16, 0, -9);
  ctx.stroke();

  // Center spine
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(0, 12);
  ctx.stroke();
  ctx.restore();
}

/**
 * Renders a 1080x1350 (4:5 portrait) archival-book-style PNG takeaway card
 * completely client-side on an offscreen HTML5 Canvas (zero server cost).
 */
export async function generateTakeawayCardBlob(
  options: TakeawayCardOptions
): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed cleanly even if FontFaceSet rejects
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ক্যানভাস রেন্ডারিং সমর্থিত নয়।');
  }

  // 1. Deep walnut archival outer binding frame
  ctx.fillStyle = '#24140B';
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // Subtle walnut warm sheen along outer mat
  const frameGrad = ctx.createLinearGradient(0, 0, CARD_WIDTH, CARD_HEIGHT);
  frameGrad.addColorStop(0, 'rgba(229, 184, 105, 0.14)');
  frameGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
  frameGrad.addColorStop(1, 'rgba(229, 184, 105, 0.1)');
  ctx.fillStyle = frameGrad;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // 2. Inner archival cotton-rag parchment page
  const mat = 38;
  const pageX = mat;
  const pageY = mat;
  const pageW = CARD_WIDTH - mat * 2;
  const pageH = CARD_HEIGHT - mat * 2;

  const paperGrad = ctx.createRadialGradient(
    CARD_WIDTH / 2,
    CARD_HEIGHT * 0.42,
    80,
    CARD_WIDTH / 2,
    CARD_HEIGHT / 2,
    CARD_HEIGHT * 0.68
  );
  paperGrad.addColorStop(0, '#FCF7EB');
  paperGrad.addColorStop(0.65, '#F6EBDA');
  paperGrad.addColorStop(1, '#EAD7B9');

  drawRoundedRectPath(ctx, pageX, pageY, pageW, pageH, 10);
  ctx.fillStyle = paperGrad;
  ctx.fill();

  // Deterministic subtle rag-paper texture speckles
  let seed = 42197;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  ctx.save();
  drawRoundedRectPath(ctx, pageX, pageY, pageW, pageH, 10);
  ctx.clip();
  for (let i = 0; i < 650; i++) {
    const sx = pageX + nextRand() * pageW;
    const sy = pageY + nextRand() * pageH;
    const alpha = 0.015 + nextRand() * 0.03;
    ctx.fillStyle =
      nextRand() > 0.5
        ? `rgba(110, 74, 34, ${alpha})`
        : `rgba(255, 250, 240, ${alpha})`;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.restore();

  // 3. Double gold-foil archival rules & corner flourishes
  const inset1 = pageX + 26;
  const inset1Y = pageY + 26;
  const inset1W = pageW - 52;
  const inset1H = pageH - 52;

  ctx.strokeStyle = 'rgba(184, 132, 53, 0.72)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(inset1, inset1Y, inset1W, inset1H);

  ctx.strokeStyle = 'rgba(184, 132, 53, 0.32)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(inset1 + 10, inset1Y + 10, inset1W - 20, inset1H - 20);

  drawCornerFiligree(ctx, inset1 + 16, inset1Y + 16, 1, 1);
  drawCornerFiligree(ctx, inset1 + inset1W - 16, inset1Y + 16, -1, 1);
  drawCornerFiligree(ctx, inset1 + 16, inset1Y + inset1H - 16, 1, -1);
  drawCornerFiligree(
    ctx,
    inset1 + inset1W - 16,
    inset1Y + inset1H - 16,
    -1,
    -1
  );

  // 4. Top Brand Crest ("পুঁথিঘর")
  const centerX = CARD_WIDTH / 2;
  drawBookCrest(ctx, centerX, 136);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#5D391A';
  ctx.font = '700 32px "Noto Serif Bengali", Georgia, serif';
  ctx.fillText('পুঁথিঘর', centerX, 186);

  ctx.fillStyle = '#8F6A3B';
  ctx.font = '500 20px "Hind Siliguri", sans-serif';
  ctx.fillText(
    options.categoryLabel
      ? `${options.categoryLabel} • বাংলা অডিওবুক`
      : 'বাংলা চিত্রিত অডিও গ্রন্থাগার',
    centerX,
    224
  );

  drawOrnamentalDivider(ctx, centerX, 260, 260);

  // 5. Book Title & Porbo Metadata
  const titleMaxWidth = 820;
  ctx.fillStyle = '#23160E';
  let titleFontSize = 48;
  ctx.font = `700 ${titleFontSize}px "Noto Serif Bengali", Georgia, serif`;
  let titleLines = wrapBengaliLines(ctx, options.bookTitle, titleMaxWidth, 2);
  if (titleLines.length > 1 && options.bookTitle.length > 34) {
    titleFontSize = 42;
    ctx.font = `700 ${titleFontSize}px "Noto Serif Bengali", Georgia, serif`;
    titleLines = wrapBengaliLines(ctx, options.bookTitle, titleMaxWidth, 2);
  }

  let cursorY = 324;
  for (const line of titleLines) {
    ctx.fillText(line, centerX, cursorY);
    cursorY += titleFontSize * 1.32;
  }

  // Porbo pill badge
  const porboBadgeText = `পর্ব ${toBengaliDigits(options.porboNumber)} · ${options.porboTitle}`;
  ctx.font = '600 24px "Hind Siliguri", sans-serif';
  const clampedPorboBadge =
    wrapBengaliLines(ctx, porboBadgeText, 720, 1)[0] || porboBadgeText;
  const badgeTextW = ctx.measureText(clampedPorboBadge).width;
  const badgeW = Math.min(780, badgeTextW + 54);
  const badgeH = 50;
  const badgeY = cursorY + 4;

  drawRoundedRectPath(ctx, centerX - badgeW / 2, badgeY, badgeW, badgeH, 25);
  ctx.fillStyle = 'rgba(166, 94, 46, 0.12)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(166, 94, 46, 0.35)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = '#8C431C';
  ctx.fillText(clampedPorboBadge, centerX, badgeY + badgeH / 2 + 1);

  // 6. Centerpiece Archival Takeaway Quote Box
  const quoteBoxX = 122;
  const quoteBoxY = badgeY + badgeH + 46;
  const quoteBoxW = CARD_WIDTH - quoteBoxX * 2;
  const quoteBoxBottom = 1104;
  const quoteBoxH = Math.max(420, quoteBoxBottom - quoteBoxY);

  drawRoundedRectPath(ctx, quoteBoxX, quoteBoxY, quoteBoxW, quoteBoxH, 12);
  ctx.fillStyle = 'rgba(255, 252, 244, 0.72)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(184, 132, 53, 0.42)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Subtle top accent label inside quote card
  ctx.fillStyle = '#9B5828';
  ctx.font = '600 22px "Hind Siliguri", sans-serif';
  ctx.fillText('পর্বের শিক্ষা ও ভাবনা', centerX, quoteBoxY + 52);

  // Decorative opening quotation mark
  ctx.fillStyle = 'rgba(184, 132, 53, 0.32)';
  ctx.font = '700 118px Georgia, serif';
  ctx.fillText('“', centerX, quoteBoxY + 132);

  // Dynamic font sizing so short or long Bengali takeaways always look editorial & balanced
  const quoteMaxWidth = quoteBoxW - 104;
  const cleanTakeaway = options.takeawayBn.replace(/\s+/g, ' ').trim();
  let quoteFontSize = 40;
  let maxQuoteLines = 6;
  if (cleanTakeaway.length > 220) {
    quoteFontSize = 31;
    maxQuoteLines = 9;
  } else if (cleanTakeaway.length > 150) {
    quoteFontSize = 35;
    maxQuoteLines = 8;
  }

  ctx.font = `600 ${quoteFontSize}px "Noto Serif Bengali", Georgia, serif`;
  const quoteLines = wrapBengaliLines(
    ctx,
    cleanTakeaway,
    quoteMaxWidth,
    maxQuoteLines
  );
  const lineHeight = quoteFontSize * 1.62;
  const totalQuoteBlockH = quoteLines.length * lineHeight;
  const quoteAreaTop = quoteBoxY + 148;
  const quoteAreaBottom = quoteBoxY + quoteBoxH - 64;
  const startQuoteY =
    quoteAreaTop +
    Math.max(0, (quoteAreaBottom - quoteAreaTop - totalQuoteBlockH) / 2) +
    lineHeight * 0.48;

  ctx.fillStyle = '#241811';
  quoteLines.forEach((line, idx) => {
    ctx.fillText(line, centerX, startQuoteY + idx * lineHeight);
  });

  // Author attribution at bottom of quote box
  if (options.author.trim()) {
    ctx.fillStyle = '#73573A';
    ctx.font = '500 23px "Hind Siliguri", sans-serif';
    ctx.fillText(
      `— ${options.author.trim()}`,
      centerX,
      quoteBoxY + quoteBoxH - 34
    );
  }

  // 7. Footer Colophon & Watermark
  drawOrnamentalDivider(ctx, centerX, 1152, 220);

  ctx.fillStyle = '#6E5236';
  ctx.font = '500 22px "Hind Siliguri", sans-serif';
  ctx.fillText('শুনুন ও পড়ুন আপনার প্রিয় বাংলা অডিওবুক', centerX, 1196);

  // Subtle watermark pill
  ctx.fillStyle = '#8C5E26';
  ctx.font = '600 24px "Hind Siliguri", system-ui, sans-serif';
  ctx.fillText(WATERMARK_DOMAIN, centerX, 1236);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('ছবি তৈরি করা যায়নি।'));
      },
      'image/png',
      1
    );
  });
}

function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Generates the 1080x1350 archival PNG takeaway card and shares it via
 * native Web Share API on supported mobile browsers, falling back smoothly
 * to an automatic PNG file download on desktop.
 */
export async function shareOrDownloadTakeawayCard(
  options: TakeawayCardOptions
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const blob = await generateTakeawayCardBlob(options);
  const fileName = `puthighor-porbo-${options.porboNumber}.png`;
  const file = new File([blob], fileName, { type: 'image/png' });

  const shareData: ShareData = {
    title: `${options.bookTitle} — পর্ব ${toBengaliDigits(options.porboNumber)}`,
    text: `“${options.takeawayBn}” — ${options.bookTitle}\n${SHARE_BASE_URL}`,
    files: [file],
  };

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share(shareData);
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall back to direct PNG download if Web Share rejects
    }
  }

  triggerBlobDownload(blob, fileName);
  return 'downloaded';
}
