import { RefreshControl as NativeRefreshControl, type RefreshControlProps } from 'react-native';
import { useTheme } from './ThemeProvider';

/**
 * The spinner a page shows while it is pulled down. An iPhone draws its lines in `tintColor`; Android draws a ring on a
 * round ground of its own and knows two other colours, without which both are white and black in a dark app.
 *
 * On Android a scroller hands its whole page to the control as children, so everything given is passed on.
 */
export function RefreshControl({ tintColor, ...props }: RefreshControlProps): React.JSX.Element {
  const { colors } = useTheme();
  return <NativeRefreshControl {...props} tintColor={tintColor ?? colors.textSecondary} colors={[tintColor ?? colors.accent]} progressBackgroundColor={colors.surfaceRaised} />;
}
