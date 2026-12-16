/// <reference types="vite/client" />
import packageJson from "../package.json";
import releaseInfo from "../release-info.json";

// ─── Константы справочников ─────────────────────────────────────────────────

export const APP_VERSION = releaseInfo.version || packageJson.version;

export const DEFAULT_PRODUCT_TYPES = [
  "Визитки", "Листовки", "Буклеты", "Флаеры", "Брошюры", "Каталоги",
  "Воблеры", "Бейджи", "Календари", "Плакаты", "Наклейки", "Открытка", "Конверты", "Сертификаты", "Бланки",
  "Папки", "Блокноты", "Кубарики", "Бумажные Пакеты", "Другое...",
];

export const DEFAULT_PAPER_SIZES = [
  "A6 (105×148 мм)", "A5 (148×210 мм)", "A4 (210×297 мм)",
  "A3 (297×420 мм)", "A2 (420×594 мм)", "A1 (594×841 мм)",
  "A0 (841×1189 мм)", "Евро (100×210 мм)", "Нестандартный",
];

export const DEFAULT_POCKET_CALENDAR_SIZES = [
  "70×100",
  "Нестандартный",
];

export const DEFAULT_BUSINESS_CARD_SIZES = [
  "90×50 мм",
  "85×55 мм",
  "Евро-визитка 85×54 мм",
  "Нестандартный",
];

export const DEFAULT_ENVELOPE_SIZES = [
  "E65 / Евро (110×220 мм)", "C3 (324×458 мм)", "C4 (229×324 мм)",
  "C5 (162×229 мм)", "C6 (114×162 мм)", "C65 (114×229 мм)",
  "DL (110×220 мм)", "B4 (250×353 мм)", "B5 (176×250 мм)",
  "B6 (125×176 мм)", "Каталожный C4 с расширением", "Нестандартный",
];

export const DEFAULT_DENSITIES = [
  "80 г/м² (офисная)", "90 г/м²", "115 г/м²", "130 г/м²", "150 г/м²",
  "170 г/м²", "200 г/м²", "250 г/м²", "300 г/м²", "350 г/м²", "400 г/м²",
];

export const PAPER_TYPE_OPTIONS = ["Мелованная", "Офсетная", "Каландр", "Картон", "Без бумаги", "Давальческая", "Дизайнерская"] as const;
export type PaperTypeOption = typeof PAPER_TYPE_OPTIONS[number];
export const BAG_PAPER_TYPE_OPTIONS = PAPER_TYPE_OPTIONS;
export type BagPaperTypeOption = PaperTypeOption;

export const DEFAULT_PAPER_LIBRARY = {
  coated: ["115 г/м²", "130 г/м²", "150 г/м²", "170 г/м²", "200 г/м²", "250 г/м²", "300 г/м²", "350 г/м²"],
  offset: ["80 г/м²", "90 г/м²", "100 г/м²", "115 г/м²", "130 г/м²", "150 г/м²"],
  calender: ["90 г/м²", "115 г/м²", "130 г/м²", "150 г/м²", "170 г/м²", "200 г/м²"],
  cardboard: ["270 г/м²"],
  designer: ["Sirio Color", "Touch Cover", "Curious Metallic", "Nettuno", "Constellation"],
};

export type PaperLibraryKey = keyof typeof DEFAULT_PAPER_LIBRARY;

export const PAPER_TYPE_TO_LIBRARY_KEY: Record<PaperTypeOption, PaperLibraryKey> = {
  "Мелованная": "coated",
  "Офсетная": "offset",
  "Каландр": "calender",
  "Картон": "cardboard",
  "Без бумаги": "coated",
  "Давальческая": "coated",
  "Дизайнерская": "designer",
};

export const DEFAULT_COLORS = [
  "1+0 (чёрно-белая, одна сторона)", "1+1 (чёрно-белая, две стороны)",
  "4+0 (полноцвет, одна сторона)", "4+4 (полноцвет, две стороны)",
  "4+1 (полноцвет + чб)", "Пантон (Pantone)",
];
export const AUTO_REVERSE_COLOR = "4+4 (полноцвет, две стороны)";

export const STICKER_COLOR_MODES = ["1+0", "4+0", "5+0"];

