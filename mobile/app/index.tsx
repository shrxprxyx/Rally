import { Link } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { FoundationCheck } from '../src/components/FoundationCheck';
import { DirectionsTest } from '../src/components/DirectionsTest';
import { LocationTest } from '../src/components/LocationTest';
import { NotificationTest } from '../src/components/NotificationTest';

export default function Phase0Screen() {
  return (
    <ScrollView className="flex-1 bg-slate-50" contentContainerClassName="gap-4 p-4">
      <View className="rounded-2xl bg-emerald-600 p-5">
        <Text className="text-2xl font-bold text-white">Phase 0 risk test</Text>
        <Text className="mt-1 text-emerald-100">Styling, location, QR, directions, push</Text>
      </View>
      <FoundationCheck />
      <LocationTest />
      <DirectionsTest />
      <Link href="/ui-gallery" className="rounded-xl bg-white p-4 text-base font-semibold text-blue-600">
        UI kit gallery
      </Link>
      <Link href="/scan" className="rounded-xl bg-white p-4 text-base font-semibold text-blue-600">
        Scan a QR code
      </Link>
      <NotificationTest />
    </ScrollView>
  );
}
