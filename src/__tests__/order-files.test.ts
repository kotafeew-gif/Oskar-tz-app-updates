import { describe, it, expect } from "vitest";
import { mkdtempSync, rmSync, writeFileSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  buildTzFileName,
  decodeTzBuffer,
  isTzTxtName,
  pickTzFileNames,
  readBestOrderTzFile,
  writeOrderTzFiles,
} from "../../electron-app/orderFiles.mjs";

describe("файлы ТЗ заказа: выбор и перезапись", () => {
  it("узнаёт техкарту по имени: TZ, ТЗ, техкарта; прочие .txt и макеты не трогает", () => {
    expect(isTzTxtName("TZ-7315 от 28.12.2026 21-00.txt")).toBe(true);
    expect(isTzTxtName("ТЗ 7315.txt")).toBe(true);
    expect(isTzTxtName("техкарта.txt")).toBe(true);
    expect(isTzTxtName("тираж.xlsx")).toBe(false);
    expect(isTzTxtName("макет.pdf")).toBe(false);
    expect(isTzTxtName("заметки.txt")).toBe(false);
  });

  it("файлы с номером заявки приоритетнее общих ТЗ в той же папке", () => {
    const files = ["TZ-111 от 01.01.2026 10-00.txt", "TZ-222 от 02.01.2026 10-00.txt", "макет.pdf"];
    expect(pickTzFileNames(files, "222")).toEqual(["TZ-222 от 02.01.2026 10-00.txt"]);
    expect(pickTzFileNames(files, "333")).toEqual([
      "TZ-111 от 01.01.2026 10-00.txt",
      "TZ-222 от 02.01.2026 10-00.txt",
    ]);
    expect(pickTzFileNames(["ТЗ.txt", "макет.pdf"], "5")).toEqual(["ТЗ.txt"]);
    expect(pickTzFileNames(["макет.pdf"], "5")).toEqual([]);
  });

  it("имя нового файла — как в программе, номер очищается от запрещённых символов", () => {
    const date = new Date(2026, 11, 28, 21, 5);
    expect(buildTzFileName("7315", date)).toBe("TZ-7315 от 28.12.2026 21-05.txt");
    expect(buildTzFileName("1/2", date)).toBe("TZ-1_2 от 28.12.2026 21-05.txt");
    expect(buildTzFileName("", date)).toBe("TZ-БЕЗ_НОМЕРА от 28.12.2026 21-05.txt");
  });

  it("читает UTF-8 с BOM и Windows-1251", () => {
    expect(decodeTzBuffer(Buffer.from("\uFEFFЗАКАЗ № 5", "utf8"))).toContain("ЗАКАЗ № 5");
    const cp1251 = Buffer.from([0xc7, 0xc0, 0xca, 0xc0, 0xc7]); // «ЗАКАЗ» в 1251
    expect(decodeTzBuffer(cp1251)).toBe("ЗАКАЗ");
  });

  it("перезапись: старые файлы заявки получают новый текст, новый файл создаётся при отсутствии", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "tz-files-"));
    try {
      writeFileSync(path.join(dir, "TZ-222 от 01.01.2026 10-00.txt"), "СТАРОЕ ТЗ", "utf8");
      writeFileSync(path.join(dir, "TZ-111 от 01.01.2026 10-00.txt"), "ЧУЖОЕ ТЗ", "utf8");

      const updated = await writeOrderTzFiles(dir, "222", "НОВОЕ ТЗ");
      expect(updated.created).toBe(false);
      expect(updated.files).toEqual(["TZ-222 от 01.01.2026 10-00.txt"]);
      expect(readFileSync(path.join(dir, "TZ-222 от 01.01.2026 10-00.txt"), "utf8")).toContain("НОВОЕ ТЗ");
      expect(readFileSync(path.join(dir, "TZ-111 от 01.01.2026 10-00.txt"), "utf8")).toBe("ЧУЖОЕ ТЗ");

      const created = await writeOrderTzFiles(dir, "333", "СОВСЕМ НОВОЕ");
      expect(created.created).toBe(true);
      expect(created.files[0].startsWith("TZ-333 от ")).toBe(true);
      expect(readdirSync(dir).filter((name) => name.includes("333")).length).toBe(1);

      const best = await readBestOrderTzFile(dir, "222");
      expect(best?.fileName).toBe("TZ-222 от 01.01.2026 10-00.txt");
      expect(best?.text).toContain("НОВОЕ ТЗ");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
