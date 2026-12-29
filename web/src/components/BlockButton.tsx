'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useId, useRef, useState, useTransition } from 'react';

import { blockAction, ownSharesToAction } from '@/app/reportActions';
import type { FormState } from './forms';
import { Icon } from './Icon';

/** „Person blockieren“ mit Rückfrage. */
export function BlockButton({ userId, name, text = 'Blockieren' }: { userId: string; name: string; text?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const router = useRouter();
  const pathname = usePathname();
  const [ownShares, setOwnShares] = useState(0);
  const [state, setState] = useState<FormState>(null);
  const [pending, start] = useTransition();

  function open() {
    setState(null);
    dialog.current?.showModal();
    start(async () => {
      try {
        setOwnShares(await ownSharesToAction(userId));
      } catch {
        // nur ein Hinweis – Blockieren meldet Fehler selbst
      }
    });
  }

  function block() {
    start(async () => {
      try {
        setState(await blockAction(userId));
      } catch {
        setState({ error: 'Blockieren hat nicht geklappt. Bitte prüfe deine Internetverbindung und versuche es noch einmal.' });
      }
    });
  }

  function onClose() {
    if (!state?.ok) return;
    // Geteilte Bäume und Flächen der Person sind jetzt nicht mehr sichtbar
    if (/^\/app\/(trees|meadows)\//.test(pathname)) router.replace('/app/shares');
    router.refresh();
  }

  return (
    <>
      <button type="button" className="btn ghost compact" style={{ color: 'var(--muted)', fontWeight: 600 }} onClick={open}>
        <Icon name="account-cancel-outline" size={18} /> {text}
      </button>
      <dialog ref={dialog} aria-labelledby={titleId} className="report-dialog" onClose={onClose}>
        <div className="stack">
          <h2 id={titleId} style={{ margin: 0 }}>
            {state?.ok ? 'Person blockiert' : `${name} blockieren?`}
          </h2>
          {state?.ok ? (
            <div className="alert ok" role="status">
              {state.ok}
            </div>
          ) : (
            <>
              <p style={{ margin: 0 }}>Alle Freigaben dieser Person an dich werden entfernt, neue sind nicht mehr möglich.</p>
              {ownShares ? (
                <div className="alert info">
                  Du hast dieser Person selbst etwas freigegeben ({ownShares}). Das bleibt bestehen. Entziehen kannst du es unter <Link href="/app/shares" onClick={() => dialog.current?.close()}>Freigaben</Link>.
                </div>
              ) : null}
              <p className="small muted" style={{ margin: 0 }}>
                Aufheben kannst du das unter Konto → Blockierte Personen. Entfernte Freigaben kommen dadurch nicht zurück.
              </p>
            </>
          )}
          {state?.error ? (
            <div className="alert err" role="alert">
              {state.error}
            </div>
          ) : null}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn secondary" onClick={() => dialog.current?.close()}>
              {state?.ok ? 'Schließen' : 'Abbrechen'}
            </button>
            {state?.ok ? null : (
              <button type="button" className="btn danger" onClick={block} disabled={pending}>
                <Icon name="account-cancel-outline" /> Blockieren
              </button>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
