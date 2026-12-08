import 'server-only';

import { marked } from 'marked';

/** Markdown aus der Konfiguration der Betreiber (vertrauenswürdig) in HTML umwandeln. */
export function renderMarkdown(md: string): string {
  return marked.parse(md, { async: false, gfm: true }) as string;
}
