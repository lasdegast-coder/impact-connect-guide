import { canRetry, errorTextKey } from "../guide";
import { type Language, t } from "../i18n";

// The friendly text for something that went wrong, with "Try again" when that can help.
export function ErrorNotice({ language, code, onRetry }: { language: Language; code: string | null; onRetry?: () => void }) {
  if (!code) return null;
  return (
    <div className="notice notice-error" role="alert">
      <p>{t(language, errorTextKey(code))}</p>
      {onRetry && canRetry(code) && (
        <button type="button" className="secondary" onClick={onRetry}>
          {t(language, "tryAgain")}
        </button>
      )}
    </div>
  );
}
