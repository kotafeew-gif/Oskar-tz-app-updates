import UiIcon from "./UiIcon";
import { UPDATE_SUMMARY_POINTS } from "../constants";

/**
 * Окно «что нового» после установки обновления: показывает список изменений
 * из release-info.json (startMessage). Снежинка-картинка убрана (2.11.1),
 * список возвращён. Окно показывается один раз на версию.
 */
export default function UpdateSummaryModal({
  version,
  onClose,
}: {
  version: string;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-slate-950/45 backdrop-blur-sm" />
      <div
        className="relative z-10 w-full max-w-md overflow-hidden rounded-3xl border border-emerald-200 bg-white shadow-[0_30px_90px_rgba(15,23,42,0.24)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
              <UiIcon name="check" className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-base font-semibold">Обновление установлено</div>
              <div className="mt-0.5 text-xs text-white/80">Версия {version}</div>
            </div>
          </div>
        </div>

        <div className="max-h-[60vh] space-y-3 overflow-y-auto px-6 py-5">
          <p className="text-sm text-slate-600">Что нового в этой версии:</p>
          {UPDATE_SUMMARY_POINTS.length === 0 ? (
            <p className="text-sm text-slate-500">Список изменений не указан.</p>
          ) : (
            <ul className="space-y-2">
              {UPDATE_SUMMARY_POINTS.map((item, index) => (
                <li key={`${index}-${item}`} className="flex gap-3 rounded-2xl bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-700">
                  {item.includes("\n") ? (
                    <pre className="whitespace-pre font-mono text-[12px] leading-[1.15] text-slate-700">{item}</pre>
                  ) : (
                    <>
                      <span className="mt-0.5 shrink-0 text-emerald-500">•</span>
                      <span className="whitespace-pre-wrap">{item}</span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-100 bg-slate-50/60 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-700"
          >
            Понятно
          </button>
        </div>
      </div>
    </div>
  );
}
