import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileAudio,
  FileText,
  Link2,
  Play,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  CustomPorboAudioOverride,
  Porbo,
  Story,
} from '../types/story';
import { formatBengaliTime, toBengaliDigits } from '../utils/bengali';
import {
  generateSampleVtt,
  parseSubtitleFile,
  type ParsedSubtitleResult,
} from '../utils/subtitleParser';

interface AudioUploaderModalProps {
  isOpen: boolean;
  story: Story;
  activePorboId: string;
  existingOverrides: Record<string, CustomPorboAudioOverride>;
  onClose: () => void;
  onSaveOverride: (
    override: CustomPorboAudioOverride,
    playImmediately: boolean
  ) => void;
  onRemoveOverride: (porboId: string) => void;
}

function probeAudioDuration(url: string): Promise<number | null> {
  return new Promise((resolve) => {
    if (typeof Audio === 'undefined') {
      resolve(null);
      return;
    }
    const probe = new Audio();
    probe.preload = 'metadata';
    const cleanup = () => {
      probe.onloadedmetadata = null;
      probe.onerror = null;
      probe.src = '';
    };
    const timer = window.setTimeout(() => {
      cleanup();
      resolve(null);
    }, 5000);

    probe.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const dur =
        Number.isFinite(probe.duration) && probe.duration > 0
          ? probe.duration
          : null;
      cleanup();
      resolve(dur);
    };
    probe.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      resolve(null);
    };
    probe.src = url;
  });
}

