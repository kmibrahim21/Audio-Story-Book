import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Download,
  Flame,
  Loader2,
  Quote,
  RotateCcw,
  Share2,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import {
  findConnectedStories,
  getCategoryLabel,
  getTimelineEraMeta,
  resolveEffectiveTimelineEra,
  resolvePorboReflection,
} from '../data/storyData';
import type { ListeningStreakState, Porbo, Story } from '../types/story';
import { toBengaliDigits } from '../utils/bengali';
import { shareOrDownloadTakeawayCard } from '../utils/takeawayCardCanvas';

const OPTION_LETTERS_BN = ['ক', 'খ', 'গ', 'ঘ'] as const;

interface PorboCompletionModalProps {
  isOpen: boolean;
  story: Story;
  porbo: Porbo;
  nextPorbo: Porbo | null;
  allStories?: Story[];
  streakState: ListeningStreakState;
  onClose: () => void;
  onNextPorbo: () => void;
  onBackToShelf: () => void;
  onOpenConnectedStory?: (connectedStory: Story) => void;
}

export const PorboCompletionModal: React.FC<PorboCompletionModalProps> = ({
  isOpen,
  story,
  porbo,
  nextPorbo,
  allStories = [],
  streakState,
  onClose,
  onNextPorbo,
  onBackToShelf,
  onOpenConnectedStory,
}) => {
  const { takeawayBn, quiz } = useMemo(
    () => resolvePorboReflection(story, porbo),
    [story, porbo]
  );

  const connectedStories = useMemo(
    () => findConnectedStories(story, allStories, 3),
    [story, allStories]
  );

  const [selectedAnswers, setSelectedAnswers] = useState<
    Record<number, number>
  >({});
  const [cardBusy, setCardBusy] = useState(false);
  const [cardStatus, setCardStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Reset quiz & card state when opening for a new Porbo
  useEffect(() => {
    if (isOpen) {
      setSelectedAnswers({});
      setCardStatus(null);
      setCardBusy(false);
    }
  }, [isOpen, porbo.id]);

  // Close cleanly on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const answeredCount = Object.keys(selectedAnswers).length;
  const correctCount = quiz.reduce((acc, q, idx) => {
    return acc + (selectedAnswers[idx] === q.correctIndex ? 1 : 0);
  }, 0);
  const allAnswered = quiz.length > 0 && answeredCount === quiz.length;

  const supportsFileShare =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function';

  const handleSelectOption = (questionIdx: number, optionIdx: number) => {
    if (selectedAnswers[questionIdx] !== undefined) return;
    setSelectedAnswers((prev) => ({ ...prev, [questionIdx]: optionIdx }));
  };

  const handleShareOrDownloadCard = async () => {
    if (cardBusy) return;
    setCardBusy(true);
    setCardStatus(null);
    try {
      const outcome = await shareOrDownloadTakeawayCard({
        bookTitle: story.title,
        author: story.author,
        porboNumber: porbo.number,
        porboTitle: porbo.title,
        takeawayBn,
        categoryLabel: story.categories[0]
          ? getCategoryLabel(story.categories[0])
          : undefined,
        sourceRefBn: story.sourceRefBn?.trim() || undefined,
      });

      if (outcome === 'shared') {
        setCardStatus({
          type: 'success',
          text: 'কার্ডটি সফলভাবে শেয়ার করা হয়েছে!',
        });
      } else if (outcome === 'downloaded') {
        setCardStatus({
          type: 'success',
          text: 'আর্কাইভাল PNG কার্ডটি ডাউনলোড হয়েছে।',
        });
      }
    } catch {
      setCardStatus({
        type: 'error',
        text: 'কার্ড তৈরি করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।',
      });
    } finally {
      setCardBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="porbo-completion-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-5 backdrop-blur-xs"
    >
      <div className="paper-texture relative flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-[8px] border border-[var(--desk-border)] bg-[var(--paper-bg)] text-[var(--ink-primary)] shadow-2xl">
        {/* Top Archival Celebration Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--desk-border)] bg-[var(--paper-alt)]/90 px-4 py-3.5 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>পর্ব {toBengaliDigits(porbo.number)} সম্পন্ন!</span>
              </span>

              {streakState.currentStreak > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--desk-border)] bg-[var(--paper-bg)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink-secondary)] tabular-nums">
                  <Flame
                    className="h-3 w-3 shrink-0 text-[#E07A22]"
                    aria-hidden="true"
                  />
                  <span>
                    {toBengaliDigits(streakState.currentStreak)} দিনের ধারাবাহিকতা
                  </span>
                </span>
              )}
            </div>

            <h2
              id="porbo-completion-title"
              className="font-literary mt-1.5 text-lg sm:text-xl font-bold text-[var(--ink-primary)] leading-snug"
            >
              {story.title}
            </h2>
            <p className="text-xs text-[var(--ink-secondary)] truncate">
              পর্ব {toBengaliDigits(porbo.number)}: {porbo.title}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--desk-border)] bg-[var(--paper-bg)] text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Reflection & Quiz Body */}
        <div className="book-page-scroll flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5 space-y-5">
          {/* 1. Takeaway Quote Card + Share / Download PNG CTA */}
          <section
            aria-label="পর্বের শিক্ষা ও ভাবনা"
            className="relative overflow-hidden rounded-[6px] border border-[var(--desk-border)] border-l-[3px] border-l-[var(--accent)] bg-[var(--paper-alt)] p-4 sm:p-5"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-[var(--accent)]">
                <Quote className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>এই পর্বের মূল ভাবনা</span>
              </span>
              <span className="text-[10.5px] text-[var(--ink-muted)]">
                পুঁথিঘর স্মারক
              </span>
            </div>

            <blockquote className="font-literary text-sm sm:text-[15.5px] font-medium leading-[1.85] text-[var(--ink-primary)]">
              “{takeawayBn}”
            </blockquote>

            {story.sourceRefBn && (
              <p className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] text-[var(--ink-secondary)]">
                <BookOpen
                  className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]"
                  aria-hidden="true"
                />
                <span>{story.sourceRefBn}</span>
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--desk-border)] pt-3">
              <button
                type="button"
                onClick={handleShareOrDownloadCard}
                disabled={cardBusy}
                className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--accent)]/45 bg-[var(--accent-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {cardBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : supportsFileShare ? (
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {cardBusy
                    ? 'কার্ড তৈরি হচ্ছে...'
                    : 'কার্ড শেয়ার / ডাউনলোড করুন'}
                </span>
              </button>

              {cardStatus && (
                <span
                  role="status"
                  className={`text-[11px] font-medium ${
                    cardStatus.type === 'success'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {cardStatus.text}
                </span>
              )}
            </div>
          </section>

          {/* 2. Optional Interactive Mini-Quiz */}
          {quiz.length > 0 && (
            <section aria-label="পর্বভিত্তিক মিনি-কুইজ" className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Award
                    className="h-4 w-4 text-[var(--accent)] shrink-0"
                    aria-hidden="true"
                  />
                  <h3 className="font-literary text-sm sm:text-base font-bold text-[var(--ink-primary)]">
                    চটজলদি ভাবনা-কুইজ ({toBengaliDigits(quiz.length)}টি প্রশ্ন)
                  </h3>
                </div>

                {answeredCount > 0 && (
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)] tabular-nums">
                      স্কোর: {toBengaliDigits(correctCount)}/
                      {toBengaliDigits(quiz.length)}
                    </span>
                    {allAnswered && (
                      <button
                        type="button"
                        onClick={() => setSelectedAnswers({})}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--accent)] cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        <span>আবার দিন</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                {quiz.map((q, qIdx) => {
                  const chosen = selectedAnswers[qIdx];
                  const isAnswered = chosen !== undefined;
                  const isRight = isAnswered && chosen === q.correctIndex;

                  return (
                    <div
                      key={qIdx}
                      className="rounded-[6px] border border-[var(--desk-border)] bg-[var(--paper-alt)]/65 p-3.5"
                    >
                      <p className="font-literary text-xs sm:text-sm font-semibold leading-relaxed text-[var(--ink-primary)]">
                        {toBengaliDigits(qIdx + 1)}. {q.questionBn}
                      </p>

                      <div className="mt-2.5 grid grid-cols-1 gap-1.5">
                        {q.optionsBn.map((opt, optIdx) => {
                          const isSelected = chosen === optIdx;
                          const isCorrectOpt = optIdx === q.correctIndex;

                          let optionClass =
                            'border-[var(--desk-border)] bg-[var(--paper-bg)] text-[var(--ink-primary)] hover:border-[var(--accent)]';

                          if (isAnswered) {
                            if (isCorrectOpt) {
                              optionClass =
                                'border-emerald-600/60 bg-emerald-500/12 text-[var(--ink-primary)] font-semibold';
                            } else if (isSelected && !isCorrectOpt) {
                              optionClass =
                                'border-rose-600/55 bg-rose-500/12 text-[var(--ink-secondary)]';
                            } else {
                              optionClass =
                                'border-[var(--desk-border)]/70 bg-[var(--paper-bg)]/55 text-[var(--ink-muted)] opacity-75';
                            }
                          }

                          return (
                            <button
                              key={optIdx}
                              type="button"
                              disabled={isAnswered}
                              onClick={() => handleSelectOption(qIdx, optIdx)}
                              className={`flex w-full items-center justify-between gap-2 rounded-[5px] border px-3 py-2 text-left text-xs sm:text-[13px] transition-colors ${
                                isAnswered ? 'cursor-default' : 'cursor-pointer'
                              } ${optionClass}`}
                            >
                              <span className="flex items-start gap-2 min-w-0">
                                <span className="mt-0.5 inline-flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border border-current/25 text-[10px] font-semibold">
                                  {OPTION_LETTERS_BN[optIdx] ??
                                    toBengaliDigits(optIdx + 1)}
                                </span>
                                <span className="leading-snug">{opt}</span>
                              </span>

                              {isAnswered && isCorrectOpt && (
                                <CheckCircle2
                                  className="h-4 w-4 shrink-0 text-emerald-600"
                                  aria-hidden="true"
                                />
                              )}
                              {isAnswered && isSelected && !isCorrectOpt && (
                                <XCircle
                                  className="h-4 w-4 shrink-0 text-rose-600"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {isAnswered && (
                        <div
                          className={`mt-2.5 rounded-[4px] px-2.5 py-2 text-[11.5px] leading-relaxed ${
                            isRight
                              ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                              : 'bg-amber-500/10 text-[var(--ink-secondary)]'
                          }`}
                        >
                          <span className="font-semibold">
                            {isRight
                              ? 'মাশাআল্লাহ! সঠিক উত্তর।'
                              : `সঠিক উত্তর: ${q.optionsBn[q.correctIndex]}।`}
                          </span>
                          {q.explanationBn ? ` ${q.explanationBn}` : ''}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {allAnswered && (
                <div className="flex items-center justify-between rounded-[6px] border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-3.5 py-2.5 text-xs">
                  <span className="font-medium text-[var(--ink-primary)]">
                    {correctCount === quiz.length
                      ? 'দারুণ মনোযোগ! আপনি সবগুলো প্রশ্নের সঠিক উত্তর দিয়েছেন।'
                      : 'সুন্দর চেষ্টা! পরবর্তী পর্বে আরও মনোযোগ দিয়ে শুনুন।'}
                  </span>
                  <span className="font-bold text-[var(--accent)] shrink-0 ml-2 tabular-nums">
                    {toBengaliDigits(correctCount)}/{toBengaliDigits(quiz.length)}
                  </span>
                </div>
              )}
            </section>
          )}

          {/* 3. Connected Universe Next-Story Card ("এই মহাকালের সম্পর্কিত গল্প") */}
          {connectedStories.length > 0 && onOpenConnectedStory && (
            <section
              aria-label="এই মহাকালের সম্পর্কিত গল্প"
              className="space-y-2.5 border-t border-[var(--desk-border)] pt-4"
            >
              <div className="flex items-center gap-2">
                <BookOpen
                  className="h-4 w-4 text-[var(--accent)] shrink-0"
                  aria-hidden="true"
                />
                <h3 className="font-literary text-sm sm:text-base font-bold text-[var(--ink-primary)]">
                  এই মহাকালের সম্পর্কিত গল্প
                </h3>
              </div>

              <div className="space-y-2">
                {connectedStories.map((related) => {
                  const relatedEra = getTimelineEraMeta(
                    resolveEffectiveTimelineEra(related)
                  );
                  const badgeText =
                    related.seriesName ||
                    related.knowledgeDomain ||
                    relatedEra?.labelBn ||
                    (related.categories[0]
                      ? getCategoryLabel(related.categories[0])
                      : '');

                  return (
                    <button
                      key={related.id}
                      type="button"
                      onClick={() => onOpenConnectedStory(related)}
                      className="group flex w-full items-center justify-between gap-3 rounded-[6px] border border-[var(--desk-border)] bg-[var(--paper-alt)]/80 px-3.5 py-2.5 text-left hover:border-[var(--accent)] hover:bg-[var(--paper-alt)] transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        {badgeText && (
                          <span className="inline-block rounded-[3px] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                            {badgeText}
                          </span>
                        )}
                        <p className="font-literary mt-1 text-sm font-bold text-[var(--ink-primary)] truncate group-hover:text-[var(--accent)] transition-colors">
                          {related.title}
                        </p>
                        <p className="text-[11px] text-[var(--ink-secondary)] truncate">
                          {related.author}
                          {related.sourceRefBn ? ` · ${related.sourceRefBn}` : ''}
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-[4px] border border-[var(--accent)]/40 bg-[var(--paper-bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)] group-hover:bg-[var(--accent)] group-hover:text-[var(--accent-fg)] transition-colors">
                        <span>শুনুন</span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* Sticky Footer Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--desk-border)] bg-[var(--paper-alt)]/90 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--desk-border)] bg-[var(--paper-bg)] px-3.5 py-2 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>পাতায় ফিরুন</span>
          </button>

          {nextPorbo ? (
            <button
              type="button"
              onClick={onNextPorbo}
              className="inline-flex items-center gap-1.5 rounded-[5px] bg-[var(--accent)] px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors cursor-pointer shadow-sm"
            >
              <span>পরবর্তী পর্ব শুনুন</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onBackToShelf}
              className="inline-flex items-center gap-1.5 rounded-[5px] bg-[var(--accent)] px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors cursor-pointer shadow-sm"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>গ্রন্থাগারে ফিরুন</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
