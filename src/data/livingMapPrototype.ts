import {
  SAHABA_CATEGORY_VALUE,
  type LivingMapConfig,
  type Story,
} from '../types/story';

/**
 * Prototype Living Interactive Documentary Map & Character Cards data
 * for "সালমান আল-ফারসি (রা.)" (applied strictly to one prototype book).
 */
export const SALMAN_PROTOTYPE_MAP_CONFIG: LivingMapConfig = {
  id: 'salman-al-farsi-journey',
  titleBn: 'সত্যের সন্ধানে মহাযাত্রা',
  subtitleBn: 'ইসফাহান থেকে মদিনা · প্রাচীন কাফেলার পথ',
  segmentPaths: [
    // 0 -> 1: ইসফাহান (505,118) -> শাম (258,96)
    'M 505 118 C 435 84, 342 82, 258 96',
    // 1 -> 2: শাম (258,96) -> মক্কা (246,316)
    'M 258 96 C 232 162, 286 236, 246 316',
    // 2 -> 3: মক্কা (246,316) -> গারে সাওর (318,372)
    'M 246 316 C 270 342, 294 358, 318 372',
    // 3 -> 4: গারে সাওর (318,372) -> কুবা (166,266)
    'M 318 372 C 254 388, 178 340, 166 266',
    // 4 -> 5: কুবা (166,266) -> মদিনা (196,188)
    'M 166 266 C 168 236, 182 212, 196 188',
  ],
  waypoints: [
    {
      id: 'isfahan',
      nameBn: 'ইসফাহান (পারস্য)',
      subtitleBn: 'জন্মভূমি ও প্রথম অন্বেষণ',
      arabicLabel: 'أصفهان',
      eraBn: 'প্রাথমিক অধ্যায়',
      x: 505,
      y: 118,
      zoom: 1.48,
      descriptionBn:
        'পারস্যের ইসফাহানের জাইয়ান গ্রামে এক সম্ভ্রান্ত পরিবারে সালমান (রা.)-এর শৈশব কাটে। সত্যের ডাকে সাড়া দিয়ে তিনি পিতার বিলাসী প্রাসাদ ত্যাগ করে অজানা গন্তব্যে বেরিয়ে পড়েন।',
      highlightFactBn:
        'তাঁর পারসিক নাম ছিল মাহবাহ (বা রুযবাহ); সত্যের সন্ধানে তিনি প্রথম ঘর ছাড়েন।',
      relatedCharacterId: 'salman-al-farsi',
    },
    {
      id: 'sham',
      nameBn: 'শাম',
      subtitleBn: 'সত্যনিষ্ঠ পাদ্রিদের সান্নিধ্য',
      arabicLabel: 'الشام',
      eraBn: 'অন্বেষণের পথ',
      x: 258,
      y: 96,
      zoom: 1.46,
      descriptionBn:
        'কাফেলার সাথে শামে পৌঁছে তিনি সত্য ধর্মের শিক্ষা নেন। এরপর মসুল, নাসিবাইন ও আম্মুরিয়ায় সত্যনিষ্ঠ আলেমদের সান্নিধ্যে থেকে শেষ নবীর আগমনের পূর্বাভাস জানতে পারেন।',
      highlightFactBn:
        'আম্মুরিয়ার শেষ পাদ্রি তাঁকে খেজুর-বাগান ঘেরা শহরের দিকে যাত্রার নির্দেশ দেন।',
      relatedCharacterId: 'search-for-truth',
    },
    {
      id: 'makkah',
      nameBn: 'মক্কা',
      subtitleBn: 'নবুওয়াতের প্রথম আলোকবর্তিকা',
      arabicLabel: 'مكة المكرمة',
      eraBn: 'নবুওয়াতের সূচনা',
      x: 246,
      y: 316,
      zoom: 1.52,
      descriptionBn:
        'আরব উপদ্বীপের প্রাণকেন্দ্র মক্কায় সর্বশেষ নবী হযরত মুহাম্মদ (সা.)-এর ওপর ওহি অবতীর্ণ হয়। তাওহীদের দাওয়াত এখান থেকেই চারদিকে আলো ছড়িয়ে দেয়।',
      highlightFactBn:
        'আরবের কালব গোত্রের কাফেলার সাথে পথ চলতে গিয়ে সালমান (রা.) আরব ভূমিতে প্রবেশ করেন।',
      relatedCharacterId: 'prophet-muhammad',
    },
    {
      id: 'ghar-e-thawr',
      nameBn: 'গারে সাওর',
      subtitleBn: 'হিজরতের সংকটময় আশ্রয়',
      arabicLabel: 'غار ثور',
      eraBn: 'হিজরতের রাত',
      x: 318,
      y: 372,
      zoom: 1.54,
      descriptionBn:
        'মক্কার দক্ষিণে দুর্গম সাওর পর্বতের গুহায় হিজরতের সময় নবীজি (সা.) ও আবু বকর (রা.) তিন রাত অবস্থান করেন—যেখানে আল্লাহর ওপর অবিচল ভরসার এক অবিস্মরণীয় দৃষ্টান্ত স্থাপিত হয়।',
      highlightFactBn:
        '“ভয় পেয়ো না, নিশ্চয় আল্লাহ আমাদের সাথে আছেন” — এই বাণী এখানেই উচ্চারিত হয়।',
      relatedCharacterId: 'prophet-muhammad',
    },
    {
      id: 'quba',
      nameBn: 'কুবা',
      subtitleBn: 'মদিনার দ্বারে নবীজির আগমন',
      arabicLabel: 'قباء',
      eraBn: 'হিজরতের প্রভাত',
      x: 166,
      y: 266,
      zoom: 1.54,
      descriptionBn:
        'হিজরত শেষে নবীজি (সা.) সর্বপ্রথম মদিনার উপকণ্ঠ কুবায় অবস্থান করেন এবং ইসলামের প্রথম মসজিদ প্রতিষ্ঠা করেন। খেজুর গাছের চূড়া থেকে সালমান (রা.) প্রথম তাঁর আগমনের সংবাদ শোনেন।',
      highlightFactBn:
        'সালমান (রা.) কুবায় গিয়েই প্রথমবার সদকার খেজুর নিয়ে নবীজি (সা.)-এর নিদর্শন যাচাই করেন।',
      relatedCharacterId: 'madinah',
    },
    {
      id: 'madinah',
      nameBn: 'মদিনা',
      subtitleBn: 'সত্যের সন্ধানে যাত্রার পূর্ণতা',
      arabicLabel: 'المدينة المنورة',
      eraBn: 'ঈমান ও ভ্রাতৃত্ব',
      x: 196,
      y: 188,
      zoom: 1.56,
      descriptionBn:
        'দুই কালো পাথুরে প্রান্তরের মাঝে খেজুর-বাগান ঘেরা মদিনায় এসে সালমান (রা.) নবুওয়াতের তিনটি নিদর্শনই মিলিয়ে নেন এবং ইসলাম গ্রহণ করে আজীবনের অন্বেষণে প্রশান্তি পান।',
      highlightFactBn:
        'নবীজি (সা.) ও সাহাবিদের সহায়তায় ৩০০ খেজুর চারা রোপণ করে তিনি দাসত্ব থেকে মুক্ত হন।',
      relatedCharacterId: 'madinah',
    },
  ],
  characters: [
    {
      id: 'salman-al-farsi',
      nameBn: 'সালমান আল-ফারসি (রা.)',
      arabicName: 'سلمان الفارسي رضي الله عنه',
      chipLabelBn: 'সালমান আল-ফারসি (রা.)',
      kind: 'character',
      eraBn: 'মহান সাহাবি · সত্যের অন্বেষী',
      roleBn:
        'পারস্যের ইসফাহান থেকে সত্যের খোঁজে দীর্ঘ পথ পাড়ি দেওয়া মহান সাহাবি। দাসত্ব ও ত্যাগের পরীক্ষা পেরিয়ে মদিনায় নবীজি (সা.)-এর প্রিয় সান্নিধ্য লাভ করেন।',
      qaList: [
        {
          questionBn: 'কেন তিনি পারস্যের বিলাসী জীবন ছেড়েছিলেন?',
          answerBn:
            'পিতার অগ্নি-উপাসনার বিপরীতে এক গির্জার প্রার্থনা দেখে তাঁর মনে এক আল্লাহর প্রতি গভীর অনুরাগ জন্মায়। সত্য ধর্ম জানার অদম্য তৃষ্ণায় তিনি সম্পদ ও স্বাচ্ছন্দ্য ত্যাগ করে শামের পথে বেরিয়ে পড়েন।',
        },
        {
          questionBn: 'খন্দকের যুদ্ধে তাঁর অবদান কী ছিল?',
          answerBn:
            'পঞ্চম হিজরিতে সম্মিলিত শত্রু বাহিনী মদিনা আক্রমণ করতে এলে সালমান (রা.) পারস্যের রণকৌশল অনুযায়ী শহরের উত্তর দিকে গভীর পরিখা (খন্দক) খননের পরামর্শ দেন, যা মুসলমানদের নিরাপদ প্রতিরক্ষায় ঐতিহাসিক ভূমিকা রাখে।',
        },
      ],
    },
    {
      id: 'prophet-muhammad',
      nameBn: 'হযরত মুহাম্মদ (সা.)',
      arabicName: 'محمد رسول الله ﷺ',
      chipLabelBn: 'হযরত মুহাম্মদ (সা.)',
      kind: 'character',
      eraBn: 'সর্বশেষ নবী ও রাসূল',
      roleBn:
        'বিশ্বমানবতার রহমত ও সর্বশেষ নবী। যাঁর পবিত্র চরিত্র, নবুওয়াতের তিনটি নিদর্শন এবং অসীম করুণার পরশে সালমান (রা.) তাঁর দীর্ঘ অন্বেষণের পূর্ণতা খুঁজে পান।',
      qaList: [
        {
          questionBn:
            'সালমান (রা.) কীভাবে নবীজি (সা.)-এর তিনটি নিদর্শন পরীক্ষা করেছিলেন?',
          answerBn:
            'তিনি প্রথমে সদকার খেজুর দিলে নবীজি (সা.) নিজে না খেয়ে সাহাবিদের দেন (১ম নিদর্শন); এরপর হাদিয়া দিলে তিনি নিজেও গ্রহণ করেন (২য় নিদর্শন); সবশেষে বাকী গোরস্থানে নবীজি (সা.) নিজ চাদর সরিয়ে পিঠের মাঝে মোহরে নবুওয়াত দেখান (৩য় নিদর্শন)।',
        },
        {
          questionBn:
            'নবীজি (সা.) সালমান (রা.) সম্পর্কে কী বিশেষ সম্মানসূচক বাণী দিয়েছিলেন?',
          answerBn:
            'খন্দকের যুদ্ধে মুহাজির ও আনসার সাহাবিরা যখন সালমান (রা.)-কে নিজেদের বলে দাবি করছিলেন, তখন রাসূলুল্লাহ (সা.) মমতাভরে বলেছিলেন: “সালমান আমাদের আহলে বাইতের (পরিবারের) অন্তর্ভুক্ত।”',
        },
      ],
    },
    {
      id: 'madinah',
      nameBn: 'মদিনা',
      arabicName: 'المدينة المنورة',
      chipLabelBn: 'মদিনা',
      kind: 'place',
      eraBn: 'হিজরতের পুণ্যভূমি',
      roleBn:
        'দুই কালো আগ্নেয় পাথুরে ভূমির মাঝে খেজুর বাগিচায় ঘেরা প্রাচীন ইয়াসরিব। হিজরতের পর এ শহরই হয়ে ওঠে ইসলামের প্রথম ন্যায়ভিত্তিক সমাজ ও ভ্রাতৃত্বের কেন্দ্র।',
      qaList: [
        {
          questionBn:
            'মদিনাকে কেন “খেজুর বাগানের দুই কালো পাথুরে ভূমির শহর” বলা হতো?',
          answerBn:
            'মদিনার পূর্ব ও পশ্চিম পাশে কালো লাভা-পাথরের প্রান্তর (হাররাহ) এবং মাঝখানে উর্বর খেজুরের বাগান অবস্থিত। আম্মুরিয়ার পাদ্রি ঠিক এই ভৌগোলিক বর্ণনাটিই সালমান (রা.)-কে দিয়েছিলেন।',
        },
        {
          questionBn: 'সালমান (রা.) কীভাবে মদিনায় দাসত্ব থেকে মুক্ত হন?',
          answerBn:
            'তাঁর মুক্তির শর্ত ছিল ৩০০ খেজুর চারা রোপণ করে তা ফলবতী করা এবং ৪০ উকিয়া স্বর্ণ প্রদান। নবীজি (সা.) নিজ হাতে প্রায় সব চারা রোপণ করেন এবং সাহাবিদের সহায়তায় তাঁর মুক্তির ব্যবস্থা সম্পন্ন হয়।',
        },
      ],
    },
    {
      id: 'search-for-truth',
      nameBn: 'সত্যের সন্ধান',
      arabicName: 'البحث عن الحق',
      chipLabelBn: 'সত্যের সন্ধান',
      kind: 'theme',
      eraBn: 'ধৈর্য ও ত্যাগের উপাখ্যান',
      roleBn:
        'ইসফাহান থেকে শাম, মসুল, নাসিবাইন ও আম্মুরিয়া হয়ে মদিনা—এক মানুষের সত্যের প্রতি অবিচল তৃষ্ণা, ধৈর্য ও আত্মত্যাগের এক কালজয়ী ঐতিহাসিক দলিল।',
      qaList: [
        {
          questionBn:
            'আম্মুরিয়ার শেষ পাদ্রি মৃত্যুর আগে সালমান (রা.)-কে কী বলেছিলেন?',
          answerBn:
            'তিনি বলেছিলেন, এখন পৃথিবীতে আর কোনো সত্যনিষ্ঠ পাদ্রি অবশিষ্ট নেই; তবে আরব ভূমি থেকে ইব্রাহিম (আ.)-এর দ্বীন নিয়ে শেষ নবীর আগমনের সময় ঘনিয়ে এসেছে—পারলে সেই দেশে চলে যেয়ো।',
        },
        {
          questionBn: 'এই যাত্রা থেকে পাঠকের জন্য প্রধান শিক্ষা কী?',
          answerBn:
            'সত্যকে আন্তরিকভাবে খুঁজলে যত বাধাই আসুক—কারাবাস, প্রতারণা কিংবা দাসত্ব—আল্লাহর অনুগ্রহে সত্য অন্বেষী মানুষ একদিন না একদিন সঠিক পথের দিশা অবশ্যই লাভ করে।',
        },
      ],
    },
  ],
};

