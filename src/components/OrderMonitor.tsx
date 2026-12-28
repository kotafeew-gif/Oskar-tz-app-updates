import { useEffect, useMemo, useRef, useState } from "react";
import UiIcon from "./UiIcon";
import { inputClass, selectClass } from "./fieldClasses";
import { isOwnOrder } from "../../electron-app/orderMonitor.mjs";
import {
  buildCompletedPeriod,
  contrastTextColor,
  filterMonitorOrders,
  firstOfMonthIso,
  formatMonitorDeadline,
  getMonitorStatusBadge,
  isMonitorOverdue,
  PRINTER_COLORS,
  toIsoLocalDate,
  type HistoryPreset,
  type MonitorOrder,
} from "../monitorUtils";

interface OrderMonitorProps {
  initialManager?: string;
  managers?: string[];
  baseSheetName?: string;
  onEditOrder?: (order: MonitorOrder, snapshot: { kind: "form" | "ads"; data: any }) => void;
}

interface LoadOrdersResponse {
  success: boolean;
  orders?: MonitorOrder[];
  sheets?: string[];
  counts?: { active?: number; completed?: number };
  loadedAt?: string;
  error?: string;
}

interface CancelOrderResponse {
  success: boolean;
  error?: string;
  warning?: string;
}

function getElectronApi(): any {
  return (typeof window !== "undefined" ? (window as any).electronAPI : null);
}

function orderKey(order: MonitorOrder): string {
  return `${order.sheet}|${order.rowNumber}`;
}

function sheetYear(sheet: string): string {
  const match = String(sheet || "").match(/(\d{4})/);
  return match ? match[1] : sheet;
}

function StatusBadge({ order }: { order: MonitorOrder }) {
  const badge = getMonitorStatusBadge(order);
  return (
    <span
      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap"
      style={{ backgroundColor: badge.color, color: contrastTextColor(badge.color) }}
    >
      {badge.label}
    </span>
  );
}

function PrinterBadge({ order }: { order: MonitorOrder }) {
  if (!order.printerKey) {
    return <span className="text-[11px] text-slate-400 whitespace-nowrap">Печатник: —</span>;
  }
  const color = PRINTER_COLORS[order.printerKey] || "#94a3b8";
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap"
      style={{ backgroundColor: `${color}22`, borderColor: `${color}80`, color: "#1e293b" }}
    >
      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
      {order.printer || order.printerKey}
    </span>
  );
}

