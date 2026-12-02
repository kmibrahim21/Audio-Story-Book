import React, { useEffect, useState } from 'react';
import { Bookmark, Check, Trash2, X } from 'lucide-react';
import type { BookmarkItem, ReadingProgress, Story } from '../types/story';
import { formatBengaliTime, toBengaliDigits } from '../utils/bengali';

interface PorboDrawerProps {
  isOpen: boolean;
  initialTab?: 'porbos' | 'bookmarks';
  story: Story;
  activePorboId: string;
  progress: ReadingProgress | null;
  bookmarks: BookmarkItem[];
  onClose: () => void;
  onSelectPorbo: (porboId: string, pageIndex?: number) => void;
  onRemoveBookmark: (bookmarkId: string) => void;
}

export const PorboDrawer: React.FC<PorboDrawerProps> = ({
  isOpen,
  initialTab = 'porbos',
  story,
  activePorboId,
  progress,
  bookmarks,
  onClose,
  onSelectPorbo,
  onRemoveBookmark,
}) => {
  const [tab, setTab] = useState<'porbos' | 'bookmarks'>(initialTab);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="porbo-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-md flex-col border-l border-[var(--desk-border)] bg-[var(--paper-bg)] text-[var(--ink-primary)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--desk-border)] px-5 py-4">
          <div>
            <h2
              id="porbo-drawer-title"
              className="font-literary text-lg font-bold text-[var(--ink-primary)]"
            >
              সূচিপত্র ও পর্বসমূহ
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">{story.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="inline-flex h-9 w-9 items-center justify-center rounded-[4px] text-[var(--ink-secondary)] hover:bg-[var(--paper-alt)] hover:text-[var(--ink-primary)] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Segmented Control Tabs */}
        <div className="border-b border-[var(--desk-border)] px-5 py-3">
          <div className="grid grid-cols-2 gap-1 rounded-[4px] bg-[var(--paper-alt)] p-1">
            <button
              type="button"
              onClick={() => setTab('porbos')}
              className={`rounded-[3px] py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'porbos'
                  ? 'bg-[var(--paper-bg)] text-[var(--ink-primary)] shadow-xs'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              পর্বসমূহ ({toBengaliDigits(story.porbos.length)})
            </button>
            <button
              type="button"
              onClick={() => setTab('bookmarks')}
              className={`rounded-[3px] py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'bookmarks'
                  ? 'bg-[var(--paper-bg)] text-[var(--ink-primary)] shadow-xs'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
            >
              বুকমার্ক ({toBengaliDigits(bookmarks.length)})
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {tab === 'porbos' ? (
            <ul className="space-y-3">
              {story.porbos.map((porbo) => {
                const isCompleted =
                  progress?.completedPorboIds.includes(porbo.id) ?? false;
                const isActive = porbo.id === activePorboId;
                const isInProgress =
                  !isCompleted &&
                  (isActive || progress?.porboId === porbo.id);

                const statusLabel = isCompleted
                  ? 'সম্পন্ন'
                  : isInProgress
                    ? 'চলমান'
                    : 'নতুন';

                return (
                  <li key={porbo.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectPorbo(porbo.id, 0);
                        onClose();
                      }}
                      className={`w-full rounded-[4px] border p-4 text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-[var(--desk-border)] bg-[var(--paper-bg)] hover:bg-[var(--paper-alt)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[var(--accent)]">
                          পর্ব {toBengaliDigits(porbo.number)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            isCompleted
                              ? 'text-[var(--accent)]'
                              : isInProgress
                                ? 'text-[var(--ink-primary)]'
                                : 'text-[var(--ink-muted)]'
                          }`}
                        >
                          {isCompleted && (
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{statusLabel}</span>
                        </span>
                      </div>

                      <h3 className="font-literary mt-1.5 text-base font-bold text-[var(--ink-primary)]">
                        {porbo.title}
                      </h3>

                      <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                        {porbo.summary}
                      </p>

                      <div className="mt-3 flex items-center gap-2 text-[11px] text-[var(--ink-muted)] tabular-nums">
                        <span>{toBengaliDigits(porbo.pages.length)} পৃষ্ঠা</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          অডিও {formatBengaliTime(porbo.totalDurationSec)}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : bookmarks.length === 0 ? (
            <div className="rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-alt)] p-6 text-center">
              <Bookmark
                className="mx-auto h-6 w-6 text-[var(--ink-muted)]"
                aria-hidden="true"
              />
              <p className="font-literary mt-3 text-sm font-semibold text-[var(--ink-primary)]">
                কোনো বুকমার্ক সংরক্ষিত নেই
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                যেকোনো পৃষ্ঠার বুকমার্ক আইকনে ক্লিক করলে এখানে দ্রুত ফিরে আসার তালিকা তৈরি হবে।
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {bookmarks.map((bm) => (
                <li
                  key={bm.id}
                  className="rounded-[4px] border border-[var(--desk-border)] bg-[var(--paper-bg)] p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectPorbo(bm.porboId, bm.pageIndex);
                        onClose();
                      }}
                      className="flex-1 text-left cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-[var(--accent)]">
                        পর্ব {toBengaliDigits(bm.porboNumber)} · পৃষ্ঠা{' '}
                        {toBengaliDigits(bm.pageNumber)}
                      </div>
                      <div className="text-xs text-[var(--ink-muted)] mt-0.5">
                        {bm.porboTitle}
                      </div>
                      <p className="font-literary mt-2 text-sm text-[var(--ink-primary)] leading-relaxed line-clamp-2">
                        “{bm.excerpt}”
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveBookmark(bm.id)}
                      aria-label="বুকমার্ক মুছুন"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] text-[var(--ink-muted)] hover:bg-[var(--paper-alt)] hover:text-red-700 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
};
