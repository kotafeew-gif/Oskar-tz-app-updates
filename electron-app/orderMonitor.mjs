// Чистая логика вкладки «Мониторинг» (без Electron и Google API), чтобы её
// можно было проверять тестами.
//
// Заявки лежат на листах «Печать_YYYY» (выбор листа в менеджерской программе —
// по году даты сдачи). Статус производства печатники пишут в служебный лист
// «__PRINT_STATUS__»: A — строка, B — номер заявки, C — статус, D — лист заявки.
// В основной таблице Y — «не в работе» / имя печатника / «Готово», J — буква
// печатника, K — менеджер.

export const YEAR_SHEET_RE = /^Печать_\d{4}$/;
export const BASE_SHEET_TITLE = 'Печать_2026';
export const STATUS_SHEET_TITLE = '__PRINT_STATUS__';
export const CANCELLED_STATUS_LABEL = 'не в работе';

/** Буква в J → имя печатника (как в KabalPrint). */
export const PRINTERS = {
  'в': 'Валера',
  'к': 'Андрей',
  m: 'Коля',
  'с': 'Савелий',
};

const PRINTER_NAME_TO_KEY = Object.fromEntries(
  Object.entries(PRINTERS).map(([key, label]) => [label, key]),
);

export function normalizeCell(value) {
  return String(value ?? '').trim();
}

/**
 * Строки служебного листа статусов → Map<`лист|строка`, { orderNumber, status }>.
 * Старые записи без четвёртого столбца относятся к базовому листу.
 */
export function parseStatusMap(rows) {
  const map = new Map();
  (rows || []).forEach((row) => {
    const rowNumber = Number.parseInt(String(row?.[0] ?? '').trim(), 10);
    const status = normalizeCell(row?.[2]);
    if (!rowNumber || !status) return;
    const sheet = normalizeCell(row?.[3]) || BASE_SHEET_TITLE;
    map.set(`${sheet}|${rowNumber}`, { orderNumber: normalizeCell(row?.[1]), status });
  });
  return map;
}

function looksLikePath(line) {
  return /^(?:[a-zA-Z]:[\\/]|\\\\|\/\/|https?:\/\/|file:\/\/)/.test(line);
}

/** Короткое описание изделия из ТЗ: без пути к папке, первые две строки. */
export function extractDescription(tz) {
  const lines = String(tz ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !looksLikePath(line));
  const text = lines.slice(0, 2).join(' · ').replace(/\s+/g, ' ').trim();
  if (text.length <= 180) return text;
  return `${text.slice(0, 177).trimEnd()}…`;
}

/** Листы заявок для мониторинга: все «Печать_YYYY», иначе базовый лист. */
export function getMonitorSheetTitles(availableTitles, baseSheetName) {
  const titles = (Array.isArray(availableTitles) ? availableTitles : [])
    .map((title) => normalizeCell(title))
    .filter((title) => YEAR_SHEET_RE.test(title))
    .sort();
  if (titles.length) return titles;
  return [normalizeCell(baseSheetName) || BASE_SHEET_TITLE];
}

/**
 * Заявки из значений листов `A:Y` → плоский список для вкладки мониторинга.
 * Пустые строки и строки без номера/ТЗ пропускаются (так же, как в KabalPrint).
 */
export function buildMonitoredOrders({ sheets = [], statusRows = [] } = {}) {
  const statusMap = parseStatusMap(statusRows);
  const orders = [];

  (sheets || []).forEach(({ title, rows }) => {
    (rows || []).forEach((row, index) => {
      const rowNumber = index + 1;
      if (rowNumber < 2) return;
      const orderNumber = normalizeCell(row?.[0]);
      const tz = normalizeCell(row?.[4]);
      if (!orderNumber || !tz) return;

      const yValue = normalizeCell(row?.[24]);
      const completed = yValue === 'Готово';
      let printerKey = PRINTER_NAME_TO_KEY[yValue] || '';
      if (!printerKey && completed) {
        const jLetter = normalizeCell(row?.[9]);
        if (PRINTERS[jLetter]) printerKey = jLetter;
      }

      const statusEntry = statusMap.get(`${title}|${rowNumber}`);
      const status = statusEntry && (!statusEntry.orderNumber || statusEntry.orderNumber === orderNumber)
        ? statusEntry.status
        : '';

      orders.push({
        sheet: title,
        rowNumber,
        orderNumber,
        client: normalizeCell(row?.[1]),
        created: normalizeCell(row?.[2]),
        deadline: normalizeCell(row?.[3]),
        description: extractDescription(tz),
        printerKey,
        printer: printerKey ? PRINTERS[printerKey] : '',
        manager: normalizeCell(row?.[10]),
        completed,
        status,
        editMark: normalizeCell(row?.[23]),
      });
    });
  });

  return orders;
}

/** Нормализованное имя менеджера для сравнения «своя ли заявка». */
export function managerKey(name) {
  return normalizeCell(name).toLowerCase().replace(/ё/g, 'е');
}

/**
 * Имена из ячейки «Менеджер»: в таблице встречаются двойные записи через
 * слэш/запятую («Алена//Лиза», «Татьяна Почебыт / Анна») — заявка считается
 * своей, если менеджер указан хотя бы одним из этих имён.
 */
export function managerNames(name) {
  return normalizeCell(name)
    .split(/[\\/,;|]+/)
    .map((part) => managerKey(part))
    .filter(Boolean);
}

export function isOwnOrder(order, managerName) {
  const own = managerKey(managerName);
  if (!own) return false;
  return managerKey(order?.manager) === own || managerNames(order?.manager).includes(own);
}

/**
 * Значения для очистки строки заявки B:Z (25 столбцов): всё пусто,
 * в Y (offset 23) — «не в работе». Номер в A не трогаем — строка остаётся
 * на месте, нумерация не сдвигается.
 */
export function buildCancelledRowValues() {
  const values = Array.from({ length: 25 }, () => '');
  values[23] = CANCELLED_STATUS_LABEL;
  return values;
}


/**
 * Первая дата из ячейки срока сдачи (DD.MM.YYYY / DD.MM.YY, время через
 * перевод строки и точку/двоеточие). NaN, если даты нет.
 */
const DEADLINE_RE = /(\d{1,2})\.(\d{1,2})\.(\d{2,4})(?:[ \t\n]*(\d{1,2})[:.](\d{2}))?/;

export function parseDeadlineMs(value) {
  const match = String(value ?? '').match(DEADLINE_RE);
  if (!match) return Number.NaN;
  const year = match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3]);
  const day = Number(match[1]);
  const month = Number(match[2]) - 1;
  const hour = Number(match[4] || 0);
  const minute = Number(match[5] || 0);
  if (month < 0 || month > 11 || day < 1 || day > 31) return Number.NaN;
  return new Date(year, month, day, hour, minute).getTime();
}
