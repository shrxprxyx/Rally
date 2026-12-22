import * as Notifications from 'expo-notifications';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Text } from './ui';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export function NotificationTest() {
  const [text, setText] = useState('');

  async function run() {
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== 'granted') {
      setText('Notification permission denied');
      return;
    }
    // Local notification proves permission + display. The FCM push token proves Firebase wiring.
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Rally', body: 'Test notification' },
      trigger: null,
    });
    try {
      const token = await Notifications.getDevicePushTokenAsync();
      // Phase 0 only: full token, so it can be copied to send a test push.
      console.log('FCM token:', token.data);
      setText(`FCM token: ${String(token.data)}`);
    } catch (e) {
      setText(`No FCM token (add google-services.json): ${String(e)}`);
    }
  }

  return (
    <View style={{ gap: 8 }}>
      <Button title="Test notification" onPress={run} />
      <Text selectable>{text}</Text>
    </View>
  );
}
