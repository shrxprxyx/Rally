import { ActivityIndicator, View } from 'react-native';
import { useTheme } from '../../theme/ThemeProvider';
import { ApiError } from '../../lib/apiClient';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

// What to show while a list or screen is loading, has nothing to show, or failed. Every screen that reads from the API
// uses these three, so a slow, empty or broken screen looks the same everywhere.

function Medallion({ icon, tone }: { icon: IconName; tone: 'brand' | 'danger' }) {
  return (
    <View className={`h-14 w-14 items-center justify-center rounded-full ${tone === 'danger' ? 'bg-danger-soft' : 'bg-brand-soft'}`}>
      <Icon name={icon} size={24} tone={tone === 'danger' ? 'dangerSoftFg' : 'brandSoftFg'} />
    </View>
  );
}

export function LoadingView({ label = 'Loading' }: { label?: string }) {
  const { colors } = useTheme();
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityLiveRegion="polite" className="items-center gap-3 px-6 py-10">
      <ActivityIndicator size="large" color={colors.brand} />
      <Text variant="label" tone="muted">
        {label}
      </Text>
    </View>
  );
}

type EmptyProps = {
  title: string;
  message?: string;
  icon?: IconName;
  // An action that helps, such as "Find a court" on an empty bookings list.
  actionLabel?: string;
  onAction?: () => void;
};

export function EmptyView({ title, message, icon = 'inbox', actionLabel, onAction }: EmptyProps) {
  return (
    <View className="items-center gap-3 px-6 py-10">
      <Medallion icon={icon} tone="brand" />
      <Text variant="heading" className="text-center">
        {title}
      </Text>
      {message ? (
        <Text tone="muted" className="text-center">
          {message}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <View className="mt-2 self-stretch">
          <Button title={actionLabel} onPress={onAction} />
        </View>
      ) : null}
    </View>
  );
}

// An ApiError already carries a message written for the person. Anything else is a bug, and gets a plain sentence.
export const errorMessage = (error: unknown) => (error instanceof ApiError ? error.message : 'Something went wrong. Please try again.');

export function ErrorView({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const offline = error instanceof ApiError && error.kind === 'network';
  return (
    <View className="items-center gap-3 px-6 py-10">
      <Medallion icon={offline ? 'wifi-off' : 'alert-circle'} tone="danger" />
      <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" className="text-center">
        {errorMessage(error)}
      </Text>
      {onRetry ? (
        <View className="mt-2 self-stretch">
          <Button title="Try again" variant="secondary" onPress={onRetry} />
        </View>
      ) : null}
    </View>
  );
}