export const DEFAULT_POST_PROCESSING = [
  "Перфорация",
  "Сверление отверстий",
  "Тиснение фольгой",
  "Фольгирование",
  "УФ-лак",
  "Прикатка магнита",
  "Скругление углов",
  "Раскрой IECHO",
  "Сортировка/упаковка",
];

export const DEFAULT_NOTEBOOK_COMPOSITION_PART_TYPES = [
  "Обложка",
  "Подложка",
  "Листы блока",
  "Вкладыш",
  "Разделитель",
  "Фотостраница",
  "Другое",
] as const;

export const DEFAULT_BINDING_TYPES = [
  "Скоба", "Термобиндер", "PUR-клей", "Пружина", "Кольцевой механизм", "Без сшивки",
];

export const DEFAULT_LAMINATION_KINDS = ["Глянцевая", "Матовая", "Софт (Soft-Touch)", "Нестандартный"];
export const DEFAULT_LAMINATION_THICKNESS = ["30 мк", "80 мк", "125 мк"];

export const SPRING_COLORS = [
  "Белая", "Чёрная", "Серебро", "Другой цвет...",
];

export type SpringSpec = { diameter: string; pitch: "2:1" | "3:1"; capacityMm: number; subcontract: boolean; note?: string };
export const SPRING_SPECS: SpringSpec[] = [
  { diameter: "6.4 мм", pitch: "2:1", capacityMm: 4.5, subcontract: false },
  { diameter: "8 мм", pitch: "2:1", capacityMm: 6, subcontract: false },
  { diameter: "9.5 мм", pitch: "2:1", capacityMm: 7.5, subcontract: false },
  { diameter: "11 мм", pitch: "2:1", capacityMm: 9, subcontract: false },
  { diameter: "12.7 мм", pitch: "2:1", capacityMm: 10.5, subcontract: false },
  { diameter: "14.3 мм", pitch: "2:1", capacityMm: 12, subcontract: false },
  { diameter: "16 мм", pitch: "3:1", capacityMm: 14.3, subcontract: true },
  { diameter: "19 мм", pitch: "3:1", capacityMm: 16.4, subcontract: true },
  { diameter: "22.2 мм", pitch: "3:1", capacityMm: 20.6, subcontract: true },
  { diameter: "25.4 мм", pitch: "3:1", capacityMm: 23.8, subcontract: true },
];
export const DRILL_DIAMETERS = ["2 мм", "3 мм", "4 мм", "5 мм", "6 мм", "8 мм", "10 мм", "12 мм"];
export const CALENDAR_OFFSET_COLORS = ["Серый", "Жёлтый", "Голубой", "3в1 (серый)"];
export const STANDARD_GRID_NAMES = ["Стандартная серая", "Стандартная голубая", "Стандартная желтая", "Стандартная эконом"];
export const BAG_COLOR_OPTIONS = ["Белый", "Чёрный", "Синий", "Красный", "Золото", "Серебро", "Другой цвет..."];
export const BAG_HANDLE_TYPES = ["Верёвка", "Лента"];
// ─── Карточки успеха: редкость и веса ────────────────────────────────────────
// Вес = относительная частота выпадения. У обычных вес 1, дальше — по убыванию.
// Завершающие заказ (9–22) показываются в 3 раза чаще обычных — это их штатное
// поведение с 2.7.x, в альбоме они лежат в разделе «Обычные» (фон у них такой же).
export type CardTierId = "newyear" | "newyear-rare" | "common" | "winter" | "uncommon" | "rare" | "exclusive" | "legendary" | "mythic";

export interface CardTier {
  id: CardTierId;
  label: string;
  names: string[];
  /** Вес каждой карточки этого раздела (кроме «Обычных» — там вес задаётся по группам). */
  weight: number;
}

