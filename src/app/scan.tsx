import Ionicons from '@expo/vector-icons/Ionicons';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { router } from 'expo-router';
import { useRef } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui';
import { colors, space } from '@/lib/theme';
import { fonts } from '@/lib/fonts';

// Scan a ticket, pass or entry tag and look it up.
export default function Scan() {
  const [perm, requestPerm] = useCameraPermissions();
  const done = useRef(false);

  const onBarcode = (r: BarcodeScanningResult) => {
    if (done.current || !r.data) return;
    done.current = true;
    router.dismissTo({ pathname: '/lookup', params: { q: r.data, at: String(Date.now()) } });
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {perm?.granted ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128', 'code39'] }}
          onBarcodeScanned={onBarcode}
        />
      ) : null}
      <SafeAreaView style={s.overlay}>
        <View style={s.top}>
          <Pressable onPress={() => router.back()} hitSlop={16} accessibilityRole="button" accessibilityLabel="Close">
            <Ionicons name="close" size={30} color="#fff" />
          </Pressable>
        </View>
        {perm?.granted ? (
          <>
            <View style={s.frame} />
            <Text style={s.hint}>Point at a ticket, pass or entry tag</Text>
          </>
        ) : perm ? (
          <View style={s.ask}>
            <Text style={s.hint}>FairCentral Staff needs the camera to scan tickets, passes and entry tags.</Text>
            {perm.canAskAgain ? (
              <Button title="Allow camera" onPress={requestPerm} />
            ) : (
              <Button title="Open settings" onPress={() => Linking.openSettings()} />
            )}
          </View>
        ) : null}
        <View />
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'space-between', alignItems: 'center', padding: space.xl },
  top: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'flex-end' },
  frame: { width: 250, height: 250, borderWidth: 3, borderColor: colors.gold, borderRadius: 24 },
  hint: { color: '#fff', fontSize: 17, fontFamily: fonts.bold, textAlign: 'center', marginTop: space.lg },
  ask: { gap: space.lg, alignSelf: 'stretch' },
});
