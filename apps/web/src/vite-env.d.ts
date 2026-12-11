/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Agency name shown in the site footer. Defaults to "Wedding Agency". */
  readonly VITE_AGENCY_NAME?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
