// Сравнение текстов ТЗ (до/после правки) и формирование пометки об изменениях
// для таблицы. Чистые функции без Electron/DOM — используются renderer и main.

function splitLines(text) {
  return String(text ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function parseKeyValue(line) {
  const match = String(line || '').match(/^([^:]{1,60}?)\s*:\s*(.+)$/);
  if (!match) return null;
  return { key: match[1].trim(), value: match[2].trim() };
}

function clip(value, max) {
  const text = String(value ?? '');
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

function describeBlock(removed, added) {
  const out = [];
  if (removed.length && added.length && removed.length === added.length) {
    for (let i = 0; i < removed.length; i += 1) {
      const oldLine = removed[i];
      const newLine = added[i];
      const oldPair = parseKeyValue(oldLine);
      const newPair = parseKeyValue(newLine);
      if (oldPair && newPair && oldPair.key === newPair.key) {
        if (oldPair.value !== newPair.value) {
          out.push(`${clip(oldPair.key, 40)}: ${clip(oldPair.value, 90)} → ${clip(newPair.value, 90)}`);
        }
      } else if (oldLine !== newLine) {
        out.push(`«${clip(oldLine, 90)}» → «${clip(newLine, 90)}»`);
      }
    }
    return out;
  }

  if (removed.length && added.length) {
    const addedByKey = new Map();
    added.forEach((line) => {
      const pair = parseKeyValue(line);
      if (pair && !addedByKey.has(pair.key)) addedByKey.set(pair.key, { line, pair, used: false });
    });
    const remainingAdded = [];
    added.forEach((line) => {
      const pair = parseKeyValue(line);
      if (!pair) remainingAdded.push({ line, pair: null, used: false });
    });
    removed.forEach((line) => {
      const pair = parseKeyValue(line);
      const match = pair ? addedByKey.get(pair.key) : null;
      if (match && !match.used) {
        match.used = true;
        if (match.pair.value !== pair.value) {
          out.push(`${clip(pair.key, 40)}: ${clip(pair.value, 90)} → ${clip(match.pair.value, 90)}`);
        }
      } else {
        out.push(`Убрано: «${clip(line, 100)}»`);
      }
    });
    addedByKey.forEach((entry) => {
      if (!entry.used) out.push(`Добавлено: «${clip(entry.line, 100)}»`);
    });
    remainingAdded.forEach((entry) => {
      if (!entry.used) out.push(`Добавлено: «${clip(entry.line, 100)}»`);
    });
    return out;
  }

  removed.forEach((line) => out.push(`Убрано: «${clip(line, 100)}»`));
  added.forEach((line) => out.push(`Добавлено: «${clip(line, 100)}»`));
  return out;
}

/**
 * Построчный diff двух версий ТЗ → список человекочитаемых изменений.
 * Строки вида «ТИРАЖ : 5 экз.» → «ТИРАЖ : 7 экз.» превращаются в
 * «ТИРАЖ: 5 экз. → 7 экз.».
 */
export function diffOrderTexts(beforeText, afterText) {
  const a = splitLines(beforeText);
  const b = splitLines(afterText);
  if (a.join('\n') === b.join('\n')) return [];

  const n = a.length;
  const m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const ops = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      ops.push({ type: 'same', line: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ type: 'removed', line: a[i] });
      i += 1;
    } else {
      ops.push({ type: 'added', line: b[j] });
      j += 1;
    }
  }
  while (i < n) ops.push({ type: 'removed', line: a[i++] });
  while (j < m) ops.push({ type: 'added', line: b[j++] });

  const changes = [];
  let k = 0;
  while (k < ops.length) {
    if (ops[k].type === 'same') {
      k += 1;
      continue;
    }
    const removed = [];
    const added = [];
    while (k < ops.length && ops[k].type !== 'same') {
      if (ops[k].type === 'removed') removed.push(ops[k].line);
      else added.push(ops[k].line);
      k += 1;
    }
    changes.push(...describeBlock(removed, added));
  }

  const unique = [];
  changes.forEach((item) => {
    if (item && !unique.includes(item)) unique.push(item);
  });
  return unique;
}

/** Локальная метка времени для пометки: «28.12.2026 22:10». */
export function formatEditStamp(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export const MAX_CHANGES_IN_MARK = 15;

/** Строка пометки для ячейки таблицы: «ИЗМЕНЕНО 28.12.2026 22:10: ТИРАЖ: 5 → 7». */
export function buildEditMarkLine(changes = [], date = new Date()) {
  const list = (Array.isArray(changes) ? changes : [])
    .map((item) => clip(String(item ?? '').trim(), 160))
    .filter(Boolean);
  let summary = list.slice(0, MAX_CHANGES_IN_MARK).join('; ');
  if (list.length > MAX_CHANGES_IN_MARK) {
    summary += `; … ещё ${list.length - MAX_CHANGES_IN_MARK}`;
  }
  return `ИЗМЕНЕНО ${formatEditStamp(date)}${summary ? `: ${summary}` : ''}`;
}

/** Дописывает новую пометку к прежним, не превышая лимит ячейки. */
export function mergeEditMark(existing, newLine, maxLength = 3900) {
  const prev = String(existing ?? '').trim();
  const line = String(newLine ?? '').trim();
  if (!line) return prev;
  const combined = prev ? `${prev}\n${line}` : line;
  if (combined.length <= maxLength) return combined;

  if (line.length >= maxLength) return line.slice(line.length - maxLength);
  const lines = combined.split('\n');
  const kept = [];
  let total = 0;
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const extra = (kept.length ? 1 : 0) + lines[index].length;
    if (total + extra > maxLength) break;
    kept.unshift(lines[index]);
    total += extra;
  }
  return kept.join('\n');
}
