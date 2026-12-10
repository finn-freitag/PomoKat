import 'server-only';

import { env } from './env';

export type LatestApkInfo = {
  url: string;
  version: string | null;
  releaseUrl: string;
  assetName: string | null;
  sizeBytes: number | null;
  publishedAt: string | null;
};

/** Neueste APK aus den GitHub-Releases (stündlich zwischengespeichert, mit Fallback auf die Release-Seite). */
export async function latestApk(): Promise<LatestApkInfo> {
  const releaseUrl = `https://github.com/${env.githubRepo}/releases/latest`;
  const fallback: LatestApkInfo = {
    url: releaseUrl,
    version: null,
    releaseUrl,
    assetName: null,
    sizeBytes: null,
    publishedAt: null,
  };
  try {
    const res = await fetch(`https://api.github.com/repos/${env.githubRepo}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'PomoKat-Cloud' },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return fallback;
    const r = (await res.json()) as {
      tag_name?: string;
      html_url?: string;
      published_at?: string;
      assets?: { name: string; size?: number; browser_download_url: string }[];
    };
    const apk = r.assets?.find((a) => a.name.endsWith('.apk'));
    return {
      url: apk?.browser_download_url ?? r.html_url ?? releaseUrl,
      version: r.tag_name ?? null,
      releaseUrl: r.html_url ?? releaseUrl,
      assetName: apk?.name ?? null,
      sizeBytes: typeof apk?.size === 'number' ? apk.size : null,
      publishedAt: r.published_at ?? null,
    };
  } catch {
    return fallback;
  }
}
