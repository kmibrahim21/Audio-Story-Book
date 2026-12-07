import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Heart,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  deleteStoryRequest,
  fetchAllStoryRequestsForAdmin,
  updateStoryRequestStatus,
} from '../lib/storyRequests';
import type { StoryRequestItem, StoryRequestStatus } from '../types/story';
import { toBengaliDigits } from '../utils/bengali';

interface AdminStoryRequestsTabProps {
  onNotify: (
    banner: { type: 'error' | 'info' | 'success'; text: string } | null
  ) => void;
}

const STATUS_OPTIONS: {
  value: StoryRequestStatus;
  label: string;
  badgeClass: string;
}[] = [
  {
    value: 'pending',
    label: 'অপেক্ষমাণ (Pending)',
    badgeClass: 'border-[#E5B869]/30 bg-[#2C1D13] text-[#E5C99A]',
  },
  {
    value: 'planned',
    label: 'পরিকল্পিত (Planned)',
    badgeClass: 'border-amber-400/40 bg-amber-950/60 text-amber-200',
  },
  {
    value: 'published',
    label: 'প্রকাশিত (Published)',
    badgeClass: 'border-emerald-400/40 bg-emerald-950/60 text-emerald-200',
  },
];

export const AdminStoryRequestsTab = ({
  onNotify,
}: AdminStoryRequestsTabProps) => {
  const [requests, setRequests] = useState<StoryRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | StoryRequestStatus>(
    'all'
  );
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const items = await fetchAllStoryRequestsForAdmin(100);
      setRequests(items);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'পাঠকদের অনুরোধ লোড করা যায়নি।';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const counts = useMemo(() => {
    const result = { all: requests.length, pending: 0, planned: 0, published: 0 };
    for (const req of requests) {
      result[req.status] += 1;
    }
    return result;
  }, [requests]);

  const filteredRequests = useMemo(() => {
    if (statusFilter === 'all') return requests;
    return requests.filter((item) => item.status === statusFilter);
  }, [requests, statusFilter]);

  const handleStatusChange = async (
    item: StoryRequestItem,
    nextStatus: StoryRequestStatus
  ) => {
    if (item.status === nextStatus) return;
    setUpdatingId(item.id);
    onNotify(null);
    try {
      await updateStoryRequestStatus(item.id, nextStatus);
      setRequests((prev) =>
        prev.map((entry) =>
          entry.id === item.id ? { ...entry, status: nextStatus } : entry
        )
      );
      onNotify({
        type: 'success',
        text: `“${item.title}” অনুরোধটির স্ট্যাটাস আপডেট করা হয়েছে।`,
      });
    } catch {
      onNotify({
        type: 'error',
        text:
          'স্ট্যাটাস আপডেট করা যায়নি। অনুগ্রহ করে Firestore Rules যাচাই করুন।',
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDelete = async (item: StoryRequestItem) => {
    setDeletingId(item.id);
    onNotify(null);
    try {
      await deleteStoryRequest(item.id);
      setRequests((prev) => prev.filter((entry) => entry.id !== item.id));
      setConfirmDeleteId(null);
      onNotify({
        type: 'success',
        text: `“${item.title}” অনুরোধটি মুছে ফেলা হয়েছে।`,
      });
    } catch {
      onNotify({
        type: 'error',
        text: 'অনুরোধটি মুছে ফেলা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <div className="flex flex-col gap-3 rounded-[6px] border border-[#E5B869]/22 bg-[#1F140D] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 font-literary text-lg font-bold text-[#FAF0DE]">
            <MessageSquarePlus
              className="h-5 w-5 text-[#E5B869]"
              aria-hidden="true"
            />
            <span>পাঠকদের অনুরোধ (ভোট অনুযায়ী ক্রমানুসারে)</span>
          </h2>
          <p className="mt-0.5 text-xs text-[#C7B294]">
            পাঠকদের পাঠানো নতুন গল্পের অনুরোধ দেখুন, পরিকল্পিত বা প্রকাশিত হিসেবে
            চিহ্নিত করুন অথবা স্প্যাম মুছে ফেলুন।
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadRequests()}
          disabled={loading}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 self-start rounded-[4px] border border-[#E5B869]/30 bg-[#2B1B11] px-3.5 text-xs font-medium text-[#F5EAD8] hover:border-[#E5B869] hover:text-[#F4CB7C] disabled:opacity-60 transition-colors cursor-pointer sm:self-auto"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>রিফ্রেশ করুন</span>
        </button>
      </div>

      {/* Status Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', label: 'সব অনুরোধ', count: counts.all },
            { id: 'pending', label: 'অপেক্ষমাণ', count: counts.pending },
            { id: 'planned', label: 'পরিকল্পিত', count: counts.planned },
            { id: 'published', label: 'প্রকাশিত', count: counts.published },
          ] as const
        ).map((tab) => {
          const active = statusFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'border-[#E5B869] bg-[#E5B869] text-[#1B110B] font-semibold'
                  : 'border-[#E5B869]/22 bg-[#1F140D] text-[#D7C3A5] hover:border-[#E5B869]/60 hover:text-[#FAF0DE]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] tabular-nums ${
                  active
                    ? 'bg-[#1B110B]/15 text-[#1B110B]'
                    : 'bg-[#140C07] text-[#E5B869]'
                }`}
              >
                {toBengaliDigits(tab.count)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Request List */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-[6px] border border-[#E5B869]/20 bg-[#1B120B] py-12 text-sm text-[#D7C3A5]">
          <Loader2 className="h-4 w-4 animate-spin text-[#E5B869]" />
          <span>পাঠকদের অনুরোধ লোড হচ্ছে...</span>
        </div>
      ) : errorMsg ? (
        <div className="rounded-[6px] border border-red-400/35 bg-red-950/35 p-4 text-xs text-red-200">
          {errorMsg}
        </div>
      ) : filteredRequests.length === 0 ? (
        <div className="rounded-[6px] border border-[#E5B869]/20 bg-[#1B120B] py-12 text-center">
          <CheckCircle2
            className="mx-auto mb-2 h-8 w-8 text-[#E5B869]/55"
            aria-hidden="true"
          />
          <p className="font-literary text-base font-semibold text-[#FAF0DE]">
            এই বিভাগে কোনো অনুরোধ নেই
          </p>
          <p className="mt-1 text-xs text-[#BDA78A]">
            পাঠকরা হোমপেজ থেকে নতুন গল্পের অনুরোধ পাঠালে এখানে দেখা যাবে।
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredRequests.map((item) => {
            const statusMeta =
              STATUS_OPTIONS.find((opt) => opt.value === item.status) ??
              STATUS_OPTIONS[0];
            const isConfirming = confirmDeleteId === item.id;
            const dateLabel = new Date(item.createdAtMs).toLocaleDateString(
              'bn-BD',
              { day: 'numeric', month: 'short', year: 'numeric' }
            );

            return (
              <div
                key={item.id}
                className="flex flex-col gap-3 rounded-[6px] border border-[#E5B869]/20 bg-[#1F140D] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#E5B869]/35 bg-[#2D1D12] px-2.5 py-0.5 text-[11px] font-semibold text-[#F2CA7B] tabular-nums">
                      <Heart className="h-3 w-3 fill-[#E5B869] text-[#E5B869]" />
                      {toBengaliDigits(item.votes)} ভোট
                    </span>
                    <span className="rounded-[3px] border border-[#E5B869]/20 bg-[#160E09] px-2 py-0.5 text-[11px] text-[#DFC59A]">
                      {item.category}
                    </span>
                    <span
                      className={`rounded-[3px] border px-2 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
                    >
                      {statusMeta.label}
                    </span>
                    <span className="text-[11px] text-[#9E886C]">
                      {dateLabel}
                    </span>
                  </div>

                  <p className="font-literary text-base font-bold text-[#FAF0DE]">
                    {item.title}
                  </p>
                  {item.note && (
                    <p className="text-xs leading-relaxed text-[#CBB597]">
                      {item.note}
                    </p>
                  )}
                </div>

                {/* Controls: Status Select + Delete */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    aria-label={`${item.title} এর স্ট্যাটাস পরিবর্তন`}
                    value={item.status}
                    disabled={updatingId === item.id}
                    onChange={(e) =>
                      void handleStatusChange(
                        item,
                        e.target.value as StoryRequestStatus
                      )
                    }
                    className="h-9 rounded-[4px] border border-[#E5B869]/28 bg-[#150D08] px-2.5 text-xs text-[#FAF0DE] focus:border-[#E5B869] focus:outline-none disabled:opacity-60"
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  {isConfirming ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={deletingId === item.id}
                        onClick={() => void handleDelete(item)}
                        className="inline-flex h-9 items-center gap-1 rounded-[4px] bg-red-600 px-3 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-60 cursor-pointer"
                      >
                        {deletingId === item.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          'নিশ্চিত মুছুন'
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="inline-flex h-9 items-center rounded-[4px] border border-[#E5B869]/25 bg-[#2A1A10] px-2.5 text-xs text-[#D7C3A5] hover:text-white cursor-pointer"
                      >
                        বাতিল
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      aria-label="অনুরোধ মুছুন"
                      title="স্প্যাম/অনুরোধ মুছুন"
                      className="inline-flex h-9 items-center gap-1.5 rounded-[4px] border border-red-400/25 bg-red-950/35 px-2.5 text-xs font-medium text-red-200 hover:border-red-400/60 hover:bg-red-900/50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>মুছুন</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
