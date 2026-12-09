'use client';

import { Icon } from '@/components/Icon';

export function PrintButton() {
  return (
    <button type="button" className="btn compact" onClick={() => window.print()}>
      <Icon name="printer" size={20} /> Drucken / PDF
    </button>
  );
}
