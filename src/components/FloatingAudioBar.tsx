import React from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  FileAudio,
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AudioSyncSnapshot } from '../audio/AudioSyncController';
import type {
  BengaliNeuralVoice,
  Porbo,
  ReaderSettings,
} from '../types/story';
import { formatBengaliTime, toBengaliDigits } from '../utils/bengali';

interface FloatingAudioBarProps {
  porbo: Porbo;
  audioState: AudioSyncSnapshot;
  settings: ReaderSettings;
  customAudioLabel?: string;
  onTogglePlay: () => void;
  onSkip: (deltaSec: number) => void;
  onSeek: (timeSec: number) => void;
  onChangeRate: (rate: 0.75 | 1 | 1.25 | 1.5) => void;
  onChangeNeuralVoice: (voice: BengaliNeuralVoice) => void;
  onToggleAutoFlip: () => void;
  onChangeVolume: (volume: number) => void;
}

const SPEED_OPTIONS: (0.75 | 1 | 1.25 | 1.5)[] = [0.75, 1, 1.25, 1.5];

const MOOD_LABELS: Record<AudioSyncSnapshot['activeMood'], string> = {
  narration: 'গল্পকথন',
  suspense: 'রহস্যময়',
  emotional: 'আবেগঘন',
  dramatic: 'নাটকীয়',
  dialogue: 'সংলাপ',
  question: 'প্রশ্নবোধক',
};

