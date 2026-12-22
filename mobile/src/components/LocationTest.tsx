import * as Location from 'expo-location';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Text } from './ui';

export function LocationTest() {
  const [text, setText] = useState('No location yet');

  async function locate() {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      setText('Location permission denied');
      return;
    }
    const { coords } = await Location.getCurrentPositionAsync({});
    setText(`${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`);
  }

  return (
    <View style={{ gap: 8 }}>
      <Button title="Get my location" onPress={locate} />
      <Text>{text}</Text>
    </View>
  );
}
