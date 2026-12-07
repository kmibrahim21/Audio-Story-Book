import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  Heart,
  Loader2,
  MessageSquarePlus,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  STORY_REQUEST_MAX_NOTE_LEN,
  STORY_REQUEST_MAX_TITLE_LEN,
  fetchTopStoryRequests,
  submitStoryRequest,
  upvoteStoryRequest,
} from '../lib/storyRequests';
import {
  STORY_REQUEST_CATEGORIES,
  type StoryRequestCategory,
  type StoryRequestItem,
  type StoryRequestStatus,
} from '../types/story';
import { toBengaliDigits } from '../utils/bengali';

const VOTED_STORAGE_KEY = 'votedStoryRequests';
const LAST_SUBMIT_STORAGE_KEY = 'puthighor_story_request_last_submit_v1';
const SUBMIT_COOLDOWN_MS = 60_000;

function readVotedIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(VOTED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

function saveVotedIds(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      VOTED_STORAGE_KEY,
      JSON.stringify(Array.from(new Set(ids)).slice(-200))
    );
  } catch {
    // ignore storage quota errors
  }
}

function readCooldownRemainingSec(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(LAST_SUBMIT_STORAGE_KEY);
    const ts = raw ? Number(raw) : 0;
    if (!Number.isFinite(ts) || ts <= 0) return 0;
    const remaining = Math.ceil((ts + SUBMIT_COOLDOWN_MS - Date.now()) / 1000);
    return remaining > 0 ? remaining : 0;
  } catch {
    return 0;
  }
}

function writeLastSubmitTimestamp(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LAST_SUBMIT_STORAGE_KEY, String(Date.now()));
  } catch {
    // ignore storage quota errors
  }
}

function getStatusBadge(status: StoryRequestStatus): {
  label: string;
  className: string;
} | null {
  if (status === 'planned') {
    return {
      label: 'পরিকল্পিত',
      className:
        'border-amber-400/35 bg-amber-950/55 text-amber-200',
    };
  }
  if (status === 'published') {
    return {
      label: 'প্রকাশিত',
      className:
        'border-emerald-400/35 bg-emerald-950/55 text-emerald-200',
    };
  }
  return null;
}