/** Обычные (белые): вес 1. */
export const COMMON_SUCCESS_IMAGE_NAMES = [
  "Cat.png", "1.png", "2.png", "3.png", "4.png", "5.png", "6.png", "7.png", "8.png",
  "23.jpg", "24.jpg", "25.jpg", "26.jpg", "27.jpg",
];
/** Завершающие заказ: вес FINISH_SUCCESS_IMAGE_WEIGHT. */
export const FINISH_SUCCESS_IMAGE_NAMES = ["9.jpg", "10.jpg", "11.jpg", "12.jpg", "13.jpg", "14.jpg", "15.jpg", "16.jpg", "17.jpg", "18.jpg", "19.jpg", "20.jpg", "21.jpg", "22.jpg"];
/** Необычные (зелёные, суффикс g) — ОСЕННИЕ. */
export const UNCOMMON_SUCCESS_IMAGE_NAMES = ["28g.jpg", "29g.jpg", "30g.jpg", "31g.jpg", "32g.jpg", "33g.jpg", "34g.jpg", "35g.jpg", "36g.jpg", "37g.jpg"];
/** Редкие (синие, суффикс b) — тоже ОСЕННИЕ. */
export const RARE_SUCCESS_IMAGE_NAMES = ["38b.jpg", "39b.jpg", "40b.jpg", "41b.jpg", "42b.jpg"];
/** Зимние: 43–53. */
export const WINTER_SUCCESS_IMAGE_NAMES = [
  "43.png", "44.png", "45.png", "46.png", "47.png", "48.png",
  "49.png", "50.png", "51.png", "52.png", "53.png",
];
/** Эксклюзивные / легендарные / мифическая — по одной. */
export const EXCLUSIVE_SUCCESS_IMAGE_NAMES = ["Exclusive.png"];
export const LEGENDARY_SUCCESS_IMAGE_NAMES = ["Legendary.png"];
export const MYTHIC_SUCCESS_IMAGE_NAMES = ["Mific.png"];

/**
 * Новогодние карточки (54–61). Вес ВЫШЕ всех прочих: их специально сделали к празднику,
 * и до Нового года каждая должна успеть выпасть каждому менеджеру (см. NEW_YEAR_CARDS_*).
 * 62 и 63 — редкие внутри серии, вес чуть меньше.
 */
export const NEW_YEAR_SUCCESS_IMAGE_NAMES = [
  "54.jpg", "55.jpg", "56.jpg", "57.jpg", "58.jpg", "59.jpg", "60.jpg", "61.jpg",
];
export const NEW_YEAR_RARE_SUCCESS_IMAGE_NAMES = ["62.jpg", "63.jpg"];

// Вес завершающих картинок: во сколько раз чаще обычных (у обычных вес 1).
export const FINISH_SUCCESS_IMAGE_WEIGHT = 3;
// Осенние (зелёные 28g–37g и синие 38b–42b) теперь выпадают как обычные — вес 1.
// Раньше у них были 1.5 и 0.6 («зелёная раз в день, синяя раз в неделю»); по просьбе
// менеджеров сезонная редкость снята, а «чуть чаще обычных» стали зимние карточки.
export const UNCOMMON_SUCCESS_IMAGE_WEIGHT = 1;
export const RARE_SUCCESS_IMAGE_WEIGHT = 1;
// Зимние (43–53) — вес прежней зелёной осенней группы: чуть чаще обычных.
export const WINTER_SUCCESS_IMAGE_WEIGHT = 1.5;
// Редкие одиночные карточки — как было: 1 к 10, 1 к 50, 1 к 2000.
export const EXCLUSIVE_SUCCESS_IMAGE_WEIGHT = 0.1;
export const LEGENDARY_SUCCESS_IMAGE_WEIGHT = 0.02;
export const MYTHIC_SUCCESS_IMAGE_WEIGHT = 0.0005;
// Новогодние: вес 8 при обычном 1. Расчёт под задачу «успеть до Нового года»:
// на менеджера ~5 заявок в день, до 31 декабря ~19 рабочих дней ≈ 90 отправок.
// При весе 8 каждая из 54–61 выпадает с шансом 1 к 20, то есть ≥98% за 90 отправок;
// редкие 62–63 (вес 5.6 = 0.7 от серии) — 1 к 29, около 96%. Проверка — success-images.test.ts.
export const NEW_YEAR_SUCCESS_IMAGE_WEIGHT = 8;
export const NEW_YEAR_RARE_SUCCESS_IMAGE_WEIGHT = 5.6;

/**
 * Разделы альбома в порядке показа. Единственный источник и для списка карточек,
 * и для весов: всё ниже считается из этого массива.
 */
