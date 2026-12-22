import { useState } from 'react';
import { Image, ScrollView, useWindowDimensions, View } from 'react-native';
import { Icon, Text } from './ui';

// The court's photos, swiped sideways one at a time with a "2 of 5" counter. Without photos, a quiet placeholder.
// `inset` is the screen's side padding, so each photo is as wide as the content and snaps cleanly.
export function CourtGallery({ images, inset = 40 }: { images: { id: string; url: string }[]; inset?: number }) {
  const { width: screen } = useWindowDimensions();
  const width = screen - inset;
  const [index, setIndex] = useState(0);

  if (images.length === 0) {
    return (
      <View className="h-56 items-center justify-center rounded-[20px] border border-line bg-field">
        <Icon name="image" size={28} tone="fgMuted" />
      </View>
    );
  }

  return (
    <View className="overflow-hidden rounded-[20px] border border-line bg-field">
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        accessibilityLabel={`Court photos, ${images.length}`}
      >
        {images.map((image, i) => (
          <Image key={image.id} source={{ uri: image.url }} accessibilityIgnoresInvertColors accessibilityLabel={`Photo ${i + 1} of ${images.length}`} style={{ width, height: 224 }} resizeMode="cover" />
        ))}
      </ScrollView>
      {images.length > 1 ? (
        <View className="absolute bottom-3 right-3 rounded-full bg-canvas/80 px-3 py-1">
          <Text variant="caption">
            {index + 1} of {images.length}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
