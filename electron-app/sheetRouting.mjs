// Маршрутизация заявок по листам Google Таблицы.
// Правило: лист выбирается по ГОДУ ДАТЫ СДАЧИ, а не по настройке «Имя листа».
// База берётся из настройки справочников («Печать_2026»), а год в её имени
// заменяется на год сдачи: дата 2027 года → «Печать_2027».

export const DEFAULT_SHEET_NAME = 'Печать_2026';

/** Год из даты сдачи. Понимает `YYYY-MM-DD` (input type=date), `DD.MM.YYYY`, `DD.MM.YY`. */
export function parseDeadlineYear(deadline) {
  const text = String(deadline ?? '').trim();
  if (!text) return 0;

  let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) return Number(match[1]);

  match = text.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})(?!\d)/);
  if (match) return Number(match[3]);

  match = text.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{2})(?!\d)/);
  if (match) return 2000 + Number(match[3]);

  return 0;
}

/** Имя листа для даты сдачи: год в имени базового листа заменяется на год сдачи. */
export function getTargetSheetName(baseSheetName, deadline) {
  const base = String(baseSheetName ?? '').trim() || DEFAULT_SHEET_NAME;
  const year = parseDeadlineYear(deadline);
  if (!year) return base;

  const match = base.match(/(\d{4})(?![\s\S]*\d{4})/);
  if (!match) return base;

  const baseYear = Number(match[1]);
  // Прошлые годы не переносим: без своего листа они остаются в базовом.
  if (year <= baseYear) return base;

  return base.slice(0, match.index) + String(year) + base.slice(match.index + 4);
}

/** Есть ли такой лист в таблице (по списку названий из spreadsheets.get). */
export function hasSheetTitle(availableTitles, sheetName) {
  const target = String(sheetName ?? '').trim();
  if (!target) return false;
  return (Array.isArray(availableTitles) ? availableTitles : [])
    .some((title) => String(title ?? '').trim() === target);
}
