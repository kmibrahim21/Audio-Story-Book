import type { BookCategory, Story } from '../types/story';

export const BOOK_CATEGORIES: BookCategory[] = [
  'সব',
  'অ্যাডভেঞ্চার',
  'রহস্য',
  'ভৌতিক',
  'রূপকথা',
  'ইতিহাস',
  'আমার উপন্যাস',
];

export function getTotalStoryDurationSec(story: Story): number {
  return story.porbos.reduce((acc, p) => acc + p.totalDurationSec, 0);
}

export function getTotalStoryPages(story: Story): number {
  return story.porbos.reduce((acc, p) => acc + p.pages.length, 0);
}
