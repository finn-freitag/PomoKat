'use client';

import { useActionState, useEffect, useRef, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';

import { Icon } from './Icon';

export type FormState = { error?: string; field?: string; ok?: string } | null;
export type FormAction = (prev: FormState, data: FormData) => Promise<FormState>;

/** Formular mit Server Action, Fehler- und Erfolgsanzeige. */
export function ActionForm({
  action,
  children,
  className = 'stack',
  resetOnOk,
  onOk,
  id,
}: {
  action: FormAction;
  children: ReactNode;
  className?: string;
  resetOnOk?: boolean;
  onOk?: () => void;
  id?: string;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      if (resetOnOk) ref.current?.reset();
      onOk?.();
    }
  }, [state, resetOnOk, onOk]);
  return (
    <form action={formAction} className={className} ref={ref} id={id}>
      {state?.error ? (
        <div className="alert err" role="alert">
          {state.error}
        </div>
      ) : null}
      {state?.ok ? (
        <div className="alert ok" role="status">
          {state.ok}
        </div>
      ) : null}
      {children}
    </form>
  );
}

export function SubmitButton({ children, icon, variant = '', big, className = '', name, value }: { children: ReactNode; icon?: string; variant?: string; big?: boolean; className?: string; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={`btn ${variant} ${big ? 'big' : ''} ${className}`} disabled={pending} name={name} value={value}>
      {icon ? <Icon name={icon} /> : null}
      {pending ? 'Bitte warten …' : children}
    </button>
  );
}

/** Button mit Rückfrage (z. B. Löschen). */
export function ConfirmButton({ children, message, icon, variant = 'danger', className = '', formAction }: { children: ReactNode; message: string; icon?: string; variant?: string; className?: string; formAction?: (fd: FormData) => void | Promise<void> }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      formAction={formAction}
      className={`btn ${variant} ${className}`}
      disabled={pending}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}>
      {icon ? <Icon name={icon} /> : null}
      {children}
    </button>
  );
}
