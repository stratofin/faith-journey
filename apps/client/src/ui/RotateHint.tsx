import { t } from '../i18n';
/** 手機、平板被橫著拿時，提示轉成直向（顯示與否看 <html data-rotate>，見 ui/layout.ts） */
export function RotateHint() {
  return (
    <div className="rotate-hint" role="alert">
      <div className="rotate-icon" aria-hidden />
      <p>{t('請把手機或平板轉成直向')}</p>
    </div>
  );
}
