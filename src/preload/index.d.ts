import type { KawadirApi } from '@shared/types'

declare global {
  interface Window {
    kawadir: KawadirApi
  }
}

export {}
