import { Link } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { DirectionsTest } from '../src/components/DirectionsTest';
import { LocationTest } from '../src/components/LocationTest';
import { NotificationTest } from '../src/components/NotificationTest';

export default function Phase0Screen() {
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Phase 0 risk test</Text>
      <LocationTest />
      <DirectionsTest />
      <Link href="/scan" style={styles.link}>
        Scan a QR code
      </Link>
      <NotificationTest />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 16 },
  title: { fontSize: 22, fontWeight: '700' },
  link: { fontSize: 16, color: '#2563eb' },
});
