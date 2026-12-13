import { describe, it, expect } from "vitest";
import {
  ALL_SUCCESS_IMAGE_NAMES,
  CARD_ALBUM_TIERS,
  CARD_TIER_BY_NAME,
  COMMON_SUCCESS_IMAGE_NAMES,
  EXCLUSIVE_SUCCESS_IMAGE_NAMES,
  FINISH_SUCCESS_IMAGE_NAMES,
  FINISH_SUCCESS_IMAGE_WEIGHT,
  LEGENDARY_SUCCESS_IMAGE_NAMES,
  MYTHIC_SUCCESS_IMAGE_NAMES,
  NEW_YEAR_RARE_SUCCESS_IMAGE_NAMES,
  NEW_YEAR_RARE_SUCCESS_IMAGE_WEIGHT,
  NEW_YEAR_SUCCESS_IMAGE_NAMES,
  NEW_YEAR_SUCCESS_IMAGE_WEIGHT,
  RARE_SUCCESS_IMAGE_NAMES,
  UNCOMMON_SUCCESS_IMAGE_NAMES,
  WINTER_SUCCESS_IMAGE_NAMES,
  SUCCESS_IMAGE_SRCS,
  SUCCESS_IMAGE_WEIGHTS,
} from "../constants";
import { getRandomSuccessImageSrc } from "../utils";

const nameOf = (src: string) => src.split("/").pop() || "";

describe("карточки успеха: состав групп", () => {
  it("все карточки подключены к пулу", () => {
    const pool = SUCCESS_IMAGE_SRCS.map(nameOf);
    ALL_SUCCESS_IMAGE_NAMES.forEach((name) => expect(pool).toContain(name));
    expect(pool).toHaveLength(ALL_SUCCESS_IMAGE_NAMES.length);
  });

  it("обычные: Cat + 1–8 + новые 23–27", () => {
    expect(COMMON_SUCCESS_IMAGE_NAMES).toEqual([
      "Cat.png", "1.png", "2.png", "3.png", "4.png", "5.png", "6.png", "7.png", "8.png",
      "23.jpg", "24.jpg", "25.jpg", "26.jpg", "27.jpg",
    ]);
  });

  it("завершающие: 9–22", () => {
    expect(FINISH_SUCCESS_IMAGE_NAMES).toEqual(Array.from({ length: 14 }, (_, i) => `${i + 9}.jpg`));
  });

  it("необычные (зелёные): 10 карточек 28g–37g", () => {
    expect(UNCOMMON_SUCCESS_IMAGE_NAMES).toEqual(Array.from({ length: 10 }, (_, i) => `${i + 28}g.jpg`));
  });

  it("редкие (синие): 5 карточек 38b–42b", () => {
    expect(RARE_SUCCESS_IMAGE_NAMES).toEqual(Array.from({ length: 5 }, (_, i) => `${i + 38}b.jpg`));
  });

  it("зимние: 11 карточек 43–53", () => {
    expect(WINTER_SUCCESS_IMAGE_NAMES).toEqual(Array.from({ length: 11 }, (_, i) => `${i + 43}.png`));
  });

  it("новогодние: 8 карточек 54–61 и две редкие 62–63", () => {
    expect(NEW_YEAR_SUCCESS_IMAGE_NAMES).toEqual(Array.from({ length: 8 }, (_, i) => `${i + 54}.jpg`));
    expect(NEW_YEAR_RARE_SUCCESS_IMAGE_NAMES).toEqual(["62.jpg", "63.jpg"]);
  });

  it("эксклюзивная, легендарная и мифическая — по одной", () => {
    expect(EXCLUSIVE_SUCCESS_IMAGE_NAMES).toEqual(["Exclusive.png"]);
    expect(LEGENDARY_SUCCESS_IMAGE_NAMES).toEqual(["Legendary.png"]);
    expect(MYTHIC_SUCCESS_IMAGE_NAMES).toEqual(["Mific.png"]);
  });

  it("в пуле нет дублей, каждая карточка ровно в одном разделе альбома", () => {
    expect(new Set(ALL_SUCCESS_IMAGE_NAMES).size).toBe(ALL_SUCCESS_IMAGE_NAMES.length);
    const counted = CARD_ALBUM_TIERS.reduce((sum, tier) => sum + tier.names.length, 0);
    expect(counted).toBe(ALL_SUCCESS_IMAGE_NAMES.length);
    ALL_SUCCESS_IMAGE_NAMES.forEach((name) => expect(CARD_TIER_BY_NAME[name]).toBeDefined());
  });
});

