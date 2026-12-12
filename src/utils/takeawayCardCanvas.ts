import { toBengaliDigits } from './bengali';

export interface TakeawayCardOptions {
  bookTitle: string;
  author: string;
  porboNumber: number;
  porboTitle: string;
  takeawayBn: string;
  categoryLabel?: string;
  sourceRefBn?: string;
}

const CARD_WIDTH = 1080;
const CARD_HEIGHT = 1080;
const SHARE_BASE_URL = 'https://storybook.deenora.app/';
const BANNER_SUBLINE =
  'পুরো পর্বটি অডিওসহ পড়ুন ও শুনুন — storybook.deenora.app';

/**
 * Splits Bengali text into complete sentences while keeping ending
 * punctuation (`।`, `॥`, `!`, `?`) attached to each sentence.
 */
function splitBengaliSentences(text: string): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const matches = cleaned.match(/[^।॥!?]+[।॥!?]+|[^।॥!?]+$/g);
  if (!matches) return [cleaned];
  return matches.map((s) => s.trim()).filter(Boolean);
}

/**
 * Wraps text strictly at word boundaries without cutting or appending ellipsis.
 */
function wrapWordsClean(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const words = cleaned.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (!current || ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) {
    lines.push(current);
  }
  return lines;
}

/**
 * Fits heading/label text by stepping down font size cleanly so words are
 * never truncated with `…`.
 */
function fitLinesWithFontSizes(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
  fontSizes: number[],
  makeFont: (size: number) => string
): { fontSize: number; lines: string[] } {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  for (const size of fontSizes) {
    ctx.font = makeFont(size);
    const lines = wrapWordsClean(ctx, cleaned, maxWidth);
    if (
      lines.length <= maxLines &&
      lines.every((l) => ctx.measureText(l).width <= maxWidth)
    ) {
      return { fontSize: size, lines };
    }
  }
  const smallest = fontSizes[fontSizes.length - 1];
  ctx.font = makeFont(smallest);
  return {
    fontSize: smallest,
    lines: wrapWordsClean(ctx, cleaned, maxWidth).slice(0, maxLines),
  };
}

/**
 * Dynamically selects and sizes complete Bengali sentences inside the quote
 * box so quotes always read naturally from start to finish (never cut
 * mid-clause with `…`).
 */
function fitCompleteSentencesInQuoteBox(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxHeight: number
): { fontSize: number; lineHeight: number; lines: string[] } {
  const sentences = splitBengaliSentences(text);
  const fullText = sentences.join(' ');
  const fontCandidates = [35, 32, 29, 26, 23];

  // 1. Try fitting ALL sentences cleanly across descending font sizes
  for (const size of fontCandidates) {
    ctx.font = `600 ${size}px "Noto Serif Bengali", Georgia, serif`;
    const lines = wrapWordsClean(ctx, fullText, maxWidth);
    const lineHeight = size * 1.58;
    if (lines.length * lineHeight <= maxHeight) {
      return { fontSize: size, lineHeight, lines };
    }
  }

  // 2. If full passage is very long, keep complete leading sentences (no mid-clause cut)
  const compactSizes = [29, 26, 23, 21];
  for (const size of compactSizes) {
    ctx.font = `600 ${size}px "Noto Serif Bengali", Georgia, serif`;
    const lineHeight = size * 1.58;
    const chosen: string[] = [];

    for (const sentence of sentences) {
      const candidate = [...chosen, sentence].join(' ');
      const lines = wrapWordsClean(ctx, candidate, maxWidth);
      if (lines.length * lineHeight <= maxHeight) {
        chosen.push(sentence);
      } else {
        break;
      }
    }

    if (chosen.length > 0) {
      return {
        fontSize: size,
        lineHeight,
        lines: wrapWordsClean(ctx, chosen.join(' '), maxWidth),
      };
    }
  }

  // 3. Fallback if even the first sentence alone is unusually long: shrink until the full sentence fits
  const firstSentence = sentences[0] || text.trim();
  for (const size of [20, 18, 16]) {
    ctx.font = `600 ${size}px "Noto Serif Bengali", Georgia, serif`;
    const lineHeight = size * 1.52;
    const lines = wrapWordsClean(ctx, firstSentence, maxWidth);
    if (lines.length * lineHeight <= maxHeight || size === 16) {
      return { fontSize: size, lineHeight, lines };
    }
  }

  ctx.font = '600 18px "Noto Serif Bengali", Georgia, serif';
  return {
    fontSize: 18,
    lineHeight: 18 * 1.52,
    lines: wrapWordsClean(ctx, firstSentence, maxWidth),
  };
}

