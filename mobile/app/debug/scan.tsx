import { CameraView, useCameraPermissions } from 'expo-camera';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from '../../src/components/ui';

export default function ScanScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [code, setCode] = useState<string | null>(null);

  if (!permission) return null;
  if (!permission.granted) {
    return (
      <View style={styles.center}>
        <Text>Camera access is needed to scan court QR codes.</Text>
        <Button title="Allow camera" onPress={requestPermission} />
      </View>
    );
  }

  return (
    <View style={styles.flex}>
      <CameraView
        style={styles.flex}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={code ? undefined : ({ data }) => setCode(data)}
      />
      <View style={styles.result}>
        <Text>{code ? `Scanned: ${code}` : 'Point at a QR code'}</Text>
        {code && <Button title="Scan again" onPress={() => setCode(null)} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 16 },
  result: { padding: 16, gap: 8 },
});
