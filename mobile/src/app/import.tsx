import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { useToast } from '@/components/Toast';
import { Badge, Button, Card, ChoiceGroup, confirmDestructive, Field, Icon, KeyValue, Row, Screen, SectionTitle, T, Toggle } from '@/components/ui';
import { getStats, listMeadows } from '@/db/repo';
import { speciesDef } from '@/domain/constants';
import { formatDate } from '@/lib/date';
import { goToMap } from '@/lib/nav';
import { useData } from '@/lib/store';
import {
  commitDatasetImport,
  pickAndAnalyzeImportFile,
  restoreBackupToDb,
  type AnalyzedImportFile,
  type CommitDatasetResult,
} from '@/services/importService';
import { boundsFromPoints } from '@pomokat/shared';
import { colors, font, space } from '@/theme';

export default function ImportScreen() {
  const toast = useToast();
  const { data: meadows = [] } = useData(listMeadows);
  const { data: stats } = useData(getStats);

  const [file, setFile] = useState<AnalyzedImportFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [targetMeadowId, setTargetMeadowId] = useState<string>('auto');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [doneDataset, setDoneDataset] = useState<CommitDatasetResult | null>(null);

  const hasLocalData = (stats?.trees ?? 0) > 0 || (stats?.meadows ?? 0) > 0;

  async function chooseFile() {
    setBusy(true);
    setDoneDataset(null);
    try {
      const analyzed = await pickAndAnalyzeImportFile();
      if (analyzed) {
        setFile(analyzed);
        setRestoreMode('merge');
        setTargetMeadowId('auto');
      }
    } catch (e) {
      Alert.alert('Datei konnte nicht gelesen werden', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function executeRestore() {
    if (!file || file.kind !== 'backup') return;
    const run = async () => {
      setBusy(true);
      try {
        const res = await restoreBackupToDb(file.backup, file.photos, hasLocalData ? restoreMode : 'merge');
        setFile(null);
        toast({
          message: `Sicherung geladen: ${res.trees} Bäume, ${res.meadows} Flächen${res.photosRestored ? `, ${res.photosRestored} Fotos` : ''}`,
        });
        router.back();
      } catch (e) {
        Alert.alert('Wiederherstellung fehlgeschlagen', e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    };

    if (hasLocalData && restoreMode === 'replace') {
      confirmDestructive(
        'Lokale Daten ersetzen?',
        'Alle aktuell auf diesem Gerät gespeicherten Flächen, Bäume, Einträge und lokalen Fotos werden durch die Sicherung ersetzt.',
        'Ersetzen',
        run,
      );
      return;
    }
    await run();
  }

  async function executeDatasetImport() {
    if (!file || file.kind !== 'dataset') return;
    setBusy(true);
    try {
      const res = await commitDatasetImport(file.dataset, {
        targetMeadowId,
        skipExistingShortIds: skipDuplicates,
      });
      setFile(null);
      setDoneDataset(res);
      toast({
        message: `Importiert: ${res.treesCreated} Bäume${res.meadowsCreated ? `, ${res.meadowsCreated} Flächen` : ''}`,
      });
    } catch (e) {
      Alert.alert('Import fehlgeschlagen', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Daten importieren' }} />

      <Card>
        <Row gap={space.sm}>
          <Icon name="file-import-outline" size={30} color={colors.primary} />
          <View style={{ flex: 1, gap: 2 }}>
            <T bold size={font.title}>
              Sicherung oder Bestandsdaten wählen
            </T>
            <T muted size={font.small}>
              Unterstützt PomoKat-Sicherungen (.zip inkl. Fotos, .json) sowie Bestandsdaten aus QGIS, QField, Excel, SEPP oder GPS-Geräten (.geojson, .csv, .kml, .gpx – auch ETRS89/UTM32).
            </T>
          </View>
        </Row>
        <Button
          title={file ? 'Andere Datei auswählen …' : 'Datei auswählen …'}
          icon="folder-open-outline"
          variant={file ? 'secondary' : 'primary'}
          big={!file}
          loading={busy && !file}
          onPress={chooseFile}
        />
      </Card>

      {doneDataset ? (
        <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primary }}>
          <Row gap={space.sm}>
            <Icon name="check-circle" size={28} color={colors.primaryDark} />
            <T bold size={font.title} style={{ color: colors.primaryDark }}>
              Import abgeschlossen
            </T>
          </Row>
          <KeyValue k="Importierte Bäume" v={String(doneDataset.treesCreated)} />
          {doneDataset.meadowsCreated ? <KeyValue k="Angelegte Flächen" v={String(doneDataset.meadowsCreated)} /> : null}
          {doneDataset.varietiesCreated ? <KeyValue k="Neue eigene Sorten" v={String(doneDataset.varietiesCreated)} /> : null}
          {doneDataset.skippedDuplicates ? <KeyValue k="Übersprungene Duplikate" v={String(doneDataset.skippedDuplicates)} /> : null}
          <Row gap={space.sm}>
            {doneDataset.fitPoints.length > 0 ? (
              <Button
                title="Auf Karte zeigen"
                icon="map-search-outline"
                style={{ flex: 1 }}
                onPress={() => {
                  const b = boundsFromPoints(doneDataset.fitPoints, 40);
                  if (b) goToMap({ focusBounds: JSON.stringify(b) });
                  else router.navigate('/');
                }}
              />
            ) : null}
            <Button title="Zur Baumliste" icon="tree" variant="secondary" style={{ flex: 1 }} onPress={() => router.navigate('/trees')} />
          </Row>
        </Card>
      ) : null}

      {file && file.kind === 'backup' ? (
        <>
          <SectionTitle>Vorschau: Datensicherung</SectionTitle>
          <Card>
            <Row wrap gap={space.xs}>
              <Badge label={file.formatLabel} color={colors.primaryDark} bg={colors.primarySoft} icon="database-import-outline" />
              <Badge label={file.filename} color={colors.textMuted} bg={colors.surfaceAlt} icon="file-outline" />
            </Row>
            {file.backup.exportedAt ? <KeyValue k="Gesichert am" v={formatDate(file.backup.exportedAt)} /> : null}
            <KeyValue k="Flächen" v={String(file.backup.counts.meadows)} />
            <KeyValue k="Bäume" v={String(file.backup.counts.trees)} />
            <KeyValue k="Sorten am Baum" v={String(file.backup.counts.grafts)} />
            {file.backup.counts.customVarieties ? <KeyValue k="Eigene Sorten" v={String(file.backup.counts.customVarieties)} /> : null}
            <KeyValue k="Pflege- & Ertragseinträge" v={String(file.backup.counts.logs)} />
            <KeyValue
              k="Fotos"
              v={
                file.photos
                  ? `${file.backup.counts.photos} (${file.backup.counts.embeddedPhotoFiles} Bilddateien im ZIP)`
                  : `${file.backup.counts.photos} (nur Metadaten im JSON)`
              }
            />
            {file.backup.counts.tasks ? <KeyValue k="Geplante Maßnahmen" v={String(file.backup.counts.tasks)} /> : null}

            {hasLocalData ? (
              <Field
                label="Modus bei vorhandenen Daten"
                hint={
                  restoreMode === 'merge'
                    ? 'Behält deine bestehenden Einträge und ergänzt bzw. aktualisiert Daten aus der Sicherung.'
                    : 'Achtung: Löscht vorher alle lokalen Daten auf diesem Gerät.'
                }>
                <ChoiceGroup
                  options={[
                    { value: 'merge', label: 'Zusammenführen (empfohlen)', icon: 'source-merge' },
                    { value: 'replace', label: 'Lokale Daten ersetzen', icon: 'alert-outline', color: colors.accent },
                  ]}
                  value={restoreMode}
                  onChange={(v) => v && setRestoreMode(v)}
                />
              </Field>
            ) : null}

            <Button
              title={busy ? 'Stelle wieder her …' : 'Sicherung jetzt wiederherstellen'}
              icon="database-import-outline"
              variant={hasLocalData && restoreMode === 'replace' ? 'danger' : 'primary'}
              big
              loading={busy}
              onPress={executeRestore}
            />
          </Card>
        </>
      ) : null}

      {file && file.kind === 'dataset' ? (
        <>
          <SectionTitle>Vorschau: Bestandsdaten</SectionTitle>
          <Card>
            <Row wrap gap={space.xs}>
              <Badge label={file.formatLabel} color={colors.primaryDark} bg={colors.primarySoft} icon="map-marker-plus" />
              <Badge label={file.filename} color={colors.textMuted} bg={colors.surfaceAlt} icon="file-outline" />
            </Row>
            <KeyValue k="Erkannte Flächen (Polygone)" v={String(file.dataset.meadows.length)} />
            <KeyValue
              k="Erkannte Bäume"
              v={`${file.dataset.trees.length} (${file.dataset.trees.filter((t) => t.lat != null && t.lng != null).length} mit Position)`}
            />
            <KeyValue
              k="Bäume mit Sortenangabe"
              v={String(file.dataset.trees.filter((t) => t.grafts.some((g) => g.varietyName || g.workingName)).length)}
            />

            {file.dataset.trees.length > 0 ? (
              <View style={{ gap: 4, paddingTop: space.xs }}>
                <T bold size={font.small}>
                  Beispiele aus der Datei:
                </T>
                {file.dataset.trees.slice(0, 5).map((t, idx) => (
                  <T key={idx} muted size={font.small} numberOfLines={1}>
                    · {[
                      t.label ? `Nr. ${t.label}` : t.shortId ? `ID ${t.shortId}` : `Baum ${idx + 1}`,
                      speciesDef(t.species).label,
                      t.grafts.map((g) => g.varietyName ?? g.workingName).filter(Boolean).join(', ') || null,
                      t.meadowName ? `(${t.meadowName})` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </T>
                ))}
              </View>
            ) : null}

            {file.dataset.warnings.length > 0 ? (
              <View style={{ backgroundColor: colors.warnSoft, borderRadius: 10, padding: space.sm, gap: 2 }}>
                <T bold size={font.small} style={{ color: colors.warn }}>
                  Hinweise ({file.dataset.warnings.length})
                </T>
                {file.dataset.warnings.slice(0, 3).map((w, i) => (
                  <T key={i} size={font.small} muted>
                    {w}
                  </T>
                ))}
              </View>
            ) : null}

            <Field label="Flächen-Zuordnung" hint="„Automatisch“ übernimmt Flächennamen aus der Datei oder prüft, in welchem Wiesen-Umriss der Baum liegt.">
              <ChoiceGroup
                options={[
                  { value: 'auto', label: 'Automatisch' },
                  { value: 'none', label: 'Ohne Fläche' },
                  ...meadows.map((m) => ({ value: m.id, label: m.name })),
                ]}
                value={targetMeadowId}
                onChange={(v) => v && setTargetMeadowId(v)}
              />
            </Field>

            <Toggle
              label="Vorhandene Baum-IDs überspringen"
              hint="Verhindert Duplikate beim erneuten Import einer PomoKat-Datei."
              value={skipDuplicates}
              onChange={setSkipDuplicates}
            />

            <Button
              title={busy ? 'Importiere …' : `${file.dataset.trees.length} Bäume${file.dataset.meadows.length ? ` & ${file.dataset.meadows.length} Flächen` : ''} importieren`}
              icon="check-bold"
              big
              loading={busy}
              disabled={file.dataset.trees.length === 0 && file.dataset.meadows.length === 0}
              onPress={executeDatasetImport}
            />
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
