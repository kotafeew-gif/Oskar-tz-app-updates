export const YEAR_SHEET_RE: RegExp;
export const BASE_SHEET_TITLE: string;
export const STATUS_SHEET_TITLE: string;
export const CANCELLED_STATUS_LABEL: string;
export const PRINTERS: Record<string, string>;

export interface MonitoredOrder {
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

export function normalizeCell(value: unknown): string;
export function parseStatusMap(rows: any[]): Map<string, { orderNumber: string; status: string }>;
export function extractDescription(tz: unknown): string;
export function getMonitorSheetTitles(availableTitles: string[], baseSheetName?: string): string[];
export function buildMonitoredOrders(input?: {
  sheets?: Array<{ title: string; rows: any[] }>;
  statusRows?: any[];
}): MonitoredOrder[];
export function managerKey(name: unknown): string;
export function managerNames(name: unknown): string[];
export function isOwnOrder(order: { manager?: string } | null | undefined, managerName: unknown): boolean;
export function buildCancelledRowValues(): string[];

export function parseDeadlineMs(value: unknown): number;