describe("карточки успеха: веса", () => {
  it("обычные — вес 1, завершающие — вес 3", () => {
    COMMON_SUCCESS_IMAGE_NAMES.forEach((name) => expect(SUCCESS_IMAGE_WEIGHTS[name]).toBe(1));
    expect(FINISH_SUCCESS_IMAGE_WEIGHT).toBeGreaterThan(1);
    FINISH_SUCCESS_IMAGE_NAMES.forEach((name) => expect(SUCCESS_IMAGE_WEIGHTS[name]).toBe(FINISH_SUCCESS_IMAGE_WEIGHT));
  });

  it("осенние выпадают как обычные, зимние — чуть чаще", () => {
    // осенние (зелёные + синие) = вес обычных карточек
    UNCOMMON_SUCCESS_IMAGE_NAMES.forEach((name) => expect(SUCCESS_IMAGE_WEIGHTS[name]).toBe(1));
    RARE_SUCCESS_IMAGE_NAMES.forEach((name) => expect(SUCCESS_IMAGE_WEIGHTS[name]).toBe(1));
    // зимние — выше обычных, но заметно ниже группы «Обычные» целиком
    WINTER_SUCCESS_IMAGE_NAMES.forEach((name) =>
      expect(SUCCESS_IMAGE_WEIGHTS[name]).toBeGreaterThan(1),
    );

    const total = Object.values(SUCCESS_IMAGE_WEIGHTS).reduce((sum, weight) => sum + weight, 0);
    const groupShare = (names: string[]) => names.reduce((sum, n) => sum + SUCCESS_IMAGE_WEIGHTS[n], 0) / total;

    const white = groupShare([...COMMON_SUCCESS_IMAGE_NAMES, ...FINISH_SUCCESS_IMAGE_NAMES]);
    const winter = groupShare(WINTER_SUCCESS_IMAGE_NAMES);
    const autumn = groupShare([...UNCOMMON_SUCCESS_IMAGE_NAMES, ...RARE_SUCCESS_IMAGE_NAMES]);

    expect(winter).toBeLessThan(white);
    expect(winter).toBeGreaterThan(autumn);
    expect(autumn).toBeGreaterThan(groupShare(EXCLUSIVE_SUCCESS_IMAGE_NAMES));
  });

  it("зимняя карточка выпадает примерно раз в два дня", () => {
    const total = Object.values(SUCCESS_IMAGE_WEIGHTS).reduce((sum, weight) => sum + weight, 0);
    const winterShare = WINTER_SUCCESS_IMAGE_NAMES.reduce((s, n) => s + SUCCESS_IMAGE_WEIGHTS[n], 0) / total;

    // фактический объём: медиана 5 заявок в рабочий день на менеджера.
    // С появлением новогодних карточек доля зимних просела (они делят пул с весом 8),
    // поэтому норма — примерно раз в два дня, а не каждый день.
    const winterPerDay = 5 * winterShare;
    expect(winterPerDay).toBeGreaterThanOrEqual(0.4);
    expect(winterPerDay).toBeLessThanOrEqual(0.8);
  });

  it("новогодние успевают выпасть каждому до Нового года", () => {
    const total = Object.values(SUCCESS_IMAGE_WEIGHTS).reduce((sum, weight) => sum + weight, 0);
    // ~19 рабочих дней до 31 декабря по 5 отправок в день
    const sendsBeforeNewYear = 5 * 19;

    const chance = (name: string) => {
      const share = SUCCESS_IMAGE_WEIGHTS[name] / total;
      return 1 - Math.pow(1 - share, sendsBeforeNewYear);
    };

    NEW_YEAR_SUCCESS_IMAGE_NAMES.forEach((name) => expect(chance(name)).toBeGreaterThanOrEqual(0.97));
    // редкие 62–63: шанс меньше, но всё равно высокий
    NEW_YEAR_RARE_SUCCESS_IMAGE_NAMES.forEach((name) => {
      expect(chance(name)).toBeGreaterThanOrEqual(0.94);
      expect(chance(name)).toBeLessThan(chance(NEW_YEAR_SUCCESS_IMAGE_NAMES[0]));
    });
  });

  it("новогодние выпадают чаще любой другой карточки, редкие 62–63 — чуть реже серии", () => {
    expect(NEW_YEAR_SUCCESS_IMAGE_WEIGHT).toBeGreaterThan(FINISH_SUCCESS_IMAGE_WEIGHT);
    NEW_YEAR_SUCCESS_IMAGE_NAMES.forEach((name) =>
      expect(SUCCESS_IMAGE_WEIGHTS[name]).toBe(NEW_YEAR_SUCCESS_IMAGE_WEIGHT),
    );
    NEW_YEAR_RARE_SUCCESS_IMAGE_NAMES.forEach((name) =>
      expect(SUCCESS_IMAGE_WEIGHTS[name]).toBe(NEW_YEAR_RARE_SUCCESS_IMAGE_WEIGHT),
    );
    // «чуть меньше» — не в разы: 62-я остаётся в той же весовой категории
    expect(NEW_YEAR_RARE_SUCCESS_IMAGE_WEIGHT).toBeLessThan(NEW_YEAR_SUCCESS_IMAGE_WEIGHT);
    expect(NEW_YEAR_RARE_SUCCESS_IMAGE_WEIGHT).toBeGreaterThan(NEW_YEAR_SUCCESS_IMAGE_WEIGHT * 0.5);

    const others = [
      ...COMMON_SUCCESS_IMAGE_NAMES, ...FINISH_SUCCESS_IMAGE_NAMES,
      ...WINTER_SUCCESS_IMAGE_NAMES, ...UNCOMMON_SUCCESS_IMAGE_NAMES, ...RARE_SUCCESS_IMAGE_NAMES,
      ...EXCLUSIVE_SUCCESS_IMAGE_NAMES, ...LEGENDARY_SUCCESS_IMAGE_NAMES, ...MYTHIC_SUCCESS_IMAGE_NAMES,
    ];
    const maxOther = Math.max(...others.map((name) => SUCCESS_IMAGE_WEIGHTS[name]));
    expect(NEW_YEAR_RARE_SUCCESS_IMAGE_WEIGHT).toBeGreaterThan(maxOther);
  });

  it("редкие одиночные сохранили прежний шанс", () => {
    expect(SUCCESS_IMAGE_WEIGHTS["Exclusive.png"]).toBe(0.1);
    expect(SUCCESS_IMAGE_WEIGHTS["Legendary.png"]).toBe(0.02);
    expect(SUCCESS_IMAGE_WEIGHTS["Mific.png"]).toBe(0.0005);
  });

  it("все карточки имеют положительный вес", () => {
    ALL_SUCCESS_IMAGE_NAMES.forEach((name) => {
      expect(SUCCESS_IMAGE_WEIGHTS[name]).toBeGreaterThan(0);
    });
  });
});