export const AudioUploaderModal: React.FC<AudioUploaderModalProps> = ({
  isOpen,
  story,
  activePorboId,
  existingOverrides,
  onClose,
  onSaveOverride,
  onRemoveOverride,
}) => {
  const [selectedPorboId, setSelectedPorboId] = useState(activePorboId);
  const [sourceTab, setSourceTab] = useState<'file' | 'url'>('file');

  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [hostedUrl, setHostedUrl] = useState('');
  const [detectedDurationSec, setDetectedDurationSec] = useState<number | null>(
    null
  );

  const [subtitleFilename, setSubtitleFilename] = useState('');
  const [subtitleText, setSubtitleText] = useState('');
  const [parsedSubtitles, setParsedSubtitles] =
    useState<ParsedSubtitleResult | null>(null);
  const [subtitleError, setSubtitleError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const subtitleInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedPorboId(activePorboId);
      setFormError(null);
      setSubtitleError(null);
      const existing = existingOverrides[activePorboId];
      if (existing && !existing.isLocalBlob) {
        setSourceTab('url');
        setHostedUrl(existing.audioUrl);
        setDetectedDurationSec(existing.totalDurationSec ?? null);
      } else {
        setSourceTab('file');
        setHostedUrl('');
        setDetectedDurationSec(existing?.totalDurationSec ?? null);
      }
      setAudioFile(null);
      setSubtitleFilename(existing?.subtitleLabel ?? '');
      setSubtitleText('');
      setParsedSubtitles(
        existing?.cues && existing.cues.length > 0
          ? {
              format: 'vtt',
              cues: existing.cues,
              totalDurationSec:
                existing.cues[existing.cues.length - 1]?.endTime ?? 0,
            }
          : null
      );
    }
  }, [isOpen, activePorboId, existingOverrides]);

  const selectedPorbo: Porbo = useMemo(
    () =>
      story.porbos.find((p) => p.id === selectedPorboId) ?? story.porbos[0],
    [story.porbos, selectedPorboId]
  );

  const totalSentencesInPorbo = useMemo(
    () =>
      selectedPorbo.pages.reduce((sum, page) => sum + page.segments.length, 0),
    [selectedPorbo]
  );

  const existingForSelected = existingOverrides[selectedPorbo.id] ?? null;

  if (!isOpen) return null;

  const handlePorboChange = (nextId: string) => {
    setSelectedPorboId(nextId);
    setFormError(null);
    const existing = existingOverrides[nextId];
    if (existing && !existing.isLocalBlob) {
      setSourceTab('url');
      setHostedUrl(existing.audioUrl);
    } else {
      setHostedUrl('');
    }
    setAudioFile(null);
    setDetectedDurationSec(existing?.totalDurationSec ?? null);
    setSubtitleFilename(existing?.subtitleLabel ?? '');
    setSubtitleText('');
    setParsedSubtitles(
      existing?.cues && existing.cues.length > 0
        ? {
            format: 'vtt',
            cues: existing.cues,
            totalDurationSec:
              existing.cues[existing.cues.length - 1]?.endTime ?? 0,
          }
        : null
    );
  };

  const handleAudioFileSelected = async (file: File | null) => {
    if (!file) return;
    setFormError(null);
    setAudioFile(file);
    const tempUrl = URL.createObjectURL(file);
    const dur = await probeAudioDuration(tempUrl);
    URL.revokeObjectURL(tempUrl);
    setDetectedDurationSec(dur);
  };

  const handleSubtitleFileSelected = async (file: File | null) => {
    if (!file) return;
    setSubtitleError(null);
    try {
      const content = await file.text();
      const parsed = parseSubtitleFile(content, file.name);
      setSubtitleFilename(file.name);
      setSubtitleText(content);
      setParsedSubtitles(parsed);
    } catch (err) {
      setParsedSubtitles(null);
      setSubtitleError(
        err instanceof Error ? err.message : 'সাবটাইটেল ফাইল পড়া যায়নি।'
      );
    }
  };

  const handleParsePastedSubtitles = (raw: string) => {
    setSubtitleText(raw);
    if (!raw.trim()) {
      setParsedSubtitles(null);
      setSubtitleError(null);
      setSubtitleFilename('');
      return;
    }
    try {
      const parsed = parseSubtitleFile(raw, 'pasted.vtt');
      setParsedSubtitles(parsed);
      setSubtitleFilename('পেস্ট করা টাইমস্ট্যাম্প');
      setSubtitleError(null);
    } catch (err) {
      setParsedSubtitles(null);
      setSubtitleError(
        err instanceof Error ? err.message : 'টাইমস্ট্যাম্প ফরম্যাট সঠিক নয়।'
      );
    }
  };

  const handleDownloadSampleVtt = () => {
    const vtt = generateSampleVtt(selectedPorbo);
    const blob = new Blob([vtt], { type: 'text/vtt;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedPorbo.id}-template.vtt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSubmit = async (playImmediately: boolean) => {
    setFormError(null);

    let finalAudioUrl = '';
    let audioLabel = '';
    let isLocalBlob = false;

    if (sourceTab === 'file') {
      if (audioFile) {
        finalAudioUrl = URL.createObjectURL(audioFile);
        audioLabel = audioFile.name;
        isLocalBlob = true;
      } else if (existingForSelected) {
        finalAudioUrl = existingForSelected.audioUrl;
        audioLabel = existingForSelected.audioLabel;
        isLocalBlob = existingForSelected.isLocalBlob;
      } else {
        setFormError('অনুগ্রহ করে একটি .mp3 বা .wav অডিও ফাইল নির্বাচন করুন।');
        return;
      }
    } else {
      const cleaned = hostedUrl.trim();
      if (!cleaned) {
        setFormError('অনুগ্রহ করে একটি বৈধ অডিও URL (যেমন https://...mp3) দিন।');
        return;
      }
      if (!/^https?:\/\//i.test(cleaned) && !cleaned.startsWith('/')) {
        setFormError('অডিও লিংক অবশ্যই https:// বা / দিয়ে শুরু হতে হবে।');
        return;
      }
      finalAudioUrl = cleaned;
      audioLabel = cleaned.split('/').pop()?.split('?')[0] || 'হোস্টেড অডিও';
      isLocalBlob = false;
    }

    setIsSaving(true);
    try {
      let durationSec = detectedDurationSec;
      if (!durationSec) {
        durationSec = await probeAudioDuration(finalAudioUrl);
      }

      const override: CustomPorboAudioOverride = {
        porboId: selectedPorbo.id,
        audioUrl: finalAudioUrl,
        audioLabel,
        isLocalBlob,
        subtitleLabel: parsedSubtitles
          ? subtitleFilename || `${parsedSubtitles.format.toUpperCase()} সিঙ্ক`
          : undefined,
        cues: parsedSubtitles?.cues,
        totalDurationSec:
          durationSec ??
          parsedSubtitles?.totalDurationSec ??
          selectedPorbo.totalDurationSec,
        updatedAt: Date.now(),
      };

      onSaveOverride(override, playImmediately);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="audio-uploader-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#120B07]/75 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-[6px] border border-[var(--desk-border)] bg-[var(--paper-bg)] text-[var(--ink-primary)] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--desk-border)] bg-[var(--paper-alt)] px-5 py-4">
          <div>
            <h2
              id="audio-uploader-title"
              className="font-literary text-lg font-bold text-[var(--ink-primary)]"
            >
              ফ্রি অডিও যুক্ত করুন
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
              যেকোনো পর্বের জন্য MP3/WAV ও ঐচ্ছিক .vtt/.srt টাইমস্ট্যাম্প যুক্ত করে তাৎক্ষণিক রিড-অ্যালং পরীক্ষা করুন
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[4px] text-[var(--ink-secondary)] hover:bg-[var(--paper-bg)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* 1. Target Porbo Selector */}
          <div>
            <label
              htmlFor="uploader-porbo-select"
              className="block text-xs font-semibold text-[var(--ink-secondary)]"
            >
              পর্ব নির্বাচন করুন
            </label>
            <select
              id="uploader-porbo-select"
              value={selectedPorbo.id}
              onChange={(e) => handlePorboChange(e.target.value)}
              className="mt-1.5 w-full rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-alt)] px-3 py-2 text-sm text-[var(--ink-primary)] focus:border-[var(--accent)] focus:outline-none"
            >
              {story.porbos.map((p) => {
                const hasCustom = Boolean(existingOverrides[p.id]);
                return (
                  <option key={p.id} value={p.id}>
                    পর্ব {toBengaliDigits(p.number)}: {p.title}
                    {hasCustom ? ' (কাস্টম অডিও যুক্ত)' : ''}
                  </option>
                );
              })}
            </select>
            <p className="mt-1 text-[11px] text-[var(--ink-muted)]">
              এই পর্বে মোট {toBengaliDigits(selectedPorbo.pages.length)} পৃষ্ঠা ও{' '}
              {toBengaliDigits(totalSentencesInPorbo)}টি বাক্য রয়েছে।
            </p>
          </div>

          {/* Existing custom audio notice */}
          {existingForSelected && (
            <div className="flex items-center justify-between gap-2 rounded-[4px] border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3 py-2 text-xs">
              <div className="min-w-0">
                <p className="font-semibold text-[var(--accent)] truncate">
                  সক্রিয় অডিও: {existingForSelected.audioLabel}
                </p>
                {existingForSelected.subtitleLabel && (
                  <p className="text-[11px] text-[var(--ink-secondary)]">
                    টাইমস্ট্যাম্প: {existingForSelected.subtitleLabel}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  onRemoveOverride(selectedPorbo.id);
                  setAudioFile(null);
                  setHostedUrl('');
                  setParsedSubtitles(null);
                  setSubtitleFilename('');
                  setSubtitleText('');
                  setDetectedDurationSec(null);
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-[4px] border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-500/20 dark:text-red-300 transition-colors cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
                সরান
              </button>
            </div>
          )}

          {/* 2. Audio Source Tabs */}
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                অডিও ফাইল (.mp3 / .wav / .m4a)
              </span>
              <div className="inline-flex rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-alt)] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setSourceTab('file');
                    setFormError(null);
                  }}
                  className={`inline-flex items-center gap-1 rounded-[3px] px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                    sourceTab === 'file'
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <Upload className="h-3 w-3" />
                  লোকাল ফাইল
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSourceTab('url');
                    setFormError(null);
                  }}
                  className={`inline-flex items-center gap-1 rounded-[3px] px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                    sourceTab === 'url'
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  <Link2 className="h-3 w-3" />
                  হোস্টেড URL
                </button>
              </div>
            </div>

            {sourceTab === 'file' ? (
              <div className="mt-2">
                <input
                  ref={audioInputRef}
                  type="file"
                  accept="audio/*,.mp3,.wav,.m4a,.ogg"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    void handleAudioFileSelected(f);
                  }}
                />
                <button
                  type="button"
                  onClick={() => audioInputRef.current?.click()}
                  className="flex w-full items-center justify-between gap-3 rounded-[5px] border border-dashed border-[var(--desk-border)] bg-[var(--paper-alt)]/70 px-4 py-3 text-left hover:border-[var(--accent)] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
                      <FileAudio className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--ink-primary)] truncate">
                        {audioFile
                          ? audioFile.name
                          : 'কম্পিউটার বা ফোন থেকে MP3/WAV নির্বাচন করুন'}
                      </p>
                      <p className="text-[11px] text-[var(--ink-muted)]">
                        {audioFile && detectedDurationSec
                          ? `সময়কাল: ${formatBengaliTime(detectedDurationSec)} — সরাসরি ব্রাউজারে চলবে`
                          : 'শূন্য খরচ • সরাসরি HTML5 অডিও প্লেব্যাক'}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-primary)]">
                    ফাইল বাছুন
                  </span>
                </button>
              </div>
            ) : (
              <div className="mt-2">
                <input
                  type="url"
                  value={hostedUrl}
                  onChange={(e) => setHostedUrl(e.target.value)}
                  placeholder="https://example.com/porbo-1.mp3"
                  className="w-full rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-alt)] px-3 py-2 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-[var(--ink-muted)]">
                  যেকোনো সরাসরি MP3/WAV লিংক দিন (যেমন Cloudflare R2, GitHub Raw, বা আপনার সার্ভার)।
                </p>
              </div>
            )}
          </div>

          {/* 3. Optional VTT / SRT / JSON Subtitles */}
          <div className="border-t border-[var(--desk-border)]/70 pt-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                ঐচ্ছিক টাইমস্ট্যাম্প ফাইল (.vtt / .srt / .json)
              </span>
              <button
                type="button"
                onClick={handleDownloadSampleVtt}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                <Download className="h-3 w-3" />
                নমুনা .vtt ডাউনলোড
              </button>
            </div>

            <input
              ref={subtitleInputRef}
              type="file"
              accept=".vtt,.srt,.json,text/vtt,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                void handleSubtitleFileSelected(f);
              }}
            />

            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => subtitleInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-alt)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--accent)] transition-colors cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5 text-[var(--accent)]" />
                {subtitleFilename || '.vtt বা .srt ফাইল যুক্ত করুন'}
              </button>

              {parsedSubtitles && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {toBengaliDigits(parsedSubtitles.cues.length)}টি কিউ সিঙ্ক প্রস্তুত
                </span>
              )}
            </div>

            <textarea
              rows={3}
              value={subtitleText}
              onChange={(e) => handleParsePastedSubtitles(e.target.value)}
              placeholder={`অথবা এখানে সরাসরি WebVTT/SRT পেস্ট করুন (যেমন Microsoft Edge TTS থেকে তৈরি)...\n00:00:00.000 --> 00:00:05.200\nপ্রথম বাক্য...`}
              className="mt-2 w-full rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-alt)] px-3 py-2 font-mono text-[11px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
            />

            {subtitleError && (
              <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                {subtitleError}
              </p>
            )}

            <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--ink-muted)]">
              টিপস: .vtt ফাইল না দিলেও চিন্তা নেই — অডিওর মোট দৈর্ঘ্য অনুযায়ী প্রতিটি বাক্য স্বয়ংক্রিয়ভাবে সিঙ্ক হয়ে যাবে। ফ্রি বাংলা অডিও ও .vtt তৈরি করতে{' '}
              <span className="font-mono text-[10px]">edge-tts --voice bn-BD-PradeepNeural</span>{' '}
              ব্যবহার করতে পারেন।
            </p>
          </div>

          {formError && (
            <div className="rounded-[4px] border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {formError}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--desk-border)] bg-[var(--paper-alt)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-bg)] px-3.5 py-2 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
          >
            বাতিল
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSubmit(false)}
            className="rounded-[4px] border border-[var(--accent)] bg-[var(--paper-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors cursor-pointer disabled:opacity-50"
          >
            শুধু সংরক্ষণ করুন
          </button>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSubmit(true)}
            className="inline-flex items-center gap-1.5 rounded-[4px] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] shadow-xs hover:bg-[var(--accent-hover)] transition-colors cursor-pointer disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            সংরক্ষণ ও শুনুন
          </button>
        </div>
      </div>
    </div>
  );
};
