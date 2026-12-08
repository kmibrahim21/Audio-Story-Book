import React, { useMemo } from 'react';
import type {
  AudioSegment,
  GlossaryTerm,
  SegmentCitation,
} from '../types/story';
import { extractBengaliDropCap } from '../utils/bengali';

interface InteractiveProseProps {
  segments: AudioSegment[];
  isPorboOpener?: boolean;
  fontScale: number;
  activeSegmentId: string | null;
  activeSegmentProgress: number;
  isPlaying: boolean;
  glossary: Record<string, GlossaryTerm>;
  onSeekSegment: (segmentId: string) => void;
  onSelectGlossary: (term: GlossaryTerm, rect: DOMRect) => void;
  onSelectCitation?: (citation: SegmentCitation) => void;
}

const FONT_SIZE_CLASSES = [
  'text-[14.5px] leading-[1.82]',
  'text-[16px] leading-[1.86]',
  'text-[18px] leading-[1.9]',
  'text-[20px] leading-[1.92]',
];

/**
 * Matches a Bengali token against the Sundarbans regional glossary even when
 * carrying common Bengali case suffixes (e.g., খাড়ির, বাদাবনে, বাওয়ালিরা, ডিঙিটাকে).
 */
function findGlossaryMatch(
  rawWord: string,
  glossaryEntries: [string, GlossaryTerm][]
): GlossaryTerm | null {
  const cleaned = rawWord.replace(/[।,;:!?'"“”‘’()—–\-\s]/g, '');
  if (!cleaned) return null;
  for (const [key, term] of glossaryEntries) {
    if (cleaned === key || cleaned.startsWith(key)) {
      return term;
    }
  }
  return null;
}

export const InteractiveProse: React.FC<InteractiveProseProps> = ({
  segments,
  isPorboOpener = false,
  fontScale,
  activeSegmentId,
  activeSegmentProgress,
  isPlaying,
  glossary,
  onSeekSegment,
  onSelectGlossary,
  onSelectCitation,
}) => {
  const glossaryEntries = useMemo(
    () =>
      Object.entries(glossary).sort((a, b) => b[0].length - a[0].length),
    [glossary]
  );

  const fontClass = FONT_SIZE_CLASSES[Math.max(0, Math.min(3, fontScale))];

  return (
    <div className={`font-literary text-[var(--ink-primary)] ${fontClass}`}>
      {segments.map((segment, segIdx) => {
        const isActive = segment.id === activeSegmentId;
        const showDropCap = isPorboOpener && segIdx === 0;

        // Split sentence into words for smooth word-by-word karaoke highlight
        const { lead: dropCapLead, rest: restOfFirst } = showDropCap
          ? extractBengaliDropCap(segment.text)
          : { lead: '', rest: segment.text };

        const words = restOfFirst.split(/(\s+)/);
        const wordOnlyIndices: number[] = [];
        words.forEach((token, idx) => {
          if (token.trim().length > 0) wordOnlyIndices.push(idx);
        });
        const totalWords = Math.max(1, wordOnlyIndices.length);
        const activeWordOrdinal = isActive
          ? Math.min(
              totalWords - 1,
              Math.floor(activeSegmentProgress * totalWords)
            )
          : -1;

        let seenWords = 0;

        return (
          <p
            key={segment.id}
            data-active-segment={isActive ? 'true' : undefined}
            className={`mb-2.5 last:mb-0 transition-colors duration-200 ${
              showDropCap ? 'clearfix' : ''
            }`}
          >
            {showDropCap && dropCapLead && (
              <span className="bn-drop-cap" aria-hidden="true">
                {dropCapLead}
              </span>
            )}
            <span
              role="button"
              tabIndex={0}
              onClick={() => onSeekSegment(segment.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSeekSegment(segment.id);
                }
              }}
              title="এই বাক্য থেকে অডিও শুনতে ক্লিক করুন"
              className={`inline cursor-pointer rounded-[3px] px-1 py-0.5 -mx-1 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                isActive
                  ? 'bg-[var(--highlight-bg)] text-[var(--highlight-ink)]'
                  : 'hover:bg-[var(--accent-soft)]'
              }`}
            >
              {showDropCap && (
                <span className="sr-only">{dropCapLead}</span>
              )}
              {words.map((token, tokenIdx) => {
                if (!token.trim()) {
                  return <React.Fragment key={tokenIdx}>{token}</React.Fragment>;
                }

                const currentOrdinal = seenWords;
                seenWords += 1;

                const isCurrentWord =
                  isActive &&
                  isPlaying &&
                  currentOrdinal === activeWordOrdinal;

                const glossaryTerm = findGlossaryMatch(token, glossaryEntries);

                if (glossaryTerm) {
                  return (
                    <button
                      key={tokenIdx}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectGlossary(
                          glossaryTerm,
                          e.currentTarget.getBoundingClientRect()
                        );
                      }}
                      title={`শব্দার্থ দেখুন: ${glossaryTerm.term}`}
                      className={`inline font-inherit text-inherit border-b border-dotted border-[var(--glossary-underline)] hover:text-[var(--accent)] transition-colors cursor-help rounded-[2px] px-[1px] focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                        isCurrentWord
                          ? 'bg-[var(--highlight-word)] font-semibold'
                          : ''
                      }`}
                    >
                      {token}
                    </button>
                  );
                }

                return (
                  <span
                    key={tokenIdx}
                    className={`rounded-[2px] transition-colors duration-150 ${
                      isCurrentWord
                        ? 'bg-[var(--highlight-word)] font-semibold'
                        : ''
                    }`}
                  >
                    {token}
                  </span>
                );
              })}
            </span>
            {segment.citations && segment.citations.length > 0 && (
              <span className="inline-flex items-baseline gap-0.5 ml-1 align-baseline">
                {segment.citations.map((citation) => (
                  <sup
                    key={citation.id}
                    className="inline-block align-super leading-none"
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectCitation?.(citation);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.stopPropagation();
                        }
                      }}
                      title={`দলিল দেখুন: ${citation.referenceBn}`}
                      aria-label={`দলিল [${citation.markerBn}]: ${citation.referenceBn}`}
                      className="font-ui inline-flex items-center justify-center rounded-[3px] border border-[var(--dalil-border)] bg-[var(--dalil-bg)] px-[4px] py-[1.5px] text-[10px] font-semibold leading-none text-[var(--dalil-ink)] hover:bg-[var(--dalil-hover-bg)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)]"
                    >
                      [{citation.markerBn}]
                    </button>
                  </sup>
                ))}
              </span>
            )}
          </p>
        );
      })}
    </div>
  );
};