function isSalmanPrototypeTitle(story: Story): boolean {
  const hay = `${story.id} ${story.title} ${story.subtitle}`.toLowerCase();
  return (
    hay.includes('সালমান') ||
    hay.includes('salman') ||
    hay.includes('ফারসি') ||
    hay.includes('farsi')
  );
}

/**
 * Selects the single prototype book ID for Living Interactive Documentary Map:
 * 1. Exact match for "সালমান আল-ফারসি (রা.)" if present in the loaded catalog.
 * 2. Otherwise the first book in the `sahabider-smritikotha` category.
 */
export function resolvePrototypeTargetBookId(stories: Story[]): string | null {
  if (!stories || stories.length === 0) return null;
  const salman = stories.find(isSalmanPrototypeTitle);
  if (salman) return salman.id;
  const firstSahaba = stories.find((s) =>
    s.categories.includes(SAHABA_CATEGORY_VALUE)
  );
  return firstSahaba ? firstSahaba.id : null;
}

/**
 * Returns the LivingMapConfig ONLY if the open book has an explicit `livingMapConfig`
 * OR matches the single prototype target book. All other books return `null`.
 */
export function resolveLivingMapConfigForStory(
  story: Story | null,
  prototypeBookId: string | null
): LivingMapConfig | null {
  if (!story) return null;
  if (story.livingMapConfig) return story.livingMapConfig;
  if (prototypeBookId && story.id === prototypeBookId) {
    return SALMAN_PROTOTYPE_MAP_CONFIG;
  }
  return null;
}
