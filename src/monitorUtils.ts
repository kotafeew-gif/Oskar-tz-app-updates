/**
 * Чистые помощники вкладки «Мониторинг»: фильтры, сортировка, цвета бейджей.
 * Без DOM и Electron — проверяются тестами.
 */
import { isOwnOrder, parseDeadlineMs } from "../electron-app/orderMonitor.mjs";

export interface MonitorOrder {
  sheet: string;
  rowNumber: number;
  orderNumber: string;
  client: string;
  created: string;
  deadline: string;
  description: string;
  printerKey: string;
  printer: string;
  manager: string;
  completed: boolean;
  status: string;
  editMark: string;
}

/** Цвета статусов производства — как в KabalPrint (ORDER_STATUSES). */
export const PRODUCTION_STATUS_COLORS: Record<string, string> = {
  "Монтаж": "#22c55e",
  "Печать": "#3b82f6",
  "На ламинации": "#6b4423",
  "На резке": "#86198f",
  "Сборка": "#8b5cf6",
  "Согласование": "#eab308",
  "Подряд": "#f97316",
  "Пока стоп": "#ef4444",
};

export const DONE_STATUS_COLOR = "#16a34a";
export const WORK_STATUS_COLOR = "#64748b";
export const FREE_STATUS_COLOR = "#94a3b8";

/** Цвета печатников — как в KabalPrint (PRINTERS_CONFIG). */
export const PRINTER_COLORS: Record<string, string> = {
  "в": "#c27ba0",
  "к": "#00ffff",
  m: "#4a86e8",
  "с": "#808000",
};

export interface StatusBadge {
  label: string;
  color: string;
}

/** Что показать в колонке «Статус»: готово / статус печатника / в работе / свободна. */
export function getMonitorStatusBadge(order: Pick<MonitorOrder, "completed" | "status" | "printer">): StatusBadge {
  if (order.completed) return { label: "Готово", color: DONE_STATUS_COLOR };
  if (order.status) {
    return { label: order.status, color: PRODUCTION_STATUS_COLORS[order.status] || WORK_STATUS_COLOR };
  }
  if (order.printer) return { label: "В работе", color: WORK_STATUS_COLOR };
  return { label: "Не в работе", color: FREE_STATUS_COLOR };
}

function parseHex(hex: string): [number, number, number] | null {
  const value = String(hex || "").trim().replace(/^#/, "");
  const full = value.length === 3 ? value.split("").map((ch) => ch + ch).join("") : value;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}

function relativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Тёмный или белый текст — по большему контрасту с фоном бейджа. */
export function contrastTextColor(hex: string): string {
  const rgb = parseHex(hex);
  if (!rgb) return "#ffffff";
  const lum = relativeLuminance(rgb);
  const darkLum = 0.0086; // #111827
  const contrastWhite = 1.05 / (lum + 0.05);
  const contrastDark = (lum + 0.05) / (darkLum + 0.05);
  return contrastDark > contrastWhite ? "#111827" : "#ffffff";
}

/** Первая дата из ячейки срока сдачи — общий разбор с main-процессом. */
export function parseMonitorDeadlineMs(value: string): number {
  return parseDeadlineMs(value);
}

export function isMonitorOverdue(order: Pick<MonitorOrder, "completed" | "deadline">, now = Date.now()): boolean {
  if (order.completed) return false;
  const deadlineMs = parseMonitorDeadlineMs(order.deadline);
  if (Number.isNaN(deadlineMs)) return false;
  const date = new Date(now);
  const todayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  return deadlineMs < todayStart;
}

/** Срок одной строкой: переводы строк заменяются разделителем «·». */
export function formatMonitorDeadline(deadline: string): string {
  const parts = String(deadline || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (!parts.length) return "—";
  return parts.length > 1 ? parts.join(" · ") : parts[0];
}

export type CompletedPeriod =
  | { mode: "none" }
  | { mode: "all" }
  | { mode: "range"; fromMs: number; toMs: number };

export type HistoryPreset = "none" | "today" | "7d" | "30d" | "month" | "prevMonth" | "all" | "custom";

export interface MonitorFilterOptions {
  query?: string;
  onlyMine?: boolean;
  managerName?: string;
  /** Какие готовые показывать: ничего / все / со сроком сдачи в диапазоне. */
  completedPeriod?: CompletedPeriod;
}

function startOfDayMs(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function endOfDayMs(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999).getTime();
}

/** Локальная дата из input type=date («YYYY-MM-DD») → timestamp начала дня. */
function parseIsoLocalDateMs(value: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || "").trim());
  if (!match) return Number.NaN;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (month < 0 || month > 11 || day < 1 || day > 31) return Number.NaN;
  return new Date(year, month, day).getTime();
}