export const FloatingAudioBar: React.FC<FloatingAudioBarProps> = ({
  porbo,
  audioState,
  settings,
  customAudioLabel,
  onTogglePlay,
  onSkip,
  onSeek,
  onChangeRate,
  onChangeNeuralVoice,
  onToggleAutoFlip,
  onChangeVolume,
}) => {
  const duration = Math.max(1, audioState.duration);
  const progressPct = Math.min(
    100,
    Math.max(0, (audioState.currentTime / duration) * 100)
  );

  const cycleSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(settings.playbackRate);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    onChangeRate(next);
  };

  const toggleMute = () => {
    onChangeVolume(settings.volume > 0 ? 0 : 0.85);
  };

  const narratorShortLabel =
    settings.neuralVoice === 'bn-IN-BashkarNeural'
      ? 'গল্পকার: ভাস্কর - সাহিত্যিক পুরুষ কণ্ঠ'
      : 'গল্পকার: প্রদীপ - গভীর পুরুষ কণ্ঠ';

  const statusLabel = audioState.isBuffering
    ? 'অডিও প্রস্তুত হচ্ছে...'
    : audioState.isPlaying
      ? `পুঁথিঘর অডিও · ${MOOD_LABELS[audioState.activeMood]}`
      : 'পুঁথিঘর অডিও';

  return (
    <div
      role="region"
      aria-label="অডিও প্লেয়ার নিয়ন্ত্রণ"
      onContextMenu={(e) => e.preventDefault()}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--chrome-border)] bg-[var(--chrome-bg)] backdrop-blur-md select-none"
    >
      {/* Friendly Bengali Notice Banner if fallback has no Bengali voice or audio error */}
      {audioState.audioError && (
        <div
          role="alert"
          className="border-b border-amber-600/30 bg-amber-950/90 px-3 py-1.5 text-center text-xs text-amber-100"
        >
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-2">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-300" />
            <span>{audioState.audioError}</span>
          </div>
        </div>
      )}

      <div className="mx-auto max-w-6xl px-3 py-1.5 sm:px-6 sm:py-2">
        {/* Top Micro Progress Bar (Scrubber) */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <span className="text-[11px] font-medium text-[var(--ink-secondary)] tabular-nums whitespace-nowrap">
            {formatBengaliTime(audioState.currentTime)}
          </span>

          <div className="relative flex flex-1 items-center">
            <input
              type="range"
              min={0}
              max={duration}
              step={0.1}
              value={Math.min(duration, audioState.currentTime)}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="অডিও সময়সীমা"
              className="archival-range w-full"
              style={{
                background: `linear-gradient(to right, var(--accent) 0%, var(--accent) ${progressPct}%, var(--desk-border) ${progressPct}%, var(--desk-border) 100%)`,
                height: '4px',
                borderRadius: '999px',
              }}
            />
          </div>

          <span className="text-[11px] text-[var(--ink-muted)] tabular-nums whitespace-nowrap">
            {formatBengaliTime(duration)}
          </span>
        </div>

        {/* Main Controls Row */}
        <div className="mt-1 flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Current Porbo Label & Branded Audio Indicator */}
          <div className="hidden lg:flex min-w-0 max-w-[260px] flex-col gap-0.5">
            <span className="text-xs font-semibold text-[var(--ink-primary)] truncate">
              পর্ব {toBengaliDigits(porbo.number)}: {porbo.title}
            </span>
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="inline-flex max-w-full items-center gap-1.5 text-[11px] font-medium text-[var(--ink-muted)] truncate">
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)] ${
                    audioState.isPlaying ? 'animate-pulse' : 'opacity-55'
                  }`}
                />
                <span className="truncate">{statusLabel}</span>
              </span>
            </div>
          </div>

          {/* Center: Transport Buttons */}
          <div className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={() => onSkip(-10)}
              aria-label="১০ সেকেন্ড পেছনে যান"
              title="১০ সেকেন্ড পেছনে"
              className="inline-flex h-8 sm:h-9 items-center gap-1 rounded-[4px] px-1.5 sm:px-2 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--paper-alt)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span className="tabular-nums">১০</span>
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={audioState.isPlaying ? 'বিরতি দিন' : 'শুনুন'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-fg)] shadow-xs hover:bg-[var(--accent-hover)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            >
              {audioState.isBuffering ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : audioState.isPlaying ? (
                <Pause className="h-4 w-4 fill-current" />
              ) : (
                <Play className="h-4 w-4 translate-x-[1px] fill-current" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onSkip(10)}
              aria-label="১০ সেকেন্ড সামনে যান"
              title="১০ সেকেন্ড সামনে"
              className="inline-flex h-9 items-center gap-1 rounded-[4px] px-1.5 sm:px-2 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--paper-alt)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className="tabular-nums">১০</span>
              <RotateCw className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Right: Narrator Selector, Speed, Auto-Flip, Volume */}
          <div className="flex items-center gap-1 sm:gap-1.5">
            {audioState.mode === 'audio' ? (
              <span className="inline-flex h-8 max-w-[140px] items-center gap-1.5 rounded-[4px] border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-2 text-[11px] font-medium text-[var(--accent)]">
                <FileAudio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {customAudioLabel || 'পুঁথিঘর অডিও'}
                </span>
              </span>
            ) : (
              <div
                className="relative inline-flex items-center"
                title={narratorShortLabel}
              >
                <Mic
                  className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-[var(--accent)]"
                  aria-hidden="true"
                />
                <select
                  aria-label="গল্পকারের কণ্ঠস্বর"
                  value={settings.neuralVoice}
                  onChange={(e) =>
                    onChangeNeuralVoice(e.target.value as BengaliNeuralVoice)
                  }
                  className="h-8 max-w-[115px] sm:max-w-[175px] xl:max-w-[225px] cursor-pointer truncate rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-bg)] pl-7 pr-2 text-[11px] font-medium text-[var(--ink-primary)] hover:border-[var(--accent)] focus:border-[var(--accent)] focus:outline-none"
                >
                  <option value="bn-BD-PradeepNeural">
                    গল্পকার: প্রদীপ - গভীর পুরুষ কণ্ঠ
                  </option>
                  <option value="bn-IN-BashkarNeural">
                    গল্পকার: ভাস্কর - সাহিত্যিক পুরুষ কণ্ঠ
                  </option>
                </select>
              </div>
            )}

            {/* Speed Selector */}
            <button
              type="button"
              onClick={cycleSpeed}
              title="পাঠের গতি পরিবর্তন করুন"
              className="inline-flex h-8 min-w-[40px] items-center justify-center rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-bg)] px-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent)] transition-colors tabular-nums cursor-pointer whitespace-nowrap"
            >
              {toBengaliDigits(settings.playbackRate)}x
            </button>

            {/* Auto Page-Flip Toggle */}
            <button
              type="button"
              onClick={onToggleAutoFlip}
              aria-pressed={settings.autoFlip}
              title="অডিও শেষে স্বয়ংক্রিয়ভাবে পরবর্তী পৃষ্ঠা উল্টানো"
              className={`inline-flex h-8 items-center gap-1 rounded-[4px] border px-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                settings.autoFlip
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--desk-border)] bg-[var(--paper-bg)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <BookOpenCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden xl:inline">অটো</span>
            </button>

            {/* Volume Control */}
            <div className="hidden md:flex items-center gap-1 pl-0.5">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={settings.volume === 0 ? 'শব্দ চালু করুন' : 'নিঃশব্দ করুন'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] text-[var(--ink-secondary)] hover:bg-[var(--paper-alt)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
              >
                {settings.volume === 0 ? (
                  <VolumeX className="h-4 w-4" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.volume}
                onChange={(e) => onChangeVolume(Number(e.target.value))}
                aria-label="ভলিউম"
                className="archival-range w-14 lg:w-16"
                style={{
                  background: `linear-gradient(to right, var(--accent) 0%, var(--accent) ${settings.volume * 100}%, var(--desk-border) ${settings.volume * 100}%, var(--desk-border) 100%)`,
                  height: '4px',
                  borderRadius: '999px',
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
