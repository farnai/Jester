export const ZODIAC_SYMBOLS_KA: Record<string, { symbol: string; name: string }> = {
  aries: { symbol: '♈', name: 'ვერძი' },
  taurus: { symbol: '♉', name: 'კურო' },
  gemini: { symbol: '♊', name: 'ტყუპები' },
  cancer: { symbol: '♋', name: 'კირჩხიბი' },
  leo: { symbol: '♌', name: 'ლომი' },
  virgo: { symbol: '♍', name: 'ქალწული' },
  libra: { symbol: '♎', name: 'სასწორი' },
  scorpio: { symbol: '♏', name: 'მორიელი' },
  sagittarius: { symbol: '♐', name: 'მშვილდოსანი' },
  capricorn: { symbol: '♑', name: 'თხის რქა' },
  aquarius: { symbol: '♒', name: 'მერწყული' },
  pisces: { symbol: '♓', name: 'თევზები' },
};

const ELEMENTS_KA: Record<string, string> = {
  fire: 'ცეცხლი',
  earth: 'მიწა',
  air: 'ჰაერი',
  water: 'წყალი',
};

const MODALITIES_KA: Record<string, string> = {
  cardinal: 'ინიციატორი',
  fixed: 'მდგრადი',
  mutable: 'მოქნილი',
};

const STRENGTHS_KA: Record<string, string> = {
  high: 'ძლიერი',
  medium: 'გამოხატული',
  low: 'ნატიფი',
};

const SIGNAL_TITLES_KA: Record<string, string> = {
  sun_trine_moon: 'ემოციური რეზონანსი',
  sun_sextile_moon: 'ემოციური რეზონანსი',
  sun_conjunction_moon: 'ემოციური რეზონანსი',
  sun_opposite_moon: 'შემავსებელი ბალანსი',
  sun_square_moon: 'ემოციური მიზიდულობა და მუხტი',
  sun_trine_sun: 'ძირითადი ჰარმონია',
  sun_sextile_sun: 'ძირითადი ჰარმონია',
  sun_conjunction_sun: 'საერთო ხედვა და რიტმი',
  sun_opposite_sun: 'განსხვავებული პერსპექტივები',
  sun_square_sun: 'ეგოების შეჯახება',
  venus_conjunction_mars: 'მაგნიტური ქიმია',
  venus_opposite_mars: 'მაგნიტური ქიმია',
  venus_trine_mars: 'ბუნებრივი მიზიდულობა',
  venus_sextile_mars: 'ცოცხალი ქიმია',
  venus_square_mars: 'მძაფრი ვნება და დაძაბულობა',
  sun_conjunction_venus: 'თბილი სიმპათია',
  sun_trine_venus: 'თბილი სიმპათია',
  sun_sextile_venus: 'მსუბუქი სიმპათია',
  moon_conjunction_venus: 'ნაზი თანხვედრა',
  moon_trine_venus: 'ნაზი თანხვედრა',
  moon_sextile_venus: 'მშვიდი სითბო',
  mercury_trine_mercury: 'ინტელექტუალური რიტმი',
  mercury_sextile_mercury: 'თავისუფალი დიალოგი',
  mercury_conjunction_mercury: 'საერთო ენა და იუმორი',
  sun_trine_mercury: 'ურთიერთგაგება',
  sun_sextile_mercury: 'მარტივი კომუნიკაცია',
  sun_conjunction_mercury: 'აზრების თანხვედრა',
  mars_square_saturn: 'ტემპების შეუთავსებლობა',
  sun_square_saturn: 'სიფრთხილე და დისტანცია',
  moon_square_saturn: 'ემოციური თავშეკავება',
  mars_square_sun: 'დინამიკური ნაპერწკალი',
  sun_square_mars: 'დინამიკური ნაპერწკალი',
  sun_trine_mars: 'ცოცხალი ენერგია და თანამშრომლობა',
  sun_conjunction_mars: 'საერთო იმპულსი',
  sun_trine_jupiter: 'საერთო ოპტიმიზმი',
  sun_conjunction_jupiter: 'დიდი მასშტაბი და ხედვა',
  moon_trine_jupiter: 'ემოციური სიმსუბუქე',
  venus_trine_jupiter: 'გულუხვი სითბო',
  venus_conjunction_jupiter: 'გულუხვი სიმპათია',
  venus_trine_pluto: 'ღრმა მაგნეტიზმი',
  venus_conjunction_pluto: 'მძაფრი მიზიდულობა',
  venus_opposite_pluto: 'დაძაბული მაგნეტიზმი',
  saturn_trine_sun: 'გრძელვადიანი საყრდენი',
  saturn_trine_moon: 'ემოციური საიმედოობა',
  saturn_trine_venus: 'ერთგულება და სიმყარე',
  moon_conjunction_moon: 'ემოციური თანაგრძნობა',
  mars_conjunction_mars: 'ენერგიის და ტემპერამენტის შეჯახება',
};

