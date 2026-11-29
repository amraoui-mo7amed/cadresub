import type { CadresubApi } from '@shared/types'

declare global {
  interface Window {
    cadresub: CadresubApi
  }
}

export {}
