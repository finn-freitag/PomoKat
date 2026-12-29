import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PhotoImage } from '@/components/PhotoImage';
import { PhotoThumb } from '@/components/domain';
import { ReportButton } from '@/components/ReportButton';
import { useToast } from '@/components/Toast';
import { Button, ChoiceGroup, EmptyState, Icon, Input, Row, Screen, T } from '@/components/ui';
import { deletePhoto, getSettings, getTree, listPhotos, updatePhoto } from '@/db/repo';
import { PHOTO_GROUPS, PHOTO_KINDS, photoKindLabel } from '@/domain/constants';
import { canEdit, type Photo, type PhotoKind } from '@/domain/types';
import { formatDate, MONTHS } from '@/lib/date';
import { useData } from '@/lib/store';
import { askPhotoSource, capturePhotos, deletePhotoFile } from '@/services/photos';
import { colors, font, radius, space } from '@/theme';

/** Foto-Zeitstrahl pro Baum mit Vorher/Nachher-Vergleich. */
export default function PhotosScreen() {
  const { id, open } = useLocalSearchParams<{ id: string; open?: string }>();
  const toast = useToast();
  const { data: tree } = useData(() => getTree(id), [id]);
  const { data: photos = [] } = useData(() => listPhotos(id), [id]);
  const [kindFilter, setKindFilter] = useState<PhotoKind | null>(null);
  const [group, setGroup] = useState<(typeof PHOTO_GROUPS)[number]['value'] | null>(null);
  const groupDef = PHOTO_GROUPS.find((g) => g.value === group) ?? null;
  const [viewerId, setViewerId] = useState<string | null>(open ?? null);
  const viewer = photos.find((p) => p.id === viewerId) ?? null;
  const setViewer = (p: Photo | null) => setViewerId(p?.id ?? null);
  const [compare, setCompare] = useState<string[] | null>(null); // Auswahlmodus
  const [compareShow, setCompareShow] = useState<[Photo, Photo] | null>(null);

  const shown = photos.filter((p) => (kindFilter ? p.kind === kindFilter : !groupDef || groupDef.kinds.includes(p.kind)));
  // Bestimmungsfotos nach Fotoart gruppieren, sonst nach Saison
  const byKind = group === 'bestimmung';
  // Freigabe „nur lesen“: keine Fotos aufnehmen, bearbeiten oder löschen
  const editable = !tree || canEdit(tree);

  // Gruppierung nach Saison (Jahr + Monat) bzw. bei Bestimmungsfotos nach Fotoart
  const groupMap = new Map<string, Photo[]>();
  for (const p of byKind ? PHOTO_KINDS.flatMap((k) => shown.filter((x) => x.kind === k.value)) : shown) {
    const key = byKind ? `kind:${p.kind}` : p.taken_at.slice(0, 7);
    groupMap.set(key, [...(groupMap.get(key) ?? []), p]);
  }
  const groups = [...groupMap.entries()];

  // Schnellvergleich: letztes „Nachher“ ↔ neuestes Foto
  const lastAfter = photos.find((p) => p.kind === 'nachher');
  const newest = photos[0];
  const quickPair: [Photo, Photo] | null = lastAfter && newest && lastAfter.id !== newest.id ? [lastAfter, newest] : null;

  function toggleCompare(p: Photo) {
    if (!compare) return;
    const next = compare.includes(p.id) ? compare.filter((x) => x !== p.id) : [...compare, p.id].slice(-2);
    setCompare(next);
    if (next.length === 2) {
      const pair = next.map((pid) => photos.find((x) => x.id === pid)!).sort((a, b) => a.taken_at.localeCompare(b.taken_at)) as [Photo, Photo];
      setCompareShow(pair);
      setCompare(null);
    }
  }

  return (
    <Screen
      footer={
        <Row gap={space.sm}>
          <Button title={compare ? 'Abbrechen' : 'Vergleichen'} icon="compare" variant="secondary" onPress={() => setCompare(compare ? null : [])} style={{ flex: 1 }} disabled={photos.length < 2} />
          {editable ? (
            <Button
              title="Foto"
              icon="camera"
              onPress={() =>
                askPhotoSource(async (src) => {
                  const ids = await capturePhotos(src, { tree_id: id, kind: kindFilter ?? 'allgemein' });
                  if (ids.length) toast({ message: ids.length === 1 ? 'Foto gespeichert' : `${ids.length} Fotos gespeichert` });
                })
              }
              style={{ flex: 1 }}
            />
          ) : null}
        </Row>
      }>
      <Stack.Screen options={{ title: `Fotos · Baum ${tree?.label ?? ''}` }} />

      {compare ? (
        <View style={styles.banner}>
          <T bold style={{ color: '#fff' }}>
            Zwei Fotos zum Vergleichen antippen ({compare.length}/2)
          </T>
        </View>
      ) : quickPair ? (
        <Button title="Letztes „Nach Schnitt“ mit aktuellem Foto vergleichen" icon="compare-horizontal" variant="secondary" onPress={() => setCompareShow(quickPair)} />
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
        <ChoiceGroup
          options={PHOTO_GROUPS.map((g) => ({ value: g.value, label: `${g.label} (${photos.filter((p) => g.kinds.includes(p.kind)).length})` }))}
          value={group}
          onChange={(v) => {
            setGroup(v);
            setKindFilter(null);
          }}
          allowDeselect
        />
      </ScrollView>
      {groupDef && groupDef.kinds.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
          <ChoiceGroup
            options={PHOTO_KINDS.filter((k) => groupDef.kinds.includes(k.value)).map((k) => ({ value: k.value, label: k.label, icon: k.icon }))}
            value={kindFilter}
            onChange={setKindFilter}
            allowDeselect
          />
        </ScrollView>
      ) : null}

      {!shown.length ? <EmptyState icon="image-off-outline" title="Keine Fotos" text="Mit „Foto“ unten ein Bild aufnehmen." /> : null}

      {groups.map(([key, list]) => (
        <View key={key} style={{ gap: space.sm }}>
          <View style={styles.timelineHead}>
            <View style={styles.timelineDot} />
            <T bold size={font.title}>
              {key.startsWith('kind:') ? photoKindLabel(key.slice(5) as PhotoKind) : `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`}
            </T>
          </View>
          <View style={styles.grid}>
            {list.map((p) => (
              <View key={p.id} style={compare?.includes(p.id) ? styles.selected : undefined}>
                <PhotoThumb photo={p} size={150} label={`${photoKindLabel(p.kind)} · ${formatDate(p.taken_at)}`} onPress={() => (compare ? toggleCompare(p) : setViewer(p))} />
              </View>
            ))}
          </View>
        </View>
      ))}

      <PhotoViewer
        key={viewer?.id ?? 'none'}
        photo={viewer}
        treeOwnerId={tree?.owner_id ?? null}
        editable={editable}
        onClose={() => setViewer(null)}
        onDelete={(p) =>
          Alert.alert('Foto löschen?', undefined, [
            { text: 'Abbrechen', style: 'cancel' },
            {
              text: 'Löschen',
              style: 'destructive',
              onPress: async () => {
                await deletePhoto(p.id);
                deletePhotoFile(p.uri);
                setViewer(null);
              },
            },
          ])
        }
      />
      <CompareViewer pair={compareShow} onClose={() => setCompareShow(null)} />
    </Screen>
  );
}

function PhotoViewer({ photo, treeOwnerId, editable, onClose, onDelete }: { photo: Photo | null; treeOwnerId: string | null; editable: boolean; onClose: () => void; onDelete: (p: Photo) => void }) {
  const insets = useSafeAreaInsets();
  const { data: settings } = useData(getSettings);
  const [caption, setCaption] = useState(photo?.caption ?? '');
  const [kind, setKind] = useState<PhotoKind>(photo?.kind ?? 'allgemein');
  if (!photo) return null;
  const save = async () => {
    await updatePhoto(photo.id, { caption: caption.trim() || null, kind });
    onClose();
  };
  // Fremd ist, was jemand anderes hochgeladen hat – auch am eigenen Baum
  const uploader = settings?.accountId && photo.created_by && photo.created_by !== settings.accountId ? { id: photo.created_by, name: photo.user_name ?? 'Diese Person' } : null;
  const onBlocked = () => {
    onClose();
    // Gehört der Baum der blockierten Person, entfernt ihn der Sync vom Gerät
    if (uploader && uploader.id === treeOwnerId) router.dismissTo('/trees');
  };
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.viewer, { paddingTop: insets.top }]}>
        <Row style={{ justifyContent: 'space-between', padding: space.sm }}>
          <Text style={styles.viewerTitle}>{formatDate(photo.taken_at)}</Text>
          <Pressable onPress={onClose} style={styles.viewerClose} accessibilityLabel="Schließen">
            <Icon name="close" size={34} color="#fff" />
          </Pressable>
        </Row>
        <PhotoImage photo={photo} style={{ flex: 1 }} contentFit="contain" />
        {uploader ? (
          <Row style={{ justifyContent: 'space-between', paddingHorizontal: space.lg, paddingTop: space.sm, paddingBottom: editable || photo.caption ? 0 : insets.bottom + space.sm }}>
            <Text style={{ color: '#fff', fontSize: font.small, flex: 1 }}>Foto von {uploader.name}</Text>
            <ReportButton item={{ target: { type: 'photo', id: photo.id }, label: 'Dieses Foto', path: `/app/trees/${photo.tree_id}/photos` }} person={uploader} onBlocked={onBlocked} variant="secondary" />
          </Row>
        ) : null}
        {editable ? (
        <ScrollView style={{ maxHeight: 300 }} contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: insets.bottom + space.lg }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <ChoiceGroup options={PHOTO_KINDS.map((k) => ({ value: k.value, label: k.label }))} value={kind} onChange={(v) => v && setKind(v)} />
          </ScrollView>
          <Input value={caption} onChangeText={setCaption} placeholder="Beschreibung (optional)" />
          <Row gap={space.sm}>
            <Button title="Löschen" icon="delete-outline" variant="danger" onPress={() => onDelete(photo)} style={{ flex: 1 }} />
            <Button title="Speichern" icon="check" onPress={save} style={{ flex: 1.5 }} />
          </Row>
        </ScrollView>
        ) : photo.caption ? (
          <Text style={[styles.viewerTitle, { padding: space.lg, paddingBottom: insets.bottom + space.lg }]}>{photo.caption}</Text>
        ) : null}
      </View>
    </Modal>
  );
}

