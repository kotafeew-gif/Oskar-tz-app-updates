import { app, BrowserWindow, dialog, ipcMain, Menu } from 'electron';
import { existsSync, statSync } from 'fs';
import { mkdir, readFile, writeFile } from 'fs/promises';
import { google } from 'googleapis';
import electronUpdater from 'electron-updater';
import path from 'path';
import { aggregateCardStats, buildCardStatRow } from './cardStats.mjs';
import { DEFAULT_SHEET_NAME, getTargetSheetName } from './sheetRouting.mjs';
import * as orderMonitor from './orderMonitor.mjs';
import * as orderFiles from './orderFiles.mjs';
import * as orderDiff from './orderDiff.mjs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const { autoUpdater } = electronUpdater;

function getLocalIsoDate(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function getClientStorePath() {
  return path.join(app.getPath('userData'), 'clients.json');
}

function getPresetStorePath() {
  return path.join(app.getPath('userData'), 'presets.json');
}

function createEmptyClientStore() {
  return { byManager: {} };
}

function createEmptyPresetStore() {
  return { byManager: {} };
}

function normalizeClientName(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function normalizeManagerName(value) {
  return normalizeClientName(value) || '__default__';
}

async function loadClientStoreFromDisk() {
  try {
    const raw = await readFile(getClientStorePath(), 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return createEmptyClientStore();
    const byManager = parsed.byManager && typeof parsed.byManager === 'object' ? parsed.byManager : {};
    const next = createEmptyClientStore();

    Object.entries(byManager).forEach(([manager, list]) => {
      if (!Array.isArray(list)) return;
      next.byManager[manager] = [];
      const seen = new Set();
      list.forEach((item) => {
        const name = normalizeClientName(item);
        if (!name) return;
        const key = name.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        next.byManager[manager].push(name);
      });
    });

    return next;
  } catch {
    return createEmptyClientStore();
  }
}

async function saveClientStoreToDisk(store) {
  const filePath = getClientStorePath();
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(store, null, 2), 'utf8');
}

function normalizePresetName(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

async function loadPresetStoreFromDisk() {
  try {
    const raw = await readFile(getPresetStorePath(), 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return createEmptyPresetStore();
    const byManager = parsed.byManager && typeof parsed.byManager === 'object' ? parsed.byManager : {};
    const next = createEmptyPresetStore();

    Object.entries(byManager).forEach(([manager, list]) => {
      if (!Array.isArray(list)) return;
      const managerKey = normalizeManagerName(manager);
      next.byManager[managerKey] = [];
      const seen = new Set();

      list.forEach((item) => {
        const name = normalizePresetName(item?.name ?? item);
        if (!name) return;
        const key = name.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);

        next.byManager[managerKey].push({
          id: normalizePresetName(item?.id) || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name,
          data: item?.data && typeof item.data === 'object' ? item.data : {},
          createdAt: item?.createdAt || new Date().toISOString(),
          updatedAt: item?.updatedAt || item?.createdAt || new Date().toISOString(),
        });
      });
    });

    return next;
  } catch {
    return createEmptyPresetStore();
  }
}

async function savePresetStoreToDisk(store) {
  const filePath = getPresetStorePath();
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(store, null, 2), 'utf8');
}

async function upsertClientEntry(managerName, clientName) {
  const managerKey = normalizeManagerName(managerName);
  const name = normalizeClientName(clientName);
  if (!name) return { success: true, store: await loadClientStoreFromDisk(), added: false };

  const store = await loadClientStoreFromDisk();
  const list = Array.isArray(store.byManager[managerKey]) ? [...store.byManager[managerKey]] : [];
  const exists = list.some((item) => normalizeClientName(item).toLowerCase() === name.toLowerCase());

  if (!exists) {
    list.push(name);
    store.byManager[managerKey] = list;
    await saveClientStoreToDisk(store);
    return { success: true, store, added: true };
  }

  return { success: true, store, added: false };
}

function clonePresetData(data) {
  return JSON.parse(JSON.stringify(data || {}));
}

async function upsertPresetEntry(managerName, presetName, presetData) {
  const managerKey = normalizeManagerName(managerName);
  const name = normalizePresetName(presetName);
  if (!name) return { success: false, error: 'empty_name' };

  const store = await loadPresetStoreFromDisk();
  const list = Array.isArray(store.byManager[managerKey]) ? [...store.byManager[managerKey]] : [];
  const now = new Date().toISOString();
  const payload = clonePresetData(presetData);
  const existingIndex = list.findIndex((item) => normalizePresetName(item.name).toLowerCase() === name.toLowerCase());

  if (existingIndex >= 0) {
    const existing = list[existingIndex];
    list[existingIndex] = {
      ...existing,
      name,
      data: payload,
      updatedAt: now,
    };
  } else {
    list.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name,
      data: payload,
      createdAt: now,
      updatedAt: now,
    });
  }

  store.byManager[managerKey] = list;
  await savePresetStoreToDisk(store);
  return { success: true, store };
}

async function deletePresetEntry(presetId) {
  const store = await loadPresetStoreFromDisk();
  let removed = false;

  Object.entries(store.byManager || {}).forEach(([managerKey, list]) => {
    if (!Array.isArray(list)) return;
    const nextList = list.filter((item) => String(item?.id) !== String(presetId));
    if (nextList.length !== list.length) {
      removed = true;
      store.byManager[managerKey] = nextList;
    }
  });

  if (!removed) return { success: false, error: 'preset_not_found' };

  await savePresetStoreToDisk(store);
  return { success: true, store };
}

function formatDateTimeCell(date, time) {
  const dateText = date ? date.split('-').reverse().join('.') : 'вЂ”';
  return time ? `${dateText}\n${time}` : dateText;
}

function formatQuantityCell(value) {
  const normalized = String(value || '').replace(/\s+/g, '').trim();
  if (!normalized) return 'РІР‚вЂ”';
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return normalized;
  return parsed.toLocaleString('ru-RU').replace(/\u00A0/g, ' ');
}

function buildDeadlineCell(formData) {
  const subcontractWorks = Array.isArray(formData?.subcontractWorks) ? formData.subcontractWorks : [];
  const activeSubcontractWorks = subcontractWorks.filter((work) => work?.note?.trim() || work?.date || work?.time);

  if (activeSubcontractWorks.length === 0) {
    return formatDateTimeCell(formData.deadline, formData.deadlineTime);
  }

  const lines = [];
  activeSubcontractWorks.forEach((work, index) => {
    if (work?.note?.trim()) lines.push(work.note.trim());
    lines.push(formatDateTimeCell(work?.date, work?.time));
    if (index < activeSubcontractWorks.length - 1) lines.push('');
  });
  lines.push('');
  lines.push('Тираж:');
  lines.push(formatDateTimeCell(formData.deadline, formData.deadlineTime));
  return lines.join('\n');
}

// ТВОЙ ID ТАБЛИЦЫ
const SPREADSHEET_ID = '1TZkMbDMhx0XhK3Y-DOS4AgpbakmotaugXEPGKF_xLok'; 
const CONFIG_SHEET_TITLE = '__CONFIG__';
const CARD_STATS_SHEET_TITLE = '__CARD_STATS__';

// УНИВЕРСАЛЬНЫЙ ПУТЬ К КЛЮЧУ:
// Если программа собрана (.exe), она ищет ключ в папке рядом с .exe.
// Если запущена в режиме разработки, ищет в папке electron-app.
const KEY_PATH = app.isPackaged 
  ? path.join(process.resourcesPath, 'google-key.json') 
  : path.join(__dirname, 'google-key.json');

