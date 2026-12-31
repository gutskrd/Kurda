import { Link } from 'react-router-dom';
import { useLocale, useT } from '../i18n/I18nProvider';
import { ChevronIcon } from '../components/icons';
import { VaultDoor } from './VaultDoor';
import { nameLang, useVaultEntry } from './words';
import './vault.css';

/**
 * The one calm way into the vault, where received gifts live: the door, open for a member or on its gold padlock for an
 * adult who could join, the vault's name and what it is for. Shown only on your own gifts; nothing at all for anyone who
 * may not sell, so nobody under 18 or of unknown age is ever told of selling.
 */
export function VaultEntry({ onOpen, className }: { onOpen?: () => void; className?: string }): React.JSX.Element | null {
  const t = useT();
  const locale = useLocale();
  const entry = useVaultEntry();
  if (!entry) return null;
  return (
    <Link to="/app/vault" className={`vault-entry is-${entry}${className ? ` ${className}` : ''}`} onClick={onOpen}>
      <VaultDoor state={entry === 'open' ? 'open' : 'locked'} size={48} className="vault-entry-art" />
      <span className="vault-entry-text">
        <b className="vault-entry-name">
          <span lang={nameLang(locale)}>{t('vault.name')}</span>
          <span className="vault-entry-meaning">{t('vault.meaning')}</span>
        </b>
        <span className="vault-entry-line">{t(entry === 'open' ? 'vault.entry.open' : 'vault.entry.locked')}</span>
      </span>
      <ChevronIcon size={18} className="vault-entry-chevron" />
    </Link>
  );
}
