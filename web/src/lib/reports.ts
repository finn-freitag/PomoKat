import 'server-only';

import { sql } from 'drizzle-orm';

import {
  isReportContact,
  isUuid,
  isValidShortId,
  REPORT_DESCRIPTION_MAX,
  REPORT_PAGE_SELF_PICK,
  reportReasonLabel,
  resolveVisibility,
  type AccessRole,
  type ReportMode,
  type ReportTargetType,
  type VisibilityOverride,
} from '@pomokat/shared';
import { LIMITS, rateLimit } from './auth/rateLimit';
import { canRead, meadowRoleSql, treeRoleSql } from './data/access';
import { ensureMeadowShortId } from './data/mutate';
import { findVisiblePerson } from './data/people';
import { isPhotoPublic } from './data/public';
import { db } from './db';
import type { EmailContent } from './email/template';
import { env } from './env';
import { mailEnabled, sendMail } from './mail';

/**
 * Inhalte und Personen melden – gemeinsame Logik für die App (POST /api/v1/reports)
 * und die Website (reportAction). Die Meldung geht nur als E-Mail an REPORT_EMAIL.
 *
 * Wer melden will, ist angemeldet oder gibt eine E-Mail-Adresse an; dazu kommen Limits,
 * damit das Postfach der Moderation nicht mit automatischen Meldungen geflutet wird.
 *
 * Vom Client kommen ausschließlich Art und ID des Inhalts, Grund, Beschreibung und
 * (ohne Anmeldung) die Kontaktadresse. Bezeichnung, Besitzer und Link stammen aus
 * der Datenbank, und zwar nur, wenn die meldende Person den Inhalt sehen darf.
 */

export type Reporter = { user: { id: string; username: string; display_name: string; email: string; email_verified_at: unknown } } | { ip: string; contact?: unknown };

export type ReportInput = { type?: unknown; id?: unknown; reason?: unknown; description?: unknown };

export type ReportResult = { ok: true } | { ok: false; status: 400 | 404 | 429 | 502 | 503; error: string };

/** Wie diese Instanz Meldungen annimmt (siehe ReportMode). */
export function reportMode(): ReportMode {
  if (!env.reportEmail) return 'off';
  return mailEnabled() ? 'server' : 'mail';
}

