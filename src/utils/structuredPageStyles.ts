import type { PageDesignStyle, ReaderTheme } from '../types/story';

export const DEFAULT_PAGE_DESIGN_STYLE: PageDesignStyle = 'emerald-gold';

export interface PageDesignStyleOption {
  value: PageDesignStyle;
  labelBn: string;
  shortLabelBn: string;
  subtitleBn: string;
  primarySwatch: string;
  accentSwatch: string;
  bgSwatch: string;
}

export const PAGE_DESIGN_STYLE_OPTIONS: PageDesignStyleOption[] = [
  {
    value: 'emerald-gold',
    labelBn: 'এমেরাল্ড-গোল্ড',
    shortLabelBn: 'Emerald-Gold',
    subtitleBn:
      'গাঢ় সবুজ, সোনালি ও অফ-হোয়াইট · মার্জিত ইসলামী জ্যামিতিক নকশা (গুরুত্বপূর্ণ বিষয়ের প্রিমিয়াম ইনফোগ্রাফিক)',
    primarySwatch: '#0F4C3A',
    accentSwatch: '#C99B3B',
    bgSwatch: '#FAF9F5',
  },
  {
    value: 'minimal-beige',
    labelBn: 'মিনিমাল বেজ',
    shortLabelBn: 'Minimal-Beige',
    subtitleBn:
      'ক্রিম, বেজ ও হালকা বাদামি · পরিচ্ছন্ন মিনিমাল লেআউট (বই, কলম, পাণ্ডুলিপি ও ইসলামী ঐতিহ্য)',
    primarySwatch: '#6E4F3A',
    accentSwatch: '#C9A97E',
    bgSwatch: '#FBF7EE',
  },
  {
    value: 'historical',
    labelBn: 'ঐতিহাসিক (মানচিত্র ও সময়চক্র)',
    shortLabelBn: 'Historical',
    subtitleBn:
      'আর্কাইভাল টিল ও সোনালি-গেরুয়া · ঘূর্ণন্ত চক্র টাইমলাইন, ঐতিহাসিক মানচিত্র ও সংকেত তালিকা',
    primarySwatch: '#1B4D5C',
    accentSwatch: '#C98A3A',
    bgSwatch: '#F8F6F0',
  },
  {
    value: 'modern-islamic',
    labelBn: 'আধুনিক ইসলামী',
    shortLabelBn: 'Modern-Islamic',
    subtitleBn:
      'আধুনিক ইন্ডিগো-টিল ও উষ্ণ অ্যাম্বার · চার্ট, গ্রাফ, ডায়মন্ড ইনফোগ্রাফিক ও আইকন পয়েন্ট কার্ড',
    primarySwatch: '#1E3A5F',
    accentSwatch: '#D4842A',
    bgSwatch: '#FFFFFF',
  },
];

const VALID_DESIGN_STYLES = new Set<PageDesignStyle>([
  'emerald-gold',
  'minimal-beige',
  'historical',
  'modern-islamic',
]);

export function normalizePageDesignStyle(
  raw: unknown
): PageDesignStyle | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.trim().toLowerCase().replace(/[_\s]+/g, '-');
  if (VALID_DESIGN_STYLES.has(cleaned as PageDesignStyle)) {
    return cleaned as PageDesignStyle;
  }
  if (cleaned === 'emerald' || cleaned === 'gold' || cleaned === 'islamic-emerald') {
    return 'emerald-gold';
  }
  if (
    cleaned === 'minimal' ||
    cleaned === 'beige' ||
    cleaned === 'cream' ||
    cleaned === 'manuscript'
  ) {
    return 'minimal-beige';
  }
  if (
    cleaned === 'history' ||
    cleaned === 'atlas' ||
    cleaned === 'timeline' ||
    cleaned === 'map'
  ) {
    return 'historical';
  }
  if (
    cleaned === 'modern' ||
    cleaned === 'islamic' ||
    cleaned === 'diamond' ||
    cleaned === 'infographic'
  ) {
    return 'modern-islamic';
  }
  return undefined;
}

