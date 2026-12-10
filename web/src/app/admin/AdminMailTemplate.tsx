'use client';

import { useState, useTransition } from 'react';

import { Field } from '@/components/edit';
import { Icon } from '@/components/Icon';
import { DEFAULT_EMAIL_CLOSING, DEFAULT_EMAIL_GREETING, MAX_EMAIL_TEMPLATE_LEN, type EmailTemplateSettings } from '@/lib/email/defaults';
import { previewEmailTemplate, saveEmailTemplate } from './actions';

export function AdminMailTemplate({ initial, instanceName }: { initial: EmailTemplateSettings; instanceName: string }) {
  const [greeting, setGreeting] = useState(initial.greeting);
  const [closing, setClosing] = useState(initial.closing);
  const [saved, setSaved] = useState(initial);
  const [status, setStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const dirty = greeting !== saved.greeting || closing !== saved.closing;
  const isDefault = greeting === DEFAULT_EMAIL_GREETING && closing === DEFAULT_EMAIL_CLOSING;

  function handleSave() {
    start(async () => {
      const r = await saveEmailTemplate({ greeting, closing });
      if (!r.ok) {
        setStatus({ kind: 'err', text: r.error });
        return;
      }
      setGreeting(r.settings.greeting);
      setClosing(r.settings.closing);
      setSaved(r.settings);
      setStatus({ kind: 'ok', text: 'E-Mail-Vorlage gespeichert. Die Änderungen gelten ab sofort für alle automatischen und manuellen E-Mails.' });
      if (preview !== null) {
        const p = await previewEmailTemplate(r.settings);
        if (p.ok) setPreview(p.html);
      }
    });
  }

  function handlePreview() {
    start(async () => {
      const r = await previewEmailTemplate({ greeting, closing });
      if (!r.ok) {
        setStatus({ kind: 'err', text: r.error });
        return;
      }
      setStatus((prev) => (prev?.kind === 'err' ? null : prev));
      setPreview(r.html);
    });
  }

  function handleResetDefault() {
    setGreeting(DEFAULT_EMAIL_GREETING);
    setClosing(DEFAULT_EMAIL_CLOSING);
    setStatus(null);
  }

  return (
    <section className="card stack">
      <h2 style={{ margin: 0 }} className="row">
        <Icon name="pencil" color="var(--primary)" /> E-Mail-Vorlage (Anrede &amp; Grußformel)
      </h2>
      <p className="muted small" style={{ margin: 0 }}>
        Gilt gemeinsam für <b>alle automatischen E-Mails</b> (Bestätigung, Passwort-Reset, Sicherheits-Hinweise) und <b>manuelle E-Mails</b> aus der Admin-Konsole.
      </p>

      <Field label="Anrede" htmlFor="amt-greeting">
        <textarea
          id="amt-greeting"
          className="input"
          rows={2}
          maxLength={MAX_EMAIL_TEMPLATE_LEN}
          value={greeting}
          onChange={(e) => {
            setGreeting(e.target.value);
            setStatus(null);
          }}
          placeholder={DEFAULT_EMAIL_GREETING}
        />
      </Field>

      <Field
        label="Grußformel"
        htmlFor="amt-closing"
        hint={`Markdown möglich: **fett**, _kursiv_, [Link](https://…), Zeilenumbrüche. Platzhalter: {name} = Anzeigename, {username} = Benutzername, {instance} = Instanzname (${instanceName}). Leer lassen, um Anrede bzw. Grußformel wegzulassen.`}
      >
        <textarea
          id="amt-closing"
          className="input"
          rows={3}
          maxLength={MAX_EMAIL_TEMPLATE_LEN}
          value={closing}
          onChange={(e) => {
            setClosing(e.target.value);
            setStatus(null);
          }}
          placeholder={DEFAULT_EMAIL_CLOSING}
        />
      </Field>

      <div className="row">
        <button type="button" className="btn" disabled={pending || !dirty} onClick={handleSave}>
          <Icon name="content-save" /> {pending ? 'Bitte warten …' : 'Speichern'}
        </button>
        <button type="button" className="btn secondary" disabled={pending} onClick={handlePreview}>
          <Icon name="eye-outline" /> Vorschau
        </button>
        <button type="button" className="btn ghost" disabled={pending || isDefault} onClick={handleResetDefault}>
          <Icon name="undo" /> Standard wiederherstellen
        </button>
      </div>

      {status ? (
        <div className={`alert ${status.kind}`} role={status.kind === 'err' ? 'alert' : 'status'}>
          {status.text}
        </div>
      ) : null}

      {preview ? (
        <div className="stack" style={{ gap: 6 }}>
          <div className="row-between">
            <span className="label">Vorschau (Beispiel: Willkommensmail an dich{dirty ? ' – noch nicht gespeichert' : ''})</span>
            <button type="button" className="btn ghost compact" onClick={() => setPreview(null)}>
              <Icon name="close" size={20} /> Schließen
            </button>
          </div>
          <iframe
            title="Vorschau der E-Mail-Vorlage"
            srcDoc={preview}
            sandbox=""
            style={{ width: '100%', height: 640, border: '2px solid var(--border)', borderRadius: 'var(--r-md)', background: '#f4f1ea' }}
          />
        </div>
      ) : null}
    </section>
  );
}