export const CARD_ALBUM_TIERS: CardTier[] = [
  { id: "newyear", label: "Новогодние", names: NEW_YEAR_SUCCESS_IMAGE_NAMES, weight: NEW_YEAR_SUCCESS_IMAGE_WEIGHT },
  { id: "newyear-rare", label: "Новогодние редкие", names: NEW_YEAR_RARE_SUCCESS_IMAGE_NAMES, weight: NEW_YEAR_RARE_SUCCESS_IMAGE_WEIGHT },
  { id: "common", label: "Обычные", names: [...COMMON_SUCCESS_IMAGE_NAMES, ...FINISH_SUCCESS_IMAGE_NAMES], weight: 1 },
  { id: "winter", label: "Зимние", names: WINTER_SUCCESS_IMAGE_NAMES, weight: WINTER_SUCCESS_IMAGE_WEIGHT },
  { id: "uncommon", label: "Осенние (зелёные)", names: UNCOMMON_SUCCESS_IMAGE_NAMES, weight: UNCOMMON_SUCCESS_IMAGE_WEIGHT },
  { id: "rare", label: "Осенние (синие)", names: RARE_SUCCESS_IMAGE_NAMES, weight: RARE_SUCCESS_IMAGE_WEIGHT },
  { id: "exclusive", label: "Эксклюзивные", names: EXCLUSIVE_SUCCESS_IMAGE_NAMES, weight: EXCLUSIVE_SUCCESS_IMAGE_WEIGHT },
  { id: "legendary", label: "Легендарные", names: LEGENDARY_SUCCESS_IMAGE_NAMES, weight: LEGENDARY_SUCCESS_IMAGE_WEIGHT },
  { id: "mythic", label: "Мифическая", names: MYTHIC_SUCCESS_IMAGE_NAMES, weight: MYTHIC_SUCCESS_IMAGE_WEIGHT },
];

export const SUCCESS_IMAGE_WEIGHTS: Record<string, number> = (() => {
  const map: Record<string, number> = {};
  NEW_YEAR_SUCCESS_IMAGE_NAMES.forEach((name) => { map[name] = NEW_YEAR_SUCCESS_IMAGE_WEIGHT; });
  NEW_YEAR_RARE_SUCCESS_IMAGE_NAMES.forEach((name) => { map[name] = NEW_YEAR_RARE_SUCCESS_IMAGE_WEIGHT; });
  COMMON_SUCCESS_IMAGE_NAMES.forEach((name) => { map[name] = 1; });
  FINISH_SUCCESS_IMAGE_NAMES.forEach((name) => { map[name] = FINISH_SUCCESS_IMAGE_WEIGHT; });
  WINTER_SUCCESS_IMAGE_NAMES.forEach((name) => { map[name] = WINTER_SUCCESS_IMAGE_WEIGHT; });
  UNCOMMON_SUCCESS_IMAGE_NAMES.forEach((name) => { map[name] = UNCOMMON_SUCCESS_IMAGE_WEIGHT; });
  RARE_SUCCESS_IMAGE_NAMES.forEach((name) => { map[name] = RARE_SUCCESS_IMAGE_WEIGHT; });
  EXCLUSIVE_SUCCESS_IMAGE_NAMES.forEach((name) => { map[name] = EXCLUSIVE_SUCCESS_IMAGE_WEIGHT; });
  LEGENDARY_SUCCESS_IMAGE_NAMES.forEach((name) => { map[name] = LEGENDARY_SUCCESS_IMAGE_WEIGHT; });
  MYTHIC_SUCCESS_IMAGE_NAMES.forEach((name) => { map[name] = MYTHIC_SUCCESS_IMAGE_WEIGHT; });
  return map;
})();

/** Полный пул в порядке альбома: обычные, необычные, редкие, эксклюзивные, легендарные, мифическая. */
export const ALL_SUCCESS_IMAGE_NAMES = CARD_ALBUM_TIERS.flatMap((tier) => tier.names);
export const SUCCESS_IMAGE_SRCS = ALL_SUCCESS_IMAGE_NAMES.map((name) => `${import.meta.env.BASE_URL}${name}`);

/** Раздел альбома, к которому относится карточка. */
export const CARD_TIER_BY_NAME: Record<string, CardTier> = (() => {
  const map: Record<string, CardTier> = {};
  CARD_ALBUM_TIERS.forEach((tier) => tier.names.forEach((name) => { map[name] = tier; }));
  return map;
})();
export const STICKER_MATERIALS = [
  "Самоклеящаяся бумага без просечки",
  "Самоклеящаяся бумага с просечкой",
  "Полилазер белый матовый",
  "Полилазер белый глянцевый",
  "Полилазер прозрачный",
];

