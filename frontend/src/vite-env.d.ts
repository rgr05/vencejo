/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "1" solo en la versión de prueba (npm run build:demo) */
  readonly VITE_DEMO?: string
}
