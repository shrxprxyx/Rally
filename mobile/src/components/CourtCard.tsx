import { Image, View } from 'react-native';
import { type CourtListItem, sportLabel } from '../lib/courts';
import { formatDistanceKm, formatRupees } from '../lib/format';
import { Badge, Card, Icon, Text } from './ui';

// One court in the list: its photo, name and place, the sports, the price it starts at and how far it is.
export function CourtCard({ court, onPress }: { court: CourtListItem; onPress?: () => void }) {
  const price = court.fromPaise === null ? null : `From ${formatRupees(court.fromPaise)}`;
  return (
    <Card padded={false} onPress={onPress} accessibilityLabel={[court.name, court.facility.name, price, formatDistanceKm(court.distanceKm)].filter(Boolean).join(', ')} className="overflow-hidden">
      {court.imageUrl ? (
        <Image source={{ uri: court.imageUrl }} accessibilityIgnoresInvertColors className="h-40 w-full bg-field" resizeMode="cover" />
      ) : (
        <View className="h-40 w-full items-center justify-center bg-field">
          <Icon name="image" size={28} tone="fgMuted" />
        </View>
      )}
      <View className="gap-3 p-4">
        <View className="gap-1">
          <Text variant="heading">{court.name}</Text>
          <Text tone="muted" numberOfLines={1}>
            {court.facility.name}
          </Text>
        </View>
        <View className="flex-row flex-wrap gap-2">
          {court.sports.map((sport) => (
            <Badge key={sport} label={sportLabel(sport)} />
          ))}
        </View>
        <View className="flex-row items-center justify-between">
          <Text variant="label">{price ?? ' '}</Text>
          <View className="flex-row items-center gap-1">
            <Icon name="map-pin" size={14} tone="fgMuted" />
            <Text variant="caption" tone="muted">
              {formatDistanceKm(court.distanceKm)}
            </Text>
          </View>
        </View>
      </View>
    </Card>
  );
}
