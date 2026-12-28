import { describe, it, expect } from "vitest";
import {
  buildEditMarkLine,
  diffOrderTexts,
  formatEditStamp,
  mergeEditMark,
} from "../../electron-app/orderDiff.mjs";

describe("пометка об изменении заявки", () => {
  it("находит изменённые значения ТЗ по строкам «Ключ : значение»", () => {
    const before = [
      " ЗАКАЗ № 8",
      "============================================================",
      " ТИРАЖ : 5 экз.",
      " Бумага : Мелованная 130 г/м²",
      " Цветность : 4+0",
    ].join("\n");
    const after = [
      " ЗАКАЗ № 8",
      "============================================================",
      " ТИРАЖ : 7 экз.",
      " Бумага : Мелованная 170 г/м²",
      " Цветность : 4+0",
    ].join("\n");
    expect(diffOrderTexts(before, after)).toEqual([
      "ТИРАЖ: 5 экз. → 7 экз.",
      "Бумага: Мелованная 130 г/м² → Мелованная 170 г/м²",
    ]);
  });

  it("добавленные и убранные строки (ламинация, части) показываются как Добавлено/Убрано", () => {
    const before = [" Бумага : Мелованная 130 г/м²", " Цветность : 4+0"].join("\n");
    const after = [
      " Бумага : Мелованная 130 г/м²",
      " Цветность : 4+0",
      " Ламинация : Матовая, 30 мк, 1+1",
    ].join("\n");
    expect(diffOrderTexts(before, after)).toEqual(["Добавлено: «Ламинация : Матовая, 30 мк, 1+1»"]);

    const removed = diffOrderTexts(after, before);
    expect(removed).toEqual(["Убрано: «Ламинация : Матовая, 30 мк, 1+1»"]);
  });

  it("две одинаковые по названию строки (обложка/блок) меняются позиционно", () => {
    const before = ["Бумага : 130", "Цветность : 4+0", "Бумага : 150", "Цветность : 4+4"].join("\n");
    const after = ["Бумага : 170", "Цветность : 4+0", "Бумага : 150", "Цветность : 4+4"].join("\n");
    expect(diffOrderTexts(before, after)).toEqual(["Бумага: 130 → 170"]);
  });

  it("одинаковые тексты — пустой список, строки без ключа сравниваются целиком", () => {
    expect(diffOrderTexts("ТИРАЖ : 5 экз.", "ТИРАЖ : 5 экз.")).toEqual([]);
    expect(diffOrderTexts("листовки / A6", "листовки / A5")).toEqual(["«листовки / A6» → «листовки / A5»"]);
  });

  it("строка пометки: дата, изменения и хвост при большом числе правок", () => {
    const date = new Date(2026, 11, 28, 22, 10);
    expect(formatEditStamp(date)).toBe("28.12.2026 22:10");
    expect(buildEditMarkLine(["ТИРАЖ: 5 → 7", "Бумага: 130 → 170"], date))
      .toBe("ИЗМЕНЕНО 28.12.2026 22:10: ТИРАЖ: 5 → 7; Бумага: 130 → 170");
    expect(buildEditMarkLine([], date)).toBe("ИЗМЕНЕНО 28.12.2026 22:10");
    const many = Array.from({ length: 18 }, (_, index) => `Поле ${index + 1}: 1 → 2`);
    const mark = buildEditMarkLine(many, date);
    expect(mark).toContain("Поле 15: 1 → 2");
    expect(mark).not.toContain("Поле 16:");
    expect(mark).toContain("… ещё 3");
  });

  it("повторные правки дописываются строками и старые обрезаются только при переполнении", () => {
    const first = "ИЗМЕНЕНО 28.12.2026 22:10: ТИРАЖ: 5 → 7";
    const second = "ИЗМЕНЕНО 28.12.2026 22:20: Бумага: 130 → 170";
    expect(mergeEditMark(first, second)).toBe(`${first}\n${second}`);
    expect(mergeEditMark("", second)).toBe(second);
    const merged = mergeEditMark("строка 1\nстрока 2", "строка 3", 20);
    expect(merged).toBe("строка 2\nстрока 3");
  });
});
