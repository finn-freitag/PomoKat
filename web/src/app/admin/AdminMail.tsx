'use client';

import { useMemo, useState, useTransition } from 'react';

import { Field } from '@/components/edit';
import { Icon } from '@/components/Icon';
import { previewAdminMail, sendAdminMail, type SendResult } from './actions';

type U = { id: string; display_name: string; username: string; email: string; disabled: boolean; verified: boolean };

export function AdminMail({ users, smtp }: { users: U[]; smtp: boolean }) {
  const active = users.filter((u) => !u.disabled);
  const hasVerified = active.some((u) => u.verified);
  const [target, setTarget] = useState<'all' | 'selected'>('all');
  const [verifiedOnly, setVerifiedOnly] = useState(hasVerified);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<(SendResult & { test?: boolean }) | null>(null);
  const [pending, start] = useTransition();

  const eligible = useMemo(() => (verifiedOnly ? active.filter((u) => u.verified) : active), [active, verifiedOnly]);
  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return eligible.filter((u) => !f || `${u.display_name} ${u.username} ${u.email}`.toLowerCase().includes(f));
  }, [eligible, filter]);
  const selectedIds = useMemo(() => {
    const allowed = new Set(eligible.map((u) => u.id));
    return [...sel].filter((id) => allowed.has(id));
  }, [eligible, sel]);
  const count = target === 'all' ? eligible.length : selectedIds.length;
  const ready = subject.trim() && body.trim();

  function toggle(id: string) {
    const n = new Set(sel);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setSel(n);
  }

  function showPreview() {
    start(async () => setPreview((await previewAdminMail({ subject, body })).html));
  }

  function send(test: boolean) {
    if (!test && !window.confirm(`Nachricht „${subject.trim()}“ jetzt an ${count} ${count === 1 ? 'Konto' : 'Konten'} senden?`)) return;
    start(async () => {
      const r = await sendAdminMail({ subject, body }, test ? 'me' : target, selectedIds, test ? false : verifiedOnly);
      setResult({ ...r, test });
    });
  }

  return (
    <section className="card stack">
      <h2 style={{ margin: 0 }} className="row">
        <Icon name="note-text-outline" color="var(--primary)" /> E-Mail an Nutzer
      </h2>
      {!smtp ? <div className="alert warn">Der E-Mail-Versand ist nicht eingerichtet (SMTP_HOST in der .env). Die Vorschau funktioniert trotzdem.</div> : null}
      <div className="alert info small">
        <b>Datenschutz-Hinweis (DSGVO / § 7 UWG):</b> Ohne vorherige Einwilligung dürfen nur wichtige betriebliche oder sicherheitsrelevante Kontoinformationen verschickt werden – keine Werbung oder Newsletter.
      </div>

      <div className="field">
        <span className="label">Empfänger</span>
        <div className="chips">
          <button type="button" className="chip" aria-pressed={target === 'all'} onClick={() => setTarget('all')}>
            Alle {verifiedOnly ? 'bestätigten' : 'aktiven'} Konten ({eligible.length})
          </button>
          <button type="button" className="chip" aria-pressed={target === 'selected'} onClick={() => setTarget('selected')}>
            Ausgewählte ({selectedIds.length})
          </button>
        </div>
        <label className="check" style={{ minHeight: 40 }}>
          <input type="checkbox" checked={verifiedOnly} onChange={(e) => setVerifiedOnly(e.target.checked)} />
          <span className="small">
            Nur Konten mit bestätigter E-Mail-Adresse anschreiben
            <span className="hint">Verhindert, dass unbestätigte oder fremd eingetragene Adressen angeschrieben werden.</span>
          </span>
        </label>
        <span className="hint">Gesperrte Konten erhalten keine Mails. Jede Person bekommt eine eigene E-Mail – Empfänger sehen einander nicht.</span>
      </div>

      {target === 'selected' ? (
        <div className="stack" style={{ gap: 8 }}>
          <div className="row">
            <input className="input" style={{ maxWidth: 320 }} placeholder="Suchen (Name, Benutzername, E-Mail)" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Konten filtern" />
            <button type="button" className="btn secondary compact" onClick={() => setSel(new Set([...sel, ...shown.map((u) => u.id)]))}>
              Alle angezeigten wählen
            </button>
            <button type="button" className="btn ghost compact" onClick={() => setSel(new Set())}>
              Auswahl leeren
            </button>
          </div>
          <div style={{ maxHeight: 280, overflowY: 'auto', border: '2px solid var(--border)', borderRadius: 'var(--r-md)', padding: '4px 12px' }}>
            {shown.map((u) => (
              <label key={u.id} className="check" style={{ minHeight: 44 }}>
                <input type="checkbox" checked={sel.has(u.id)} onChange={() => toggle(u.id)} />
                <span>
                  {u.display_name} <span className="muted small">@{u.username} · {u.email}</span>
                </span>
              </label>
            ))}
            {!shown.length ? <p className="muted small">Keine Treffer.</p> : null}
          </div>
        </div>
      ) : null}

      <Field label="Betreff" htmlFor="am-subject">
        <input id="am-subject" className="input" maxLength={200} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="z. B. Neue Funktion: Flächen-Plaketten" />
      </Field>
      <Field label="Nachricht" htmlFor="am-body" hint="Markdown möglich: **fett**, _kursiv_, [Link](https://…), Listen mit „- “, Überschriften mit „## “. Platzhalter: {name} = Anzeigename, {username} = Benutzername, {instance} = Instanzname. Anrede und Grußformel stammen aus der E-Mail-Vorlage oben.">
        <textarea id="am-body" className="input" rows={10} value={body} onChange={(e) => setBody(e.target.value)} placeholder={'es gibt Neuigkeiten …\n\n- Punkt 1\n- Punkt 2'} />
      </Field>

      <div className="row">
        <button type="button" className="btn secondary" disabled={pending} onClick={showPreview}>
          <Icon name="eye-outline" /> Vorschau
        </button>
        <button type="button" className="btn secondary" disabled={pending || !smtp || !ready} onClick={() => send(true)}>
          <Icon name="check" /> Testmail an mich
        </button>
        <button type="button" className="btn" disabled={pending || !smtp || !ready || !count} onClick={() => send(false)}>
          <Icon name="upload" /> {pending ? 'Bitte warten …' : `An ${count} ${count === 1 ? 'Konto' : 'Konten'} senden`}
        </button>
      </div>

      {result ? (
        result.error ? (
          <div className="alert err">{result.error}</div>
        ) : (
          <div className={`alert ${result.ok ? 'ok' : 'warn'}`} role="status">
            {result.test ? 'Testmail' : 'Nachricht'} an {result.sent} {result.sent === 1 ? 'Konto' : 'Konten'} versendet.
            {result.failed.length ? ` Fehlgeschlagen: ${result.failed.map((f) => '@' + f).join(', ')}.` : ''}
          </div>
        )
      ) : null}

      {preview ? (
        <div className="stack" style={{ gap: 6 }}>
          <div className="row-between">
            <span className="label">Vorschau (so sieht es z. B. bei dir aus)</span>
            <button type="button" className="btn ghost compact" onClick={() => setPreview(null)}>
              <Icon name="close" size={20} /> Schließen
            </button>
          </div>
          <iframe title="E-Mail-Vorschau" srcDoc={preview} sandbox="" style={{ width: '100%', height: 640, border: '2px solid var(--border)', borderRadius: 'var(--r-md)', background: '#f4f1ea' }} />
        </div>
      ) : null}
    </section>
  );
}
