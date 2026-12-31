/**
 * The profile popup's placeholder, apart from the screens' skeletons (components/skeletons.tsx): the popup is on every
 * page, so this ships with the first one and should bring nothing else with it.
 */
import { Skeleton, SkeletonButton, SkeletonRegion, SkeletonText } from '../components/Skeleton';
import { useT } from '../i18n/I18nProvider';

/** The mini profile card, which opens over the page at a committed size, so it must not change height on arrival. */
export function ProfileCardSkeleton(): React.JSX.Element {
  const t = useT();
  return (
    <SkeletonRegion label={t('profile.loading')}>
      <article className="pc-modal">
        <div className="pc">
          <Skeleton className="pc-banner" radius={0} />
          <div className="pc-body">
            <div className="pc-id">
              <span className="pc-face">
                <Skeleton className="pc-face-img" circle />
              </span>
              <div className="pc-names">
                <div className="pc-name-row">
                  <span className="pc-name">
                    <Skeleton line w={140} />
                  </span>
                </div>
                <div className="pc-handle">
                  <Skeleton line w={92} />
                </div>
              </div>
            </div>
            <div className="pcard-level">
              <span className="pcard-level-badge">
                <Skeleton line w={56} />
              </span>
              <div className="pcard-level-track" />
              <span className="pcard-level-next">
                <Skeleton line w={104} />
              </span>
            </div>
            <p className="pc-bio">
              <SkeletonText lines={2} lastWidth="44%" />
            </p>
            <dl className="pc-stats">
              {[0, 1].map((i) => (
                <div className="pc-stat" key={i}>
                  <dt>
                    <Skeleton line w={54} />
                  </dt>
                  <dd>
                    <Skeleton line w={72} />
                  </dd>
                </div>
              ))}
            </dl>
            {/* One full-width button: Message, Add friend or Accept. */}
            <div className="pc-actions">
              <SkeletonButton size="sm" w="100%" />
            </div>
          </div>
        </div>
        <div className="profile-actions">
          <SkeletonButton size="sm" w={136} />
        </div>
      </article>
    </SkeletonRegion>
  );
}
