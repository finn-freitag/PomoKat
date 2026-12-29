import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { REPORT_DESCRIPTION_MAX, REPORT_REASONS, reportMailtoHref, type ReportReason, type ReportTarget } from '@pomokat/shared';
import { CloudError } from '@/services/cloudAuth';
import { blockUser, connectedCloudFeatures, countSharesTo, sendReport, useCloudFeatures } from '@/services/reports';
import { colors, font, space } from '@/theme';
import { Sheet } from './Sheet';
import { useToast } from './Toast';
import { Button, Card, ChoiceGroup, confirmDestructive, Field, Input, Row, T } from './ui';

export type Person = { id: string; name: string };
/** Meldbarer Inhalt mit Anzeigename, z. B. „Dieser Baum“. `path` ist seine Seite in der Cloud. */
export type ReportItem = { target: ReportTarget; label: string; path: string };

const errorText = (e: unknown) =>
  e instanceof CloudError && e.status === 0
    ? 'Keine Verbindung zum Server. Bitte prüfe deine Internetverbindung und versuche es noch einmal.'
    : e instanceof Error
      ? e.message
      : String(e);

/** Rückfrage und Blockieren einer Person (gemeinsam für Freigaben und Melden). */
function useBlockPerson(person: Person, onBlocked?: () => void) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const ask = () =>
    run(async () => {
      const own = await countSharesTo(person.id);
      confirmDestructive(
        `${person.name} blockieren?`,
        [
          'Alle Freigaben dieser Person an dich werden entfernt, neue sind nicht mehr möglich.',
          ...(own ? [`Du hast dieser Person selbst etwas freigegeben (${own}). Das bleibt bestehen. Entziehen kannst du es unter „Freigaben“.`] : []),
          'Aufheben kannst du das unter Mehr → PomoKat-Cloud → Blockierte Personen. Entfernte Freigaben kommen dadurch nicht zurück.',
        ].join('\n\n'),
        'Blockieren',
        () =>
          run(async () => {
            await blockUser(person.id);
            onBlocked?.();
            toast({ message: `${person.name} ist blockiert` });
          }),
      );
    });

  return { ask, busy, error };
}

/** „Person blockieren“ – ausgeblendet, wenn die Cloud es (noch) nicht kann. */
export function BlockButton({ person, onBlocked }: { person: Person; onBlocked?: () => void }) {
  const features = useCloudFeatures();
  const { ask, busy, error } = useBlockPerson(person, onBlocked);
  if (!features?.blocking) return null;
  return (
    <>
      <Button title="Person blockieren" icon="account-cancel-outline" variant="ghost" compact onPress={ask} loading={busy} />
      {error ? <T style={{ color: colors.accent }}>{error}</T> : null}
    </>
  );
}

/** „Melden“ für Inhalte und Personen aus der Cloud, die nicht dir gehören. */
export function ReportButton({ item, person, onBlocked, variant = 'ghost' }: { item?: ReportItem; person: Person; onBlocked?: () => void; variant?: 'ghost' | 'secondary' }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button title="Melden" icon="flag-outline" variant={variant} compact onPress={() => setOpen(true)} />
      {open ? (
        <ReportSheet
          item={item}
          person={person}
          onClose={() => setOpen(false)}
          onBlocked={() => {
            setOpen(false);
            onBlocked?.();
          }}
        />
      ) : null}
    </>
  );
}

type Outcome =
  | { kind: 'sent' }
  /** Mailprogramm geöffnet: Ob die Mail abgeschickt wird, weiß die App nicht. */
  | { kind: 'mail'; opened: boolean; email: string }
  | { kind: 'off'; baseUrl: string };

