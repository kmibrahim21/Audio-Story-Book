const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBengaliDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => BENGALI_DIGITS[Number(d)] ?? d);
}

export function formatBengaliTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return toBengaliDigits(`${mm}:${ss}`);
}

export function formatBengaliDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) {
    return `${toBengaliDigits(secs)} সেকেন্ড`;
  }
  if (secs < 10) {
    return `${toBengaliDigits(mins)} মিনিট`;
  }
  return `${toBengaliDigits(mins)} মি. ${toBengaliDigits(secs)} সে.`;
}

/**
 * Extracts the first visual Bengali grapheme cluster (including hasanta conjuncts
 * and trailing dependent vowel signs / chandrabindu / anusvara) so drop-caps never
 * split a Bengali akshara awkwardly.
 */
export function extractBengaliDropCap(text: string): { lead: string; rest: string } {
  const trimmed = text.trimStart();
  if (!trimmed) return { lead: '', rest: '' };

  const chars = Array.from(trimmed);
  let end = 1;

  // Include conjuncts chained with Virama (্ \u09CD) and trailing matras/diacritics
  while (end < chars.length) {
    const ch = chars[end];
    const code = ch.charCodeAt(0);
    const prevCode = chars[end - 1].charCodeAt(0);

    // Virama joins next consonant into the same akshara
    if (code === 0x09cd) {
      end += 1;
      continue;
    }
    if (prevCode === 0x09cd) {
      end += 1;
      continue;
    }
    // Dependent vowel signs, nukta, chandrabindu, anusvara, visarga
    if (
      (code >= 0x09be && code <= 0x09cc) ||
      code === 0x09d7 ||
      code === 0x09bc ||
      code === 0x0981 ||
      code === 0x0982 ||
      code === 0x0983
    ) {
      end += 1;
      continue;
    }
    break;
  }

  return {
    lead: chars.slice(0, end).join(''),
    rest: chars.slice(end).join(''),
  };
}
