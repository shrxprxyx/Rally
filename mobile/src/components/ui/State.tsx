import { ActivityIndicator, Text, View } from 'react-native';
import { ApiError } from '../../lib/apiClient';
import { Button } from './Button';

// What to show while a list or screen is loading, has nothing to show, or failed. Every screen that reads from the API
// uses these three, so a slow, empty or broken screen looks the same everywhere.

export function LoadingView({ label = 'Loading' }: { label?: string }) {
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityLiveRegion="polite" className="items-center gap-3 p-8">
      <ActivityIndicator size="large" color="#047857" />
      <Text className="text-base text-slate-600">{label}...</Text>
    </View>
  );
}

type EmptyProps = {
  title: string;
  message?: string;
  // An action that helps, such as "Find a court" on an empty bookings list.
  actionLabel?: string;
  onAction?: () => void;
};

export function EmptyView({ title, message, actionLabel, onAction }: EmptyProps) {
  return (
    <View className="items-center gap-2 p-8">
      <Text accessibilityRole="header" className="text-center text-lg font-semibold text-slate-900">
        {title}
      </Text>
      {message ? <Text className="text-center text-base text-slate-600">{message}</Text> : null}
      {actionLabel && onAction ? (
        <View className="mt-2 self-stretch">
          <Button title={actionLabel} onPress={onAction} />
        </View>
      ) : null}
    </View>
  );
}

// An ApiError already carries a message written for the player. Anything else is a bug, and gets a plain sentence.
export const errorMessage = (error: unknown) => (error instanceof ApiError ? error.message : 'Something went wrong. Please try again.');

export function ErrorView({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <View className="items-center gap-3 p-8">
      <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" className="text-center text-base text-red-700">
        {errorMessage(error)}
      </Text>
      {onRetry ? (
        <View className="self-stretch">
          <Button title="Try again" variant="secondary" onPress={onRetry} />
        </View>
      ) : null}
    </View>
  );
}