function CompareViewer({ pair, onClose }: { pair: [Photo, Photo] | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  if (!pair) return null;
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.viewer, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <Row style={{ justifyContent: 'space-between', padding: space.sm }}>
          <Text style={styles.viewerTitle}>Vergleich</Text>
          <Pressable onPress={onClose} style={styles.viewerClose} accessibilityLabel="Schließen">
            <Icon name="close" size={34} color="#fff" />
          </Pressable>
        </Row>
        {pair.map((p) => (
          <View key={p.id} style={{ flex: 1, padding: space.xs }}>
            <PhotoImage photo={p} style={{ flex: 1, borderRadius: radius.sm }} contentFit="contain" />
            <Text style={styles.compareLabel}>
              {photoKindLabel(p.kind)} · {formatDate(p.taken_at)}
            </Text>
          </View>
        ))}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  banner: { backgroundColor: colors.info, borderRadius: radius.md, padding: space.md },
  timelineHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  timelineDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: colors.primary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingLeft: 22, borderLeftWidth: 3, borderLeftColor: colors.primarySoft, marginLeft: 5 },
  selected: { borderWidth: 4, borderColor: colors.accent, borderRadius: radius.sm },
  viewer: { flex: 1, backgroundColor: '#000' },
  viewerTitle: { color: '#fff', fontSize: font.title, fontWeight: '700', paddingLeft: space.sm },
  viewerClose: { width: 60, height: 60, alignItems: 'center', justifyContent: 'center' },
  compareLabel: { color: '#fff', fontSize: font.label, fontWeight: '700', textAlign: 'center', paddingVertical: 4 },
});