function normalizeSheetCell(value) {
  return String(value ?? '').trim();
}

function getRowCell(row, index) {
  return normalizeSheetCell(Array.isArray(row) ? row[index] : '');
}

function isRowAvailable(row, managerMarker) {
  const clientCell = getRowCell(row, 1);
  if (clientCell) return false;

  const markerCell = getRowCell(row, 25);
  if (!markerCell) return true;

  return !!managerMarker && markerCell === managerMarker;
}

function isReservedRowValid(rows, rowNumber, managerMarker) {
  const parsedRowNumber = Number.parseInt(String(rowNumber || ''), 10);
  if (!Number.isFinite(parsedRowNumber) || parsedRowNumber < 2) return false;

  const row = rows[parsedRowNumber - 1];
  if (!row) return false;
  if (getRowCell(row, 1)) return false;

  const markerCell = getRowCell(row, 25);
  return !!managerMarker && markerCell === managerMarker;
}

function findAvailableBlock(rows, managerMarker, blockSize, maxRows) {
  const upperBound = Math.max(Number(maxRows) || 0, rows.length, blockSize);
  const lastStart = Math.max(2, upperBound - blockSize + 1);

  for (let startRow = 2; startRow <= lastStart; startRow += 1) {
    let available = true;

    for (let offset = 0; offset < blockSize; offset += 1) {
      if (!isRowAvailable(rows[startRow - 1 + offset], managerMarker)) {
        available = false;
        break;
      }
    }

    if (available) return startRow;
  }

  return -1;
}

function resolveReservedRow(rows, reservedRowNumber, managerMarker) {
  if (!isReservedRowValid(rows, reservedRowNumber, managerMarker)) return -1;
  return Number.parseInt(String(reservedRowNumber), 10);
}

async function ensureSheetRowCount(sheets, sheetId, currentRowCount, requiredRowCount) {
  if (!sheetId || requiredRowCount <= currentRowCount) return;

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId: SPREADSHEET_ID,
    requestBody: {
      requests: [
        {
          appendDimension: {
            sheetId,
            dimension: 'ROWS',
            length: requiredRowCount - currentRowCount,
          },
        },
      ],
    },
  });
}

// Лист выбирается по году даты сдачи: база — из настроек справочников,
// год в её имени подменяется годом сдачи (2027 → «Печать_2027»).
async function resolveTargetSheet(sheets, baseSheetName, deadline) {
  const base = normalizeSheetCell(baseSheetName) || DEFAULT_SHEET_NAME;
  const metaResponse = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
  const allSheets = metaResponse.data.sheets || [];
  const targetSheet = getTargetSheetName(base, deadline);
  const sheetMeta = allSheets.find((sheet) => normalizeSheetCell(sheet?.properties?.title) === targetSheet);

  if (!sheetMeta) {
    return {
      error: `Лист «${targetSheet}» не найден в Google Таблице. Проверьте дату сдачи или создайте этот лист.`,
    };
  }

  return { targetSheet, sheetMeta };
}

function buildTextFormatRuns(text) {
  const base = { foregroundColorStyle: { rgbColor: { red: 0, green: 0, blue: 0 } }, bold: false };
  const events = [{ startIndex: 0, format: base }];
  const addMatches = (needle, format) => {
    const haystack = text.toLocaleLowerCase('ru-RU');
    const target = needle.toLocaleLowerCase('ru-RU');
    let index = haystack.indexOf(target);
    while (index !== -1) {
      events.push({ startIndex: index, format });
      events.push({ startIndex: index + needle.length, format: base });
      index = haystack.indexOf(target, index + needle.length);
    }
  };
  const addRegexMatches = (pattern, format) => {
    for (const match of text.matchAll(pattern)) {
      if (match.index == null) continue;
      events.push({ startIndex: match.index, format });
      events.push({ startIndex: match.index + match[0].length, format: base });
    }
  };
  addRegexMatches(/уф[- ]?лак[^,\n]*/gi, { foregroundColorStyle: { rgbColor: { red: 0.93, green: 0.43, blue: 0.08 } }, bold: true });
  addRegexMatches(/раскрой[^,\n]*/gi, { foregroundColorStyle: { rgbColor: { red: 0, green: 0, blue: 0 } }, bold: true });
  addMatches('основание', { foregroundColorStyle: { rgbColor: { red: 0, green: 0, blue: 0 } }, bold: true });
  addMatches('сетка', { foregroundColorStyle: { rgbColor: { red: 0, green: 0, blue: 0 } }, bold: true });
  addMatches('глянцевая', { foregroundColorStyle: { rgbColor: { red: 0, green: 0, blue: 0 } }, bold: true });
  addMatches('скругление углов', { foregroundColorStyle: { rgbColor: { red: 0, green: 0, blue: 0 } }, bold: true });
  const unique = new Map();
  events.sort((a, b) => a.startIndex - b.startIndex).forEach((event) => unique.set(event.startIndex, event));
  return [...unique.values()];
}

let mainWindow;
let latestUpdateState = null;
let updatePromptOpen = false;
let updateRestartPromptOpen = false;

function getUpdateWindow() {
  return mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined;
}

async function askToDownloadUpdate(info) {
  if (updatePromptOpen) return;
  updatePromptOpen = true;
  try {
    const win = getUpdateWindow();
    const result = await dialog.showMessageBox(win, {
      type: 'info',
      buttons: ['Загрузить', 'Позже'],
      defaultId: 0,
      cancelId: 1,
      title: 'Доступно обновление',
      message: `Найдена новая версия ${info.version}.`,
      detail: 'Хотите скачать и установить обновление сейчас?',
    });

    if (result.response === 0) {
      autoUpdater.downloadUpdate();
    }
  } finally {
    updatePromptOpen = false;
  }
}

async function askToRestartAfterDownload(info) {
  if (updateRestartPromptOpen) return;
  updateRestartPromptOpen = true;
  try {
    const win = getUpdateWindow();
    const result = await dialog.showMessageBox(win, {
      type: 'info',
      buttons: ['Перезапустить сейчас', 'Позже'],
      defaultId: 0,
      cancelId: 1,
      title: 'Обновление загружено',
      message: `Версия ${info.version} загружена.`,
      detail: 'Перезапустите приложение, чтобы завершить установку обновления.',
    });

    if (result.response === 0) {
      autoUpdater.quitAndInstall();
    }
  } finally {
    updateRestartPromptOpen = false;
  }
}

function setupAutoUpdater() {
  if (!app.isPackaged) return;

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;

  autoUpdater.on('update-available', (info) => {
    askToDownloadUpdate(info).catch((error) => console.error('Ошибка показа диалога обновления:', error));
  });

  autoUpdater.on('download-progress', (progress) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setProgressBar(progress.percent > 0 && progress.percent < 100 ? progress.percent / 100 : 0);
    }
  });

  autoUpdater.on('update-downloaded', (info) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setProgressBar(0);
    }
    askToRestartAfterDownload(info).catch((error) => console.error('Ошибка показа диалога перезапуска:', error));
  });

  autoUpdater.on('error', (error) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setProgressBar(0);
    }
    console.error('AutoUpdater error:', error);
  });
}

async function checkForAppUpdates() {
  if (!app.isPackaged) return;

  try {
    await autoUpdater.checkForUpdates();
  } catch (error) {
    console.error('Ошибка проверки обновлений:', error);
  }
}