describe("карточки успеха: разделы альбома", () => {
  it("разделы идут в заданном порядке и подписаны по-русски", () => {
    expect(CARD_ALBUM_TIERS.map((tier) => tier.id)).toEqual([
      "newyear", "newyear-rare", "common", "winter", "uncommon", "rare", "exclusive", "legendary", "mythic",
    ]);
    expect(CARD_ALBUM_TIERS.map((tier) => tier.label)).toEqual([
      "Новогодние", "Новогодние редкие", "Обычные", "Зимние", "Осенние (зелёные)", "Осенние (синие)",
      "Эксклюзивные", "Легендарные", "Мифическая",
    ]);
  });

  it("в разделе «Обычные» лежат и завершающие заказ (9–22)", () => {
    const common = CARD_ALBUM_TIERS.find((tier) => tier.id === "common");
    FINISH_SUCCESS_IMAGE_NAMES.forEach((name) => expect(common?.names).toContain(name));
    COMMON_SUCCESS_IMAGE_NAMES.forEach((name) => expect(common?.names).toContain(name));
  });
});

describe("карточки успеха: выпадение", () => {
  it("зимние и осенние реально выпадают, зимние чаще осенних по группе", () => {
    const counts: Record<string, number> = {};
    let prev = "";
    for (let i = 0; i < 200000; i += 1) {
      const name = nameOf(getRandomSuccessImageSrc(prev));
      counts[name] = (counts[name] || 0) + 1;
      prev = name;
    }
    NEW_YEAR_SUCCESS_IMAGE_NAMES.forEach((name) => expect(counts[name] || 0).toBeGreaterThan(0));
    NEW_YEAR_RARE_SUCCESS_IMAGE_NAMES.forEach((name) => expect(counts[name] || 0).toBeGreaterThan(0));
    WINTER_SUCCESS_IMAGE_NAMES.forEach((name) => expect(counts[name] || 0).toBeGreaterThan(0));
    UNCOMMON_SUCCESS_IMAGE_NAMES.forEach((name) => expect(counts[name] || 0).toBeGreaterThan(0));
    RARE_SUCCESS_IMAGE_NAMES.forEach((name) => expect(counts[name] || 0).toBeGreaterThan(0));

    const group = (names: string[]) => names.reduce((sum, name) => sum + (counts[name] || 0), 0);
    const white = group([...COMMON_SUCCESS_IMAGE_NAMES, ...FINISH_SUCCESS_IMAGE_NAMES]);
    const winter = group(WINTER_SUCCESS_IMAGE_NAMES);
    const autumn = group([...UNCOMMON_SUCCESS_IMAGE_NAMES, ...RARE_SUCCESS_IMAGE_NAMES]);
    const newYear = group([...NEW_YEAR_SUCCESS_IMAGE_NAMES, ...NEW_YEAR_RARE_SUCCESS_IMAGE_NAMES]);
    // до Нового года новогодние — самая частая группа
    expect(newYear).toBeGreaterThan(white);
    expect(winter).toBeLessThan(white);
    expect(winter).toBeGreaterThan(autumn);
  });

  it("одна и та же картинка не выпадает два раза подряд", () => {
    let prev = getRandomSuccessImageSrc();
    for (let i = 0; i < 300; i += 1) {
      const next = getRandomSuccessImageSrc(prev);
      expect(next).not.toBe(prev);
      prev = next;
    }
  });
});