const ENGLISH_LABEL_MAP_KA: Record<string, string> = {
  'emotional resonance': 'ემოციური რეზონანსი',
  'complementary balance': 'შემავსებელი ბალანსი',
  'dynamic emotional tension': 'ემოციური დაძაბულობა',
  'core harmony': 'საერთო ხედვა და ჰარმონია',
  'contrasting perspectives': 'განსხვავებული ხედვები',
  'ego friction': 'ხასიათების შეჯახება',
  'magnetic chemistry': 'მაგნიტური ქიმია',
  'warm affection': 'თბილი სიმპათია',
  'gentle affinity': 'ნაზი თანხვედრა',
  'intellectual flow': 'ინტელექტუალური რიტმი',
  'mutual understanding': 'ურთიერთგაგება',
  'pacing tension': 'ტემპების შეუთავსებლობა',
  'dynamic spark': 'დინამიკური ნაპერწკალი',
  'energized collaboration': 'საერთო დრაივი და თანამშრომლობა',
  'dynamic drive': 'საერთო იმპულსი',
  'shared optimism': 'საერთო ოპტიმიზმი',
  'generous affection': 'გულუხვი სიმპათია',
  'intense magnetism': 'მძაფრი მაგნეტიზმი',
  'long-term grounding': 'გრძელვადიანი საყრდენი',
  'independent dynamics': 'დამოუკიდებელი ტემპი',
  'moon-moon conjunction': 'ემოციური თანაგრძნობა',
  'mars-mars conjunction': 'ტემპერამენტების შეჯახება',
};

const ASPECT_FALLBACK_KA: Record<string, string> = {
  conjunction: 'ენერგიების შერწყმა',
  trine: 'ბუნებრივი თანხვედრა',
  sextile: 'მსუბუქი გაგება',
  square: 'დინამიკური ხახუნი',
  opposition: 'პოლარული მიზიდულობა',
};

export function formatZodiacSign(sign?: string | null): string | null {
  if (!sign) return null;
  const key = sign.trim().toLowerCase();
  const info = ZODIAC_SYMBOLS_KA[key];
  if (info) return `${info.symbol} ${info.name}`;
  return sign;
}

export function formatElementKa(element?: string | null): string | null {
  if (!element) return null;
  const key = element.trim().toLowerCase();
  return ELEMENTS_KA[key] || element;
}

export function formatModalityKa(modality?: string | null): string | null {
  if (!modality) return null;
  const key = modality.trim().toLowerCase();
  return MODALITIES_KA[key] || modality;
}

export function formatStrengthKa(strength?: string | null): string | null {
  if (!strength) return null;
  const key = strength.trim().toLowerCase();
  return STRENGTHS_KA[key] || strength;
}

export function formatSignalTitleKa(signalType?: string | null, fallbackLabel?: string | null): string {
  const typeKey = (signalType || '').trim().toLowerCase();
  if (typeKey && SIGNAL_TITLES_KA[typeKey]) {
    return SIGNAL_TITLES_KA[typeKey];
  }
  const labelKey = (fallbackLabel || '').trim().toLowerCase();
  if (labelKey && ENGLISH_LABEL_MAP_KA[labelKey]) {
    return ENGLISH_LABEL_MAP_KA[labelKey];
  }
  if (typeKey) {
    for (const [asp, title] of Object.entries(ASPECT_FALLBACK_KA)) {
      if (typeKey.includes(`_${asp}_`)) {
        return title;
      }
    }
  }
  if (fallbackLabel && !/[a-zA-Z]/.test(fallbackLabel)) {
    return fallbackLabel;
  }
  return 'კავშირის დინამიკა';
}

export function formatShortName(fullName?: string | null): string {
  if (!fullName) return 'მომხმარებელი';
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (last.length <= 2 && last.endsWith('.')) {
    return `${first} ${last}`;
  }
  return `${first} ${last.charAt(0).toUpperCase()}.`;
}
