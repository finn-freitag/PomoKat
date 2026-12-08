import 'server-only';

import { env } from './env';

/** Neueste APK aus den GitHub-Releases (stündlich zwischengespeichert, mit Fallback auf die Release-Seite). */
export async function latestApk(): Promise<{ url: string; version: string | null }> {
  const fallback = { url: `https://github.com/${env.githubRepo}/releases/latest`, version: null };
  try {
    const res = await fetch(`https://api.github.com/repos/${env.githubRepo}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'PomoKat-Cloud' },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return fallback;
    const r = (await res.json()) as { tag_name?: string; assets?: { name: string; browser_download_url: string }[] };
    const apk = r.assets?.find((a) => a.name.endsWith('.apk'));
    return { url: apk?.browser_download_url ?? fallback.url, version: r.tag_name ?? null };
  } catch {
    return fallback;
  }
}