// Steuerzeichen und Zeichen, die die Schreibrichtung umkehren (täuschende Anzeige)
const UNSAFE_CHARS = /[\p{Cc}\u2028\u2029\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu;

/** Alles, was der Melden-Knopf im Browser braucht. Die Meldeadresse steht nur ohne SMTP auf der Seite. */
export type ReportChannel = { mode: 'server'; guest: boolean } | { mode: 'mail'; email: string; instanceName: string; baseUrl: string };

/** Meldeweg für den Melden-Knopf, null = Knopf ausblenden. */
export function reportChannel(signedIn: boolean): ReportChannel | null {
  const mode = reportMode();
  if (mode === 'off') return null;
  return mode === 'server' ? { mode, guest: !signedIn } : { mode, email: env.reportEmail, instanceName: env.instanceName, baseUrl: env.baseUrl };
}

/** Eine Zeile aus Nutzereingaben für Betreff und Aufzählung: ohne Umbrüche und Steuerzeichen, begrenzt. */
export function singleLine(s: string, max = 120): string {
  const chars = [...s.replace(UNSAFE_CHARS, ' ').replace(/\s+/g, ' ').trim()];
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : chars.join('');
}

/** Mehrzeiliger Text: Umbrüche vereinheitlicht, übrige Steuerzeichen entfernt. */
export function multiLine(s: string): string {
  return s
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(UNSAFE_CHARS, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

type Person = { id: string; username: string; display_name: string };

type Resolved = {
  /** Bezeichnung für Betreff und Mail, z. B. „Baum 12 (abcde)“ */
  label: string;
  /** Pfad zum Ansehen */
  path: string;
  recordId: string | null;
  owner: Person | null;
  /** Bei Fotos: wer es hochgeladen hat, falls nicht die Eigentümerin selbst */
  uploader?: Person | null;
  isPublic: boolean;
  /** Konto, das für den Inhalt verantwortlich ist (eigene Inhalte lassen sich nicht melden) */
  responsibleId: string | null;
};

type OwnerCols = { owner_id: string; owner_username: string; owner_name: string; owner_active: boolean; default_visibility: VisibilityOverride };
const OWNER_COLS = sql`u.id AS owner_id, u.username AS owner_username, u.display_name AS owner_name, u.disabled_at IS NULL AS owner_active, u.default_visibility`;
const ownerOf = (r: OwnerCols): Person => ({ id: r.owner_id, username: r.owner_username, display_name: r.owner_name });

const NO_ROLE = sql`NULL::text`;

async function resolveTree(id: string, viewerId: string | null): Promise<Resolved | null> {
  const shortId = id.toLowerCase();
  const key = isUuid(id) ? sql`t.id = ${id}` : isValidShortId(shortId) ? sql`t.short_id = ${shortId}` : null;
  if (!key) return null;
  const [t] = await db.execute<
    OwnerCols & { id: string; short_id: string; label: string | null; visibility: VisibilityOverride; meadow_name: string | null; meadow_visibility: VisibilityOverride; role: AccessRole | null }
  >(sql`
    SELECT t.id, t.short_id, t.label, t.visibility, m.name AS meadow_name, m.visibility AS meadow_visibility, ${OWNER_COLS},
      ${viewerId ? treeRoleSql(viewerId) : NO_ROLE} AS role
    FROM trees t JOIN users u ON u.id = t.owner_id LEFT JOIN meadows m ON m.id = t.meadow_id AND m.deleted_at IS NULL
    WHERE ${key} AND t.deleted_at IS NULL`);
  if (!t) return null;
  const isPublic = t.owner_active && resolveVisibility(t.default_visibility, t.meadow_visibility, t.visibility).listed;
  if (!isPublic && !canRead(t.role)) return null;
  return {
    label: `Baum ${t.label ? `${singleLine(t.label, 40)} (${t.short_id})` : t.short_id}${t.meadow_name ? `, Fläche ${singleLine(t.meadow_name, 60)}` : ''}`,
    path: `/b/${t.short_id}`,
    recordId: t.id,
    owner: ownerOf(t),
    isPublic,
    responsibleId: t.owner_id,
  };
}

async function resolveMeadow(id: string, viewerId: string | null): Promise<Resolved | null> {
  const shortId = id.toLowerCase();
  const key = isUuid(id) ? sql`m.id = ${id}` : isValidShortId(shortId) ? sql`m.short_id = ${shortId}` : null;
  if (!key) return null;
  const [m] = await db.execute<OwnerCols & { id: string; short_id: string | null; name: string; visibility: VisibilityOverride; role: AccessRole | null }>(sql`
    SELECT m.id, m.short_id, m.name, m.visibility, ${OWNER_COLS}, ${viewerId ? meadowRoleSql(viewerId) : NO_ROLE} AS role
    FROM meadows m JOIN users u ON u.id = m.owner_id WHERE ${key} AND m.deleted_at IS NULL`);
  if (!m) return null;
  const isPublic = m.owner_active && resolveVisibility(m.default_visibility, m.visibility).listed;
  if (!isPublic && !canRead(m.role)) return null;
  const sid = m.short_id ?? (await ensureMeadowShortId(m.id));
  return {
    label: `Fläche ${singleLine(m.name, 60)} (${sid})`,
    path: `/w/${sid}`,
    recordId: m.id,
    owner: ownerOf(m),
    isPublic,
    responsibleId: m.owner_id,
  };
}

async function resolvePhoto(id: string, viewerId: string | null): Promise<Resolved | null> {
  if (!isUuid(id)) return null;
  const [p] = await db.execute<
    OwnerCols & { id: string; short_id: string; label: string | null; role: AccessRole | null; up_id: string | null; up_username: string | null; up_name: string | null }
  >(sql`
    SELECT p.id, t.short_id, t.label, ${OWNER_COLS}, ${viewerId ? treeRoleSql(viewerId) : NO_ROLE} AS role,
      c.id AS up_id, c.username AS up_username, c.display_name AS up_name
    FROM photos p JOIN trees t ON t.id = p.tree_id JOIN users u ON u.id = t.owner_id LEFT JOIN users c ON c.id = p.created_by
    WHERE p.id = ${id} AND p.deleted_at IS NULL AND t.deleted_at IS NULL`);
  if (!p) return null;
  const isPublic = await isPhotoPublic(p.id);
  if (!isPublic && !canRead(p.role)) return null;
  return {
    label: `Foto an Baum ${p.label ? `${singleLine(p.label, 40)} (${p.short_id})` : p.short_id}`,
    path: `/api/v1/photos/${p.id}/file`,
    recordId: p.id,
    owner: ownerOf(p),
    uploader: p.up_id && p.up_id !== p.owner_id ? { id: p.up_id, username: p.up_username!, display_name: p.up_name! } : null,
    isPublic,
    responsibleId: p.up_id ?? p.owner_id,
  };
}

async function resolveUser(id: string, viewerId: string | null): Promise<Resolved | null> {
  const u = await findVisiblePerson(db, id, viewerId);
  if (!u) return null;
  return { label: `Profil @${u.username}`, path: `/${u.username}`, recordId: u.id, owner: { id: u.id, username: u.username, display_name: u.display_name }, isPublic: u.is_public, responsibleId: u.id };
}

function resolvePage(id: string): Resolved | null {
  if (id !== REPORT_PAGE_SELF_PICK || !env.selfPickMap) return null;
  return { label: 'Selbstpflück-Karte', path: '/selbstpfluecken', recordId: null, owner: null, isPublic: true, responsibleId: null };
}

const RESOLVERS: Record<ReportTargetType, (id: string, viewerId: string | null) => Promise<Resolved | null> | Resolved | null> = {
  tree: resolveTree,
  meadow: resolveMeadow,
  photo: resolvePhoto,
  user: resolveUser,
  page: resolvePage,
};

const person = (p: Person) => `@${p.username} (${singleLine(p.display_name, 80)})`;

function reportEmailContent(t: Resolved, r: { reporter: string; contact: string; reason: string | null; description: string }, now: Date): EmailContent {
  const time = now.toLocaleString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium', timeStyle: 'short' });
  return {
    subject: singleLine(`[${env.instanceName}] Meldung: ${t.label}`, 180),
    preheader: `${r.reason ?? 'Ohne Grund'} – gemeldet von ${r.reporter}`,
    heading: 'Neue Meldung',
    closing: '',
    blocks: [
      {
        type: 'list',
        items: [
          `Gemeldet: ${t.label}`,
          ...(t.owner ? [`Gehört: ${person(t.owner)}`] : []),
          ...(t.uploader ? [`Hochgeladen von: ${person(t.uploader)}`] : []),
          `Gemeldet von: ${r.reporter}`,
          `E-Mail: ${r.contact}`,
          `Grund: ${r.reason ?? 'nicht angegeben'}`,
          `Zeit: ${time} Uhr (deutsche Zeit)`,
          ...(t.recordId ? [`Interne ID: ${t.recordId}`] : []),
        ],
      },
      { type: 'p', text: r.description ? 'Beschreibung:' : 'Eine Beschreibung wurde nicht angegeben.' },
      ...(r.description ? [{ type: 'quote' as const, text: r.description }] : []),
      { type: 'button', label: 'Gemeldeten Inhalt öffnen', url: `${env.baseUrl}${t.path}` },
      ...(t.isPublic ? [] : [{ type: 'note' as const, text: 'Der Inhalt ist nicht öffentlich, sondern nur für Personen mit Zugriff sichtbar. Ohne Freigabe zeigt der Link ihn deshalb nicht an.' }]),
    ],
    reason: `Du erhältst diese E-Mail, weil deine Adresse bei ${env.instanceName} als Meldeadresse (REPORT_EMAIL) eingetragen ist.`,
  };
}

const text = (v: unknown) => (typeof v === 'string' ? v : '');
const fail = (status: 400 | 404 | 429 | 502 | 503, error: string): ReportResult => ({ ok: false, status, error });

/** Meldung prüfen und an die Betreiber mailen. */
export async function submitReport(input: ReportInput, reporter: Reporter): Promise<ReportResult> {
  if (reportMode() !== 'server') {
    return fail(503, env.reportEmail ? `Auf diesem Server ist kein E-Mail-Versand eingerichtet. Bitte schreibe direkt an ${env.reportEmail}.` : 'Auf diesem Server ist keine Meldeadresse hinterlegt. Bitte wende dich über das Impressum an die Betreiber.');
  }

  const type = text(input.type);
  const id = text(input.id).trim();
  if (!Object.hasOwn(RESOLVERS, type) || !id || id.length > 100) return fail(400, 'Ungültige Meldung.');
  const reasonKey = text(input.reason);
  const reason = reportReasonLabel(reasonKey);
  if (reasonKey && !reason) return fail(400, 'Ungültiger Grund.');
  const description = multiLine(text(input.description));
  if (description.length > REPORT_DESCRIPTION_MAX) return fail(400, `Die Beschreibung ist zu lang (höchstens ${REPORT_DESCRIPTION_MAX} Zeichen).`);
  const viewer = 'user' in reporter ? reporter.user : null;
  const contact = 'user' in reporter ? reporter.user.email : text(reporter.contact).trim();
  if (!viewer && !isReportContact(contact)) return fail(400, 'Bitte gib eine gültige E-Mail-Adresse an oder melde dich an.');

  const rl =
    'user' in reporter
      ? rateLimit(`report:user:${reporter.user.id}`, LIMITS.reportPerUser.limit, LIMITS.reportPerUser.windowMs)
      : rateLimit(`report:ip:${reporter.ip}`, LIMITS.reportPerIp.limit, LIMITS.reportPerIp.windowMs);
  if (!rl.ok) return fail(429, `Zu viele Meldungen in kurzer Zeit. Bitte versuche es in ${Math.ceil(rl.retryAfterSec / 60)} Minuten erneut.`);

  const target = await RESOLVERS[type as ReportTargetType](id, viewer?.id ?? null);
  if (!target) return fail(404, 'Der Inhalt wurde nicht gefunden.');
  if (viewer && target.responsibleId === viewer.id) return fail(400, 'Eigene Inhalte kannst du nicht melden.');

  // Zählt nur gültige Meldungen von Gästen; angemeldete Personen betrifft dieses Limit nie
  if (!viewer && !rateLimit('report:guests', LIMITS.reportGuestsTotal.limit, LIMITS.reportGuestsTotal.windowMs).ok) {
    return fail(429, 'Zurzeit gehen zu viele Meldungen ohne Anmeldung ein, deshalb wurde deine nicht verschickt. Bitte melde dich an oder versuche es später erneut.');
  }

  const verified = 'user' in reporter && !!reporter.user.email_verified_at;
  const content = reportEmailContent(
    target,
    { reporter: viewer ? person(viewer) : 'Gast ohne Anmeldung', contact: `${singleLine(contact, 200)} (${verified ? 'bestätigt' : 'nicht bestätigt'})`, reason, description },
    new Date(),
  );
  try {
    await sendMail(env.reportEmail, content, isReportContact(contact) ? { replyTo: contact } : {});
  } catch (e) {
    console.error(`[PomoKat] Meldung konnte nicht verschickt werden: ${(e as Error).message}`);
    return fail(502, `Deine Meldung konnte nicht verschickt werden. Bitte versuche es später noch einmal oder schreibe direkt an ${env.reportEmail}.`);
  }
  return { ok: true };
}
