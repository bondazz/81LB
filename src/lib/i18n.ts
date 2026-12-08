export const SUPPORTED_LANGS = [
  "en",
  "az",
  "ru",
  "de",
  "fr",
  "es",
  "pt",
  "tr",
  "ja",
  "zh",
  "ko",
  "uk",
] as const;

export type Lang = (typeof SUPPORTED_LANGS)[number];

export interface LangMeta {
  code: Lang;
  short: string;
  nativeName: string;
  ogLocale: string;
}

export const LANG_META: Record<Lang, LangMeta> = {
  en: { code: "en", short: "En", nativeName: "English", ogLocale: "en_US" },
  de: { code: "de", short: "De", nativeName: "Deutsch", ogLocale: "de_DE" },
  fr: { code: "fr", short: "Fr", nativeName: "Français", ogLocale: "fr_FR" },
  es: { code: "es", short: "Es", nativeName: "Español", ogLocale: "es_ES" },
  pt: { code: "pt", short: "Pt", nativeName: "Português", ogLocale: "pt_BR" },
  tr: { code: "tr", short: "Tr", nativeName: "Türkçe", ogLocale: "tr_TR" },
  az: { code: "az", short: "Az", nativeName: "Azərbaycan", ogLocale: "az_AZ" },
  ru: { code: "ru", short: "Ru", nativeName: "Русский", ogLocale: "ru_RU" },
  uk: { code: "uk", short: "Uk", nativeName: "Українська", ogLocale: "uk_UA" },
  ja: { code: "ja", short: "Ja", nativeName: "日本語", ogLocale: "ja_JP" },
  zh: { code: "zh", short: "Zh", nativeName: "中文", ogLocale: "zh_CN" },
  ko: { code: "ko", short: "Ko", nativeName: "한국어", ogLocale: "ko_KR" },
};

// Display order in the slow-motion hover capsule (matches screenshot + AZ/RU)
export const LANG_DISPLAY_ORDER: Lang[] = [
  "en",
  "de",
  "fr",
  "es",
  "pt",
  "tr",
  "az",
  "ru",
  "uk",
  "ja",
  "zh",
  "ko",
];

export function isSupportedLang(value: string | null | undefined): value is Lang {
  return typeof value === "string" && (SUPPORTED_LANGS as readonly string[]).includes(value.toLowerCase());
}

export function normalizeLang(value: string | null | undefined): Lang {
  if (!value) return "en";
  const lower = value.toLowerCase();
  return isSupportedLang(lower) ? lower : "en";
}
