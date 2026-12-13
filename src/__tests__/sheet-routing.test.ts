import { describe, it, expect } from "vitest";
import { getTargetSheetName, hasSheetTitle, parseDeadlineYear } from "../../electron-app/sheetRouting.mjs";

describe("лист по году даты сдачи", () => {
  it("дата в базовом году остаётся в базовом листе", () => {
    expect(getTargetSheetName("Печать_2026", "2026-12-20")).toBe("Печать_2026");
    expect(getTargetSheetName("Печать_2026", "2026-01-05")).toBe("Печать_2026");
  });

  it("дата следующего года уходит на лист этого года", () => {
    expect(getTargetSheetName("Печать_2026", "2027-01-05")).toBe("Печать_2027");
    expect(getTargetSheetName("Печать_2026", "2028-03-01")).toBe("Печать_2028");
  });

  it("пустая дата и лист без года — остаётся база", () => {
    expect(getTargetSheetName("Печать_2026", "")).toBe("Печать_2026");
    expect(getTargetSheetName("Печать_2026", "не дата")).toBe("Печать_2026");
    expect(getTargetSheetName("печать", "2027-01-05")).toBe("печать");
    expect(getTargetSheetName("", "2027-01-05")).toBe("Печать_2027");
  });

  it("прошлый год не переносим: без своего листа он остаётся в базовом", () => {
    expect(getTargetSheetName("Печать_2026", "2025-05-05")).toBe("Печать_2026");
  });

  it("годы в имени листа берём последний", () => {
    expect(getTargetSheetName("Печать 2025-2026", "2027-02-02")).toBe("Печать 2025-2027");
  });

  it("разбор года из разных форматов даты", () => {
    expect(parseDeadlineYear("2027-01-05")).toBe(2027);
    expect(parseDeadlineYear("05.01.2027")).toBe(2027);
    expect(parseDeadlineYear("05.01.27")).toBe(2027);
    expect(parseDeadlineYear("")).toBe(0);
  });

  it("проверка наличия листа в таблице", () => {
    const titles = ["Печать_2026", "Печать_2027", "__CONFIG__"];
    expect(hasSheetTitle(titles, "Печать_2027")).toBe(true);
    expect(hasSheetTitle(titles, "Печать_2028")).toBe(false);
    expect(hasSheetTitle(titles, " Печать_2027 ")).toBe(true);
    expect(hasSheetTitle(undefined, "Печать_2027")).toBe(false);
  });
});