/**
 * Picks a crisp, complete 1-line punchy lesson for the dark walnut bottom banner
 * without ever truncating a Bengali clause mid-way with `…`.
 */
function fitSingleLinePunchyLesson(
  ctx: CanvasRenderingContext2D,
  takeawayBn: string,
  porboNumber: number,
  porboTitle: string,
  maxWidth: number
): { fontSize: number; text: string } {
  const sentences = splitBengaliSentences(takeawayBn);
  const fontSizes = [24, 22, 20, 18, 16];

  // Prefer first complete sentence; if too long for 1 line, check shorter complete sentences
  const orderedSentences =
    sentences.length > 1
      ? [
          sentences[0],
          ...sentences.slice(1).sort((a, b) => a.length - b.length),
        ]
      : sentences;

  for (const candidate of orderedSentences) {
    for (const size of fontSizes) {
      ctx.font = `700 ${size}px "Noto Serif Bengali", "Hind Siliguri", sans-serif`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        return { fontSize: size, text: candidate };
      }
    }
  }

  // Try complete clause boundaries (`—`, `;`, `:`, `,`) from the first sentence without ellipsis
  const primary = sentences[0] || takeawayBn.trim();
  const clauseParts = primary
    .split(/[—;:,]/)
    .map((part) => part.trim())
    .filter((part) => part.length >= 12);

  for (const clause of clauseParts) {
    for (const size of fontSizes) {
      ctx.font = `700 ${size}px "Noto Serif Bengali", "Hind Siliguri", sans-serif`;
      if (ctx.measureText(clause).width <= maxWidth) {
        return { fontSize: size, text: clause };
      }
    }
  }

  // Clean complete episode highlight fallback
  const fallback = `পর্ব ${toBengaliDigits(porboNumber)} · ${porboTitle.trim()}`;
  for (const size of fontSizes) {
    ctx.font = `700 ${size}px "Noto Serif Bengali", "Hind Siliguri", sans-serif`;
    if (ctx.measureText(fallback).width <= maxWidth) {
      return { fontSize: size, text: fallback };
    }
  }

  ctx.font = '700 16px "Noto Serif Bengali", "Hind Siliguri", sans-serif';
  return { fontSize: 16, text: `পর্ব ${toBengaliDigits(porboNumber)}` };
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
  flipY: number,
  color = '#B88435'
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flipX, flipY);

  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, 40);
  ctx.lineTo(0, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(9, 31);
  ctx.lineTo(9, 9);
  ctx.lineTo(31, 9);
  ctx.stroke();

  ctx.globalAlpha = 0.95;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(19, 13);
  ctx.lineTo(25, 19);
  ctx.lineTo(19, 25);
  ctx.lineTo(13, 19);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/**
 * Draws a tapered gold-foil rule centered on an 8-point geometric rosette.
 */
function drawEightPointRosetteDivider(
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
  grad.addColorStop(0, 'rgba(184, 132, 53, 0)');
  grad.addColorStop(0.22, 'rgba(184, 132, 53, 0.65)');
  grad.addColorStop(0.5, 'rgba(184, 132, 53, 0.95)');
  grad.addColorStop(0.78, 'rgba(184, 132, 53, 0.65)');
  grad.addColorStop(1, 'rgba(184, 132, 53, 0)');

  ctx.strokeStyle = grad;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(centerX - halfSpan, y);
  ctx.lineTo(centerX - 24, y);
  ctx.moveTo(centerX + 24, y);
  ctx.lineTo(centerX + halfSpan, y);
  ctx.stroke();

  // Flanking micro-diamonds
  for (const offset of [-32, 32]) {
    ctx.fillStyle = 'rgba(184, 132, 53, 0.78)';
    ctx.beginPath();
    ctx.moveTo(centerX + offset, y - 3.5);
    ctx.lineTo(centerX + offset + 3.5, y);
    ctx.lineTo(centerX + offset, y + 3.5);
    ctx.lineTo(centerX + offset - 3.5, y);
    ctx.closePath();
    ctx.fill();
  }

  // 8-point rosette star at center (two overlapping squares rotated 45 deg)
  const rOuter = 13;
  ctx.translate(centerX, y);
  ctx.strokeStyle = '#B88435';
  ctx.fillStyle = 'rgba(184, 132, 53, 0.16)';
  ctx.lineWidth = 1.6;

  for (const angle of [0, Math.PI / 4]) {
    ctx.save();
    ctx.rotate(angle);
    const side = rOuter * Math.SQRT2 * 0.78;
    ctx.beginPath();
    ctx.rect(-side / 2, -side / 2, side, side);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Inner gold jewel dot
  ctx.fillStyle = '#B88435';
  ctx.beginPath();
  ctx.arc(0, 0, 3.3, 0, Math.PI * 2);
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
 * Renders a crisp 1080x1080 (1:1 square) archival-book-style PNG takeaway card
 * completely client-side on an offscreen HTML5 Canvas (zero server cost).
 */
export async function generateTakeawayCardBlob(
  options: TakeawayCardOptions
): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts) {
    try {
      await Promise.allSettled([
        document.fonts.ready,
        document.fonts.load('700 32px "Noto Serif Bengali"'),
        document.fonts.load('600 22px "Hind Siliguri"'),
      ]);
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

  const frameGrad = ctx.createLinearGradient(0, 0, CARD_WIDTH, CARD_HEIGHT);
  frameGrad.addColorStop(0, 'rgba(229, 184, 105, 0.14)');
  frameGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
  frameGrad.addColorStop(1, 'rgba(229, 184, 105, 0.1)');
  ctx.fillStyle = frameGrad;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // 2. Inner archival cotton-rag parchment page
  const mat = 34;
  const pageX = mat;
  const pageY = mat;
  const pageW = CARD_WIDTH - mat * 2;
  const pageH = CARD_HEIGHT - mat * 2;

  const paperGrad = ctx.createRadialGradient(
    CARD_WIDTH / 2,
    CARD_HEIGHT * 0.38,
    70,
    CARD_WIDTH / 2,
    CARD_HEIGHT / 2,
    CARD_HEIGHT * 0.65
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
  for (let i = 0; i < 520; i++) {
    const sx = pageX + nextRand() * pageW;
    const sy = pageY + nextRand() * pageH;
    const alpha = 0.015 + nextRand() * 0.028;
    ctx.fillStyle =
      nextRand() > 0.5
        ? `rgba(110, 74, 34, ${alpha})`
        : `rgba(255, 250, 240, ${alpha})`;
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.restore();

  // 3. Double gold-foil archival frame geometry
  const inset1 = pageX + 22;
  const inset1Y = pageY + 22;
  const inset1W = pageW - 44;
  const inset1H = pageH - 44;

  const inset2 = inset1 + 9;
  const inset2Y = inset1Y + 9;
  const inset2W = inset1W - 18;
  const inset2H = inset1H - 18;

  // Full-width dark walnut (#1C1009) bottom banner bar inside the inner gold frame
  const bannerH = 114;
  const bannerX = inset2;
  const bannerW = inset2W;
  const bannerY = inset2Y + inset2H - bannerH;

  ctx.fillStyle = '#1C1009';
  ctx.fillRect(bannerX, bannerY, bannerW, bannerH);

  // Subtle gold hairline separating parchment & bottom banner bar
  ctx.strokeStyle = 'rgba(184, 132, 53, 0.78)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(bannerX, bannerY);
  ctx.lineTo(bannerX + bannerW, bannerY);
  ctx.stroke();

  // Double gold-foil rules drawn over page + banner so frame encloses cleanly
  ctx.strokeStyle = 'rgba(184, 132, 53, 0.78)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(inset1, inset1Y, inset1W, inset1H);

  ctx.strokeStyle = 'rgba(184, 132, 53, 0.36)';
  ctx.lineWidth = 1.25;
  ctx.strokeRect(inset2, inset2Y, inset2W, inset2H);

  // Top & bottom corner flourishes
  drawCornerFiligree(ctx, inset1 + 15, inset1Y + 15, 1, 1, '#B88435');
  drawCornerFiligree(ctx, inset1 + inset1W - 15, inset1Y + 15, -1, 1, '#B88435');
  drawCornerFiligree(
    ctx,
    inset1 + 15,
    inset1Y + inset1H - 15,
    1,
    -1,
    'rgba(229, 184, 105, 0.55)'
  );
  drawCornerFiligree(
    ctx,
    inset1 + inset1W - 15,
    inset1Y + inset1H - 15,
    -1,
    -1,
    'rgba(229, 184, 105, 0.55)'
  );

  // 4. Top Brand Crest ("পুঁথিঘর") & 8-point rosette divider
  const centerX = CARD_WIDTH / 2;
  drawBookCrest(ctx, centerX, 106);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#5D391A';
  ctx.font = '700 30px "Noto Serif Bengali", Georgia, serif';
  ctx.fillText('পুঁথিঘর', centerX, 146);

  ctx.fillStyle = '#8F6A3B';
  ctx.font = '500 18px "Hind Siliguri", sans-serif';
  ctx.fillText(
    options.categoryLabel
      ? `${options.categoryLabel} • বাংলা অডিওবুক`
      : 'বাংলা চিত্রিত অডিও গ্রন্থাগার',
    centerX,
    180
  );

  drawEightPointRosetteDivider(ctx, centerX, 214, 240);

  // 5. Book Title, Porbo Badge & Optional Source Reference
  const titleFitted = fitLinesWithFontSizes(
    ctx,
    options.bookTitle,
    820,
    2,
    [40, 35, 31, 27],
    (size) => `700 ${size}px "Noto Serif Bengali", Georgia, serif`
  );

  ctx.fillStyle = '#23160E';
  ctx.font = `700 ${titleFitted.fontSize}px "Noto Serif Bengali", Georgia, serif`;
  let cursorY = 260;
  for (const line of titleFitted.lines) {
    ctx.fillText(line, centerX, cursorY);
    cursorY += titleFitted.fontSize * 1.28;
  }

  // Porbo pill badge
  const rawPorboBadge = `পর্ব ${toBengaliDigits(options.porboNumber)} · ${options.porboTitle.trim()}`;
  const badgeFitted = fitLinesWithFontSizes(
    ctx,
    rawPorboBadge,
    720,
    1,
    [21, 19, 17, 15],
    (size) => `600 ${size}px "Hind Siliguri", sans-serif`
  );
  const badgeText = badgeFitted.lines[0] || rawPorboBadge;
  ctx.font = `600 ${badgeFitted.fontSize}px "Hind Siliguri", sans-serif`;
  const badgeTextW = ctx.measureText(badgeText).width;
  const badgeW = Math.min(790, badgeTextW + 52);
  const badgeH = 42;
  const badgeY = cursorY - 2;

  drawRoundedRectPath(ctx, centerX - badgeW / 2, badgeY, badgeW, badgeH, 21);
  ctx.fillStyle = 'rgba(166, 94, 46, 0.12)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(166, 94, 46, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#8C431C';
  ctx.fillText(badgeText, centerX, badgeY + badgeH / 2 + 1);

  let afterHeaderY = badgeY + badgeH;

  // Optional archival source reference if provided
  const cleanSourceRef = options.sourceRefBn?.replace(/\s+/g, ' ').trim();
  if (cleanSourceRef) {
    const sourceFitted = fitLinesWithFontSizes(
      ctx,
      `সূত্র: ${cleanSourceRef}`,
      780,
      1,
      [17, 15, 14],
      (size) => `500 ${size}px "Hind Siliguri", sans-serif`
    );
    ctx.fillStyle = '#7A5B3A';
    ctx.font = `500 ${sourceFitted.fontSize}px "Hind Siliguri", sans-serif`;
    ctx.fillText(
      sourceFitted.lines[0] || cleanSourceRef,
      centerX,
      afterHeaderY + 23
    );
    afterHeaderY += 36;
  }

  // 6. Centerpiece Archival Takeaway Quote Box
  const quoteBoxX = 112;
  const quoteBoxY = afterHeaderY + 22;
  const quoteBoxW = CARD_WIDTH - quoteBoxX * 2;
  const quoteBoxBottom = bannerY - 24;
  const quoteBoxH = Math.max(300, quoteBoxBottom - quoteBoxY);

  drawRoundedRectPath(ctx, quoteBoxX, quoteBoxY, quoteBoxW, quoteBoxH, 12);
  ctx.fillStyle = 'rgba(255, 252, 244, 0.76)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(184, 132, 53, 0.44)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Subtle top label inside quote card
  ctx.fillStyle = '#9B5828';
  ctx.font = '600 20px "Hind Siliguri", sans-serif';
  ctx.fillText('পর্বের মূল ভাবনা', centerX, quoteBoxY + 34);

  // Decorative opening quotation mark
  ctx.fillStyle = 'rgba(184, 132, 53, 0.34)';
  ctx.font = '700 92px Georgia, serif';
  ctx.fillText('“', centerX, quoteBoxY + 90);

  // Complete-sentence Bengali fitting (never cuts mid-clause with `…`)
  const quoteMaxWidth = quoteBoxW - 96;
  const hasAuthor = Boolean(options.author.trim());
  const quoteAreaTop = quoteBoxY + 108;
  const quoteAreaBottom = quoteBoxBottom - (hasAuthor ? 56 : 26);
  const quoteAreaH = Math.max(140, quoteAreaBottom - quoteAreaTop);

  const fittedQuote = fitCompleteSentencesInQuoteBox(
    ctx,
    options.takeawayBn,
    quoteMaxWidth,
    quoteAreaH
  );

  const totalQuoteBlockH = fittedQuote.lines.length * fittedQuote.lineHeight;
  const startQuoteY =
    quoteAreaTop +
    Math.max(0, (quoteAreaH - totalQuoteBlockH) / 2) +
    fittedQuote.lineHeight * 0.48;

  ctx.fillStyle = '#241811';
  ctx.font = `600 ${fittedQuote.fontSize}px "Noto Serif Bengali", Georgia, serif`;
  fittedQuote.lines.forEach((line, idx) => {
    ctx.fillText(line, centerX, startQuoteY + idx * fittedQuote.lineHeight);
  });

  // Author attribution at bottom of quote box
  if (hasAuthor) {
    ctx.fillStyle = '#73573A';
    ctx.font = '500 21px "Hind Siliguri", sans-serif';
    ctx.fillText(
      `— ${options.author.trim()}`,
      centerX,
      quoteBoxBottom - 26
    );
  }

  // 7. Bottom Dark Walnut Banner Content (Bold white 1-line lesson + Warm gold CTA subline)
  const bannerLessonMaxW = bannerW - 76;
  const fittedLesson = fitSingleLinePunchyLesson(
    ctx,
    options.takeawayBn,
    options.porboNumber,
    options.porboTitle,
    bannerLessonMaxW
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${fittedLesson.fontSize}px "Noto Serif Bengali", "Hind Siliguri", sans-serif`;
  ctx.fillText(fittedLesson.text, centerX, bannerY + 38);

  const fittedSubline = fitLinesWithFontSizes(
    ctx,
    BANNER_SUBLINE,
    bannerLessonMaxW,
    1,
    [20, 18, 16],
    (size) => `600 ${size}px "Hind Siliguri", sans-serif`
  );
  ctx.fillStyle = '#E5B869';
  ctx.font = `600 ${fittedSubline.fontSize}px "Hind Siliguri", sans-serif`;
  ctx.fillText(
    fittedSubline.lines[0] || BANNER_SUBLINE,
    centerX,
    bannerY + 79
  );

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
 * Generates the 1080x1080 archival PNG takeaway card and shares it via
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