export const StoryRequestSection = () => {
  const [category, setCategory] =
    useState<StoryRequestCategory>('সাহাবিদের স্মৃতিকথা');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [cooldownSec, setCooldownSec] = useState<number>(() =>
    readCooldownRemainingSec()
  );

  const [topRequests, setTopRequests] = useState<StoryRequestItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listUnavailable, setListUnavailable] = useState(false);
  const [votedIds, setVotedIds] = useState<string[]>(() => readVotedIds());
  const [votingId, setVotingId] = useState<string | null>(null);

  const loadTopRequests = useCallback(async () => {
    setLoadingList(true);
    setListUnavailable(false);
    try {
      const items = await fetchTopStoryRequests(5);
      setTopRequests(items);
    } catch {
      setListUnavailable(true);
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void loadTopRequests();
  }, [loadTopRequests]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec(readCooldownRemainingSec());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const remaining = readCooldownRemainingSec();
    if (remaining > 0) {
      setCooldownSec(remaining);
      setFeedback({
        type: 'error',
        message: `পরবর্তী অনুরোধ পাঠানোর আগে অনুগ্রহ করে ${toBengaliDigits(remaining)} সেকেন্ড অপেক্ষা করুন।`,
      });
      return;
    }

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setFeedback({
        type: 'error',
        message: 'অনুগ্রহ করে গল্প বা সাহাবির নাম লিখুন।',
      });
      return;
    }

    setSubmitting(true);
    try {
      const created = await submitStoryRequest({
        title: cleanTitle,
        category,
        note: note.trim(),
      });
      writeLastSubmitTimestamp();
      setCooldownSec(Math.ceil(SUBMIT_COOLDOWN_MS / 1000));

      const nextVoted = Array.from(new Set([...votedIds, created.id]));
      setVotedIds(nextVoted);
      saveVotedIds(nextVoted);

      setTitle('');
      setNote('');
      setFeedback({
        type: 'success',
        message:
          'জাযাকাল্লাহু খাইরান! আপনার গল্পের অনুরোধটি সফলভাবে জমা হয়েছে।',
      });

      setTopRequests((prev) => {
        const merged = [
          created,
          ...prev.filter((item) => item.id !== created.id),
        ];
        merged.sort((a, b) => b.votes - a.votes || b.createdAtMs - a.createdAtMs);
        return merged.slice(0, 5);
      });
      setListUnavailable(false);
    } catch {
      setFeedback({
        type: 'error',
        message:
          'এই মুহূর্তে অনুরোধটি পাঠানো যায়নি। অনুগ্রহ করে একটু পর আবার চেষ্টা করুন।',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpvote = async (item: StoryRequestItem) => {
    if (votedIds.includes(item.id) || votingId === item.id) return;

    setVotingId(item.id);
    // Optimistic update
    setTopRequests((prev) =>
      prev
        .map((entry) =>
          entry.id === item.id
            ? { ...entry, votes: entry.votes + 1 }
            : entry
        )
        .sort((a, b) => b.votes - a.votes || b.createdAtMs - a.createdAtMs)
    );
    const optimisticVoted = Array.from(new Set([...votedIds, item.id]));
    setVotedIds(optimisticVoted);
    saveVotedIds(optimisticVoted);

    try {
      await upvoteStoryRequest(item.id);
    } catch {
      // Revert optimistic increment on failure
      setTopRequests((prev) =>
        prev
          .map((entry) =>
            entry.id === item.id
              ? { ...entry, votes: Math.max(1, entry.votes - 1) }
              : entry
          )
          .sort((a, b) => b.votes - a.votes || b.createdAtMs - a.createdAtMs)
      );
      const reverted = votedIds.filter((id) => id !== item.id);
      setVotedIds(reverted);
      saveVotedIds(reverted);
    } finally {
      setVotingId(null);
    }
  };

  return (
    <section
      id="story-request-section"
      aria-labelledby="story-request-heading"
      className="mt-10 scroll-mt-24 rounded-[8px] border border-[#E5B869]/24 bg-gradient-to-br from-[#23150C]/95 via-[#1C110A]/95 to-[#160D08]/95 p-5 sm:p-6 shadow-xl"
    >
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-[#E5B869]/15 pb-3.5">
        <div>
          <div className="mb-1 inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-[#E6B866]">
            <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>পাঠকদের পছন্দ ও পরামর্শ</span>
          </div>
          <h2
            id="story-request-heading"
            className="font-literary text-lg sm:text-xl font-bold text-[#FAF0DE]"
          >
            পরের কোন গল্পটি শুনতে চান?
          </h2>
          <p className="mt-0.5 text-xs sm:text-[13px] text-[#C8B192]">
            আপনার প্রিয় সাহাবি, ইতিহাস বা কোনো গল্পের নাম জানান—সর্বাধিক অনুরোধ
            পাওয়া গল্পগুলো অগ্রাধিকার ভিত্তিতে তৈরি করা হবে ইনশাআল্লাহ।
          </p>
        </div>
      </div>

      {/* Compact Submission Form */}
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          {/* Category Dropdown */}
          <div className="sm:col-span-4">
            <label
              htmlFor="story-req-category"
              className="mb-1 block text-[11px] font-medium text-[#D8C2A2]"
            >
              বিভাগ
            </label>
            <select
              id="story-req-category"
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as StoryRequestCategory)
              }
              className="h-10 w-full rounded-[5px] border border-[#E5B869]/28 bg-[#150D08] px-3 text-xs sm:text-sm text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none"
            >
              {STORY_REQUEST_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {/* Story / Sahaba Name Input */}
          <div className="sm:col-span-8">
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor="story-req-title"
                className="text-[11px] font-medium text-[#D8C2A2]"
              >
                গল্প বা সাহাবির নাম <span className="text-[#E5B869]">*</span>
              </label>
              <span className="text-[10px] text-[#A89072] tabular-nums">
                {toBengaliDigits(title.length)}/
                {toBengaliDigits(STORY_REQUEST_MAX_TITLE_LEN)}
              </span>
            </div>
            <input
              id="story-req-title"
              type="text"
              required
              maxLength={STORY_REQUEST_MAX_TITLE_LEN}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="যেমন: হযরত খালিদ বিন ওয়ালিদ (রা.) বা কোনো প্রিয় গল্প"
              className="h-10 w-full rounded-[5px] border border-[#E5B869]/28 bg-[#150D08] px-3 text-xs sm:text-sm text-[#FAF0DE] placeholder:text-[#8E775B] focus:border-[#E5B869] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          {/* Optional Short Note */}
          <div className="flex-1">
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor="story-req-note"
                className="text-[11px] font-medium text-[#D8C2A2]"
              >
                সংক্ষিপ্ত মন্তব্য (ঐচ্ছিক)
              </label>
              {note.length > 0 && (
                <span className="text-[10px] text-[#A89072] tabular-nums">
                  {toBengaliDigits(note.length)}/
                  {toBengaliDigits(STORY_REQUEST_MAX_NOTE_LEN)}
                </span>
              )}
            </div>
            <input
              id="story-req-note"
              type="text"
              maxLength={STORY_REQUEST_MAX_NOTE_LEN}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="কোন ঘটনা বা অংশটি বিশেষভাবে শুনতে চান? (ঐচ্ছিক)"
              className="h-10 w-full rounded-[5px] border border-[#E5B869]/22 bg-[#150D08] px-3 text-xs sm:text-sm text-[#FAF0DE] placeholder:text-[#8E775B] focus:border-[#E5B869] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || cooldownSec > 0}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-[5px] bg-[#E5B869] px-5 text-xs sm:text-sm font-semibold text-[#1B110B] shadow-md hover:bg-[#F1C97A] disabled:cursor-not-allowed disabled:opacity-65 transition-colors cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>পাঠানো হচ্ছে...</span>
              </>
            ) : cooldownSec > 0 ? (
              <>
                <Clock className="h-4 w-4" aria-hidden="true" />
                <span>
                  {toBengaliDigits(cooldownSec)} সেকেন্ড অপেক্ষা করুন
                </span>
              </>
            ) : (
              <>
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>অনুরোধ পাঠান</span>
              </>
            )}
          </button>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            role="status"
            className={`flex items-center gap-2 rounded-[5px] border px-3.5 py-2.5 text-xs sm:text-[13px] ${
              feedback.type === 'success'
                ? 'border-emerald-400/35 bg-emerald-950/45 text-emerald-200'
                : 'border-amber-400/35 bg-amber-950/45 text-amber-200'
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{feedback.message}</span>
          </div>
        )}
      </form>

      {/* Top 5 Community Requests */}
      <div className="mt-5 border-t border-[#E5B869]/15 pt-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[#E6B866]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>পাঠকদের শীর্ষ অনুরোধসমূহ</span>
          </p>
          {topRequests.length > 0 && (
            <span className="text-[11px] text-[#A89072]">
              পছন্দের গল্পে ভোট দিন
            </span>
          )}
        </div>

        {loadingList ? (
          <div className="flex items-center gap-2 py-3 text-xs text-[#BDA78A]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E5B869]" />
            <span>পাঠকদের অনুরোধ লোড হচ্ছে...</span>
          </div>
        ) : listUnavailable ? (
          <p className="text-xs text-[#A89072]">
            অনুরোধের তালিকা এই মুহূর্তে প্রদর্শন করা যাচ্ছে না—তবুও আপনি উপরে
            নতুন গল্পের পরামর্শ দিতে পারেন।
          </p>
        ) : topRequests.length === 0 ? (
          <p className="text-xs text-[#BDA78A]">
            এখনো কোনো অনুরোধ জমা পড়েনি। প্রথম গল্পের অনুরোধটি আপনিই জানান!
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {topRequests.map((item) => {
              const hasVoted = votedIds.includes(item.id);
              const statusBadge = getStatusBadge(item.status);
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-[6px] border border-[#E5B869]/18 bg-[#170E09]/85 px-3.5 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-[3px] border border-[#E5B869]/22 bg-[#2A1B11] px-1.5 py-0.5 text-[10px] font-medium text-[#DFC59A]">
                        {item.category}
                      </span>
                      {statusBadge && (
                        <span
                          className={`rounded-[3px] border px-1.5 py-0.5 text-[10px] font-medium ${statusBadge.className}`}
                        >
                          {statusBadge.label}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 font-literary text-sm font-semibold text-[#FAF0DE] truncate">
                      {item.title}
                    </p>
                    {item.note && (
                      <p className="mt-0.5 text-[11px] text-[#B7A082] line-clamp-1">
                        {item.note}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={hasVoted || votingId === item.id}
                    onClick={() => void handleUpvote(item)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                      hasVoted
                        ? 'border-[#E5B869]/45 bg-[#332114] text-[#F2CA7B] cursor-default'
                        : 'border-[#E5B869]/30 bg-[#25170E] text-[#F5EAD8] hover:border-[#E5B869] hover:bg-[#382315] hover:text-[#F6D389] cursor-pointer'
                    }`}
                  >
                    <Heart
                      className={`h-3 w-3 shrink-0 ${
                        hasVoted
                          ? 'fill-[#E5B869] text-[#E5B869]'
                          : 'text-[#E5B869]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{hasVoted ? 'ভোট দিয়েছেন' : 'আমিও শুনতে চাই'}</span>
                    <span className="rounded-full bg-[#140C07]/80 px-1.5 py-0.5 text-[10px] tabular-nums text-[#F2CA7B]">
                      {toBengaliDigits(item.votes)}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