export default function OrderMonitor({ initialManager = "", managers = [], baseSheetName = "Печать_2026", onEditOrder }: OrderMonitorProps) {
  const [orders, setOrders] = useState<MonitorOrder[]>([]);
  const [counts, setCounts] = useState<{ active: number; completed: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadedAt, setLoadedAt] = useState("");
  const [managerName, setManagerName] = useState(initialManager);
  const [query, setQuery] = useState("");
  const [historyPreset, setHistoryPreset] = useState<HistoryPreset>("none");
  const [customFrom, setCustomFrom] = useState(() => firstOfMonthIso());
  const [customTo, setCustomTo] = useState(() => toIsoLocalDate());
  const [visibleLimit, setVisibleLimit] = useState(100);
  const [onlyMine, setOnlyMine] = useState(false);
  const [notice, setNotice] = useState("");
  const [cancelTarget, setCancelTarget] = useState<MonitorOrder | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState("");
  const [editBusyKey, setEditBusyKey] = useState("");
  const [legacyEdit, setLegacyEdit] = useState<{
    order: MonitorOrder;
    shortTz: string;
    fullTz: string;
    fileName: string;
    folder: string;
    loading: boolean;
    saving: boolean;
    error: string;
  } | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    if (initialManager && !managerName) setManagerName(initialManager);
  }, [initialManager, managerName]);

  async function loadOrders(silent = false) {
    const api = getElectronApi();
    if (!api?.loadMonitoredOrders) {
      setError("Нет связи с приложением. Откройте вкладку в программе «Оскар-Принт ТЗ».");
      setLoading(false);
      return;
    }
    const requestId = ++requestRef.current;
    if (!silent) setLoading(true);
    setError("");
    try {
      const result: LoadOrdersResponse | undefined = await api.loadMonitoredOrders({ baseSheetName });
      if (requestId !== requestRef.current) return;
      if (result?.success) {
        setOrders(Array.isArray(result.orders) ? result.orders : []);
        setCounts({
          active: Number(result.counts?.active) || 0,
          completed: Number(result.counts?.completed) || 0,
        });
        setLoadedAt(result.loadedAt || new Date().toISOString());
      } else {
        setError(result?.error || "Не удалось загрузить заявки из Google Таблицы.");
      }
    } catch (err) {
      if (requestId === requestRef.current) {
        setError(err instanceof Error ? err.message : "Не удалось загрузить заявки из Google Таблицы.");
      }
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }

  // Опрос — только при открытии вкладки (компонент монтируется при входе и
  // размонтируется при выходе). Фонового таймера нет, обновление — кнопкой.
  useEffect(() => {
    loadOrders();
    return () => {
      requestRef.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!cancelTarget) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !cancelBusy) setCancelTarget(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [cancelTarget, cancelBusy]);

  const managerOptions = useMemo(() => {
    const names = new Set<string>();
    managers.forEach((name) => {
      const trimmed = String(name || "").trim();
      if (trimmed) names.add(trimmed);
    });
    // Если справочник почему-то пуст — берём имена только из заявок в работе,
    // чтобы список не остался пустым. Исторические двойные записи из столбца
    // «Менеджер» в выпадающий список НЕ попадают — только справочник программы.
    if (names.size === 0) {
      orders.forEach((order) => {
        if (order.completed) return;
        const trimmed = String(order.manager || "").trim();
        if (trimmed) names.add(trimmed);
      });
    }
    if (initialManager.trim()) names.add(initialManager.trim());
    return [...names].sort((a, b) => a.localeCompare(b, "ru"));
  }, [managers, orders, initialManager]);

  const completedPeriod = useMemo(
    () => buildCompletedPeriod(historyPreset, new Date(), customFrom, customTo),
    [historyPreset, customFrom, customTo, loadedAt],
  );
  const visibleOrders = useMemo(
    () => filterMonitorOrders(orders, { query, onlyMine, managerName, completedPeriod }),
    [orders, query, onlyMine, managerName, completedPeriod],
  );
  const completedInView = useMemo(() => visibleOrders.filter((order) => order.completed).length, [visibleOrders]);
  const shownOrders = visibleOrders.slice(0, visibleLimit);

  useEffect(() => {
    setVisibleLimit(100);
  }, [query, onlyMine, managerName, historyPreset, customFrom, customTo]);

  const activeCount = counts ? counts.active : orders.filter((order) => !order.completed).length;
  const completedCount = counts ? counts.completed : orders.filter((order) => order.completed).length;

  async function startEdit(order: MonitorOrder) {
    const api = getElectronApi();
    if (!api?.loadOrderData) {
      setError("Нет связи с приложением. Редактирование недоступно.");
      return;
    }
    if (!managerName.trim()) {
      setError("Сначала выберите менеджера — изменять можно только свою заявку.");
      return;
    }
    const key = orderKey(order);
    setEditBusyKey(key);
    setNotice("");
    setError("");
    try {
      const result = await api.loadOrderData({
        sheet: order.sheet,
        rowNumber: order.rowNumber,
        orderNumber: order.orderNumber,
        managerName: managerName.trim(),
      });
      if (result?.success && result.found) {
        if (!onEditOrder) {
          setError("Не удалось открыть форму редактирования.");
          return;
        }
        onEditOrder(order, { kind: result.kind === "ads" ? "ads" : "form", data: result.data || {} });
        return;
      }
      if (result?.success && !result.found) {
        // Заявка создана до сохранения параметров формы — даём правку текста
        // (краткое ТЗ в таблице + полное ТЗ в файле папки заказа).
        setLegacyEdit({ order, shortTz: "", fullTz: "", fileName: "", folder: "", loading: true, saving: false, error: "" });
        const legacy = await api.loadLegacyOrderText?.({
          sheet: order.sheet,
          rowNumber: order.rowNumber,
          orderNumber: order.orderNumber,
          managerName: managerName.trim(),
        });
        if (legacy?.success) {
          setLegacyEdit((prev) => (prev ? {
            ...prev,
            shortTz: legacy.shortTz || "",
            fullTz: legacy.fullTz || "",
            fileName: legacy.fileName || "",
            folder: legacy.folder || "",
            loading: false,
          } : prev));
        } else {
          setLegacyEdit((prev) => (prev ? { ...prev, loading: false, error: legacy?.error || "Не удалось загрузить текст заявки." } : prev));
        }
        return;
      }
      setError(result?.error || "Не удалось открыть заявку для редактирования.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось открыть заявку для редактирования.");
    } finally {
      setEditBusyKey("");
    }
  }

  async function saveLegacyEdit() {
    const target = legacyEdit;
    if (!target) return;
    const api = getElectronApi();
    if (!api?.saveLegacyOrderText) {
      setLegacyEdit((prev) => (prev ? { ...prev, error: "Нет связи с приложением." } : prev));
      return;
    }
    if (!target.shortTz.trim()) {
      setLegacyEdit((prev) => (prev ? { ...prev, error: "Краткое ТЗ не может быть пустым." } : prev));
      return;
    }
    setLegacyEdit((prev) => (prev ? { ...prev, saving: true, error: "" } : prev));
    try {
      const result = await api.saveLegacyOrderText({
        sheet: target.order.sheet,
        rowNumber: target.order.rowNumber,
        orderNumber: target.order.orderNumber,
        managerName: managerName.trim(),
        shortTz: target.shortTz,
        fullTz: target.fullTz,
        preferredDir: target.folder || "",
      });
      if (result?.success) {
        setLegacyEdit(null);
        setNotice(result.warning || `Текст заявки №${target.order.orderNumber} сохранён — таблица и файл ТЗ обновлены.`);
        await loadOrders(true);
      } else {
        setLegacyEdit((prev) => (prev ? { ...prev, saving: false, error: result?.error || "Не удалось сохранить изменения." } : prev));
      }
    } catch (err) {
      setLegacyEdit((prev) => (prev ? { ...prev, saving: false, error: err instanceof Error ? err.message : "Не удалось сохранить изменения." } : prev));
    }
  }

  async function confirmCancel() {
    const target = cancelTarget;
    if (!target) return;
    const api = getElectronApi();
    if (!api?.cancelOrder) {
      setCancelError("Нет связи с приложением. Отменить заявку нельзя.");
      return;
    }
    if (!managerName.trim()) {
      setCancelError("Сначала выберите менеджера — отменить можно только свою заявку.");
      return;
    }
    setCancelBusy(true);
    setCancelError("");
    try {
      const result: CancelOrderResponse | undefined = await api.cancelOrder({
        sheet: target.sheet,
        rowNumber: target.rowNumber,
        orderNumber: target.orderNumber,
        managerName: managerName.trim(),
      });
      if (result?.success) {
        setCancelTarget(null);
        setNotice(`Заявка №${target.orderNumber} (${target.client || "без заказчика"}) отменена — строка очищена, список у печатников обновится сам.`);
        await loadOrders(true);
      } else {
        setCancelError(result?.error || "Не удалось отменить заявку.");
      }
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : "Не удалось отменить заявку.");
    } finally {
      setCancelBusy(false);
    }
  }

  const loadedTime = loadedAt ? new Date(loadedAt).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "";

  return (
    <div className="space-y-4 pb-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <UiIcon name="clock" className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800">Мониторинг заявок</h2>
              <p className="text-xs text-slate-500">Заявки в работе: статус производства, печатник и отмена своей заявки.</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {loadedTime && <span className="text-[11px] text-slate-400">Обновлено {loadedTime}</span>}
            <button
              type="button"
              onClick={() => loadOrders()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-wait disabled:opacity-60"
            >
              <UiIcon name="clock" className="h-3.5 w-3.5" />
              {loading ? "Загрузка..." : "Обновить"}
            </button>
          </div>
        </div>

        <div className="mt-4 grid items-end gap-3 md:grid-cols-[220px_1fr_240px]">
          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-600">Вы менеджер</label>
            <select
              data-field="monitorManager"
              className={selectClass}
              value={managerName}
              onChange={(event) => {
                setManagerName(event.target.value);
                setNotice("");
              }}
            >
              <option value="">— выберите —</option>
              {managerOptions.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-600">Поиск</label>
            <input
              data-field="monitorSearch"
              className={inputClass}
              placeholder="Номер заявки, заказчик, изделие..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-slate-600">Готовые (история)</label>
            <select
              data-field="monitorHistory"
              className={selectClass}
              value={historyPreset}
              onChange={(event) => setHistoryPreset(event.target.value as HistoryPreset)}
            >
              <option value="none">не показывать</option>
              <option value="today">сегодня</option>
              <option value="7d">за 7 дней</option>
              <option value="30d">за 30 дней</option>
              <option value="month">этот месяц</option>
              <option value="prevMonth">прошлый месяц</option>
              <option value="all">вся история</option>
              <option value="custom">свой период</option>
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
            <input
              type="checkbox"
              checked={onlyMine}
              disabled={!managerName.trim()}
              onChange={(event) => setOnlyMine(event.target.checked)}
            />
            Только мои
          </label>
          {historyPreset === "custom" && (
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-600">
              <span>Срок сдачи с</span>
              <input
                type="date"
                data-field="monitorHistoryFrom"
                value={customFrom}
                onChange={(event) => setCustomFrom(event.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
              <span>по</span>
              <input
                type="date"
                data-field="monitorHistoryTo"
                value={customTo}
                onChange={(event) => setCustomTo(event.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-400"
              />
            </div>
          )}
          {historyPreset === "none" ? (
            <span className="text-[11px] text-slate-400">
              Показаны только заявки в работе. Готовые ищите, выбрав период в «Готовые (история)».
            </span>
          ) : (
            <span className="text-[11px] text-slate-400">
              Готовые отбираются по сроку сдачи; поиск идёт по всем загруженным заявкам за выбранный период.
            </span>
          )}
        </div>
        {!managerName.trim() && (
          <p className="mt-2 text-xs text-amber-700">Выберите менеджера — тогда у своих заявок появится кнопка «Отменить».</p>
        )}
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice("")} className="text-emerald-700 hover:text-emerald-900">
            <UiIcon name="close" className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => loadOrders()}
            className="rounded-lg border border-red-300 bg-white px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
          >
            Повторить
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-xs text-slate-500">
        <span>В работе: <b className="text-slate-700">{activeCount}</b></span>
        <span title="Всего готовых заказов в таблице">Готово всего: <b className="text-slate-700">{completedCount}</b></span>
        <span>Найдено: <b className="text-slate-700">{visibleOrders.length}</b></span>
        {completedInView > 0 && (
          <span>из них готовых: <b className="text-slate-700">{completedInView}</b></span>
        )}
        <span className="text-slate-400">Листы: {[...new Set(orders.map((order) => order.sheet))].join(", ") || baseSheetName}</span>
      </div>

      {loading && orders.length === 0 ? (
        <div className="flex items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-12 text-sm text-slate-500 shadow-sm">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-200 border-t-emerald-600" />
          Загружаем заявки из Google Таблицы...
        </div>
      ) : visibleOrders.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500 shadow-sm">
          {orders.length === 0 ? "Заявок не найдено." : "По фильтру заявок нет. Попробуйте изменить период истории или поиск."}
        </div>
      ) : (
        <div className="space-y-2">
          {shownOrders.map((order) => {
            const own = isOwnOrder(order, managerName);
            const overdue = isMonitorOverdue(order);
            return (
              <div
                key={orderKey(order)}
                data-order-key={orderKey(order)}
                className={`rounded-xl border bg-white px-4 py-3 shadow-sm ${order.completed ? "border-emerald-100" : "border-slate-200"}`}
              >
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-800">№{order.orderNumber}</span>
                      {order.sheet !== baseSheetName && (
                        <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-600" title={order.sheet}>
                          {sheetYear(order.sheet)}
                        </span>
                      )}
                      <span className="max-w-full truncate text-sm font-medium text-slate-700">{order.client || "—"}</span>
                      <StatusBadge order={order} />
                    </div>
                    {order.description && (
                      <p className="mt-1 truncate text-xs text-slate-500" title={order.description}>{order.description}</p>
                    )}
                    {order.editMark && (
                      <div className="mt-1.5 whitespace-pre-wrap break-words rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] leading-4 text-amber-900">
                        {order.editMark}
                      </div>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                      <span className={overdue ? "font-medium text-red-600" : ""}>Срок: {formatMonitorDeadline(order.deadline)}</span>
                      <span>Менеджер: {order.manager || "—"}</span>
                      <span>Строка {order.rowNumber} · {order.sheet}</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <PrinterBadge order={order} />
                    {own && !order.completed && (
                      <>
                        <button
                          type="button"
                          disabled={editBusyKey === orderKey(order)}
                          onClick={() => startEdit(order)}
                          className="rounded-lg border border-blue-200 px-3 py-1.5 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-50 disabled:cursor-wait disabled:opacity-60"
                        >
                          {editBusyKey === orderKey(order) ? "Открываем..." : "Редактировать"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCancelError("");
                            setCancelTarget(order);
                          }}
                          className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-50"
                        >
                          Отменить
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          {visibleOrders.length > shownOrders.length && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setVisibleLimit((prev) => prev + 100)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-600 shadow-sm transition-colors hover:bg-slate-50"
              >
                Показать ещё {Math.min(100, visibleOrders.length - shownOrders.length)} — показано {shownOrders.length} из {visibleOrders.length}
              </button>
            </div>
          )}
        </div>
      )}

      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => { if (!cancelBusy) setCancelTarget(null); }} />
          <div className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="border-b border-slate-100 bg-gradient-to-r from-red-50 to-white px-5 py-4">
              <h2 className="text-lg font-semibold text-slate-800">Отменить заявку №{cancelTarget.orderNumber}?</h2>
              <p className="mt-1 text-sm text-slate-500">{cancelTarget.client || "Без заказчика"}</p>
            </div>
            <div className="space-y-3 px-5 py-4 text-sm text-slate-600">
              <p>
                Строка <b>{cancelTarget.rowNumber}</b> листа <b>«{cancelTarget.sheet}»</b> будет очищена, статус вернётся в «не в работе».
                Номер строки и нумерация не сдвинутся — заявка просто исчезнет из работы.
              </p>
              {cancelTarget.printerKey && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Заявка уже взята печатником <b>{cancelTarget.printer || cancelTarget.printerKey}</b> — отмена снимет её с работы.
                </div>
              )}
              {cancelError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{cancelError}</div>
              )}
            </div>
            <div className="flex justify-end gap-3 px-5 pb-5">
              <button
                type="button"
                disabled={cancelBusy}
                onClick={() => setCancelTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-60"
              >
                Не отменять
              </button>
              <button
                type="button"
                disabled={cancelBusy}
                onClick={confirmCancel}
                className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-wait disabled:opacity-70"
              >
                {cancelBusy ? "Отменяем..." : "Отменить заявку"}
              </button>
            </div>
          </div>
        </div>
      )}
      {legacyEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => { if (!legacyEdit.saving) setLegacyEdit(null); }} />
          <div className="relative z-10 flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="border-b border-slate-100 bg-gradient-to-r from-blue-50 to-white px-5 py-4">
              <h2 className="text-lg font-semibold text-slate-800">Заявка №{legacyEdit.order.orderNumber} — правка текста</h2>
              <p className="mt-1 text-xs text-slate-500">{legacyEdit.order.client || "Без заказчика"} · строка {legacyEdit.order.rowNumber} листа «{legacyEdit.order.sheet}»</p>
            </div>
            <div className="space-y-3 overflow-y-auto px-5 py-4 text-sm text-slate-600">
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Заявка создана до появления редактирования — сохранённых параметров формы нет. Измените текст в обоих полях (таблица и файл ТЗ в папке заказа обновятся одновременно); статус и печатник сохранятся.
              </div>
              {legacyEdit.loading ? (
                <div className="flex items-center justify-center gap-3 py-10 text-sm text-slate-500">
                  <span className="h-5 w-5 animate-spin rounded-full border-2 border-blue-200 border-t-blue-600" />
                  Загружаем текст заявки...
                </div>
              ) : (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">Краткое ТЗ (в таблице, столбец E)</label>
                    <textarea
                      data-field="legacyShortTz"
                      className="h-36 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs leading-5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-400"
                      value={legacyEdit.shortTz}
                      onChange={(event) => setLegacyEdit((prev) => (prev ? { ...prev, shortTz: event.target.value } : prev))}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Полное ТЗ (файл в папке заказа{legacyEdit.fileName ? `: ${legacyEdit.fileName}` : ""})
                    </label>
                    {legacyEdit.folder ? (
                      <textarea
                        data-field="legacyFullTz"
                        className="h-56 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs leading-5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-400"
                        value={legacyEdit.fullTz}
                        onChange={(event) => setLegacyEdit((prev) => (prev ? { ...prev, fullTz: event.target.value } : prev))}
                      />
                    ) : (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                        Папка заказа не найдена (файл ТЗ недоступен) — обновится только текст в таблице.
                      </div>
                    )}
                  </div>
                  {legacyEdit.error && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{legacyEdit.error}</div>
                  )}
                </>
              )}
            </div>
            <div className="flex justify-end gap-3 border-t border-slate-100 px-5 py-4">
              <button
                type="button"
                disabled={legacyEdit.saving}
                onClick={() => setLegacyEdit(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-60"
              >
                Отмена
              </button>
              <button
                type="button"
                disabled={legacyEdit.loading || legacyEdit.saving}
                onClick={saveLegacyEdit}
                className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60"
              >
                {legacyEdit.saving ? "Сохраняем..." : "Сохранить текст"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
