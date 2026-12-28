export function diffOrderTexts(beforeText: unknown, afterText: unknown): string[];
export function formatEditStamp(date?: Date): string;
export const MAX_CHANGES_IN_MARK: number;
export function buildEditMarkLine(changes?: string[], date?: Date): string;
export function mergeEditMark(existing: unknown, newLine: unknown, maxLength?: number): string;