export interface StructuredPageTheme {
  styleId: PageDesignStyle;
  isNight: boolean;
  /** Main top headline banner & footer primary color */
  bannerPrimaryHex: string;
  /** Diagonal corner & footer accent color */
  bannerAccentHex: string;
  /** Subtle ornament / rule stroke color */
  ornamentHex: string;
  /** Editorial surface background color for left & right book pages */
  pageBgHex: string;
  /** Primary & accent hex for SVG diagrams/charts */
  primaryHex: string;
  accentHex: string;
  secondaryHex: string;
  /** Multi-step palette for circular timeline rings, flowcharts, and multi-item cards */
  ringPalette: string[];
  /** Tailwind classes for chrome & cards */
  bannerKickerClass: string;
  utilityBarClass: string;
  utilityTitleClass: string;
  zoomBtnClass: string;
  leftPageBorderClass: string;
  leftHeaderBorderClass: string;
  leftMutedClass: string;
  leftBookmarkActiveClass: string;
  leftZoomLinkClass: string;
  pinnedSceneBgClass: string;
  panelCardClass: string;
  innerSurfaceClass: string;
  dividerClass: string;
  titleTextClass: string;
  subtitleTextClass: string;
  mutedTextClass: string;
  bodyTextClass: string;
  /** Style-specific structural accents (keeping frame identical across all 4 styles) */
  hasIslamicGeometry: boolean;
  isMinimalEditorial: boolean;
  prefersCircularTimeline: boolean;
  prefersDiamondInfographic: boolean;
}

