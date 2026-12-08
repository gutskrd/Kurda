import { Suspense, useMemo, useRef, useState } from 'react';
import { postWaySvg, type PostWay } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { useT } from '../i18n/I18nProvider';
import { PlusMenu } from '../components/PlusMenu';
import { lazyPart } from '../lib/lazyPart';

// Loaded apart from the wall, and fetched before anyone opens it (lib/lazyPart.ts).
const Composer = lazyPart(() => import('../composer/Composer').then((m) => m.Composer));

/** How big each way's picture is in its disc. */
const ART = 34;

function WayArt({ way }: { way: PostWay }): React.JSX.Element {
  // Read as the menu opens, which is short enough not to need following a change of scheme.
  const dark = typeof document !== 'undefined' && document.documentElement.dataset.theme !== 'light';
  const svg = useMemo(() => ({ __html: postWaySvg({ way, dark, size: ART }) }), [way, dark]);
  return <span className="plus-menu-art" dangerouslySetInnerHTML={svg} />;
}

/**
 * The wall's "+": it opens into Write and Choose photos, and either opens the composer (composer/). Photos are chosen
 * here, in the press itself, since a browser opens its picker only for a press, and the composer opens with them.
 */
export function PostButton({ onPosted }: { onPosted: () => void }): React.JSX.Element {
  const { status } = useAuth();
  const t = useT();
  const [open, setOpen] = useState(false);
  const [startFiles, setStartFiles] = useState<File[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  if (status !== 'signedIn') return <></>;

  return (
    <>
      <PlusMenu
        className="post-plus"
        label={t('post.open')}
        onWarm={Composer.preload}
        items={[
          {
            key: 'write',
            label: t('postStart.write'),
            art: <WayArt way="write" />,
            run: () => {
              setStartFiles([]);
              setOpen(true);
            },
          },
          { key: 'photos', label: t('postStart.photos'), art: <WayArt way="photos" />, run: () => fileRef.current?.click() },
        ]}
      >
        {/* The word shows on a wide screen, the + on a narrow one. */}
        <span className="post-plus-word">{t('post.button')}</span>
      </PlusMenu>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-label={t('postStart.photos')}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          // Closing the picker without a choice leaves the wall as it was.
          if (files.length === 0) return;
          setStartFiles(files);
          setOpen(true);
        }}
      />

      {open && (
        <Suspense fallback={null}>
          <Composer
            startFiles={startFiles}
            onClose={() => setOpen(false)}
            onPosted={() => {
              setOpen(false);
              onPosted();
            }}
          />
        </Suspense>
      )}
    </>
  );
}
