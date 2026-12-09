/**
 * The bell's placeholder, apart from the screens' skeletons (components/skeletons.tsx): the bell is in every page's bar,
 * so this ships with the first page and should bring nothing else with it.
 */
import { Skeleton, SkeletonRegion } from '../components/Skeleton';
import { useT } from '../i18n/I18nProvider';

/** The bell's list, in the rows' own classes; every third row has a second line, as gifts and badges do. */
export function NotificationsSkeleton({ count = 6 }: { count?: number }): React.JSX.Element {
  const t = useT();
  const widths = ['86%', '70%', '78%', '64%', '82%', '58%'];
  return (
    <SkeletonRegion label={t('common.loading')} className="note-groups">
      <div className="note-group">
        <div className="note-group-title">
          <Skeleton line w={56} />
        </div>
        <div className="note-list">
          {Array.from({ length: count }, (_, i) => (
            <div className="note-row" key={i}>
              <span className="note-face">
                <Skeleton className="note-avatar" circle />
              </span>
              <div className="note-main">
                <p className="note-text">
                  <Skeleton line w={widths[i % widths.length]} />
                </p>
                {i % 3 === 1 && (
                  <p className="note-body">
                    <Skeleton line w="52%" />
                  </p>
                )}
                <p className="note-meta">
                  <Skeleton line w={48} />
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </SkeletonRegion>
  );
}