export function getStructuredPageTheme(
  designStyle?: PageDesignStyle,
  readerTheme: ReaderTheme = 'warm'
): StructuredPageTheme {
  const styleId: PageDesignStyle =
    normalizePageDesignStyle(designStyle) ?? DEFAULT_PAGE_DESIGN_STYLE;
  const isNight = readerTheme === 'night';

  switch (styleId) {
    case 'minimal-beige':
      return {
        styleId,
        isNight,
        bannerPrimaryHex: isNight ? '#5A4130' : '#6E4F3A',
        bannerAccentHex: isNight ? '#A88961' : '#C9A97E',
        ornamentHex: isNight ? '#B99A72' : '#D5BEA0',
        pageBgHex: isNight ? '#191512' : '#FBF7EE',
        primaryHex: isNight ? '#D4B48C' : '#6E4F3A',
        accentHex: isNight ? '#C89E68' : '#9B7048',
        secondaryHex: isNight ? '#A89680' : '#7D6854',
        ringPalette: isNight
          ? ['#9B7553', '#B9936C', '#7F6046', '#C8A87E', '#6B513D', '#A78462']
          : ['#6E4F3A', '#8E6A4E', '#B18B64', '#5A4131', '#A27B57', '#7E5E47'],
        bannerKickerClass: 'text-[#F6E6CC]',
        utilityBarClass: isNight
          ? 'border-[#D4B48C]/15 bg-[#201A15]/95 text-[#C8B9A6]'
          : 'border-[#E5DAC6] bg-[#F5EFE2]/95 text-[#665444]',
        utilityTitleClass: isNight ? 'text-[#E8D2B5]' : 'text-[#5A3E2B]',
        zoomBtnClass: isNight
          ? 'border-[#C9A97E]/35 bg-[#2B221B] text-[#EAD6BC] hover:border-[#C9A97E]'
          : 'border-[#6E4F3A]/30 bg-[#FBF7EE] text-[#5A3E2B] hover:border-[#6E4F3A]',
        leftPageBorderClass: isNight
          ? 'border-[#D4B48C]/14 text-[#F3EAE0]'
          : 'border-[#E4D8C4] text-[#2B2118]',
        leftHeaderBorderClass: isNight ? 'border-[#D4B48C]/14' : 'border-[#E4D8C4]',
        leftMutedClass: isNight ? 'text-[#BEA993]' : 'text-[#6E5C4B]',
        leftBookmarkActiveClass: isNight
          ? 'text-[#EAD6BC] bg-[#6E4F3A]/35'
          : 'text-[#5A3E2B] bg-[#6E4F3A]/10',
        leftZoomLinkClass: isNight ? 'text-[#E5CAA3]' : 'text-[#6E4F3A]',
        pinnedSceneBgClass: isNight
          ? 'border-[#D4B48C]/14 bg-[#201A15]'
          : 'border-[#E5DAC6] bg-[#F5EFE2]',
        panelCardClass: isNight
          ? 'rounded-[6px] border border-[#D4B48C]/18 bg-[#221C16] p-3.5'
          : 'rounded-[6px] border border-[#E3D7C3] bg-[#F6F0E4] p-3.5',
        innerSurfaceClass: isNight
          ? 'border-[#D4B48C]/15 bg-[#1B1612]'
          : 'border-[#E6DBC8] bg-[#FCF9F2]',
        dividerClass: isNight ? 'border-[#D4B48C]/15' : 'border-[#E3D7C3]',
        titleTextClass: isNight
          ? 'font-ui text-[13px] font-bold text-[#F5EAD8]'
          : 'font-ui text-[13px] font-bold text-[#523826]',
        subtitleTextClass: isNight ? 'text-[#E5CAA3]' : 'text-[#7A563C]',
        mutedTextClass: isNight ? 'text-[#BCA994]' : 'text-[#6B5A49]',
        bodyTextClass: isNight ? 'text-[#F0E6DA]' : 'text-[#2B2118]',
        hasIslamicGeometry: false,
        isMinimalEditorial: true,
        prefersCircularTimeline: false,
        prefersDiamondInfographic: false,
      };

    case 'historical':
      return {
        styleId,
        isNight,
        bannerPrimaryHex: isNight ? '#153F4B' : '#1B4D5C',
        bannerAccentHex: isNight ? '#B87B30' : '#C98A3A',
        ornamentHex: isNight ? '#63A5B5' : '#2E7D8B',
        pageBgHex: isNight ? '#13191D' : '#F8F6F0',
        primaryHex: isNight ? '#68B8C8' : '#1B4D5C',
        accentHex: isNight ? '#DF9E4B' : '#B97828',
        secondaryHex: isNight ? '#4FA68C' : '#2C7A68',
        ringPalette: isNight
          ? ['#3E9B8F', '#2E7D8E', '#1F5D72', '#4F8F6A', '#C8893A', '#3B6F84']
          : ['#48A399', '#2A7A8C', '#1C4E63', '#52A378', '#C98A3A', '#2B6478'],
        bannerKickerClass: 'text-[#F6DCAC]',
        utilityBarClass: isNight
          ? 'border-[#68B8C8]/15 bg-[#182127]/95 text-[#B4C6CE]'
          : 'border-[#D6DFDF] bg-[#EFF3F2]/95 text-[#455B63]',
        utilityTitleClass: isNight ? 'text-[#8FD1DF]' : 'text-[#1B4D5C]',
        zoomBtnClass: isNight
          ? 'border-[#68B8C8]/35 bg-[#1B2B33] text-[#A4DCE8] hover:border-[#68B8C8]'
          : 'border-[#1B4D5C]/30 bg-[#F8F6F0] text-[#1B4D5C] hover:border-[#1B4D5C]',
        leftPageBorderClass: isNight
          ? 'border-[#68B8C8]/15 text-[#EBF1F3]'
          : 'border-[#D8DFDC] text-[#1B262B]',
        leftHeaderBorderClass: isNight ? 'border-[#68B8C8]/15' : 'border-[#D8DFDC]',
        leftMutedClass: isNight ? 'text-[#9FB4BD]' : 'text-[#4E646C]',
        leftBookmarkActiveClass: isNight
          ? 'text-[#8FD1DF] bg-[#1B4D5C]/40'
          : 'text-[#1B4D5C] bg-[#1B4D5C]/10',
        leftZoomLinkClass: isNight ? 'text-[#8FD1DF]' : 'text-[#1B4D5C]',
        pinnedSceneBgClass: isNight
          ? 'border-[#68B8C8]/15 bg-[#182127]'
          : 'border-[#D6DFDF] bg-[#EFF3F2]',
        panelCardClass: isNight
          ? 'rounded-[6px] border border-[#68B8C8]/18 bg-[#192228] p-3.5'
          : 'rounded-[6px] border border-[#D4DFE0] bg-[#F2F5F4] p-3.5',
        innerSurfaceClass: isNight
          ? 'border-[#68B8C8]/14 bg-[#141C21]'
          : 'border-[#DAE3E4] bg-[#FCFBF8]',
        dividerClass: isNight ? 'border-[#68B8C8]/15' : 'border-[#D6DFDF]',
        titleTextClass: isNight
          ? 'font-ui text-[13px] font-bold text-[#E6F3F6]'
          : 'font-ui text-[13px] font-bold text-[#16424F]',
        subtitleTextClass: isNight ? 'text-[#8FD1DF]' : 'text-[#1E596A]',
        mutedTextClass: isNight ? 'text-[#A0B6C0]' : 'text-[#4F646C]',
        bodyTextClass: isNight ? 'text-[#EBF1F3]' : 'text-[#1B262B]',
        hasIslamicGeometry: false,
        isMinimalEditorial: false,
        prefersCircularTimeline: true,
        prefersDiamondInfographic: false,
      };

    case 'modern-islamic':
      return {
        styleId,
        isNight,
        bannerPrimaryHex: isNight ? '#172E4E' : '#1E3A5F',
        bannerAccentHex: isNight ? '#C27423' : '#D4842A',
        ornamentHex: isNight ? '#D99B52' : '#C98338',
        pageBgHex: isNight ? '#141720' : '#FFFFFF',
        primaryHex: isNight ? '#7BB0E8' : '#1E3A5F',
        accentHex: isNight ? '#E29848' : '#C97A26',
        secondaryHex: isNight ? '#5EC2AE' : '#257B70',
        ringPalette: isNight
          ? ['#C98A46', '#4A89C7', '#3E9D8C', '#8C6BC4', '#D97B4A', '#5D8AA8']
          : ['#1E3A5F', '#C97A26', '#257B70', '#5E4B8B', '#B85D3B', '#33658A'],
        bannerKickerClass: 'text-[#F9D9A9]',
        utilityBarClass: isNight
          ? 'border-[#7BB0E8]/15 bg-[#1A1F2C]/95 text-[#B9C5D8]'
          : 'border-[#DEE5EF] bg-[#F6F8FB]/95 text-[#4B5A70]',
        utilityTitleClass: isNight ? 'text-[#9CC5F0]' : 'text-[#1E3A5F]',
        zoomBtnClass: isNight
          ? 'border-[#7BB0E8]/35 bg-[#1D283B] text-[#B3D2F5] hover:border-[#7BB0E8]'
          : 'border-[#1E3A5F]/28 bg-white text-[#1E3A5F] hover:border-[#1E3A5F]',
        leftPageBorderClass: isNight
          ? 'border-white/12 text-[#EEF2F8]'
          : 'border-[#DCE4EE] text-[#1A2230]',
        leftHeaderBorderClass: isNight ? 'border-white/12' : 'border-[#E1E7F0]',
        leftMutedClass: isNight ? 'text-[#A6B4C8]' : 'text-[#55647A]',
        leftBookmarkActiveClass: isNight
          ? 'text-[#9CC5F0] bg-[#1E3A5F]/45'
          : 'text-[#1E3A5F] bg-[#1E3A5F]/10',
        leftZoomLinkClass: isNight ? 'text-[#9CC5F0]' : 'text-[#1E3A5F]',
        pinnedSceneBgClass: isNight
          ? 'border-white/12 bg-[#1A1F2C]'
          : 'border-[#DEE5EF] bg-[#F6F8FB]',
        panelCardClass: isNight
          ? 'rounded-[6px] border border-white/12 bg-[#1B202E] p-3.5'
          : 'rounded-[6px] border border-[#DCE4EE] bg-[#F8FAFC] p-3.5',
        innerSurfaceClass: isNight
          ? 'border-white/10 bg-[#151924]'
          : 'border-[#E2E8F0] bg-white',
        dividerClass: isNight ? 'border-white/10' : 'border-[#E2E8F0]',
        titleTextClass: isNight
          ? 'font-ui text-[13px] font-bold text-[#EDF3FC]'
          : 'font-ui text-[13px] font-bold text-[#1E3A5F]',
        subtitleTextClass: isNight ? 'text-[#F0B46C]' : 'text-[#B5691D]',
        mutedTextClass: isNight ? 'text-[#A6B4C8]' : 'text-[#55647A]',
        bodyTextClass: isNight ? 'text-[#EEF2F8]' : 'text-[#1A2230]',
        hasIslamicGeometry: false,
        isMinimalEditorial: false,
        prefersCircularTimeline: false,
        prefersDiamondInfographic: true,
      };

    case 'emerald-gold':
    default:
      return {
        styleId: 'emerald-gold',
        isNight,
        bannerPrimaryHex: isNight ? '#0C3D2E' : '#0F4C3A',
        bannerAccentHex: isNight ? '#B98C31' : '#C99B3B',
        ornamentHex: isNight ? '#D9B15B' : '#D4A847',
        pageBgHex: isNight ? '#101A17' : '#FAF9F5',
        primaryHex: isNight ? '#58C49E' : '#0F4C3A',
        accentHex: isNight ? '#DFB357' : '#B88929',
        secondaryHex: isNight ? '#3A9A79' : '#1E6B52',
        ringPalette: isNight
          ? ['#1E6F56', '#C99B3B', '#2A8A6D', '#B07D2D', '#155441', '#D4AA52']
          : ['#0F4C3A', '#C99B3B', '#1E6B52', '#A67A24', '#165E47', '#D1A447'],
        bannerKickerClass: 'text-[#F5DE9F]',
        utilityBarClass: isNight
          ? 'border-[#C99B3B]/20 bg-[#14231E]/95 text-[#B9CEC5]'
          : 'border-[#D6DFD8] bg-[#F2F6F3]/95 text-[#435B52]',
        utilityTitleClass: isNight ? 'text-[#8BE0C0]' : 'text-[#0F4C3A]',
        zoomBtnClass: isNight
          ? 'border-[#C99B3B]/35 bg-[#172B24] text-[#F1D58E] hover:border-[#C99B3B]'
          : 'border-[#0F4C3A]/30 bg-[#FAF9F5] text-[#0F4C3A] hover:border-[#0F4C3A]',
        leftPageBorderClass: isNight
          ? 'border-[#C99B3B]/18 text-[#ECF3EF]'
          : 'border-[#D7DFD8] text-[#17241F]',
        leftHeaderBorderClass: isNight ? 'border-[#C99B3B]/18' : 'border-[#D8E0D9]',
        leftMutedClass: isNight ? 'text-[#A2BCB1]' : 'text-[#4D635B]',
        leftBookmarkActiveClass: isNight
          ? 'text-[#F1D58E] bg-[#0F4C3A]/50'
          : 'text-[#0F4C3A] bg-[#0F4C3A]/10',
        leftZoomLinkClass: isNight ? 'text-[#F1D58E]' : 'text-[#0F4C3A]',
        pinnedSceneBgClass: isNight
          ? 'border-[#C99B3B]/18 bg-[#14231E]'
          : 'border-[#D6DFD8] bg-[#F2F6F3]',
        panelCardClass: isNight
          ? 'rounded-[6px] border border-[#C99B3B]/22 bg-[#14221D] p-3.5'
          : 'rounded-[6px] border border-[#D4DDD6] bg-[#F4F7F4] p-3.5',
        innerSurfaceClass: isNight
          ? 'border-[#C99B3B]/16 bg-[#101B17]'
          : 'border-[#DCE3DD] bg-[#FDFCF9]',
        dividerClass: isNight ? 'border-[#C99B3B]/18' : 'border-[#D5DED7]',
        titleTextClass: isNight
          ? 'font-ui text-[13px] font-bold text-[#E7F5EE]'
          : 'font-ui text-[13px] font-bold text-[#0F4C3A]',
        subtitleTextClass: isNight ? 'text-[#E8C87A]' : 'text-[#8F681B]',
        mutedTextClass: isNight ? 'text-[#A2BCB1]' : 'text-[#4F635B]',
        bodyTextClass: isNight ? 'text-[#ECF3EF]' : 'text-[#17241F]',
        hasIslamicGeometry: true,
        isMinimalEditorial: false,
        prefersCircularTimeline: false,
        prefersDiamondInfographic: true,
      };
  }
}
