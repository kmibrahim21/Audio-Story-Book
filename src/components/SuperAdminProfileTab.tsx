import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  Camera,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  ShieldCheck,
  Trash2,
  UserCircle2,
} from 'lucide-react';
import { uploadImageToCloudinary } from '../lib/cloudinary';
import {
  getAdminAuthProviders,
  sendAdminPasswordResetEmail,
  updateAdminPassword,
  updateAdminProfile,
} from '../lib/firebase';
import { toBengaliDigits } from '../utils/bengali';

interface SuperAdminProfileTabProps {
  user: User;
  revision?: number;
  onUserRefreshed: (updatedUser: User) => void;
  onNotify: (banner: { type: 'success' | 'error' | 'info'; text: string }) => void;
}

function mapAuthErrorToBengali(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('auth/wrong-password') || raw.includes('auth/invalid-credential')) {
    return 'বর্তমান পাসওয়ার্ড সঠিক নয়। অনুগ্রহ করে আবার চেষ্টা করুন।';
  }
  if (raw.includes('auth/weak-password')) {
    return 'পাসওয়ার্ডটি খুবই দুর্বল। অন্তত ৮ অক্ষরের শক্তিশালী পাসওয়ার্ড ব্যবহার করুন।';
  }
  if (raw.includes('auth/requires-recent-login')) {
    return 'নিরাপত্তার স্বার্থে পুনরায় লগইন করে তারপর পাসওয়ার্ড আপডেট করুন।';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'অতিরিক্ত চেষ্টার কারণে সাময়িকভাবে ব্লক করা হয়েছে। কিছুক্ষণ পর চেষ্টা করুন।';
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Firebase Console-এ Email/Password সাইন-ইন পদ্ধতি চালু করা নেই। Authentication → Sign-in method থেকে Email/Password চালু করুন।';
  }
  if (raw.includes('auth/provider-already-linked')) {
    return 'এই অ্যাকাউন্টে ইমেইল-পাসওয়ার্ড ইতিমধ্যেই যুক্ত আছে। পেজ রিফ্রেশ করে পাসওয়ার্ড পরিবর্তন করুন।';
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'পুনঃযাচাইকরণ পপআপ বন্ধ করা হয়েছে। আবার চেষ্টা করুন।';
  }
  return raw || 'একটি অপ্রত্যাশিত ত্রুটি ঘটেছে।';
}