function ReportSheet({ item, person, onClose, onBlocked }: { item?: ReportItem; person: Person; onClose: () => void; onBlocked: () => void }) {
  const [what, setWhat] = useState<'item' | 'person'>(item ? 'item' : 'person');
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const features = useCloudFeatures();

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const f = await connectedCloudFeatures();
      const target: ReportTarget = what === 'item' && item ? item.target : { type: 'user', id: person.id };
      if (f.reportMode === 'server') {
        await sendReport({ ...target, reason, description: description.trim() || null });
        setOutcome({ kind: 'sent' });
        return;
      }
      const href =
        f.reportMode === 'mail' && f.reportEmail
          ? reportMailtoHref(f.reportEmail, {
              instanceName: f.instanceName,
              baseUrl: f.baseUrl,
              path: item?.path ?? '/app/shares',
              label: what === 'item' && item ? `${item.label} von ${person.name}` : `Person: ${person.name}`,
              reason,
              description,
            })
          : null;
      if (!href || !f.reportEmail) {
        setOutcome({ kind: 'off', baseUrl: f.baseUrl });
        return;
      }
      const opened = await Linking.openURL(href).then(
        () => true,
        () => false,
      );
      setOutcome({ kind: 'mail', opened, email: f.reportEmail });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (outcome) {
    return (
      <Sheet visible onClose={onClose} title={outcome.kind === 'sent' ? 'Meldung verschickt' : 'Melden'}>
        {outcome.kind === 'sent' ? (
          <T>Danke! Deine Meldung wurde an die Betreiber der Cloud verschickt. Bei Rückfragen melden sie sich per E-Mail bei dir.</T>
        ) : outcome.kind === 'mail' ? (
          <>
            <T>{outcome.opened ? 'Dein Mailprogramm wurde geöffnet. Die Meldung geht erst raus, wenn du die E-Mail dort abschickst. Falls nichts aufgegangen ist, schreibe an:' : 'Auf diesem Gerät ist kein Mailprogramm eingerichtet. Schreibe deine Meldung bitte an:'}</T>
            <Text selectable style={{ fontSize: font.body, fontWeight: '700', color: colors.text }}>
              {outcome.email}
            </Text>
          </>
        ) : (
          <>
            <T>Diese Cloud nimmt keine Meldungen aus der App an. Wende dich bitte direkt an die Betreiber. Kontaktdaten stehen im Impressum.</T>
            <Button title="Impressum öffnen" icon="open-in-new" variant="secondary" onPress={() => Linking.openURL(`${outcome.baseUrl}/impressum`).catch(() => {})} />
          </>
        )}
        {features?.blocking ? (
          <Card>
            <T muted size={font.small}>
              Du möchtest von {person.name} nichts mehr geteilt bekommen?
            </T>
            <BlockButton person={person} onBlocked={onBlocked} />
          </Card>
        ) : null}
        <Button title="Schließen" onPress={onClose} />
      </Sheet>
    );
  }

  return (
    <Sheet visible onClose={onClose} title="Melden">
      <T muted size={font.small}>
        {features?.reportMode === 'mail'
          ? 'Die Meldung geht an die Betreiber deiner Cloud. Dafür öffnet sich dein Mailprogramm.'
          : 'Die Meldung geht per E-Mail an die Betreiber deiner Cloud, zusammen mit deinem Benutzernamen und deiner E-Mail-Adresse.'}
      </T>
      {item ? (
        <Field label="Was möchtest du melden?">
          <ChoiceGroup
            options={[
              { value: 'item' as const, label: item.label },
              { value: 'person' as const, label: person.name },
            ]}
            value={what}
            onChange={(v) => v && setWhat(v)}
          />
        </Field>
      ) : (
        <T>
          Gemeldet wird: <T bold>{person.name}</T>
        </T>
      )}
      <Field label="Grund (freiwillig)">
        <ChoiceGroup options={REPORT_REASONS.map((r) => ({ value: r.value, label: r.label }))} value={reason} onChange={setReason} allowDeselect />
      </Field>
      <Field label="Beschreibung (freiwillig)">
        <Input value={description} onChangeText={setDescription} multiline maxLength={REPORT_DESCRIPTION_MAX} placeholder="Was ist das Problem?" />
      </Field>
      {error ? <T style={{ color: colors.accent }}>{error}</T> : null}
      <Row gap={space.sm}>
        <Button title="Abbrechen" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
        <Button title="Meldung senden" icon="flag-outline" onPress={send} loading={busy} style={{ flex: 1.5 }} />
      </Row>
    </Sheet>
  );
}

/** Zeile „Melden“ und „Person blockieren“ unter fremden Bäumen und Flächen. */
export function ForeignContentActions({ item, person }: { item: ReportItem; person: Person }) {
  // Nach dem Blockieren entfernt der Sync den Inhalt vom Gerät
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <Row wrap gap={space.sm} style={{ justifyContent: 'center' }}>
      <ReportButton item={item} person={person} onBlocked={leave} />
      <BlockButton person={person} onBlocked={leave} />
    </Row>
  );
}
