/**
 * Settings handed to the browser by the server in `<meta name="app-config">`
 * (see apps/api/src/modules/spa/spa.ts). In development, Vite serves the page
 * without it, so everything has a fallback.
 */
export interface RuntimeConfig {
  agencyName: string;
  environment: string;
  sentryDsn?: string;
  /** On a couple's custom domain: the wedding shown at "/". */
  siteSlug?: string;
  /** The agency's main site URL. */
  primaryUrl?: string;
}

function read(): RuntimeConfig {
  const fallback: RuntimeConfig = {
    agencyName: import.meta.env.VITE_AGENCY_NAME ?? 'Wedding Agency',
    environment: import.meta.env.MODE,
  };
  const content = document.querySelector('meta[name="app-config"]')?.getAttribute('content');
  if (!content) return fallback;
  try {
    return { ...fallback, ...(JSON.parse(content) as Partial<RuntimeConfig>) };
  } catch {
    return fallback;
  }
}

export const runtimeConfig: RuntimeConfig = read();

/** Path of a wedding's site: "/" on its own domain, "/w/<slug>" on the agency's. */
export function weddingPath(slug: string): string {
  return runtimeConfig.siteSlug === slug ? '/' : `/w/${slug}`;
}
