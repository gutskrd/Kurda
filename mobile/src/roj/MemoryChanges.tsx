import type { RojMemory } from '@kurda/shared';
import { describeError } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { changeMemory } from './memories';
import { MemoryNameSheet, RojActions } from './RojSheets';

/**
 * Another name for a memory, and the question before one is deleted: asked from its circle held down on the profile, and
 * from the memory itself. Each keeps its words while it slides away, so `memory` stays given after `up` is false.
 */

type Named = Pick<RojMemory, 'id' | 'title'>;

export function MemoryRename({ memory, up, onClose, onRenamed }: { memory: Named; up: boolean; onClose: () => void; onRenamed: (title: string) => void }): React.JSX.Element {
  const { client } = useAuth();
  const { t } = useI18n();
  return (
    <MemoryNameSheet
      visible={up}
      heading={t('memories.rename')}
      start={memory.title}
      action={t('composer.save')}
      onClose={onClose}
      save={async (title) => {
        if (title !== memory.title) {
          const res = await changeMemory(client, memory.id, { title });
          if (!res.ok) return describeError(res.error, t);
          onRenamed(res.data.title);
        }
        onClose();
        return null;
      }}
    />
  );
}

export function MemoryDelete({ memory, up, onClose, onDelete }: { memory: Named; up: boolean; onClose: () => void; onDelete: () => void }): React.JSX.Element {
  const { t } = useI18n();
  return (
    <RojActions
      visible={up}
      title={t('memories.deleteAsk', { name: memory.title })}
      note={t('memories.deleteNote')}
      actions={[
        {
          key: 'delete-yes',
          icon: 'trash',
          label: t('common.delete'),
          destructive: true,
          onPress: () => {
            onClose();
            onDelete();
          },
        },
      ]}
      onClose={onClose}
    />
  );
}
