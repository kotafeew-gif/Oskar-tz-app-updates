import UiIcon from "./UiIcon";
import { UPDATE_SUMMARY_IMAGE, APP_VERSION } from "../constants";

/**
 * Окно «что нового». По просьбе пользователя список изменений НЕ показываем —
 * только картинку обновления. Шапка с версией и кнопка «Понятно» остаются:
 * без них окно не закрыть и не видно, какая версия установилась.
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

        <div className="px-5 py-5">
          <img
            src={UPDATE_SUMMARY_IMAGE}
            alt="Зимняя снежинка"
            className="mx-auto block w-full max-w-xs rounded-2xl border border-slate-200 shadow-sm"
          />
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
