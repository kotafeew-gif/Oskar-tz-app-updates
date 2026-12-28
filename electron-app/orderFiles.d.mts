export function isTzTxtName(name: unknown): boolean;
export function pickTzFileNames(fileNames: string[], orderNumber?: string): string[];
export function buildTzFileName(orderNumber?: string, date?: Date): string;
export function decodeTzBuffer(buffer: Buffer | Uint8Array): string;
export function readBestOrderTzFile(
  directory: string,
  orderNumber: string,
): Promise<{ fileName: string; text: string } | null>;
export function writeOrderTzFiles(
  directory: string,
  orderNumber: string,
  text: string,
): Promise<{ files: string[]; created: boolean }>;