function decodeHtmlEntities(text) {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function htmlToPlainText(text) {
  if (!text) return '';
  return decodeHtmlEntities(
    String(text)
      .replace(/<\s*br\s*\/?\s*>/gi, '\n')
      .replace(/<\/\s*p\s*>/gi, '\n\n')
      .replace(/<\/\s*li\s*>/gi, '\n')
      .replace(/<\s*li[^>]*>/gi, '• ')
      .replace(/<\/?[^>]+>/g, '')
  )
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeReleaseNotes(notes) {
  if (Array.isArray(notes)) {
    return notes
      .map((item) => (typeof item === 'string' ? item : item?.note || ''))
      .map((item) => htmlToPlainText(item))
      .filter(Boolean)
      .join('\n\n')
      .trim();
  }

  if (typeof notes === 'string') {
    return htmlToPlainText(notes);
  }

  return '';
}

function sendUpdateState(payload) {
  latestUpdateState = payload ? { ...payload } : null;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update-status', latestUpdateState);
  }
}

function clearUpdateProgress() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setProgressBar(-1);
  }
}

function setupVisualAutoUpdater() {
  if (!app.isPackaged) return;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;

  autoUpdater.on('checking-for-update', () => {
    sendUpdateState({ status: 'checking' });
  });

  autoUpdater.on('update-not-available', () => {
    sendUpdateState({ status: 'idle' });
    clearUpdateProgress();
  });

  autoUpdater.on('update-available', (info) => {
    sendUpdateState({
      status: 'available',
      version: info.version,
      releaseName: info.releaseName || '',
      notes: normalizeReleaseNotes(info.releaseNotes),
    });
  });

  autoUpdater.on('download-progress', (progress) => {
    clearUpdateProgress();
    if (mainWindow && !mainWindow.isDestroyed()) {
      const progressValue = progress.percent > 0 && progress.percent < 100 ? progress.percent / 100 : 0;
      mainWindow.setProgressBar(progressValue);
    }

    sendUpdateState({
      status: 'downloading',
      percent: progress.percent,
      transferred: progress.transferred,
      total: progress.total,
      bytesPerSecond: progress.bytesPerSecond,
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    clearUpdateProgress();
    sendUpdateState({
      status: 'downloaded',
      version: info.version,
      releaseName: info.releaseName || '',
      notes: normalizeReleaseNotes(info.releaseNotes),
    });
    // Force restart - no way to skip
    setTimeout(() => {
      autoUpdater.quitAndInstall();
    }, 3000);
  });

  autoUpdater.on('error', (error) => {
    clearUpdateProgress();
    sendUpdateState({
      status: 'error',
      error: error?.message || String(error),
    });
    console.error('AutoUpdater error:', error);
  });
}

function createSheetsClient() {
  const auth = new google.auth.GoogleAuth({
    keyFile: KEY_PATH,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });

  return google.sheets({ version: 'v4', auth });
}

async function getSpreadsheetMeta(sheets) {
  const response = await sheets.spreadsheets.get({ spreadsheetId: SPREADSHEET_ID });
  return response.data;
}

async function ensureConfigSheet(sheets) {
  const meta = await getSpreadsheetMeta(sheets);
  const existing = meta.sheets?.find((sheet) => sheet.properties?.title === CONFIG_SHEET_TITLE);
  if (existing?.properties?.sheetId) return existing.properties.sheetId;

  const batchResponse = await sheets.spreadsheets.batchUpdate({
    spreadsheetId: SPREADSHEET_ID,
    requestBody: {
      requests: [
        {
          addSheet: {
            properties: {
              title: CONFIG_SHEET_TITLE,
              hidden: true,
            },
          },
        },
      ],
    },
  });

  const addedSheet = batchResponse.data.replies?.[0]?.addSheet?.properties;
  return addedSheet?.sheetId;
}

async function loadCardStatsFromSheet(sheets) {
  const response = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `'${CARD_STATS_SHEET_TITLE}'!A:C`,
  });
  return aggregateCardStats(response.data.values || []);
}

async function recordCardStatOnSheet(sheets, managerName, imageName) {
  const meta = await getSpreadsheetMeta(sheets);
  const sheet = meta.sheets?.find((item) => item.properties?.title === CARD_STATS_SHEET_TITLE);
  if (!sheet) throw new Error(`Лист ${CARD_STATS_SHEET_TITLE} не найден`);

  const existing = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `'${CARD_STATS_SHEET_TITLE}'!A:C`,
  });
  const rows = existing.data.values || [];
  if (!rows.length) {
    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${CARD_STATS_SHEET_TITLE}'!A1:D1`,
      valueInputOption: 'RAW',
      requestBody: { values: [['Дата', 'Менеджер', 'Карточка / ИТОГО', 'Количество']] },
    });
  }

  // ВСЕ карточки пишутся построчно с именем менеджера — иначе их не привязать к альбому.
  // Старые строки «ИТОГО» (без менеджера) остаются как история и читаются в byImage.
  await sheets.spreadsheets.values.append({
    spreadsheetId: SPREADSHEET_ID,
    range: `'${CARD_STATS_SHEET_TITLE}'!A:C`,
    valueInputOption: 'USER_ENTERED',
    insertDataOption: 'INSERT_ROWS',
    requestBody: { values: [buildCardStatRow({ managerName, imageName })] },
  });
  return loadCardStatsFromSheet(sheets);
}

function resolvePreferredDirectory(link) {
  if (!link || typeof link !== 'string') return null;

  const value = link.trim().replace(/^["']+|["']+$/g, '');
  if (!value) return null;

  let candidate = null;

  if (value.startsWith('file://')) {
    try {
      candidate = fileURLToPath(value);
    } catch {
      return null;
    }
  } else if (/^[a-zA-Z]:[\\/]/.test(value) || /^\\\\/.test(value)) {
    candidate = path.normalize(value);
  } else {
    return null;
  }

  try {
    if (existsSync(candidate)) {
      const stats = statSync(candidate);
      return stats.isDirectory() ? candidate : path.dirname(candidate);
    }

    const dirname = path.dirname(candidate);
    if (dirname && dirname !== candidate && existsSync(dirname) && statSync(dirname).isDirectory()) {
      return dirname;
    }
  } catch {
    return null;
  }

  return null;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200, height: 900,
    icon: path.join(__dirname, '../build/icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // МАГИЯ СБОРКИ: проверяем, запаковано ли приложение
  if (app.isPackaged) {
    // В собранном .exe грузим статический файл из папки dist
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  } else {
    // В режиме разработки грузим с локального сервера Vite
    mainWindow.loadURL('http://localhost:5173');
  }
  mainWindow.webContents.on('did-finish-load', () => {
    if (latestUpdateState) {
      mainWindow.webContents.send('update-status', latestUpdateState);
    }
  });

  Menu.setApplicationMenu(null);
  mainWindow.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    console.log(`[renderer:${level}] ${message} (${sourceId}:${line})`);
  });
  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    console.error('Renderer load failed:', errorCode, errorDescription, validatedURL);
  });
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('Renderer process gone:', details);
  });
}

