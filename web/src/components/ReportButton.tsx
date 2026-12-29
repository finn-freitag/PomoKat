'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useId, useRef, useState, useTransition, type FormEvent } from 'react';

import { REPORT_DESCRIPTION_MAX, REPORT_REASONS, reportMailtoHref, type ReportTarget } from '@pomokat/shared';
import { reportAction } from '@/app/reportActions';
import type { ReportChannel } from '@/lib/reports';
import { BlockButton } from './BlockButton';
import type { FormState } from './forms';
import { Icon } from './Icon';

/** Meldbares mit Anzeigename, z. B. „Dieses Foto“ oder „Anna (@anna)“. */
export type ReportOption = ReportTarget & { label: string };

const muted = { color: 'var(--muted)', fontWeight: 600 } as const;

/**
 * „Melden“ mit kleinem Dialog. Bei mehreren Zielen (Inhalt und Person) wählt man
 * im Dialog aus. Ohne SMTP auf dem Server öffnet der Knopf das Mailprogramm.
 */
export function ReportButton({ channel, options, path, mailLabel, text = 'Melden' }: { channel: ReportChannel; options: ReportOption[]; path: string; mailLabel: string; text?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const uid = useId();
  const pathname = usePathname();
  const [target, setTarget] = useState(0);
  const [reason, setReason] = useState('');
  const [description, setDescription] = useState('');
  const [contact, setContact] = useState('');
  const [state, setState] = useState<FormState>(null);
  const [pending, start] = useTransition();

  if (channel.mode === 'mail') {
    const href = reportMailtoHref(channel.email, { instanceName: channel.instanceName, baseUrl: channel.baseUrl, path, label: mailLabel });
    return href ? (
      <a className="btn ghost compact" href={href} style={muted}>
        <Icon name="flag-outline" size={18} /> {text}
      </a>
    ) : null;
  }

  const personOption = channel.guest ? undefined : options.find((o) => o.type === 'user');

  function open() {
    // Nach einer verschickten Meldung mit leerem Formular beginnen, sonst Eingaben behalten
    if (state?.ok) {
      setTarget(0);
      setReason('');
      setDescription('');
    }
    setState(null);
    dialog.current?.showModal();
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const o = options[target] ?? options[0];
    const website = String(new FormData(e.currentTarget).get('website') ?? '');
    start(async () => {
      try {
        setState(await reportAction({ type: o.type, id: o.id, reason, description, contact, website }));
      } catch {
        setState({ error: 'Deine Meldung konnte nicht verschickt werden. Bitte prüfe deine Internetverbindung und versuche es noch einmal.' });
      }
    });
  }

  return (
    <>
      <button type="button" className="btn ghost compact" style={muted} onClick={open}>
        <Icon name="flag-outline" size={18} /> {text}
      </button>
      <dialog ref={dialog} aria-labelledby={`${uid}-title`} className="report-dialog">
        {state?.ok ? (
          <div className="stack">
            <h2 id={`${uid}-title`} style={{ margin: 0 }}>
              Meldung verschickt
            </h2>
            <div className="alert ok" role="status">
              {state.ok}
            </div>
            {personOption ? (
              <div className="row-between">
                <span className="small muted">Du möchtest von {personOption.label} nichts mehr geteilt bekommen?</span>
                <BlockButton userId={personOption.id} name={personOption.label} text="Person blockieren" />
              </div>
            ) : null}
            <button type="button" className="btn" onClick={() => dialog.current?.close()}>
              Schließen
            </button>
          </div>
        ) : (
          <form className="stack" onSubmit={submit}>
            <h2 id={`${uid}-title`} style={{ margin: 0 }}>
              Melden
            </h2>
            <p className="small muted" style={{ margin: 0 }}>
              Die Meldung geht per E-Mail an die Betreiber dieser Website
              {channel.guest ? '.' : ', zusammen mit deinem Benutzernamen und deiner E-Mail-Adresse.'}
            </p>
            {options.length > 1 ? (
              <div className="field" role="radiogroup" aria-labelledby={`${uid}-what`}>
                <span className="label" id={`${uid}-what`}>
                  Was möchtest du melden?
                </span>
                <div className="chips">
                  {options.map((o, i) => (
                    <label key={`${o.type}:${o.id}`} className="radio-chip">
                      <input type="radio" name="target" checked={target === i} onChange={() => setTarget(i)} />
                      <span className="chip">{o.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            ) : (
              <p style={{ margin: 0 }}>
                Gemeldet wird: <b>{options[0].label}</b>
              </p>
            )}
            <div className="field">
              <label htmlFor={`${uid}-reason`}>Grund (freiwillig)</label>
              <select id={`${uid}-reason`} className="input" value={reason} onChange={(e) => setReason(e.target.value)}>
                <option value="">Bitte wählen</option>
                {REPORT_REASONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor={`${uid}-text`}>Beschreibung (freiwillig)</label>
              <textarea id={`${uid}-text`} className="input" rows={4} maxLength={REPORT_DESCRIPTION_MAX} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Was ist das Problem?" />
            </div>
            {channel.guest ? (
              <div className="field">
                <label htmlFor={`${uid}-contact`}>Deine E-Mail-Adresse</label>
                <input id={`${uid}-contact`} type="email" className="input" required maxLength={200} autoComplete="email" value={contact} onChange={(e) => setContact(e.target.value)} />
                <span className="hint">
                  Für Rückfragen der Betreiber. Mit Konto kannst du dich stattdessen <Link href={`/login?next=${encodeURIComponent(pathname)}`}>anmelden</Link>.
                </span>
              </div>
            ) : null}
            <div className="sr-only" aria-hidden="true">
              <label htmlFor={`${uid}-website`}>Website</label>
              <input id={`${uid}-website`} name="website" tabIndex={-1} autoComplete="off" />
            </div>
            {/* Direkt über den Knöpfen, damit die Meldung auch bei langem Formular im Blick ist */}
            {state?.error ? (
              <div className="alert err" role="alert">
                {state.error}
              </div>
            ) : null}
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn secondary" onClick={() => dialog.current?.close()}>
                Abbrechen
              </button>
              <button type="submit" className="btn" disabled={pending}>
                <Icon name="flag-outline" /> {pending ? 'Wird verschickt …' : 'Meldung senden'}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