export const KASHUROVKA_BASE_TYPES = [
  "Переплётный картон 1.75 мм",
];

export const KASHUROVKA_LINER_TYPES = [
  "Мелованная 150 г/м²", "Мелованная 170 г/м²", "Мелованная 200 г/м²",
  "Мелованная 250 г/м²", "Дизайнерская 150 г/м²", "Дизайнерская 200 г/м²",
  "Крафт 150 г/м²", "Крафт 200 г/м²",
];

export const FORSAC_PAPER_TYPES = [
  "Мелованная 115 г/м²", "Мелованная 130 г/м²", "Мелованная 150 г/м²",
  "Мелованная 170 г/м²", "Мелованная 200 г/м²", "Мелованная 250 г/м²",
  "Офсетная 80 г/м²", "Офсетная 90 г/м²", "Офсетная 115 г/м²",
  "Дизайнерская 120 г/м²", "Дизайнерская 150 г/м²", "Дизайнерская 200 г/м²",
  "Крафт 90 г/м²", "Крафт 120 г/м²", "Крафт 150 г/м²",
];

export const DEFAULT_MANAGERS = [
  "Алёна", "Аня", "Катя", "Кристина", "Лиза", "Татьяна Почебыт"
];

export const DEFAULT_AD_MANAGERS = ["Оля"];

export const DEFAULT_PAPER_PROFILES = {
  common: ["80 г/м² (офисная)", "90 г/м²", "115 г/м²", "130 г/м²", "150 г/м²", "170 г/м²", "200 г/м²"],
  heavy: ["170 г/м²", "200 г/м²", "250 г/м²", "300 г/м²", "350 г/м²", "400 г/м²"],
  notebookCover: ["200 г/м²", "250 г/м²", "300 г/м²", "350 г/м²"],
  notebookBlock: ["80 г/м² (офисная)", "90 г/м²", "100 г/м²", "120 г/м²"],
  calendarBase: ["Мелованная 350 г/м²", "Картон 270 г/м²", "Другое..."],
  calendarGridDigital: ["115 г/м²", "130 г/м²", "150 г/м²", "170 г/м²", "Мелованная 200 г/м²"],
  calendarGridOffset: ["Офсетная 80 г/м²", "Офсетная 90 г/м²"],
  bag: ["170 г/м²", "200 г/м²", "250 г/м²", "300 г/м²", "Крафт 120 г/м²", "Крафт 150 г/м²"],
  sticker: STICKER_MATERIALS,
  kashLiner: ["Мелованная 150 г/м²", "Мелованная 170 г/м²", "Мелованная 200 г/м²", "Мелованная 250 г/м²", "Дизайнерская 150 г/м²", "Крафт 150 г/м²"],
  kashForsac: ["Мелованная 130 г/м²", "Мелованная 150 г/м²", "Офсетная 80 г/м²", "Офсетная 90 г/м²", "Дизайнерская 120 г/м²"],
  slip: ["Мелованная 170 г/м²", "Мелованная 200 г/м²", "Мелованная 250 г/м²", "Дизайнерская 200 г/м²"],
};

export type PaperProfileKey = keyof typeof DEFAULT_PAPER_PROFILES;

export const PAPER_PROFILE_LABELS: Record<PaperProfileKey, string> = {
  common: "Бумаги для стандартной продукции",
  heavy: "Плотные бумаги / обложки",
  notebookCover: "Бумаги для обложек блокнотов",
  notebookBlock: "Бумаги для блоков блокнотов",
  calendarBase: "Материалы для оснований календарей",
  calendarGridDigital: "Материалы для календарной сетки (цифра)",
  calendarGridOffset: "Материалы для календарной сетки (офсет)",
  bag: "Материалы для пакетов",
  sticker: "Материалы для наклеек",
  kashLiner: "Лайнеры для кашировки",
  kashForsac: "Материалы форзаца",
  slip: "Бумаги для слип-кашировки",
};

