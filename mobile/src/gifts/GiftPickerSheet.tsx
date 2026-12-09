import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import type { GiftCatalogItem, GiftChatRef } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { BottomSheet } from '../theme/BottomSheet';
import type { PostTarget, SentGift } from './api';
import type { GiftFriend } from './pickerRules';
import { WhatStep } from './WhatStep';
import { WhoStep } from './WhoStep';

export { giftErrorText, skippedText, type GiftFriend } from './pickerRules';

/** No one, the same list each time, so the sheet's effects do not run again for it. */
const NONE: GiftFriend[] = [];

/**
 * Choosing a gift, the sheet behind a chat's gift button and a post's. In a direct message the friend is already chosen,
 * and on a post its author; in a group it starts with who (only your friends among the members, the server's rule too,
 * with "All my friends here"), unless a gift is being sent back to one of them. Then what: the gift bag first, the small
 * gifts everyone earns, with how many of each; then the gifts by shelf, cheapest first, each with its Kurmancî name and
 * what it means in the reader's language, its price and what that is worth, and a lock with the reason where a safeguard
 * rules it out for these recipients. A gift beyond the purse looks like the rest and can be chosen: Send then opens the
 * Zêr packs over this sheet for a known adult who can buy them, and the way to earn Zêr by learning for anyone else.
 * A member's free gifts can pay for a small one. A big send stops for one more look with its money amount, sent with
 * the server's token. When the rules do not let a gift go yet, one calm line says why instead. Once a gift is chosen,
 * the foot of the sheet shows it and who it is for, how many each recipient gets (stepped or typed, where more than one
 * can go), what the whole send costs and the Zêr left after it, over one wide button that says what it sends. Send
 * closes the sheet on the send animation.
 *
 * Hevalo+ for a month or a year comes first, in a row of its own, to whoever may give it: one in the bag goes like a
 * bag gift, to one friend in a chat, and the foot says how long it is and that it starts now or once their own plan
 * stops. A known adult who can buy and has none sees the app store's price, and Send buys it there and then; it lands
 * in the bag with the sheet as it was, Send one tap away and never sent by itself. Nobody else sees anything to buy.
 * A Hevalo+ gift that cannot go says why in words that blame nobody and never say how old a friend is.
 */
export function GiftPickerSheet({
  visible,
  chat,
  post,
  friends,
  onClose,
  onSent,
  initialChosen,
}: {
  visible: boolean;
  /** the chat the gift is posted in; left out for a gift onto a post */
  chat?: GiftChatRef;
  /** a post the gift is given onto, with its author's name for the title */
  post?: PostTarget;
  /** DM: the one friend. Group: your friends among the members (may be empty; null while they are being read). A post: its author. */
  friends: GiftFriend[] | null;
  onClose: () => void;
  onSent: (result: SentGift, item: GiftCatalogItem, to: GiftFriend[]) => void;
  /** In a group, the friend a gift is being sent back to, chosen already. */
  initialChosen?: string[];
}): React.JSX.Element {
  const { t } = useI18n();
  const group = chat?.kind === 'group';
  const known = friends ?? NONE;
  const preset = group ? (initialChosen ?? []).filter((id) => known.some((f) => f.userId === id)) : [];
  const presetKey = preset.join(',');
  const [step, setStep] = useState<'who' | 'what'>(group && preset.length === 0 ? 'who' : 'what');
  const [chosen, setChosen] = useState<string[]>(group ? preset : known.map((f) => f.userId));

  useEffect(() => {
    if (!visible) return;
    const back = presetKey ? presetKey.split(',') : [];
    setStep(group && back.length === 0 ? 'who' : 'what');
    setChosen(group ? back : known.map((f) => f.userId));
  }, [visible, group, known, presetKey]);

  const recipients = known.filter((f) => chosen.includes(f.userId));
  const name = known[0]?.name ?? '';
  const title = group ? t('gift.button') : post ? t('gift.post.titleFor', { name }) : t('gift.picker.titleFor', { name });

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={title}
      icon="gift"
      onBack={group && step === 'what' ? () => setStep('who') : undefined}
      contentStyle={styles.edge}
    >
      {step === 'who' ? (
        <WhoStep friends={friends} chosen={chosen} onChange={setChosen} onNext={() => setStep('what')} />
      ) : visible && recipients.length > 0 ? (
        <WhatStep chat={chat} post={post} recipients={recipients} onSent={onSent} onClose={onClose} />
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  // The steps lay out their own gutters: the chips and the gifts scroll edge to edge, under the sheet's header.
  edge: { paddingHorizontal: 0, gap: 0 },
});
