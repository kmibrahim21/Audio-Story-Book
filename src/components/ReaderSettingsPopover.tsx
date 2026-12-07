import React, { useEffect, useRef } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import type { ReaderSettings, ReaderTheme } from '../types/story';

interface ReaderSettingsPopoverProps {
  isOpen: boolean;
  settings: ReaderSettings;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<ReaderSettings>) => void;
}

const FONT_LABELS = ['ছোট', 'স্বাভাবিক', 'বড়', 'অতিরিক্ত বড়'];

const THEME_OPTIONS: {
  id: ReaderTheme;
  label: string;
  swatchBg: string;
  swatchInk: string;
}[] = [
  {
    id: 'warm',
    label: 'উষ্ণ কাগজ',
    swatchBg: '#FAF6EE',
    swatchInk: '#1F1A17',
  },
  {
    id: 'sepia',
    label: 'সেপিয়া',
    swatchBg: '#F3E7D0',
    swatchInk: '#2B2016',
  },
  {
    id: 'night',
    label: 'রাত্রিকালীন',
    swatchBg: '#1C1916',
    swatchInk: '#E8E1D5',
  },
];

export const ReaderSettingsPopover: React.FC<ReaderSettingsPopoverProps> = ({
  isOpen,
  settings,
  onClose,
  onUpdateSettings,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="পাঠের সেটিংস"
      className="absolute top-full right-0 z-50 mt-2 w-76 rounded-[6px] border border-[var(--desk-border)] bg-[var(--paper-bg)] p-4 text-[var(--ink-primary)] shadow-xl"
    >
      <div className="flex items-center justify-between border-b border-[var(--desk-border)] pb-2.5">
        <span className="text-sm font-semibold">পাঠের সেটিংস</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="বন্ধ করুন"
          className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] text-[var(--ink-muted)] hover:bg-[var(--paper-alt)] hover:text-[var(--ink-primary)] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Font Size */}
      <div className="mt-3.5">
        <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)]">
          <span>অক্ষরের আকার</span>
          <span className="font-medium text-[var(--ink-primary)]">
            {FONT_LABELS[settings.fontScale] ?? 'স্বাভাবিক'}
          </span>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={settings.fontScale <= 0}
            onClick={() =>
              onUpdateSettings({
                fontScale: Math.max(0, settings.fontScale - 1),
              })
            }
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-alt)] text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent)] disabled:opacity-35 cursor-pointer"
          >
            <Minus className="h-3.5 w-3.5" />
            <span>A-</span>
          </button>
          <button
            type="button"
            disabled={settings.fontScale >= 3}
            onClick={() =>
              onUpdateSettings({
                fontScale: Math.min(3, settings.fontScale + 1),
              })
            }
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-alt)] text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent)] disabled:opacity-35 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>A+</span>
          </button>
        </div>
      </div>

      {/* Reading Theme */}
      <div className="mt-4 border-t border-[var(--desk-border)] pt-3.5">
        <span className="text-xs text-[var(--ink-secondary)]">কাগজের রং ও থিম</span>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {THEME_OPTIONS.map((t) => {
            const selected = settings.theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onUpdateSettings({ theme: t.id })}
                className={`flex flex-col items-center gap-1.5 rounded-[4px] border p-2 text-xs font-medium transition-colors cursor-pointer ${
                  selected
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--desk-border)] text-[var(--ink-secondary)] hover:border-[var(--ink-muted)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="flex h-6 w-full items-center justify-center rounded-[2px] border border-black/15 font-literary text-xs font-bold"
                  style={{ backgroundColor: t.swatchBg, color: t.swatchInk }}
                >
                  অ
                </span>
                <span className="whitespace-nowrap">{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Male Storyteller Voice Selection */}
      <div className="mt-4 border-t border-[var(--desk-border)] pt-3.5">
        <span className="text-xs text-[var(--ink-secondary)]">
          গল্পকারের কণ্ঠস্বর (পুরুষ কণ্ঠ)
        </span>
        <div className="mt-2 space-y-1.5">
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ neuralVoice: 'bn-BD-PradeepNeural' })
            }
            className={`flex w-full items-center justify-between rounded-[4px] border px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
              settings.neuralVoice === 'bn-BD-PradeepNeural'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                : 'border-[var(--desk-border)] text-[var(--ink-secondary)] hover:border-[var(--ink-muted)]'
            }`}
          >
            <span>গল্পকার: প্রদীপ - গভীর পুরুষ কণ্ঠ</span>
            <span className="text-[10px] opacity-75">বাংলাদেশ</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({ neuralVoice: 'bn-IN-BashkarNeural' })
            }
            className={`flex w-full items-center justify-between rounded-[4px] border px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
              settings.neuralVoice === 'bn-IN-BashkarNeural'
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                : 'border-[var(--desk-border)] text-[var(--ink-secondary)] hover:border-[var(--ink-muted)]'
            }`}
          >
            <span>গল্পকার: ভাস্কর - সাহিত্যিক পুরুষ কণ্ঠ</span>
            <span className="text-[10px] opacity-75">সাহিত্য</span>
          </button>
        </div>

        {/* Dual-Voice Dialogue Mode toggle */}
        <label className="mt-2.5 flex items-start justify-between gap-2.5 rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-alt)]/70 px-2.5 py-2 text-xs cursor-pointer">
          <span className="flex flex-col">
            <span className="font-medium text-[var(--ink-primary)]">
              ডায়ালগে আলাদা কণ্ঠ (বিটা)
            </span>
            <span className="mt-0.5 text-[11px] leading-snug text-[var(--ink-muted)]">
              ডুয়াল-ভয়েস ডায়ালগ মোড — সংলাপে ভিন্ন কণ্ঠস্বর
            </span>
          </span>
          <input
            type="checkbox"
            checked={settings.dualVoiceDialogue}
            onChange={(e) =>
              onUpdateSettings({ dualVoiceDialogue: e.target.checked })
            }
            className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)] cursor-pointer"
          />
        </label>
      </div>

      {/* Sound & Reading Preferences */}
      <div className="mt-4 space-y-2.5 border-t border-[var(--desk-border)] pt-3.5">
        <label className="flex items-center justify-between gap-2 text-xs cursor-pointer">
          <span className="text-[var(--ink-secondary)]">
            পৃষ্ঠা উল্টানোর কাগজের শব্দ
          </span>
          <input
            type="checkbox"
            checked={settings.flipSoundEnabled}
            onChange={(e) =>
              onUpdateSettings({ flipSoundEnabled: e.target.checked })
            }
            className="h-4 w-4 accent-[var(--accent)] cursor-pointer"
          />
        </label>

        <label className="flex items-center justify-between gap-2 text-xs cursor-pointer">
          <span className="text-[var(--ink-secondary)]">
            অটো পেজ উল্টানো (অডিও শেষে)
          </span>
          <input
            type="checkbox"
            checked={settings.autoFlip}
            onChange={(e) => onUpdateSettings({ autoFlip: e.target.checked })}
            className="h-4 w-4 accent-[var(--accent)] cursor-pointer"
          />
        </label>
      </div>
    </div>
  );
};
