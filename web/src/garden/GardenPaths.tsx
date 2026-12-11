import { useId } from 'react';
import { GARDEN_TILE_KEYS, GARDEN_TILE_PRICES, zerForGems, type GardenPay, type GardenPictureName } from '@kurda/shared';
import { Button } from '../components/Button';
import { CoinIcon, GemIcon, TrashIcon } from '../components/icons';
import { useT } from '../i18n/I18nProvider';
import { pictureUrl } from './GardenScene';
import { tileName } from './names';
import type { PathTool } from './paths';

/**
 * Paths: the tiles to lay, each with its price and how many are kept from taking up, and the tool that takes tiles up.
 * The squares are laid on the scene above; nothing is bought until the bar under the palette is confirmed, and it says
 * first what the change costs, or that it comes free from the stock. An adult may pay for it in Zêr instead, a tenth
 * as many rounded up to five.
 */
export function GardenPaths({
  tool,
  stock,
  lays,
  lifts,
  cost,
  gewher,
  zer,
  busy,
  paying = 'gewher',
  number,
  onTool,
  onConfirm,
  onCancel,
  onLeave,
}: {
  tool: PathTool;
  stock: Readonly<Record<string, number>>;
  /** squares the change lays with a tile, and squares it takes up */
  lays: number;
  lifts: number;
  /** the gems laying it costs, by the shared rules */
  cost: number;
  gewher: number;
  /** the Zêr there is to pay with, or null where the change is paid in gems only */
  zer: number | null;
  busy: boolean;
  /** what the change being laid is paid in, whose button shows it working */
  paying?: GardenPay;
  number: (n: number) => string;
  onTool: (tool: PathTool) => void;
  onConfirm: (pay: GardenPay) => void;
  onCancel: () => void;
  onLeave: () => void;
}): React.JSX.Element {
  const t = useT();
  const name = useId().replace(/[^A-Za-z0-9_-]/g, '');
  const titleId = `${name}-title`;
  const changed = lays + lifts;
  const short = Math.max(0, cost - gewher);
  const inZer = zer !== null && cost > 0 ? zerForGems(cost) : null;
  const zerShort = inZer === null ? 0 : Math.max(0, inZer - zer!);
  const confirm = cost > 0 ? t('garden.paths.lay', { count: number(cost) }) : lays > 0 ? t('garden.paths.layFree') : t('garden.paths.liftAll');
  return (
    <section className="garden-paths" aria-labelledby={titleId}>
      <h2 id={titleId} className="garden-paths-title">
        {t('garden.paths.title')}
      </h2>
      <p className="garden-paths-sub">{t('garden.paths.sub')}</p>
      <div className="garden-tools" role="radiogroup" aria-labelledby={titleId}>
        {GARDEN_TILE_KEYS.map((kind) => (
          <label key={kind} className={`garden-tool${tool === kind ? ' is-picked' : ''}`}>
            <input type="radio" name={`${name}-tool`} className="sr-only" checked={tool === kind} disabled={busy} onChange={() => onTool(kind)} />
            <img className="garden-tool-picture" src={pictureUrl(`tile-${kind}` as GardenPictureName)} alt="" />
            <span className="garden-tool-name">{tileName(t, kind)}</span>
            <span className="garden-tool-price">
              <GemIcon size={13} />
              <span aria-hidden="true">{number(GARDEN_TILE_PRICES[kind])}</span>
              <span className="sr-only">{t('garden.paths.price', { count: number(GARDEN_TILE_PRICES[kind]) })}</span>
            </span>
            {(stock[kind] ?? 0) > 0 && <span className="garden-tool-kept">{t('garden.paths.kept', { count: number(stock[kind] ?? 0) })}</span>}
          </label>
        ))}
        <label className={`garden-tool is-lift${tool === 'lift' ? ' is-picked' : ''}`}>
          <input type="radio" name={`${name}-tool`} className="sr-only" checked={tool === 'lift'} disabled={busy} onChange={() => onTool('lift')} />
          <span className="garden-tool-picture" aria-hidden="true">
            <TrashIcon size={22} />
          </span>
          <span className="garden-tool-name">{t('garden.paths.lift')}</span>
          <span className="garden-tool-kept">{t('garden.paths.liftKept')}</span>
        </label>
      </div>
      {/* The change and its cost, said before anything is bought; polite, so each square laid is not read out. */}
      <div className="garden-paths-bar" aria-live="polite">
        {changed > 0 ? (
          <>
            <p className="garden-paths-cost">
              {t('garden.paths.changed', { count: number(changed) })}
              {cost > 0 && (
                <span className="garden-paths-price">
                  <GemIcon size={15} />
                  {number(cost)}
                </span>
              )}
            </p>
            <div className="garden-paths-actions">
              <Button variant="ghost" onClick={onCancel} disabled={busy}>
                {t('common.cancel')}
              </Button>
              <Button busy={busy && paying === 'gewher'} disabled={busy || short > 0} whyDisabled={short > 0 ? t('garden.shop.short', { count: number(short) }) : null} onClick={() => onConfirm('gewher')}>
                {confirm}
              </Button>
              {inZer !== null && (
                <Button
                  variant={short > 0 && zerShort === 0 ? 'primary' : 'secondary'}
                  busy={busy && paying === 'zer'}
                  disabled={busy || zerShort > 0}
                  whyDisabled={zerShort > 0 ? t('garden.shop.shortZer', { count: number(zerShort) }) : null}
                  onClick={() => onConfirm('zer')}
                >
                  <CoinIcon size={16} />
                  {t('garden.paths.layZer', { count: number(inZer) })}
                </Button>
              )}
            </div>
          </>
        ) : (
          <div className="garden-paths-actions">
            <Button variant="secondary" onClick={onLeave}>
              {t('garden.paths.leave')}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

