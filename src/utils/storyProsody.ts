import type { BengaliNeuralVoice, SegmentMood } from '../types/story';

export interface ProsodyProfile {
  mood: SegmentMood | 'question';
  /** Clean, unwarped Edge TTS rate string (between -6% and +0%) */
  edgeRate: string;
  /** Natural Edge TTS pitch string (+0Hz or -1Hz max — zero warping) */
  edgePitch: string;
  /** Natural inter-sentence breathing pause in milliseconds (350ms–500ms) */
  pauseAfterMs: number;
  /** Friendly Bengali label */
  labelBn: string;
}

const SUSPENSE_CUES = [
  'নীরবতা',
  'অন্ধকার',
  'কুয়াশা',
  'ছায়া',
  'ফিসফিস',
  'রহস্য',
  'হঠাৎ',
  'স্তব্ধ',
  'শিউরে',
  'অদৃশ্য',
  'ভৌতিক',
  'চমকে',
  'নিস্তব্ধ',
];

const EMOTIONAL_CUES = [
  'অশ্রু',
  'কান্না',
  'দীর্ঘশ্বাস',
  'স্মৃতি',
  'হৃদয়',
  'ব্যথা',
  'মমতা',
  'বিরহ',
  'হারানো',
  'বিদায়',
];

/**
 * Resolves clean, natural, unwarped Bengali male storytelling settings for
 * `bn-BD-PradeepNeural` (default: rate -4%, pitch +0Hz) and
 * `bn-IN-BashkarNeural` (default: rate -3%, pitch +0Hz).
 *
 * Avoids heavy pitch/speed warping so the HD neural voice sounds crisp,
 * authentic, and human while using natural 350ms–500ms inter-sentence pauses.
 */
export function resolveSentenceProsody(
  text: string,
  explicitMood?: SegmentMood,
  voice: BengaliNeuralVoice = 'bn-BD-PradeepNeural'
): ProsodyProfile {
  const trimmed = text.trim();
  const isBashkar = voice === 'bn-IN-BashkarNeural';

  const makeProfile = (
    mood: SegmentMood | 'question',
    pradeepRate: string,
    bashkarRate: string,
    pradeepPitch: '+0Hz' | '-1Hz',
    pauseAfterMs: number,
    labelBn: string
  ): ProsodyProfile => ({
    mood,
    edgeRate: isBashkar ? bashkarRate : pradeepRate,
    edgePitch: isBashkar ? '+0Hz' : pradeepPitch,
    pauseAfterMs,
    labelBn,
  });

  // 1. Explicit mood tags
  if (explicitMood === 'narration') {
    return makeProfile('narration', '-4%', '-3%', '+0Hz', 380, 'গল্পকথন');
  }
  if (explicitMood === 'suspense') {
    return makeProfile('suspense', '-6%', '-5%', '-1Hz', 500, 'রহস্যময়');
  }
  if (explicitMood === 'emotional') {
    return makeProfile('emotional', '-5%', '-4%', '-1Hz', 460, 'আবেগঘন');
  }
  if (explicitMood === 'dramatic') {
    return makeProfile('dramatic', '+0%', '+0%', '+0Hz', 350, 'নাটকীয়');
  }
  if (explicitMood === 'dialogue') {
    const isQ =
      trimmed.endsWith('?') || trimmed.endsWith('?”') || trimmed.endsWith("?'");
    return makeProfile(
      isQ ? 'question' : 'dialogue',
      '-3%',
      '-2%',
      '+0Hz',
      380,
      isQ ? 'প্রশ্নবোধক' : 'সংলাপ'
    );
  }

  // 2. Subtle punctuation & cue detection
  if (trimmed.includes('...') || trimmed.includes('…')) {
    return makeProfile('suspense', '-6%', '-5%', '-1Hz', 500, 'রহস্যময়');
  }
  if (trimmed.endsWith('!') || trimmed.endsWith('!”') || trimmed.endsWith("!'")) {
    return makeProfile('dramatic', '+0%', '+0%', '+0Hz', 350, 'নাটকীয়');
  }
  if (trimmed.endsWith('?') || trimmed.endsWith('?”') || trimmed.endsWith("?'")) {
    return makeProfile('question', '-3%', '-2%', '+0Hz', 400, 'প্রশ্নবোধক');
  }
  if (SUSPENSE_CUES.some((cue) => trimmed.includes(cue))) {
    return makeProfile('suspense', '-6%', '-5%', '-1Hz', 480, 'রহস্যময়');
  }
  if (EMOTIONAL_CUES.some((cue) => trimmed.includes(cue))) {
    return makeProfile('emotional', '-5%', '-4%', '-1Hz', 450, 'আবেগঘন');
  }
  if (
    trimmed.includes('“') ||
    trimmed.includes('”') ||
    trimmed.includes('‘') ||
    trimmed.includes('"')
  ) {
    return makeProfile('dialogue', '-3%', '-2%', '+0Hz', 380, 'সংলাপ');
  }

  // 3. Default clean storytelling narration
  return makeProfile('narration', '-4%', '-3%', '+0Hz', 380, 'গল্পকথন');
}