export const LS_KEYS = {
  productTypes: "dict_productTypes",
  productTemplates: "dict_productTemplates",
  paperSizes: "dict_paperSizes",
  pocketCalendarSizes: "dict_pocketCalendarSizes",
  businessCardSizes: "dict_businessCardSizes",
  paperLibrary: "dict_paperLibrary",
  envelopeSizes: "dict_envelopeSizes",
  densities: "dict_densities",
  colors: "dict_colors",
  postProcessing: "dict_postProcessing",
  bindingTypes: "dict_bindingTypes",
  laminationKinds: "dict_laminationKinds",
  laminationThickness: "dict_laminationThickness",
  springSpecs: "dict_springSpecs",
  notebookCompositionPartTypes: "dict_notebookCompositionPartTypes",
  managers: "dict_managers",
  adManagers: "dict_adManagers",
  managerMarkerState: "dict_managerMarkerState",
  paperProfiles: "dict_paperProfiles",
  sheetName: "config_sheetName",
  updateSummaryVersion: "update_summary_version",
  successImageStats: "success_image_stats",
  albumManager: "album_manager",
  snowfallEnabled: "config_snowfall",
};

export type ProductLayoutKind =
  | "standard"
  | "businessCard"
  | "catalog"
  | "brochure"
  | "calendar"
  | "notebook"
  | "envelope"
  | "bag"
  | "sticker"
  | "wobbler"
  | "badge"
  | "cubes";

export type ProductTemplateFieldKey = "size" | "paper" | "color" | "lamination" | "postProcessing";

export interface ProductTemplateFieldConfig {
  label: string;
  required: boolean;
}

export interface ProductTemplateFlags {
  showSize: boolean;
  showPaper: boolean;
  showColor: boolean;
  showLamination: boolean;
  showPostProcessing: boolean;
}

export interface ProductTemplateConfig {
  kind: ProductLayoutKind;
  flags: ProductTemplateFlags;
  fields: Record<ProductTemplateFieldKey, ProductTemplateFieldConfig>;
}

export type ProductTemplateStore = Record<string, ProductTemplateConfig>;

export const PRODUCT_TEMPLATE_FIELD_KEYS: ProductTemplateFieldKey[] = ["size", "paper", "color", "lamination", "postProcessing"];

export const DEFAULT_PRODUCT_TEMPLATE_FIELDS: Record<ProductTemplateFieldKey, ProductTemplateFieldConfig> = {
  size: { label: "Размер / формат", required: true },
  paper: { label: "Бумага / материал", required: true },
  color: { label: "Цветность", required: true },
  lamination: { label: "Ламинация", required: true },
  postProcessing: { label: "Обработка", required: true },
};

export const DEFAULT_PRODUCT_TEMPLATE_FLAGS: Record<ProductLayoutKind, ProductTemplateFlags> = {
  standard: { showSize: true, showPaper: true, showColor: true, showLamination: true, showPostProcessing: true },
  businessCard: { showSize: true, showPaper: true, showColor: true, showLamination: true, showPostProcessing: true },
  catalog: { showSize: true, showPaper: true, showColor: true, showLamination: true, showPostProcessing: true },
  brochure: { showSize: true, showPaper: true, showColor: true, showLamination: true, showPostProcessing: true },
  calendar: { showSize: true, showPaper: true, showColor: true, showLamination: true, showPostProcessing: true },
  notebook: { showSize: true, showPaper: true, showColor: true, showLamination: true, showPostProcessing: true },
  envelope: { showSize: true, showPaper: true, showColor: true, showLamination: true, showPostProcessing: true },
  bag: { showSize: true, showPaper: true, showColor: true, showLamination: true, showPostProcessing: true },
  sticker: { showSize: true, showPaper: true, showColor: true, showLamination: true, showPostProcessing: true },
  wobbler: { showSize: true, showPaper: true, showColor: true, showLamination: true, showPostProcessing: true },
  badge: { showSize: true, showPaper: true, showColor: true, showLamination: true, showPostProcessing: true },
  cubes: { showSize: true, showPaper: true, showColor: true, showLamination: true, showPostProcessing: true },
};

