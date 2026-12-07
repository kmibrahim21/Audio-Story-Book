import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  Compass,
  HelpCircle,
  MapPin,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';
import type { LivingCharacterCard } from '../types/story';
import { toBengaliDigits } from '../utils/bengali';

interface CharacterCardPopoverProps {
  character: LivingCharacterCard | null;
  onClose: () => void;
}

const KIND_LABELS: Record<LivingCharacterCard['kind'], string> = {
  character: 'চরিত্র পরিচিতি',
  place: 'ঐতিহাসিক স্থান',
  theme: 'মূল ভাবনা',
};

export const CharacterCardPopover: React.FC<CharacterCardPopoverProps> = ({
  character,
  onClose,
}) => {
  const [openQaIndex, setOpenQaIndex] = useState<number | null>(0);

  // Reset accordion state when switching to a different character card
  useEffect(() => {
    setOpenQaIndex(0);
  }, [character?.id]);

  // Close cleanly on Escape key
  useEffect(() => {
    if (!character) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [character, onClose]);

  const KindIcon =
    character?.kind === 'place'
      ? MapPin
      : character?.kind === 'theme'
        ? Compass
        : UserRound;

  return (
    <AnimatePresence>
      {character && (
        <motion.div
          key="character-card-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[3px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="character-card-title"
        >
          <motion.div
            key={character.id}
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="paper-texture relative w-full max-w-md overflow-hidden rounded-[6px] border border-[var(--desk-border)] bg-[var(--paper-bg)] text-[var(--ink-primary)] shadow-2xl"
          >
            {/* Subtle Engraved Archival Top Accent Rule */}
            <div
              aria-hidden="true"
              className="h-1 w-full bg-gradient-to-r from-transparent via-[var(--accent)] to-transparent opacity-80"
            />

            <div className="p-5 sm:p-6">
              {/* Header: Badge + Close */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                    <KindIcon className="h-3 w-3" aria-hidden="true" />
                    <span>{KIND_LABELS[character.kind]}</span>
                    <span aria-hidden="true" className="opacity-50">
                      ·
                    </span>
                    <span className="font-normal">{character.eraBn}</span>
                  </div>

                  <h3
                    id="character-card-title"
                    className="font-literary mt-2 text-xl font-bold leading-snug text-[var(--ink-primary)]"
                  >
                    {character.nameBn}
                  </h3>

                  <p
                    dir="rtl"
                    className="mt-0.5 text-sm font-medium text-[var(--accent)]/90"
                  >
                    {character.arabicName}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="কার্ড বন্ধ করুন"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--desk-border)] bg-[var(--paper-alt)] text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Short Historical Role / Identity */}
              <p className="font-literary mt-3 border-y border-[var(--desk-border)] py-3 text-[13.5px] leading-relaxed text-[var(--ink-secondary)]">
                {character.roleBn}
              </p>

              {/* Pre-Verified Q&A Accordion: জিজ্ঞাসা করুন (অজানা তথ্য) */}
              <div className="mt-3.5">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]">
                  <HelpCircle
                    className="h-3.5 w-3.5 text-[var(--accent)]"
                    aria-hidden="true"
                  />
                  <span>জিজ্ঞাসা করুন (অজানা তথ্য)</span>
                </div>

                <div className="space-y-2">
                  {character.qaList.map((qa, idx) => {
                    const isOpen = openQaIndex === idx;
                    return (
                      <div
                        key={`${character.id}-qa-${idx}`}
                        className="overflow-hidden rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-alt)]/80"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setOpenQaIndex((prev) => (prev === idx ? null : idx))
                          }
                          aria-expanded={isOpen}
                          className="flex w-full items-center justify-between gap-2.5 px-3 py-2.5 text-left text-xs font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                        >
                          <span className="flex items-start gap-2">
                            <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[10px] font-bold text-[var(--accent)] tabular-nums">
                              {toBengaliDigits(idx + 1)}
                            </span>
                            <span className="leading-snug">{qa.questionBn}</span>
                          </span>
                          <ChevronDown
                            className={`h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)] transition-transform duration-200 ${
                              isOpen ? 'rotate-180 text-[var(--accent)]' : ''
                            }`}
                            aria-hidden="true"
                          />
                        </button>

                        <AnimatePresence initial={false}>
                          {isOpen && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: 'auto', opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.22, ease: 'easeOut' }}
                              className="overflow-hidden"
                            >
                              <div className="border-t border-[var(--desk-border)] bg-[var(--paper-bg)]/60 px-3 py-2.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                                {qa.answerBn}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Archival Footer Note */}
              <div className="mt-4 flex items-center justify-between text-[10.5px] text-[var(--ink-muted)]">
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                  <span>যাচাইকৃত ঐতিহাসিক তথ্য</span>
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  className="font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                >
                  পাঠে ফিরুন
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
