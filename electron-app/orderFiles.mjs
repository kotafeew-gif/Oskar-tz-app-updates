// Работа с текстовым файлом ТЗ в папке заказа (без Electron и Google API):
// поиск нужного .txt, имя для нового файла, перезапись при редактировании заявки.

import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

// Имена, которые KabalPrint считает техкартой: «ТЗ», «техкарта», «TZ-…».
const TZ_NAME_RE = /тз|техкарт|тех\.?\s*задани|задание|(?:^|[\s_\-.])tz(?:[\s_\-,.)]|\d|$)/i;

export function isTzTxtName(name) {
  return /\.txt$/i.test(String(name || '')) && TZ_NAME_RE.test(String(name || ''));
}

/**
 * Файлы ТЗ в папке, относящиеся к заявке: если есть файлы с её номером —
 * берём только их (в папке заказа иногда лежат ТЗ соседних заказов), иначе
 * все похожие на ТЗ .txt.
 */
export function pickTzFileNames(fileNames, orderNumber) {
  const tzFiles = (Array.isArray(fileNames) ? fileNames : []).filter(isTzTxtName);
  const num = String(orderNumber || '').trim().toLowerCase();
  if (!num) return tzFiles;
  const withNumber = tzFiles.filter((name) => String(name).toLowerCase().includes(num));
  return withNumber.length ? withNumber : tzFiles;
}

/** Имя нового файла ТЗ — как в программе: «TZ-7315 от 28.12.2026 21-00.txt». */
export function buildTzFileName(orderNumber, date = new Date()) {
  const tag = String(orderNumber || '').trim().replace(/[/:*?"<>|]/g, '_') || 'БЕЗ_НОМЕРА';
  const pad = (value) => String(value).padStart(2, '0');
  const day = `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
  const time = `${pad(date.getHours())}-${pad(date.getMinutes())}`;
  return `TZ-${tag} от ${day} ${time}.txt`;
}

/** Чтение .txt в UTF-8 / UTF-16 BOM / Windows-1251 (старые файлы). */
export function decodeTzBuffer(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || []);
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(buf);
  }
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(buf);
  }
  const utf8 = buf.toString('utf8');
  if (utf8.includes('\uFFFD')) {
    try {
      return new TextDecoder('windows-1251').decode(buf);
    } catch {
      return utf8;
    }
  }
  return utf8;
}

/** Самый свежий файл ТЗ заявки в папке или null. */
export async function readBestOrderTzFile(directory, orderNumber) {
  const entries = await readdir(directory, { withFileTypes: true });
  const names = pickTzFileNames(entries.filter((entry) => entry.isFile()).map((entry) => entry.name), orderNumber);
  if (!names.length) return null;

  let best = null;
  for (const name of names) {
    try {
      const info = await stat(path.join(directory, name));
      if (!best || info.mtimeMs > best.mtimeMs) best = { name, mtimeMs: info.mtimeMs };
    } catch {
      // файл исчез между readdir и stat — пропускаем
    }
  }
  if (!best) return null;

  const buffer = await readFile(path.join(directory, best.name));
  return { fileName: best.name, text: decodeTzBuffer(buffer) };
}

/**
 * Перезаписывает все подходящие файлы ТЗ заявки в папке (чтобы любой из них,
 * который выберет KabalPrint, содержал новые данные). Если файлов нет —
 * создаёт новый «TZ-<номер> от <дата>.txt».
 */
export async function writeOrderTzFiles(directory, orderNumber, text) {
  const entries = await readdir(directory, { withFileTypes: true });
  const names = entries.filter((entry) => entry.isFile()).map((entry) => entry.name);
  const tzFiles = names.filter(isTzTxtName);
  const num = String(orderNumber || '').trim().toLowerCase();
  const withNumber = num ? tzFiles.filter((name) => name.toLowerCase().includes(num)) : [];
  // Файлы вида «ТЗ.txt»/«техкарта.txt» без номера относятся к этой папке-заказу;
  // нумерованные файлы ЧУЖИХ заказов не трогаем — для своего создаём новый.
  const generic = tzFiles.filter((name) => !/\d{3,}/.test(name));
  const targets = withNumber.length ? withNumber : generic;
  const content = `\uFEFF${String(text ?? '')}`;

  if (targets.length) {
    for (const name of targets) {
      await writeFile(path.join(directory, name), content, 'utf8');
    }
    return { files: targets, created: false };
  }

  const filename = buildTzFileName(orderNumber);
  await writeFile(path.join(directory, filename), content, 'utf8');
  return { files: [filename], created: true };
}
