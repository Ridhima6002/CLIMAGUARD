/// <reference types="vite/client" />
/// <reference types="@react-three/fiber" />

interface ImportMetaEnv {
  /** Backend origin, e.g. https://climaguard-99fk.onrender.com. Unset = relative /api/v1 (Vite proxy). */
  readonly VITE_API_BASE_URL?: string
  readonly VITE_WS_BASE_URL: string
  readonly VITE_APP_VERSION: string
  readonly VITE_DEFAULT_CITY: string
  readonly VITE_DEFAULT_LAT: string
  readonly VITE_DEFAULT_LNG: string
  readonly VITE_MAPTILER_KEY: string
  readonly VITE_MAP_STYLE: string
  readonly DEV: boolean
  readonly PROD: boolean
  readonly MODE: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