function formatDateTimeBn(rawDate?: string): string {
  if (!rawDate) return 'তথ্য নেই';
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return 'তথ্য নেই';
  try {
    return new Intl.DateTimeFormat('bn-BD', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(parsed);
  } catch {
    return parsed.toLocaleString();
  }
}

export function SuperAdminProfileTab({
  user,
  revision = 0,
  onUserRefreshed,
  onNotify,
}: SuperAdminProfileTabProps) {
  // Profile editor state
  const [displayName, setDisplayName] = useState(user.displayName ?? '');
  const [photoURL, setPhotoURL] = useState(user.photoURL ?? '');
  const [avatarUploadPct, setAvatarUploadPct] = useState<number | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // Password update state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);

  useEffect(() => {
    setDisplayName(user.displayName ?? '');
    setPhotoURL(user.photoURL ?? '');
  }, [user.displayName, user.photoURL, user.uid, revision]);

  const providers = useMemo(() => {
    void revision;
    return getAdminAuthProviders(user);
  }, [user, revision]);

  const passwordChecks = useMemo(() => {
    const hasMinLen = newPassword.length >= 8;
    const hasLetterAndNumber =
      /[A-Za-z]/.test(newPassword) && /\d/.test(newPassword);
    const matchesConfirm =
      newPassword.length > 0 && newPassword === confirmPassword;
    return { hasMinLen, hasLetterAndNumber, matchesConfirm };
  }, [newPassword, confirmPassword]);

  const initials = useMemo(() => {
    const base = (displayName || user.email || 'SA').trim();
    return base.slice(0, 2).toUpperCase();
  }, [displayName, user.email]);

  const handleAvatarFileChange = async (file: File | undefined) => {
    if (!file) return;
    setAvatarUploadPct(10);
    try {
      const res = await uploadImageToCloudinary(file, {
        folder: 'puthighor/avatars',
        onProgress: (pct) => setAvatarUploadPct(pct),
      });
      setPhotoURL(res.secureUrl);
      onNotify({
        type: 'info',
        text: 'নতুন প্রোফাইল ছবি আপলোড হয়েছে — সংরক্ষণ করতে "প্রোফাইল সংরক্ষণ করুন" ক্লিক করুন।',
      });
    } catch (err) {
      onNotify({
        type: 'error',
        text: mapAuthErrorToBengali(err),
      });
    } finally {
      setAvatarUploadPct(null);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      onNotify({ type: 'error', text: 'অ্যাডমিনের নাম লিখুন।' });
      return;
    }

    setSavingProfile(true);
    try {
      const updated = await updateAdminProfile(user, {
        displayName,
        photoURL,
      });
      onUserRefreshed(updated);
      onNotify({
        type: 'success',
        text: 'সুপার অ্যাডমিন প্রোফাইল সফলভাবে আপডেট হয়েছে!',
      });
    } catch (err) {
      onNotify({
        type: 'error',
        text: mapAuthErrorToBengali(err),
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (providers.hasPassword && !currentPassword) {
      onNotify({
        type: 'error',
        text: 'অনুগ্রহ করে আপনার বর্তমান পাসওয়ার্ড দিন।',
      });
      return;
    }
    if (newPassword.length < 8) {
      onNotify({
        type: 'error',
        text: 'নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      onNotify({
        type: 'error',
        text: 'নতুন পাসওয়ার্ড এবং নিশ্চিতকরণ পাসওয়ার্ড মেলেনি।',
      });
      return;
    }

    setUpdatingPassword(true);
    try {
      const result = await updateAdminPassword(user, {
        currentPassword: providers.hasPassword ? currentPassword : undefined,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onUserRefreshed(result.user);
      onNotify({
        type: 'success',
        text:
          result.mode === 'linked'
            ? 'পাসওয়ার্ড সফলভাবে সেট হয়েছে! এখন থেকে ইমেইল ও পাসওয়ার্ড দিয়েও সুপার অ্যাডমিন লগইন করতে পারবেন।'
            : 'সুপার অ্যাডমিন পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে!',
      });
    } catch (err) {
      onNotify({
        type: 'error',
        text: mapAuthErrorToBengali(err),
      });
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleSendResetEmail = async () => {
    setSendingReset(true);
    try {
      await sendAdminPasswordResetEmail(user);
      onNotify({
        type: 'success',
        text: `${user.email} ঠিকানায় পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে। ইনবক্স বা স্প্যাম ফোল্ডার চেক করুন।`,
      });
    } catch (err) {
      onNotify({
        type: 'error',
        text: mapAuthErrorToBengali(err),
      });
    } finally {
      setSendingReset(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Card: Super Admin Profile */}
      <section className="lg:col-span-6 rounded-[5px] border border-[#E5B869]/20 bg-[#1F140D] p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-[#E5B869]/15 pb-3">
          <div className="flex items-center gap-2">
            <UserCircle2 className="h-5 w-5 text-[#E5B869]" aria-hidden="true" />
            <h2 className="font-literary text-lg font-bold text-[#FAF0DE]">
              সুপার অ্যাডমিন প্রোফাইল
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 rounded-[3px] border border-emerald-500/35 bg-emerald-950/60 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            <span>সুপার অ্যাডমিন</span>
          </span>
        </div>

        {/* Avatar & Upload Row */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full border-2 border-[#E5B869]/45 bg-[#2B1B11]">
            {photoURL ? (
              <img
                src={photoURL}
                alt={displayName || 'Super Admin'}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center font-literary text-xl font-bold text-[#E5B869]">
                {initials}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex h-9 items-center gap-1.5 rounded-[4px] border border-[#E5B869]/35 bg-[#2A1B12] px-3 text-xs font-medium text-[#FAF0DE] hover:border-[#E5B869] transition-colors cursor-pointer">
                {avatarUploadPct !== null ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E5B869]" />
                    <span>আপলোড ({toBengaliDigits(avatarUploadPct)}%)</span>
                  </>
                ) : (
                  <>
                    <Camera className="h-3.5 w-3.5 text-[#E5B869]" />
                    <span>ছবি পরিবর্তন করুন</span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  disabled={avatarUploadPct !== null}
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    void handleAvatarFileChange(file);
                  }}
                />
              </label>

              {photoURL && (
                <button
                  type="button"
                  onClick={() => setPhotoURL('')}
                  className="inline-flex h-9 items-center gap-1 rounded-[4px] border border-[#E5B869]/20 bg-[#18100A] px-2.5 text-xs text-[#CBB799] hover:border-red-400/50 hover:text-red-300 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>সরান</span>
                </button>
              )}
            </div>
            <p className="text-[11px] text-[#9A846B]">
              JPG, PNG বা WebP (সর্বোচ্চ ১০ MB) — Cloudinary-তে সংরক্ষিত হবে।
            </p>
          </div>
        </div>

        {/* Profile Form */}
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div>
            <label
              htmlFor="admin-display-name"
              className="mb-1 block text-xs text-[#D8C5A8]"
            >
              অ্যাডমিনের নাম *
            </label>
            <input
              id="admin-display-name"
              type="text"
              required
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="যেমন: ইব্রাহিম খান"
              className="h-10 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] px-3 text-sm text-[#FAF0DE] placeholder:text-[#7D6852] focus:border-[#E5B869] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#D8C5A8]">
              সুপার অ্যাডমিন ইমেইল
            </label>
            <div className="flex h-10 items-center justify-between rounded-[4px] border border-[#E5B869]/15 bg-[#150E09]/70 px-3 text-sm text-[#CBB799]">
              <span className="truncate">{user.email}</span>
              <span className="ml-2 shrink-0 text-[11px] text-emerald-300">
                যাচাইকৃত
              </span>
            </div>
          </div>

          {/* Account Metadata */}
          <div className="rounded-[4px] border border-[#E5B869]/15 bg-[#160E09] p-3.5 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[#9A846B]">যুক্ত লগইন পদ্ধতি:</span>
              <div className="flex items-center gap-1.5">
                {providers.hasGoogle && (
                  <span className="rounded-[3px] border border-[#E5B869]/25 bg-[#25180F] px-2 py-0.5 text-[11px] text-[#FAF0DE]">
                    Google
                  </span>
                )}
                {providers.hasPassword && (
                  <span className="rounded-[3px] border border-[#E5B869]/25 bg-[#25180F] px-2 py-0.5 text-[11px] text-[#FAF0DE]">
                    Email ও Password
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#9A846B]">শেষ লগইন:</span>
              <span className="text-[#D8C5A8]">
                {formatDateTimeBn(user.metadata.lastSignInTime)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#9A846B]">অ্যাকাউন্ট তৈরি:</span>
              <span className="text-[#D8C5A8]">
                {formatDateTimeBn(user.metadata.creationTime)}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile || avatarUploadPct !== null}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[4px] bg-[#E5B869] px-5 text-sm font-bold text-[#1B110B] hover:bg-[#F3CB7F] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {savingProfile && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>প্রোফাইল সংরক্ষণ করুন</span>
          </button>
        </form>
      </section>

      {/* Right Card: Password Update & Security */}
      <section className="lg:col-span-6 rounded-[5px] border border-[#E5B869]/20 bg-[#1F140D] p-5 sm:p-6 space-y-5">
        <div className="border-b border-[#E5B869]/15 pb-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[#E5B869]" aria-hidden="true" />
            <h2 className="font-literary text-lg font-bold text-[#FAF0DE]">
              {providers.hasPassword
                ? 'পাসওয়ার্ড পরিবর্তন করুন'
                : 'ইমেইল-পাসওয়ার্ড লগইন সেট করুন'}
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#CBB799]">
            {providers.hasPassword
              ? 'নিরাপত্তার জন্য আপনার বর্তমান পাসওয়ার্ড যাচাই করে নতুন পাসওয়ার্ড সেট করুন।'
              : 'আপনি বর্তমানে Google দিয়ে লগইন করেছেন। এখানে একটি পাসওয়ার্ড সেট করলে ভবিষ্যতে ইমেইল ও পাসওয়ার্ড দিয়েও অ্যাডমিন পোর্টালে প্রবেশ করতে পারবেন।'}
          </p>
        </div>

        <form onSubmit={handlePasswordSubmit} className="space-y-4">
          {providers.hasPassword && (
            <div>
              <label
                htmlFor="admin-current-password"
                className="mb-1 block text-xs text-[#D8C5A8]"
              >
                বর্তমান পাসওয়ার্ড *
              </label>
              <div className="relative">
                <input
                  id="admin-current-password"
                  type={showCurrentPw ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="আপনার বর্তমান পাসওয়ার্ড লিখুন"
                  className="h-10 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] pl-3 pr-10 text-sm text-[#FAF0DE] placeholder:text-[#7D6852] focus:border-[#E5B869] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPw((v) => !v)}
                  aria-label={showCurrentPw ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-[#9A846B] hover:text-[#E5B869] cursor-pointer"
                >
                  {showCurrentPw ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="admin-new-password"
              className="mb-1 block text-xs text-[#D8C5A8]"
            >
              নতুন পাসওয়ার্ড *
            </label>
            <div className="relative">
              <input
                id="admin-new-password"
                type={showNewPw ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="কমপক্ষে ৮ অক্ষরের নতুন পাসওয়ার্ড"
                className="h-10 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] pl-3 pr-10 text-sm text-[#FAF0DE] placeholder:text-[#7D6852] focus:border-[#E5B869] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowNewPw((v) => !v)}
                aria-label={showNewPw ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-[#9A846B] hover:text-[#E5B869] cursor-pointer"
              >
                {showNewPw ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="admin-confirm-password"
              className="mb-1 block text-xs text-[#D8C5A8]"
            >
              নতুন পাসওয়ার্ড নিশ্চিত করুন *
            </label>
            <div className="relative">
              <input
                id="admin-confirm-password"
                type={showConfirmPw ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="নতুন পাসওয়ার্ড আবার লিখুন"
                className="h-10 w-full rounded-[4px] border border-[#E5B869]/25 bg-[#150E09] pl-3 pr-10 text-sm text-[#FAF0DE] placeholder:text-[#7D6852] focus:border-[#E5B869] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPw((v) => !v)}
                aria-label={showConfirmPw ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-[#9A846B] hover:text-[#E5B869] cursor-pointer"
              >
                {showConfirmPw ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {/* Live Password Validation Checklist */}
          <div className="rounded-[4px] border border-[#E5B869]/15 bg-[#160E09] p-3 space-y-1.5 text-xs">
            <div
              className={`flex items-center gap-2 ${
                passwordChecks.hasMinLen ? 'text-emerald-300' : 'text-[#9A846B]'
              }`}
            >
              <Check className="h-3.5 w-3.5 shrink-0" />
              <span>কমপক্ষে ৮ অক্ষর দীর্ঘ হতে হবে</span>
            </div>
            <div
              className={`flex items-center gap-2 ${
                passwordChecks.hasLetterAndNumber
                  ? 'text-emerald-300'
                  : 'text-[#9A846B]'
              }`}
            >
              <Check className="h-3.5 w-3.5 shrink-0" />
              <span>অক্ষর ও সংখ্যার সমন্বয় (সুপারিশকৃত)</span>
            </div>
            <div
              className={`flex items-center gap-2 ${
                passwordChecks.matchesConfirm
                  ? 'text-emerald-300'
                  : 'text-[#9A846B]'
              }`}
            >
              <Check className="h-3.5 w-3.5 shrink-0" />
              <span>উভয় নতুন পাসওয়ার্ড হুবহু মিল থাকতে হবে</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={
              updatingPassword ||
              !passwordChecks.hasMinLen ||
              !passwordChecks.matchesConfirm ||
              (providers.hasPassword && !currentPassword)
            }
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-[4px] bg-[#E5B869] px-5 text-sm font-bold text-[#1B110B] hover:bg-[#F3CB7F] disabled:opacity-45 transition-colors cursor-pointer"
          >
            {updatingPassword ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <KeyRound className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {providers.hasPassword
                ? 'পাসওয়ার্ড আপডেট করুন'
                : 'পাসওয়ার্ড সেট ও সংযুক্ত করুন'}
            </span>
          </button>
        </form>

        {/* Password Reset Email Backup Option */}
        <div className="border-t border-[#E5B869]/15 pt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[#B8A286]">
            {providers.hasPassword
              ? 'বর্তমান পাসওয়ার্ড ভুলে গেছেন?'
              : 'ইমেইলের মাধ্যমে পাসওয়ার্ড রিসেট লিংক চান?'}
          </p>
          <button
            type="button"
            disabled={sendingReset}
            onClick={() => void handleSendResetEmail()}
            className="inline-flex h-9 items-center gap-1.5 rounded-[4px] border border-[#E5B869]/30 bg-[#2A1B12] px-3 text-xs font-medium text-[#E5B869] hover:border-[#E5B869] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {sendingReset ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>পাসওয়ার্ড রিসেট ইমেইল পাঠান</span>
          </button>
        </div>
      </section>
    </div>
  );
}