app.whenReady().then(() => {
  createWindow();
  setupVisualAutoUpdater();
  if (app.isPackaged) {
    setTimeout(() => {
      checkForAppUpdates();
    }, 1500);
  }
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

ipcMain.handle('download-update', async () => {
  try {
    await autoUpdater.downloadUpdate();
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('install-update', async () => {
  try {
    autoUpdater.quitAndInstall();
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('save-txt', async (event, { text, filename, preferredDir }) => {
  try {
    const resolvedDir = resolvePreferredDirectory(preferredDir);
    if (resolvedDir) {
      const targetPath = path.join(resolvedDir, filename);
      await writeFile(targetPath, `﻿${text}`, 'utf8');
      return { success: true, filePath: targetPath, autoSaved: true };
    }

    const saveResult = await dialog.showSaveDialog(mainWindow, {
      title: 'Сохранить ТЗ',
      defaultPath: filename,
      filters: [{ name: 'Text Files', extensions: ['txt'] }],
      properties: ['createDirectory', 'showOverwriteConfirmation'],
    });

    if (saveResult.canceled || !saveResult.filePath) {
      return { success: false, canceled: true };
    }

    await writeFile(saveResult.filePath, `﻿${text}`, 'utf8');
    return { success: true, filePath: saveResult.filePath, autoSaved: false };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('load-config-sheet', async () => {
  try {
    const sheets = createSheetsClient();
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${CONFIG_SHEET_TITLE}'!A:B`,
    });

    const rows = response.data.values || [];
    const jsonRow = rows.find((row) => row[0] === 'dicts_json');
    const versionRow = rows.find((row) => row[0] === 'app_version');
    const rawJson = jsonRow?.[1] ?? rows[0]?.[0] ?? '';

    if (!rawJson?.trim()) {
      return { success: true, hasConfig: false };
    }

    return {
      success: true,
      hasConfig: true,
      config: JSON.parse(rawJson),
      appVersion: versionRow?.[1] || null,
    };
  } catch (error) {
    if (String(error?.message || '').includes('Unable to parse range')) {
      return { success: true, hasConfig: false };
    }
    return { success: false, error: error.message };
  }
});

ipcMain.handle('save-config-sheet', async (event, { config, appVersion }) => {
  try {
    const sheets = createSheetsClient();
    await ensureConfigSheet(sheets);

    const payload = JSON.stringify(config);
    const updatedAt = new Date().toISOString();
    const resolvedAppVersion = String(appVersion || '').trim() || null;

    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${CONFIG_SHEET_TITLE}'!A1:B4`,
      valueInputOption: 'RAW',
      requestBody: {
        values: [
          ['dicts_json', payload],
          ['updated_at', updatedAt],
          ['source', 'desktop_app'],
          ['app_version', resolvedAppVersion],
        ],
      },
    });

    return { success: true, updatedAt, appVersion: resolvedAppVersion };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('load-card-stats', async () => {
  try {
    const sheets = createSheetsClient();
    return { success: true, stats: await loadCardStatsFromSheet(sheets) };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('record-card-stat', async (event, { managerName, imageName }) => {
  try {
    const sheets = createSheetsClient();
    return { success: true, stats: await recordCardStatOnSheet(sheets, managerName, imageName) };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('load-client-store', async () => {
  try {
    const store = await loadClientStoreFromDisk();
    return { success: true, store };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('save-client-entry', async (event, { managerName, clientName }) => {
  try {
    return await upsertClientEntry(managerName, clientName);
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('load-preset-store', async () => {
  try {
    const store = await loadPresetStoreFromDisk();
    return { success: true, store };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('save-preset-entry', async (event, { managerName, presetName, presetData }) => {
  try {
    return await upsertPresetEntry(managerName, presetName, presetData);
  } catch (error) {
    return { success: false, error: error.message };
  }
});

ipcMain.handle('delete-preset-entry', async (event, { presetId }) => {
  try {
    return await deletePresetEntry(presetId);
  } catch (error) {
    return { success: false, error: error.message };
  }
});

// ── Вкладка «Мониторинг»: чтение заявок и отмена своей заявки ────────────────
// Отмена НЕ удаляет строку (иначе нумерация и статусы съезжают), а очищает
// её содержимое B:Z и возвращает Y = «не в работе». Номер в A остаётся.
const MONITOR_COL_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

async function paintMonitorRowWhite(sheets, sheetId, rowNumber) {
  const WHITE = { red: 1, green: 1, blue: 1 };
  try {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: SPREADSHEET_ID,
      requestBody: {
        requests: [
          {
            repeatCell: {
              range: { sheetId, startRowIndex: rowNumber - 1, endRowIndex: rowNumber, startColumnIndex: 0, endColumnIndex: MONITOR_COL_LETTERS.length },
              cell: { userEnteredFormat: { backgroundColor: WHITE } },
              fields: 'userEnteredFormat.backgroundColor',
            },
          },
        ],
      },
    });
    return [];
  } catch {
    const skipped = [];
    for (let col = 0; col < MONITOR_COL_LETTERS.length; col += 1) {
      try {
        await sheets.spreadsheets.batchUpdate({
          spreadsheetId: SPREADSHEET_ID,
          requestBody: {
            requests: [
              {
                repeatCell: {
                  range: { sheetId, startRowIndex: rowNumber - 1, endRowIndex: rowNumber, startColumnIndex: col, endColumnIndex: col + 1 },
                  cell: { userEnteredFormat: { backgroundColor: WHITE } },
                  fields: 'userEnteredFormat.backgroundColor',
                },
              },
            ],
          },
        });
      } catch {
        skipped.push(MONITOR_COL_LETTERS[col]);
      }
    }
    return skipped;
  }
}

async function clearMonitorStatus(sheets, sheetTitle, rowNumber) {
  try {
    const existing = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${orderMonitor.STATUS_SHEET_TITLE}'!A2:D`,
    });
    const rows = existing.data.values || [];
    const index = rows.findIndex((item) => Number.parseInt(String(item?.[0] ?? '').trim(), 10) === rowNumber
      && ((String(item?.[3] ?? '').trim() || orderMonitor.BASE_SHEET_TITLE) === sheetTitle));
    if (index === -1) return;
    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${orderMonitor.STATUS_SHEET_TITLE}'!A${index + 2}:D${index + 2}`,
      valueInputOption: 'RAW',
      requestBody: { values: [['', '', '', '']] },
    });
  } catch {
    // Служебного листа статусов ещё нет — чистить нечего.
  }
}

ipcMain.handle('load-monitored-orders', async (event, payload) => {
  try {
    const sheets = createSheetsClient();
    const meta = await getSpreadsheetMeta(sheets);
    const available = (meta.sheets || [])
      .map((item) => normalizeSheetCell(item?.properties?.title))
      .filter(Boolean);
    const requestedBase = normalizeSheetCell(payload?.baseSheetName);
    const titles = orderMonitor.getMonitorSheetTitles(available, requestedBase || DEFAULT_SHEET_NAME)
      .filter((title) => available.includes(title));

    if (!titles.length) {
      return { success: false, error: 'В Google Таблице не найдены листы заявок «Печать_ГГГГ».' };
    }

    const hasStatusSheet = available.includes(orderMonitor.STATUS_SHEET_TITLE);
    const ranges = titles.map((title) => `'${title}'!A:Y`);
    if (hasStatusSheet) ranges.push(`'${orderMonitor.STATUS_SHEET_TITLE}'!A2:D`);

    const result = await sheets.spreadsheets.values.batchGet({ spreadsheetId: SPREADSHEET_ID, ranges });
    const valueRanges = result.data.valueRanges || [];
    const sheetRows = titles.map((title, index) => ({ title, rows: valueRanges[index]?.values || [] }));
    const statusRows = hasStatusSheet ? (valueRanges[titles.length]?.values || []) : [];
    const orders = orderMonitor.buildMonitoredOrders({ sheets: sheetRows, statusRows });
    const activeCount = orders.filter((order) => !order.completed).length;

    // Отдаём ВСЕ заявки один раз при открытии вкладки: период истории и поиск
    // считаются в окне (renderer), поэтому смена периода не перечитывает таблицу.
    return {
      success: true,
      orders,
      sheets: titles,
      counts: { active: activeCount, completed: orders.length - activeCount },
      loadedAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error('load-monitored-orders error:', error.message);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('cancel-order', async (event, payload) => {
  // Валидация до обращения к Sheets: заявку можно отменить только на листе
  // заявок и только свою (по столбцу K «Менеджер»).
  const sheetTitle = normalizeSheetCell(payload?.sheet);
  const orderNumber = normalizeSheetCell(payload?.orderNumber);
  const managerName = normalizeSheetCell(payload?.managerName);
  const rowNumber = Number.parseInt(String(payload?.rowNumber ?? ''), 10);

  if (!sheetTitle || !orderMonitor.YEAR_SHEET_RE.test(sheetTitle)) {
    return { success: false, error: 'Не удалось определить лист заявки.' };
  }
  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    return { success: false, error: 'Неверный номер строки заявки.' };
  }
  if (!orderNumber) {
    return { success: false, error: 'Не указан номер заявки.' };
  }
  if (!managerName) {
    return { success: false, error: 'Сначала выберите менеджера — отменить можно только свою заявку.' };
  }

  try {
    const sheets = createSheetsClient();
    const meta = await getSpreadsheetMeta(sheets);
    const sheetMeta = (meta.sheets || []).find((item) => normalizeSheetCell(item?.properties?.title) === sheetTitle);
    if (!sheetMeta) {
      return { success: false, error: `Лист «${sheetTitle}» не найден в Google Таблице.` };
    }
    const sheetId = sheetMeta.properties?.sheetId;

    const current = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${sheetTitle}'!A${rowNumber}:Y${rowNumber}`,
    });
    const row = current.data.values?.[0] || [];
    const currentOrderNumber = normalizeSheetCell(row[0]);
    const currentManager = normalizeSheetCell(row[10]);
    const currentStatus = normalizeSheetCell(row[24]);
    const currentTz = normalizeSheetCell(row[4]);

    if (currentOrderNumber !== orderNumber) {
      return { success: false, error: 'Заявка изменилась или строка уже занята другой заявкой. Обновите список.' };
    }
    if (!orderMonitor.isOwnOrder({ manager: currentManager }, managerName)) {
      return { success: false, error: 'Отменить можно только свою заявку.' };
    }
    if (currentStatus === 'Готово') {
      return { success: false, error: 'Заявка уже завершена — отменить её нельзя.' };
    }
    if (!currentTz && currentStatus === orderMonitor.CANCELLED_STATUS_LABEL) {
      return { success: false, error: 'Заявка уже отменена. Обновите список.' };
    }

    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${sheetTitle}'!B${rowNumber}:Z${rowNumber}`,
      valueInputOption: 'RAW',
      requestBody: { values: [orderMonitor.buildCancelledRowValues()] },
    });

    const skipped = sheetId === undefined || sheetId === null
      ? []
      : await paintMonitorRowWhite(sheets, sheetId, rowNumber);
    await clearMonitorStatus(sheets, sheetTitle, rowNumber);

    const warning = skipped.length
      ? `Заявка отменена. Не удалось покрасить защищённые столбцы: ${skipped.join(', ')}`
      : '';
    return { success: true, sheet: sheetTitle, rowNumber, warning };
  } catch (error) {
    console.error('cancel-order error:', error.message);
    return { success: false, error: error.message };
  }
});

// ── Редактирование заявок менеджерами ─────────────────────────────────────────
// Полные параметры формы заявки сохраняются в скрытом служебном листе
// __ORDER_DATA__ (A лист, B строка, C заявка, D тип, E JSON, F обновлено).
// При правке заявки обновляются: столбцы B/D/E/K основного листа, снимок
// параметров и текстовый файл ТЗ в папке заказа. Статус (Y), печатник (J),
// заливка и поля печатника (F–I) НЕ трогаются.
const ORDER_DATA_SHEET_TITLE = '__ORDER_DATA__';
const ORDER_DATA_HEADERS = ['Лист', 'Строка', 'Заявка', 'Тип', 'Данные', 'Обновлено'];

async function ensureOrderDataSheet(sheets) {
  const meta = await getSpreadsheetMeta(sheets);
  const existing = (meta.sheets || []).find((item) => normalizeSheetCell(item?.properties?.title) === ORDER_DATA_SHEET_TITLE);
  if (existing) return existing.properties?.sheetId;

  const batchResponse = await sheets.spreadsheets.batchUpdate({
    spreadsheetId: SPREADSHEET_ID,
    requestBody: {
      requests: [
        {
          addSheet: {
            properties: {
              title: ORDER_DATA_SHEET_TITLE,
              hidden: true,
              gridProperties: { rowCount: 20000, columnCount: 6 },
            },
          },
        },
      ],
    },
  });
  await sheets.spreadsheets.values.update({
    spreadsheetId: SPREADSHEET_ID,
    range: `'${ORDER_DATA_SHEET_TITLE}'!A1:F1`,
    valueInputOption: 'RAW',
    requestBody: { values: [ORDER_DATA_HEADERS] },
  });
  return batchResponse.data.replies?.[0]?.addSheet?.properties?.sheetId;
}

async function saveOrderSnapshot(sheets, { sheet, rowNumber, orderNumber, kind, data }) {
  try {
    await ensureOrderDataSheet(sheets);
    const existing = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${ORDER_DATA_SHEET_TITLE}'!A:C`,
    });
    const rows = existing.data.values || [];
    const index = rows.findIndex((row, rowIndex) => rowIndex > 0
      && normalizeSheetCell(row?.[0]) === sheet
      && Number.parseInt(String(row?.[1] ?? '').trim(), 10) === rowNumber
      && normalizeSheetCell(row?.[2]) === orderNumber);
    const payload = JSON.stringify(data ?? {});
    if (payload.length > 49000) throw new Error('Параметры заявки слишком большие для сохранения');
    const updatedAt = new Date().toISOString();

    if (index === -1) {
      await sheets.spreadsheets.values.append({
        spreadsheetId: SPREADSHEET_ID,
        range: `'${ORDER_DATA_SHEET_TITLE}'!A:F`,
        valueInputOption: 'RAW',
        insertDataOption: 'INSERT_ROWS',
        requestBody: { values: [[sheet, String(rowNumber), orderNumber, kind, payload, updatedAt]] },
      });
    } else {
      await sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: `'${ORDER_DATA_SHEET_TITLE}'!D${index + 1}:F${index + 1}`,
        valueInputOption: 'RAW',
        requestBody: { values: [[kind, payload, updatedAt]] },
      });
    }
    return { success: true };
  } catch (error) {
    console.error('saveOrderSnapshot error:', error.message);
    return { success: false, error: error.message };
  }
}

async function loadOrderSnapshot(sheets, sheet, rowNumber, orderNumber) {
  try {
    const meta = await getSpreadsheetMeta(sheets);
    const hasSheet = (meta.sheets || []).some((item) => normalizeSheetCell(item?.properties?.title) === ORDER_DATA_SHEET_TITLE);
    if (!hasSheet) return { success: true, found: false };

    const existing = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${ORDER_DATA_SHEET_TITLE}'!A:C`,
    });
    const rows = existing.data.values || [];
    let index = -1;
    for (let i = rows.length - 1; i > 0; i -= 1) {
      if (normalizeSheetCell(rows[i]?.[0]) === sheet
        && Number.parseInt(String(rows[i]?.[1] ?? '').trim(), 10) === rowNumber
        && normalizeSheetCell(rows[i]?.[2]) === orderNumber) {
        index = i;
        break;
      }
    }
    if (index === -1) return { success: true, found: false };

    const snapshotRow = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${ORDER_DATA_SHEET_TITLE}'!D${index + 1}:F${index + 1}`,
    });
    const values = snapshotRow.data.values?.[0] || [];
    let data = null;
    try {
      data = JSON.parse(values[1] || '{}');
    } catch {
      data = null;
    }
    if (!data || typeof data !== 'object') return { success: true, found: false };
    return {
      success: true,
      found: true,
      kind: normalizeSheetCell(values[0]) === 'ads' ? 'ads' : 'form',
      data,
      updatedAt: normalizeSheetCell(values[2]),
    };
  } catch (error) {
    console.error('loadOrderSnapshot error:', error.message);
    return { success: false, error: error.message };
  }
}

function validateOrderEditPayload(payload) {
  const sheetTitle = normalizeSheetCell(payload?.sheet);
  const orderNumber = normalizeSheetCell(payload?.orderNumber);
  const managerName = normalizeSheetCell(payload?.managerName);
  const rowNumber = Number.parseInt(String(payload?.rowNumber ?? ''), 10);
  if (!sheetTitle || !orderMonitor.YEAR_SHEET_RE.test(sheetTitle)) return { error: 'Не удалось определить лист заявки.' };
  if (!Number.isInteger(rowNumber) || rowNumber < 2) return { error: 'Неверный номер строки заявки.' };
  if (!orderNumber) return { error: 'Не указан номер заявки.' };
  if (!managerName) return { error: 'Сначала выберите менеджера — изменять можно только свою заявку.' };
  return { sheetTitle, orderNumber, managerName, rowNumber };
}

async function resolveEditableOrder(sheets, validated) {
  const meta = await getSpreadsheetMeta(sheets);
  const sheetMeta = (meta.sheets || []).find((item) => normalizeSheetCell(item?.properties?.title) === validated.sheetTitle);
  if (!sheetMeta) return { error: `Лист «${validated.sheetTitle}» не найден в Google Таблице.` };

  const current = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: `'${validated.sheetTitle}'!A${validated.rowNumber}:Y${validated.rowNumber}`,
  });
  const row = current.data.values?.[0] || [];
  const currentOrder = normalizeSheetCell(row[0]);
  const currentManager = normalizeSheetCell(row[10]);
  const currentStatus = normalizeSheetCell(row[24]);

  if (currentOrder !== validated.orderNumber) {
    return { error: 'Заявка изменилась или строка уже занята другой заявкой. Обновите список.' };
  }
  if (!orderMonitor.isOwnOrder({ manager: currentManager }, validated.managerName)) {
    return { error: 'Изменять можно только свою заявку.' };
  }
  if (currentStatus === 'Готово') {
    return { error: 'Завершённую заявку изменять нельзя.' };
  }
  if (!normalizeSheetCell(row[4]) && currentStatus === orderMonitor.CANCELLED_STATUS_LABEL) {
    return { error: 'Заявка уже отменена. Обновите список.' };
  }
  return { meta, sheetMeta, row };
}

function extractFolderFromTzCell(text) {
  const lines = String(text || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  for (const line of lines) {
    const directory = resolvePreferredDirectory(line);
    if (directory) return directory;
  }
  return null;
}

async function updateOrderTzFile(preferredDir, orderNumber, tzText) {
  const directory = resolvePreferredDirectory(preferredDir);
  if (!directory) return { saved: false, files: [], error: 'папка заказа не найдена или недоступна' };
  if (!String(tzText ?? '').trim()) return { saved: false, files: [], error: 'пустой текст ТЗ' };
  try {
    const result = await orderFiles.writeOrderTzFiles(directory, orderNumber, tzText);
    return { saved: true, files: result.files, created: result.created };
  } catch (error) {
    return { saved: false, files: [], error: error.message };
  }
}

ipcMain.handle('load-order-data', async (event, payload) => {
  const validated = validateOrderEditPayload(payload);
  if (validated.error) return { success: false, error: validated.error };
  try {
    const sheets = createSheetsClient();
    const verified = await resolveEditableOrder(sheets, validated);
    if (verified.error) return { success: false, error: verified.error };
    return await loadOrderSnapshot(sheets, validated.sheetTitle, validated.rowNumber, validated.orderNumber);
  } catch (error) {
    console.error('load-order-data error:', error.message);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('update-order', async (event, payload) => {
  const validated = validateOrderEditPayload(payload);
  if (validated.error) return { success: false, error: validated.error };
  const kind = payload?.kind === 'ads' ? 'ads' : 'form';
  const data = payload?.data;
  if (!data || typeof data !== 'object') return { success: false, error: 'Нет данных заявки для сохранения.' };

  try {
    const sheets = createSheetsClient();
    const verified = await resolveEditableOrder(sheets, validated);
    if (verified.error) return { success: false, error: verified.error };
    const sheetId = verified.sheetMeta?.properties?.sheetId;
    if (sheetId === undefined || sheetId === null) return { success: false, error: 'Не удалось определить лист заявки.' };

    const shortTz = String(payload.shortTz ?? '').trim();
    const columnE = kind === 'ads'
      ? shortTz
      : [
          String(data.fileLink ?? '').trim(),
          shortTz,
          `Тираж : ${data.quantity ? `${formatQuantityCell(data.quantity)} экз.` : '—'}`,
        ].filter(Boolean).join('\n\n');
    const deadlineCell = buildDeadlineCell(data);
    const clientCell = String(data.clientName ?? '').trim();
    const managerCell = normalizeSheetCell(data.managerName);

    // Пометка об изменении — в столбец X (23-й индекс) рядом со статусом Y;
    // столбцы L/M содержат исторические данные, X..W свободны в обоих листах.
    const editMarkLine = orderDiff.buildEditMarkLine(payload?.changes || [], new Date());
    const editMarkCell = orderDiff.mergeEditMark(verified.row[23], editMarkLine);

    const rowIndex = validated.rowNumber - 1;
    const requests = [
      {
        updateCells: {
          start: { sheetId, rowIndex, columnIndex: 1 },
          rows: [{ values: [{ userEnteredValue: { stringValue: clientCell } }] }],
          fields: 'userEnteredValue',
        },
      },
      {
        updateCells: {
          start: { sheetId, rowIndex, columnIndex: 3 },
          rows: [{ values: [{ userEnteredValue: { stringValue: deadlineCell } }] }],
          fields: 'userEnteredValue',
        },
      },
      {
        updateCells: {
          start: { sheetId, rowIndex, columnIndex: 4 },
          rows: [{ values: [{ userEnteredValue: { stringValue: columnE }, textFormatRuns: buildTextFormatRuns(columnE) }] }],
          fields: 'userEnteredValue,textFormatRuns',
        },
      },
      {
        updateCells: {
          start: { sheetId, rowIndex, columnIndex: 10 },
          rows: [{ values: [{ userEnteredValue: { stringValue: managerCell } }] }],
          fields: 'userEnteredValue',
        },
      },
      {
        updateCells: {
          start: { sheetId, rowIndex, columnIndex: 23 },
          rows: [{ values: [{ userEnteredValue: { stringValue: editMarkCell } }] }],
          fields: 'userEnteredValue',
        },
      },
      {
        updateCells: {
          start: { sheetId, rowIndex: 0, columnIndex: 23 },
          rows: [{ values: [{ userEnteredValue: { stringValue: 'Изменения' } }] }],
          fields: 'userEnteredValue',
        },
      },
    ];
    await sheets.spreadsheets.batchUpdate({ spreadsheetId: SPREADSHEET_ID, requestBody: { requests } });

    const snapshotResult = await saveOrderSnapshot(sheets, {
      sheet: validated.sheetTitle,
      rowNumber: validated.rowNumber,
      orderNumber: validated.orderNumber,
      kind,
      data: { ...data, orderNumber: validated.orderNumber },
    });

    let tzResult = { saved: false, files: [], error: '' };
    if (kind === 'form' && String(payload.tzText ?? '').trim()) {
      tzResult = await updateOrderTzFile(payload.preferredDir || data.fileLink, validated.orderNumber, payload.tzText);
    }

    const warnings = [];
    if (!snapshotResult.success) warnings.push(`не удалось сохранить параметры для будущих правок: ${snapshotResult.error}`);
    if (kind === 'form' && !tzResult.saved) warnings.push(`файл ТЗ в папке не обновлён: ${tzResult.error || 'папка недоступна'}`);

    return {
      success: true,
      tzSaved: tzResult.saved,
      tzFiles: tzResult.files || [],
      editMark: editMarkCell,
      warning: warnings.join('; '),
    };
  } catch (error) {
    console.error('update-order error:', error.message);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('load-legacy-order-text', async (event, payload) => {
  const validated = validateOrderEditPayload(payload);
  if (validated.error) return { success: false, error: validated.error };
  try {
    const sheets = createSheetsClient();
    const verified = await resolveEditableOrder(sheets, validated);
    if (verified.error) return { success: false, error: verified.error };

    const shortTz = String(verified.row[4] ?? '');
    const directory = extractFolderFromTzCell(shortTz);
    let fullTz = '';
    let fileName = '';
    if (directory) {
      try {
        const best = await orderFiles.readBestOrderTzFile(directory, validated.orderNumber);
        if (best) {
          fullTz = best.text;
          fileName = best.fileName;
        }
      } catch {
        // файл не прочитался — отдаём пустое полное ТЗ
      }
    }
    return { success: true, shortTz, fullTz, fileName, folder: directory || '' };
  } catch (error) {
    console.error('load-legacy-order-text error:', error.message);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('save-legacy-order-text', async (event, payload) => {
  const validated = validateOrderEditPayload(payload);
  if (validated.error) return { success: false, error: validated.error };
  const shortTz = String(payload?.shortTz ?? '');
  const fullTz = String(payload?.fullTz ?? '');
  if (!shortTz.trim()) return { success: false, error: 'Краткое ТЗ не может быть пустым.' };

  try {
    const sheets = createSheetsClient();
    const verified = await resolveEditableOrder(sheets, validated);
    if (verified.error) return { success: false, error: verified.error };
    const sheetId = verified.sheetMeta?.properties?.sheetId;
    if (sheetId === undefined || sheetId === null) return { success: false, error: 'Не удалось определить лист заявки.' };

    const oldShortTz = String(verified.row[4] ?? '');
    const directory = resolvePreferredDirectory(payload?.preferredDir) || extractFolderFromTzCell(oldShortTz);
    let oldFullTz = '';
    if (directory) {
      try {
        const best = await orderFiles.readBestOrderTzFile(directory, validated.orderNumber);
        oldFullTz = best?.text || '';
      } catch {
        oldFullTz = '';
      }
    }
    const changes = [];
    const pushChanges = (list) => list.forEach((item) => { if (item && !changes.includes(item)) changes.push(item); });
    pushChanges(orderDiff.diffOrderTexts(oldShortTz, shortTz));
    if (oldFullTz && fullTz.trim()) pushChanges(orderDiff.diffOrderTexts(oldFullTz, fullTz));
    const editMarkLine = orderDiff.buildEditMarkLine(changes, new Date());
    const editMarkCell = orderDiff.mergeEditMark(verified.row[23], editMarkLine);

    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: SPREADSHEET_ID,
      requestBody: {
        requests: [
          {
            updateCells: {
              start: { sheetId, rowIndex: validated.rowNumber - 1, columnIndex: 4 },
              rows: [{ values: [{ userEnteredValue: { stringValue: shortTz }, textFormatRuns: buildTextFormatRuns(shortTz) }] }],
              fields: 'userEnteredValue,textFormatRuns',
            },
          },
          {
            updateCells: {
              start: { sheetId, rowIndex: validated.rowNumber - 1, columnIndex: 23 },
              rows: [{ values: [{ userEnteredValue: { stringValue: editMarkCell } }] }],
              fields: 'userEnteredValue',
            },
          },
          {
            updateCells: {
              start: { sheetId, rowIndex: 0, columnIndex: 23 },
              rows: [{ values: [{ userEnteredValue: { stringValue: 'Изменения' } }] }],
              fields: 'userEnteredValue',
            },
          },
        ],
      },
    });

    let tzResult = { saved: false, files: [], error: '' };
    if (fullTz.trim()) {
      if (directory) {
        try {
          const written = await orderFiles.writeOrderTzFiles(directory, validated.orderNumber, fullTz);
          tzResult = { saved: true, files: written.files, error: '' };
        } catch (error) {
          tzResult = { saved: false, files: [], error: error.message };
        }
      } else {
        tzResult = { saved: false, files: [], error: 'папка заказа не найдена или недоступна' };
      }
    }

    const warning = fullTz.trim() && !tzResult.saved
      ? `Таблица обновлена, но файл ТЗ в папке не обновлён: ${tzResult.error}`
      : '';
    return { success: true, tzSaved: tzResult.saved, tzFiles: tzResult.files || [], editMark: editMarkCell, warning };
  } catch (error) {
    console.error('save-legacy-order-text error:', error.message);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('reserve-row', async (event, { kind, formData, adData, sheetName, managerMarker, reservedRowNumber }) => {
  try {
    const sheets = createSheetsClient();
    const normalizedManagerMarker = normalizeSheetCell(managerMarker);

    if (!normalizedManagerMarker) {
      return { success: false, error: 'Сначала выберите менеджера.' };
    }

    const deadline = kind === 'ads' ? adData?.deadline : formData?.deadline;
    const resolved = await resolveTargetSheet(sheets, sheetName, deadline);
    if (resolved.error) {
      return { success: false, error: resolved.error };
    }

    const targetSheet = resolved.targetSheet;
    const sheetId = resolved.sheetMeta?.properties?.sheetId;
    const readResponse = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${targetSheet}'!A:Z`,
    });
    let sheetRowCount = resolved.sheetMeta?.properties?.gridProperties?.rowCount || readResponse.data.values?.length || 0;
    let rows = readResponse.data.values || [];

    let rowNumber = resolveReservedRow(rows, reservedRowNumber, normalizedManagerMarker);
    if (rowNumber <= 0) {
      rowNumber = findAvailableBlock(rows, normalizedManagerMarker, 1, sheetRowCount);
    }
    if (rowNumber <= 0) {
      rowNumber = Math.max(sheetRowCount + 1, 2);
    }

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await ensureSheetRowCount(sheets, sheetId, sheetRowCount, rowNumber);
      const checkResponse = await sheets.spreadsheets.values.get({
        spreadsheetId: SPREADSHEET_ID,
        range: `'${targetSheet}'!B${rowNumber}:Z${rowNumber}`,
      });
      const currentRow = checkResponse.data.values?.[0] || [];
      const currentClientCell = normalizeSheetCell(currentRow[0] || '');
      const currentMarkerCell = normalizeSheetCell(currentRow[24] || '');

      if (!currentClientCell && (!currentMarkerCell || currentMarkerCell === normalizedManagerMarker)) {
        break;
      }

      const refreshed = await sheets.spreadsheets.values.get({
        spreadsheetId: SPREADSHEET_ID,
        range: `'${targetSheet}'!A:Z`,
      });
      rows = refreshed.data.values || [];
      sheetRowCount = resolved.sheetMeta?.properties?.gridProperties?.rowCount || refreshed.data.values?.length || sheetRowCount;
      rowNumber = findAvailableBlock(rows, normalizedManagerMarker, 1, sheetRowCount);
      if (rowNumber <= 0) {
        rowNumber = Math.max(sheetRowCount + 1, 2);
      }
    }

    const orderNumberFromA = normalizeSheetCell(rows[rowNumber - 1] ? rows[rowNumber - 1][0] : '') || String(rowNumber);

    if (normalizedManagerMarker) {
      await sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: `'${targetSheet}'!Z${rowNumber}`,
        valueInputOption: 'RAW',
        requestBody: { values: [[normalizedManagerMarker]] },
      });
    }

    return { success: true, rowNumber, orderNumber: orderNumberFromA, sheetName: targetSheet };
  } catch (error) {
    console.error('reserve-row error:', error.message);
    return { success: false, error: error.message };
  }
});

ipcMain.handle('send-to-sheet', async (event, { kind, formData, adData, shortTz, sheetName, managerMarker, reservedRowNumber, reservedManagerMarker, reservedSheetName }) => {
  try {
    const sheets = createSheetsClient();
    const isAds = kind === 'ads';
    const sourceData = isAds ? (adData || {}) : (formData || {});
    const normalizedManagerMarker = normalizeSheetCell(managerMarker);
    const normalizedReservedMarker = normalizeSheetCell(reservedManagerMarker || managerMarker);
    const normalizedReservedSheet = normalizeSheetCell(reservedSheetName);

    const resolved = await resolveTargetSheet(sheets, sheetName, sourceData.deadline);
    if (resolved.error) {
      return { success: false, error: resolved.error };
    }

    const targetSheet = resolved.targetSheet;
    const sheetId = resolved.sheetMeta?.properties?.sheetId;
    const readResponse = await sheets.spreadsheets.values.get({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${targetSheet}'!A:Z`,
    });
    const sheetRowCount = resolved.sheetMeta?.properties?.gridProperties?.rowCount || readResponse.data.values?.length || 0;

    const rows = readResponse.data.values || [];
    const totalRowsRequested = Math.max(0, Number.parseInt(String(sourceData?.cellBooking || '').replace(/[^\d]/g, ''), 10) || 0);
    const reservationCount = totalRowsRequested > 0 ? Math.max(0, totalRowsRequested - 1) : 0;
    const blockSize = totalRowsRequested > 0 ? totalRowsRequested : 1;
    const reservedRow = normalizedReservedSheet && normalizedReservedSheet !== targetSheet
      ? -1
      : resolveReservedRow(rows, reservedRowNumber, normalizedReservedMarker);
    const foundRowNumber = reservedRow > 0 ? reservedRow : findAvailableBlock(rows, normalizedManagerMarker, blockSize, sheetRowCount);
    const rowNumber = foundRowNumber > 0 ? foundRowNumber : Math.max(sheetRowCount + 1, 2);
    const requiredRowCount = rowNumber + blockSize - 1;
    const existingMarker = getRowCell(rows[rowNumber - 1], 25);

    await ensureSheetRowCount(sheets, sheetId, sheetRowCount, requiredRowCount);

    const orderNumberFromA = normalizeSheetCell(rows[rowNumber - 1] ? rows[rowNumber - 1][0] : '') || String(rowNumber);

    const now = new Date();
    const creationCell = `${now.toLocaleDateString('ru-RU')}\n${now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`;

    const deadlineCell = buildDeadlineCell(sourceData);

    const columnE = isAds
      ? String(shortTz || '').trim()
      : [
          sourceData.fileLink?.trim(),
          shortTz?.trim(),
          `Тираж : ${sourceData.quantity ? `${formatQuantityCell(sourceData.quantity)} экз.` : '—'}`,
        ].filter(Boolean).join('\n\n');

    const values = [
      sourceData.clientName,
      creationCell,
      deadlineCell,
      columnE,
      '', '', '', '', '',
      sourceData.managerName,
    ];

    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${targetSheet}'!B${rowNumber}`,
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [values] },
    });

    // Y — состояние заявки для печатников. Z не трогаем: там хранится бронь ячеек.
    await sheets.spreadsheets.values.update({
      spreadsheetId: SPREADSHEET_ID,
      range: `'${targetSheet}'!Y${rowNumber}`,
      valueInputOption: 'RAW',
      requestBody: { values: [['не в работе']] },
    });

    if (normalizedManagerMarker && reservationCount > 0) {
      await sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: `'${targetSheet}'!Z${rowNumber + 1}:Z${rowNumber + reservationCount}`,
        valueInputOption: 'RAW',
        requestBody: {
          values: Array.from({ length: reservationCount }, () => [normalizedManagerMarker]),
        },
      });
    }

    if (normalizedManagerMarker && existingMarker === normalizedManagerMarker) {
      await sheets.spreadsheets.values.update({
        spreadsheetId: SPREADSHEET_ID,
        range: `'${targetSheet}'!Z${rowNumber}`,
        valueInputOption: 'RAW',
        requestBody: { values: [['']] },
      });
    }

    const requests = [];

    if (sheetId && sourceData.deadline && sourceData.deadline === getLocalIsoDate(now)) {
      requests.push({
        repeatCell: {
          range: {
            sheetId,
            startRowIndex: rowNumber - 1,
            endRowIndex: rowNumber,
            startColumnIndex: 3,
            endColumnIndex: 4,
          },
          cell: {
            userEnteredFormat: {
              textFormat: {
                bold: true,
                fontSize: 12,
              },
            },
          },
          fields: 'userEnteredFormat.textFormat.bold,userEnteredFormat.textFormat.fontSize',
        },
      });
    }

    if (sheetId && (/уф[- ]?лак|раскрой|основание|сетка/i.test(columnE) || /глянцевая/i.test(columnE) || columnE.includes('скругление углов'))) {
      requests.push({
        updateCells: {
          range: {
            sheetId,
            startRowIndex: rowNumber - 1,
            endRowIndex: rowNumber,
            startColumnIndex: 4,
            endColumnIndex: 5,
          },
          rows: [
            {
              values: [
                {
                  userEnteredValue: { stringValue: columnE },
                  textFormatRuns: buildTextFormatRuns(columnE),
                },
              ],
            },
          ],
          fields: 'userEnteredValue,textFormatRuns',
        },
      });
    }

    if (requests.length > 0) {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId: SPREADSHEET_ID,
        requestBody: { requests },
      });
    }

    const snapshotResult = await saveOrderSnapshot(sheets, {
      sheet: targetSheet,
      rowNumber,
      orderNumber: orderNumberFromA,
      kind: isAds ? 'ads' : 'form',
      data: sourceData,
    });
    if (!snapshotResult.success) console.warn('send-to-sheet: параметры заявки не сохранены:', snapshotResult.error);

    return { success: true, orderNumber: orderNumberFromA, sheetName: targetSheet };

  } catch (error) {
    console.error('reserve-row/send-to-sheet error:', error.message);
    return { success: false, error: error.message };
  }
});
