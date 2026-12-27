/*
 * /api/v1/configuration/ -- the deployment's configuration parameters.
 *
 * A SINGLETON with no id at all, not even an alias: GET reads the parameters,
 * PATCH writes some of them, and there is no list, no create and no delete.
 * Gated on `totem.configuration.read` / `totem.configuration.update`.
 *
 * Not `system.ts`, although both are deployment-wide: `/system/` is the public
 * flags the guard loads for EVERY session, this is what an administrator edits
 * -- including secrets no other account may read.
 */

import { apiFetch, patchJson } from '@/api/client'
import type { CurrencyCode } from '@/resources/currencies'

/**
 * ConfigurationSchema. Every key nullable: a parameter never set reads `null`.
 *
 * Keys are prefixed by the module that reads them (`account_`, `contact_`), and
 * kept as the wire names, never regrouped client-side.
 */
export interface Configuration {
  /** Veryfi, the OCR reading the uploaded expenses: its client id. */
  account_ocr_veryfi_client_id: string | null
  /** A SECRET, signing each request to Veryfi. */
  account_ocr_veryfi_client_secret: string | null
  /** A SECRET as well. */
  account_ocr_veryfi_api_key: string | null
  /**
   * The currency an amount naming none is in, also served to every session as
   * `default_currency` by GET /system/. Nullable in the read schema like every
   * parameter, but never null in practice: the backend defaults it to EUR.
   */
  base_default_currency: CurrencyCode | null
  /** ISO 3166-1 alpha-2 -- the bare code, NOT a nested country object. */
  contact_default_country: string | null
}

/**
 * Body of PATCH /configuration/. Every key optional, and that is the point:
 * the backend updates with `exclude_unset=True`, so an omitted key is LEFT
 * ALONE where an explicit `null` clears the parameter.
 */
export type ConfigurationUpdatePayload = Partial<Omit<Configuration, 'base_default_currency'>> & {
  /** NOT nullable on the write side: a deployment always has a currency. */
  base_default_currency?: CurrencyCode
}

/**
 * No `?fields=`: the backend's default already lists every parameter, and a
 * hand-written list here would silently drop the next one it adds.
 */
export function fetchConfiguration(signal?: AbortSignal): Promise<Configuration> {
  return apiFetch<Configuration>('/configuration/', { signal })
}

/** Answers the whole configuration after the write, the same shape a read returns. */
export function updateConfiguration(payload: ConfigurationUpdatePayload): Promise<Configuration> {
  return patchJson<Configuration>('/configuration/', payload)
}
