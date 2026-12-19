import '../global.css';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <>
      <Stack screenOptions={{ title: 'Rally' }} />
      <StatusBar style="auto" />
    </>
  );
}
