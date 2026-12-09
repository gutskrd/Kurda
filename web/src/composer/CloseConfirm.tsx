/** The question closing a composer with something in it asks: keep a new post's draft, let it go, or stay. */
import { useT } from '../i18n/I18nProvider';

export function CloseConfirm({
  mode,
  labelId,
  onKeep,
  onDiscard,
  onStay,
}: {
  mode: 'create' | 'edit' | 'finish';
  labelId: string;
  /** Only a new post's draft can be kept. */
  onKeep: () => void;
  onDiscard: () => void;
  onStay: () => void;
}): React.JSX.Element {
  const t = useT();
  return (
    <div className="cmp-confirm" role="alertdialog" aria-labelledby={labelId}>
      <p id={labelId} className="cmp-confirm-q">
        {mode === 'create' ? t('composer.close.keepQuestion') : t('composer.close.discardQuestion')}
      </p>
      {mode === 'create' && <p className="cmp-hint">{t('composer.close.keepHint')}</p>}
      <div className="cmp-confirm-actions">
        {mode === 'create' && (
          <button type="button" className="cmp-chip cmp-chip-strong" onClick={onKeep} autoFocus>
            {t('composer.close.keep')}
          </button>
        )}
        <button type="button" className="cmp-chip cmp-chip-danger" onClick={onDiscard} autoFocus={mode !== 'create'}>
          {mode === 'create' ? t('composer.close.delete') : t('composer.close.discard')}
        </button>
        <button type="button" className="cmp-chip" onClick={onStay}>
          {t('composer.close.stay')}
        </button>
      </div>
    </div>
  );
}
