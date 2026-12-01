/*
 * /api/v1/system/ -- how this deployment is set up, as far as a client needs to know.
 *
 * Read at RUNTIME, never baked in through a `VITE_*` variable: one bundle serves
 * every tenant, and these flags differ per deployment (a VAT registry key set or
 * not). A SINGLETON with no list, no write and no scope: a session is enough.
 *
 * Read through `auth/systemStore.ts`, never called by a screen directly -- the
 * store fetches it once per session and every component reads the same copy.
 */

import { apiFetch } from '@/api/client'

/** SystemSchema: flags only, never the secrets behind them. */
export interface SystemSettings {
  /** A VAT registry API key is configured, so a VAT number can be looked up. */
  vat_api_setup: boolean
}

export function fetchSystem(signal?: AbortSignal): Promise<SystemSettings> {
  return apiFetch<SystemSettings>('/system/', { signal })
}
