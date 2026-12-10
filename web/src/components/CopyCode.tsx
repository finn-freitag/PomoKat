'use client';

import { useState } from 'react';

import { Icon } from './Icon';

export function CopyCode({ code, label = 'Befehl kopieren' }: { code: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="code-box">
      <button type="button" className="code-copy" onClick={onCopy} aria-label={label}>
        <Icon name={copied ? 'check' : 'content-copy'} size={16} />
        <span>{copied ? 'Kopiert' : 'Kopieren'}</span>
      </button>
      <pre className="code">
        <code>{code}</code>
      </pre>
    </div>
  );
}