/** Период отбора ГОТОВЫХ заявок по сроку сдачи (столбец «Дедлайн»). */
export function buildCompletedPeriod(
  preset: HistoryPreset,
  now: Date = new Date(),
  customFrom = "",
  customTo = "",
): CompletedPeriod {
  const todayStart = startOfDayMs(now);
  switch (preset) {
    case "today":
      return { mode: "range", fromMs: todayStart, toMs: endOfDayMs(now) };
    case "7d":
      return { mode: "range", fromMs: startOfDayMs(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)), toMs: endOfDayMs(now) };
    case "30d":
      return { mode: "range", fromMs: startOfDayMs(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29)), toMs: endOfDayMs(now) };
    case "month": {
      const first = new Date(now.getFullYear(), now.getMonth(), 1);
      const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      return { mode: "range", fromMs: startOfDayMs(first), toMs: endOfDayMs(last) };
    }
    case "prevMonth": {
      const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const last = new Date(now.getFullYear(), now.getMonth(), 0);
      return { mode: "range", fromMs: startOfDayMs(first), toMs: endOfDayMs(last) };
    }
    case "all":
      return { mode: "all" };
    case "custom": {
      const from = parseIsoLocalDateMs(customFrom);
      const to = parseIsoLocalDateMs(customTo);
      const firstOfMonth = startOfDayMs(new Date(now.getFullYear(), now.getMonth(), 1));
      const fromDay = Number.isNaN(from) ? firstOfMonth : from;
      const toDay = Number.isNaN(to) ? todayStart : to;
      const minDay = Math.min(fromDay, toDay);
      const maxDay = Math.max(fromDay, toDay);
      return { mode: "range", fromMs: minDay, toMs: endOfDayMs(new Date(maxDay)) };
    }
    case "none":
    default:
      return { mode: "none" };
  }
}

/** Значение для input type=date текущей локальной даты. */
export function toIsoLocalDate(date: Date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Первый день текущего месяца в формате input type=date. */
export function firstOfMonthIso(date: Date = new Date()): string {
  return toIsoLocalDate(new Date(date.getFullYear(), date.getMonth(), 1));
}

export function filterMonitorOrders(orders: MonitorOrder[], options: MonitorFilterOptions = {}): MonitorOrder[] {
  const query = String(options.query || "").trim().toLowerCase();
  const onlyMine = Boolean(options.onlyMine && String(options.managerName || "").trim());
  const completedPeriod: CompletedPeriod = options.completedPeriod || { mode: "none" };

  const filtered = (orders || []).filter((order) => {
    if (order.completed) {
      if (completedPeriod.mode === "none") return false;
      if (completedPeriod.mode === "range") {
        const deadlineMs = parseMonitorDeadlineMs(order.deadline);
        if (Number.isNaN(deadlineMs) || deadlineMs < completedPeriod.fromMs || deadlineMs > completedPeriod.toMs) return false;
      }
    }
    if (onlyMine && !isOwnOrder(order, options.managerName)) return false;
    if (!query) return true;
    const haystack = `${order.orderNumber} ${order.client} ${order.manager} ${order.description}`.toLowerCase();
    return haystack.includes(query);
  });

  return [...filtered].sort((a, b) => {
    const doneDiff = (a.completed ? 1 : 0) - (b.completed ? 1 : 0);
    if (doneDiff !== 0) return doneDiff;
    const aMs = parseMonitorDeadlineMs(a.deadline);
    const bMs = parseMonitorDeadlineMs(b.deadline);
    const aKey = Number.isNaN(aMs) ? Number.POSITIVE_INFINITY : aMs;
    const bKey = Number.isNaN(bMs) ? Number.POSITIVE_INFINITY : bMs;
    if (aKey !== bKey) return aKey - bKey;
    return a.sheet.localeCompare(b.sheet, "ru") || a.rowNumber - b.rowNumber;
  });
}
