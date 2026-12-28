import { describe, it, expect } from "vitest";
import {
  buildCancelledRowValues,
  buildMonitoredOrders,
  extractDescription,
  getMonitorSheetTitles,
  isOwnOrder,
  managerKey,
  managerNames,
  parseStatusMap,
} from "../../electron-app/orderMonitor.mjs";

const HEADER = ["", "Организация", "Дата поступления заказа", "Дедлайн", "Наименование"];

function makeRow(overrides: Record<number, string> = {}): string[] {
  const row = Array.from({ length: 25 }, () => "");
  row[0] = "101";
  row[1] = "Заказчик";
  row[2] = "01.12.2026\n10:00";
  row[3] = "10.12.2026\n12:00";
  row[4] = "\\\\Print\\order\\TZ\n\nкаталоги / A5\n\nТираж : 100 экз.";
  row[10] = "Алёна";
  row[24] = "не в работе";
  Object.entries(overrides).forEach(([key, value]) => {
    row[Number(key)] = value;
  });
  return row;
}

describe("мониторинг: разбор листов заявок", () => {
  it("статус из служебного листа привязывается по листу и строке и совпадению номера заявки", () => {
    const map = parseStatusMap([
      ["Строка", "Заявка", "Статус", "Лист"],
      ["101", "101", "Печать", ""],
      ["5", "5", "Сборка", "Печать_2027"],
      ["", "", "", ""],
    ]);
    expect(map.get("Печать_2026|101")).toEqual({ orderNumber: "101", status: "Печать" });
    expect(map.get("Печать_2027|5")).toEqual({ orderNumber: "5", status: "Сборка" });
    expect(map.has("Печать_2026|5")).toBe(false);
  });

  it("активная заявка получает печатника из Y и статус производства из служебного листа", () => {
    const orders = buildMonitoredOrders({
      sheets: [{ title: "Печать_2026", rows: [HEADER, makeRow({ 24: "Андрей", 9: "к" })] }],
      statusRows: [["2", "101", "На ламинации", ""]],
    });
    expect(orders).toHaveLength(1);
    expect(orders[0]).toMatchObject({
      sheet: "Печать_2026",
      rowNumber: 2,
      orderNumber: "101",
      client: "Заказчик",
      manager: "Алёна",
      printerKey: "к",
      printer: "Андрей",
      completed: false,
      status: "На ламинации",
    });
  });

  it("статус чужой заявки в той же строке не прилипает (строка переиспользована)", () => {
    const orders = buildMonitoredOrders({
      sheets: [{ title: "Печать_2026", rows: [HEADER, makeRow({ 24: "не в работе" })] }],
      statusRows: [["2", "999", "Сборка", ""]],
    });
    expect(orders[0].status).toBe("");
  });

  it("статус строки 5 листа 2026 не попадает на строку 5 листа 2027", () => {
    const orders = buildMonitoredOrders({
      sheets: [
        { title: "Печать_2026", rows: [HEADER, makeRow({ 0: "5" })] },
        { title: "Печать_2027", rows: [HEADER, makeRow({ 0: "5" })] },
      ],
      statusRows: [["2", "5", "Монтаж", ""]],
    });
    const order2026 = orders.find((order) => order.sheet === "Печать_2026");
    const order2027 = orders.find((order) => order.sheet === "Печать_2027");
    expect(order2026?.status).toBe("Монтаж");
    expect(order2027?.status).toBe("");
  });

  it("готовая заявка помечена completed, а печатник берётся из буквы J", () => {
    const orders = buildMonitoredOrders({
      sheets: [{ title: "Печать_2026", rows: [HEADER, makeRow({ 24: "Готово", 9: "в" })] }],
    });
    expect(orders[0]).toMatchObject({ completed: true, printerKey: "в", printer: "Валера" });
  });

  it("пустые строки и строки без ТЗ пропускаются, свободная заявка без печатника", () => {
    const empty = Array.from({ length: 25 }, () => "");
    const free = makeRow({ 0: "102", 24: "" });
    const orders = buildMonitoredOrders({
      sheets: [{ title: "Печать_2026", rows: [HEADER, empty, free] }],
    });
    expect(orders).toHaveLength(1);
    expect(orders[0].orderNumber).toBe("102");
    expect(orders[0].printerKey).toBe("");
    expect(orders[0].printer).toBe("");
    expect(orders[0].completed).toBe(false);
  });

  it("описание изделия берёт первые строки без пути к папке", () => {
    const text = "\\\\Print\\2026\\order\\TZ\nhttps://disk.example/file\n\nкаталоги / A5\n\nТираж : 100 экз.";
    expect(extractDescription(text)).toBe("каталоги / A5 · Тираж : 100 экз.");
  });

  it("листы для мониторинга: все Печать_ГГГГ по порядку, иначе базовый", () => {
    expect(getMonitorSheetTitles(["__CONFIG__", "Печать_2027", "Печать_2026", "печать"], "Печать_2026"))
      .toEqual(["Печать_2026", "Печать_2027"]);
    expect(getMonitorSheetTitles(["__CONFIG__"], "Печать_2024")).toEqual(["Печать_2024"]);
    expect(getMonitorSheetTitles([], "")).toEqual(["Печать_2026"]);
  });

  it("своя заявка определяется по имени менеджера без учёта регистра и ё/е", () => {
    expect(managerKey("  Алёна ")).toBe("алена");
    expect(isOwnOrder({ manager: "Алёна" }, "Алена")).toBe(true);
    expect(isOwnOrder({ manager: "Кристина" }, "Алёна")).toBe(false);
    expect(isOwnOrder({ manager: "" }, "")).toBe(false);
  });

  it("двойная запись в столбце «Менеджер» находится по любому из имён", () => {
    expect(isOwnOrder({ manager: "Алена//Лиза" }, "Алёна")).toBe(true);
    expect(isOwnOrder({ manager: "Алена//Лиза" }, "Лиза")).toBe(true);
    expect(isOwnOrder({ manager: "Татьяна Почебыт / Анна" }, "Анна")).toBe(true);
    expect(isOwnOrder({ manager: "Катя/Анна" }, "Кристина")).toBe(false);
    expect(isOwnOrder({ manager: "Алена, Лиза" }, "Лиза")).toBe(true);
    expect(managerNames("Татьяна Почебыт / Анна")).toEqual(["татьяна почебыт", "анна"]);
  });

  it("пометка об изменении из столбца X попадает в заявку", () => {
    const orders = buildMonitoredOrders({
      sheets: [{ title: "Печать_2026", rows: [HEADER, makeRow({ 23: "ИЗМЕНЕНО 28.12.2026 22:10: ТИРАЖ: 5 → 7" })] }],
    });
    expect(orders[0].editMark).toBe("ИЗМЕНЕНО 28.12.2026 22:10: ТИРАЖ: 5 → 7");
    expect(buildMonitoredOrders({ sheets: [{ title: "Печать_2026", rows: [HEADER, makeRow()] }] })[0].editMark).toBe("");
  });

  it("очистка строки при отмене: B:Z пусто, в Y «не в работе», номер в A не входит", () => {
    const values = buildCancelledRowValues();
    expect(values).toHaveLength(25);
    expect(values[23]).toBe("не в работе");
    expect(values.filter((value, index) => index !== 23 && value !== "")).toEqual([]);
  });
});