export const DEFAULT_PRODUCT_TEMPLATE_KINDS: Record<string, ProductLayoutKind> = {
  "Визитки": "businessCard",
  "Листовки": "standard",
  "Буклеты": "standard",
  "Флаеры": "standard",
  "Брошюры": "brochure",
  "Каталоги": "catalog",
  "Воблеры": "wobbler",
  "Бейджи": "badge",
  "Календари": "calendar",
  "Плакаты": "standard",
  "Наклейки": "sticker",
  "Открытка": "standard",
  "Конверты": "envelope",
  "Сертификаты": "standard",
  "Бланки": "standard",
  "Папки": "standard",
  "Блокноты": "notebook",
  "Бумажные Пакеты": "bag",
  "Кубарики": "cubes",
  "Другое...": "standard",
};

export const DEFAULT_PRODUCT_TEMPLATES: ProductTemplateStore = Object.fromEntries(
  Object.entries(DEFAULT_PRODUCT_TEMPLATE_KINDS).map(([name, kind]) => [
    name,
    {
      kind,
      flags: { ...DEFAULT_PRODUCT_TEMPLATE_FLAGS[kind] },
      fields: Object.fromEntries(
        PRODUCT_TEMPLATE_FIELD_KEYS.map((key) => [key, { ...DEFAULT_PRODUCT_TEMPLATE_FIELDS[key] }]),
      ) as Record<ProductTemplateFieldKey, ProductTemplateFieldConfig>,
    },
  ]),
) as ProductTemplateStore;

export const PRODUCT_LAYOUT_OPTIONS: Array<{ value: ProductLayoutKind; label: string }> = [
  { value: "standard", label: "Стандарт" },
  { value: "businessCard", label: "Визитки" },
  { value: "catalog", label: "Каталог" },
  { value: "brochure", label: "Брошюра" },
  { value: "calendar", label: "Календарь" },
  { value: "notebook", label: "Блокнот" },
  { value: "envelope", label: "Конверт" },
  { value: "bag", label: "Пакеты" },
  { value: "sticker", label: "Наклейки" },
  { value: "wobbler", label: "Воблер" },
  { value: "badge", label: "Бейдж" },
  { value: "cubes", label: "Кубарики" },
];

export const PRODUCT_LAYOUT_META: Record<ProductLayoutKind, { title: string; description: string }> = {
  standard: {
    title: "Стандарт",
    description: "Универсальный шаблон для обычных изделий без особых правил.",
  },
  businessCard: {
    title: "Визитки",
    description: "Подходит для изделий, где важны формат, бумага и цветность.",
  },
  catalog: {
    title: "Каталог",
    description: "Для многостраничных изделий с акцентом на бумагу и постобработку.",
  },
  brochure: {
    title: "Брошюра",
    description: "Для изделий с акцентом на формат, бумагу и склейку/сшивку.",
  },
  calendar: {
    title: "Календарь",
    description: "Для календарей с отдельными параметрами шапки, сетки и основания.",
  },
  notebook: {
    title: "Блокнот",
    description: "Для блокнотов, где важно число листов, обложка и блок.",
  },
  envelope: {
    title: "Конверт",
    description: "Для конвертов с собственными правилами по бумаге и цветности.",
  },
  bag: {
    title: "Пакеты",
    description: "Для бумажных пакетов с выбором ручек, люверсов и сборки.",
  },
  sticker: {
    title: "Наклейки",
    description: "Для наклеек и этикеток, где часть полей может не понадобиться.",
  },
  wobbler: {
    title: "Воблер",
    description: "Для воблеров с учётом плоттера, ножки и материала.",
  },
  badge: {
    title: "Бейдж",
    description: "Для бейджей и пропусков с отдельными требованиями к отверстиям.",
  },
  cubes: {
    title: "Кубарики",
    description: "Для блоков кубариков с размером, бумагой, цветностью и количеством листов.",
  },
};

export const runtimeState = {
  productTemplates: { ...DEFAULT_PRODUCT_TEMPLATES } as ProductTemplateStore,
  springSpecs: [...SPRING_SPECS] as SpringSpec[],
};

export const UPDATE_SUMMARY_POINTS = [
  ...(Array.isArray(releaseInfo.startMessage) ? releaseInfo.startMessage : []),
];

/**
 * Иллюстрация к окну «что нового». Лежит в `public/`, поэтому путь собирается
 * из BASE_URL (как у картинок успеха) — так он работает и через `file://`
 * в собранном Electron.
 */
export const UPDATE_SUMMARY_IMAGE = `${import.meta.env.BASE_URL}update-snowflake.jpg`;