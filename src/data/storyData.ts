import {
  SAHABA_CATEGORY_LABEL,
  SAHABA_CATEGORY_VALUE,
  type BookCategory,
  type SahabaSubcategory,
  type Story,
  type StoryCategory,
} from '../types/story';

export const BOOK_CATEGORIES: BookCategory[] = [
  'সব',
  'অ্যাডভেঞ্চার',
  'রহস্য',
  'ভৌতিক',
  'রূপকথা',
  'ইতিহাস',
  'আমার উপন্যাস',
];

export const ADMIN_CATEGORY_OPTIONS: { value: StoryCategory; label: string }[] = [
  { value: 'অ্যাডভেঞ্চার', label: 'অ্যাডভেঞ্চার' },
  { value: 'রহস্য', label: 'রহস্য' },
  { value: 'ভৌতিক', label: 'ভৌতিক' },
  { value: 'রূপকথা', label: 'রূপকথা' },
  { value: 'ইতিহাস', label: 'ইতিহাস' },
  { value: 'আমার উপন্যাস', label: 'আমার উপন্যাস' },
  { value: SAHABA_CATEGORY_VALUE, label: SAHABA_CATEGORY_LABEL },
];

export const SAHABA_SUBCATEGORIES: SahabaSubcategory[] = [
  'মুসলমান হওয়ার ঘটনা',
  'কষ্ট ও ধৈর্য',
  'ত্যাগ ও কুরবানি',
  'দোয়া ও কবুল',
  'অনুতাপ ও ফিরে আসা',
  'ভ্রাতৃত্ব ও দান',
  'যুদ্ধের ঘটনা',
  'শাহাদাত',
];

export const SAHABA_FILTER_OPTIONS: ('সব' | SahabaSubcategory)[] = [
  'সব',
  ...SAHABA_SUBCATEGORIES,
];

export function getCategoryLabel(category: BookCategory | string): string {
  if (category === SAHABA_CATEGORY_VALUE) return SAHABA_CATEGORY_LABEL;
  return category;
}

export function getTotalStoryDurationSec(story: Story): number {
  return story.porbos.reduce((acc, p) => acc + p.totalDurationSec, 0);
}

export function getTotalStoryPages(story: Story): number {
  return story.porbos.reduce((acc, p) => acc + p.pages.length, 0);
}
