import { describe, it, expect } from "vitest";
import {
  buildCompletedPeriod,
  contrastTextColor,
  filterMonitorOrders,
  firstOfMonthIso,
  formatMonitorDeadline,
  getMonitorStatusBadge,
  isMonitorOverdue,
  parseMonitorDeadlineMs,
  toIsoLocalDate,
  type MonitorOrder,
} from "../monitorUtils";

function makeOrder(overrides: Partial<MonitorOrder> = {}): MonitorOrder {
  return {
    sheet: "Печать_2026",
    rowNumber: 2,
    orderNumber: "2",
    client: "Заказчик",
    created: "",
    deadline: "10.12.2026\n12:00",
    description: "каталоги",
    printerKey: "",
    printer: "",
    manager: "Алёна",
    completed: false,
    status: "",
    editMark: "",
    ...overrides,
  };
}

describe("мониторинг: фильтры и отображение", () => {
  it("по умолчанию скрывает готовые, показывает активные по сроку", () => {
    const orders = [
      makeOrder({ orderNumber: "3", deadline: "12.12.2026\n10:00" }),
      makeOrder({ orderNumber: "1", deadline: "01.12.2026\n10:00", completed: true }),
      makeOrder({ orderNumber: "2", deadline: "05.12.2026\n10:00" }),
    ];
    const visible = filterMonitorOrders(orders);
    expect(visible.map((order) => order.orderNumber)).toEqual(["2", "3"]);
  });

  it("готовые показываются только за выбранный период по сроку сдачи и идут после активных", () => {
    const orders = [
      makeOrder({ orderNumber: "1", deadline: "01.12.2026", completed: true }),
      makeOrder({ orderNumber: "2", deadline: "05.12.2026" }),
      makeOrder({ orderNumber: "3", deadline: "20.12.2026\n10:00", completed: true }),
      makeOrder({ orderNumber: "4", deadline: "10.01.2027", completed: true }),
    ];
    const none = filterMonitorOrders(orders);
    expect(none.map((order) => order.orderNumber)).toEqual(["2"]);

    const all = filterMonitorOrders(orders, { completedPeriod: { mode: "all" } });
    expect(all.map((order) => order.orderNumber)).toEqual(["2", "1", "3", "4"]);

    const now = new Date(2026, 11, 28, 12, 0);
    const december = filterMonitorOrders(orders, {
      completedPeriod: buildCompletedPeriod("month", now),
    });
    expect(december.map((order) => order.orderNumber)).toEqual(["2", "1", "3"]);

    const last7 = filterMonitorOrders(orders, {
      completedPeriod: buildCompletedPeriod("7d", now),
    });
    // 28.12 минус 6 дней = 22.12 — готовые 01.12 и 20.12 не попадают
    expect(last7.map((order) => order.orderNumber)).toEqual(["2"]);
  });

  it("период «этот месяц», «прошлый месяц», «за 30 дней» и свой период считаются локально", () => {
    const now = new Date(2026, 11, 28, 12, 0);
    expect(buildCompletedPeriod("month", now)).toEqual({
      mode: "range",
      fromMs: new Date(2026, 11, 1).getTime(),
      toMs: new Date(2026, 11, 31, 23, 59, 59, 999).getTime(),
    });
    expect(buildCompletedPeriod("prevMonth", now)).toEqual({
      mode: "range",
      fromMs: new Date(2026, 10, 1).getTime(),
      toMs: new Date(2026, 10, 30, 23, 59, 59, 999).getTime(),
    });
    expect(buildCompletedPeriod("30d", now)).toEqual({
      mode: "range",
      fromMs: new Date(2026, 10, 29).getTime(),
      toMs: new Date(2026, 11, 28, 23, 59, 59, 999).getTime(),
    });
    expect(buildCompletedPeriod("all", now)).toEqual({ mode: "all" });
    expect(buildCompletedPeriod("none", now)).toEqual({ mode: "none" });
    expect(buildCompletedPeriod("custom", now, "2026-12-01", "2026-12-15")).toEqual({
      mode: "range",
      fromMs: new Date(2026, 11, 1).getTime(),
      toMs: new Date(2026, 11, 15, 23, 59, 59, 999).getTime(),
    });
    // перепутанные границы меняются местами, пустые — берут месяц по умолчанию
    expect(buildCompletedPeriod("custom", now, "2026-12-15", "2026-12-01")).toEqual({
      mode: "range",
      fromMs: new Date(2026, 11, 1).getTime(),
      toMs: new Date(2026, 11, 15, 23, 59, 59, 999).getTime(),
    });
    expect(buildCompletedPeriod("custom", now, "", "")).toEqual({
      mode: "range",
      fromMs: new Date(2026, 11, 1).getTime(),
      toMs: new Date(2026, 11, 28, 23, 59, 59, 999).getTime(),
    });
    expect(toIsoLocalDate(now)).toBe("2026-12-28");
    expect(firstOfMonthIso(now)).toBe("2026-12-01");
  });

  it("«Только мои» фильтрует по менеджеру, поиск — по номеру, заказчику и изделию", () => {
    const orders = [
      makeOrder({ orderNumber: "10", client: "Ромашка", manager: "Алёна", description: "визитки" }),
      makeOrder({ orderNumber: "11", client: "Лютик", manager: "Кристина", description: "каталоги" }),
    ];
    expect(filterMonitorOrders(orders, { onlyMine: true, managerName: "Алена" }).map((order) => order.orderNumber))
      .toEqual(["10"]);
    expect(filterMonitorOrders(orders, { query: "каталог" }).map((order) => order.orderNumber)).toEqual(["11"]);
    expect(filterMonitorOrders(orders, { query: "Ромаш" }).map((order) => order.orderNumber)).toEqual(["10"]);
    expect(filterMonitorOrders(orders, { onlyMine: true, managerName: "" })).toHaveLength(2);
  });

  it("бейдж статуса: готово / статус печатника / в работе / не в работе", () => {
    expect(getMonitorStatusBadge(makeOrder({ completed: true, printer: "Андрей" })).label).toBe("Готово");
    expect(getMonitorStatusBadge(makeOrder({ status: "Печать", printer: "Андрей" }))).toEqual({
      label: "Печать",
      color: "#3b82f6",
    });
    expect(getMonitorStatusBadge(makeOrder({ printer: "Андрей" })).label).toBe("В работе");
    expect(getMonitorStatusBadge(makeOrder())).toEqual({ label: "Не в работе", color: "#94a3b8" });
  });

  it("срок: двузначный год и время через перевод строки, просрочка — только у активных", () => {
    expect(parseMonitorDeadlineMs("08.12.26\n14:47")).toBe(new Date(2026, 11, 8, 14, 47).getTime());
    expect(Number.isNaN(parseMonitorDeadlineMs("без даты"))).toBe(true);
    const now = new Date(2026, 11, 28, 12, 0).getTime();
    expect(isMonitorOverdue(makeOrder({ deadline: "01.12.2026" }), now)).toBe(true);
    expect(isMonitorOverdue(makeOrder({ deadline: "01.12.2026", completed: true }), now)).toBe(false);
    expect(isMonitorOverdue(makeOrder({ deadline: "05.01.2027" }), now)).toBe(false);
  });

  it("срок в карточке склеивается в одну строку, контраст текста бейджа читаемый", () => {
    expect(formatMonitorDeadline("10.12.2026\n12:00")).toBe("10.12.2026 · 12:00");
    expect(formatMonitorDeadline("")).toBe("—");
    expect(contrastTextColor("#00ffff")).toBe("#111827");
    expect(contrastTextColor("#3b82f6")).toBe("#111827");
    expect(contrastTextColor("#1d4ed8")).toBe("#ffffff");
    expect(contrastTextColor("не цвет")).toBe("#ffffff");
  });
});
