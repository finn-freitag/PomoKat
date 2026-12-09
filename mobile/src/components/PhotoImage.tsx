import { Image, type ImageContentFit } from 'expo-image';
import type { StyleProp, ImageStyle } from 'react-native';
import { View } from 'react-native';

import type { Photo } from '@/domain/types';
import { usePhotoSource } from '@/services/photoSource';
import { colors } from '@/theme';
import { Icon } from './ui';

/** Foto lokal oder aus der Cloud (mit Disk-Cache). */
export function PhotoImage({ photo, style, contentFit = 'cover' }: { photo: Pick<Photo, 'id' | 'uri' | 'remote_file'>; style: StyleProp<ImageStyle>; contentFit?: ImageContentFit }) {
  const source = usePhotoSource(photo);
  if (!source) {
    return (
      <View style={[style as object, { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceAlt }]}>
        <Icon name="cloud-off-outline" size={28} color={colors.textMuted} />
      </View>
    );
  }
  return <Image source={source} style={style} contentFit={contentFit} transition={100} cachePolicy="disk" />;
}
