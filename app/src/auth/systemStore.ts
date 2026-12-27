import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

import { fetchSystem, type SystemSettings } from '@/resources/system'

import { onTokensChange } from './tokenStorage'

/**
 * The deployment's settings (GET /system/), readable from any component.
 *
 * A Pinia store rather than `provide`/`inject` from App.vue: the router guard,
 * which loads them, is no component and cannot inject. And rather than a
 * module-level ref (the `useTheme` way): the endpoint needs a session, so the
 * settings live and die with it, like `authStore`'s profile.
 *
 * Loaded by the guard once the session is confirmed, BEFORE the page mounts, so
 * a component reads them synchronously -- no skeleton, no loading state.
 */
export const useSystemStore = defineStore('system', () => {
  const settings = ref<SystemSettings | null>(null)
  /** Shared by concurrent navigations, so a double click costs one request. */
  let inFlight: Promise<void> | null = null

  // A sign-out, here or in another tab, drops them: the next account may be
  // another tenant's, and must not see this one's flags.
  onTokensChange((next) => {
    if (!next) settings.value = null
  })

  /**
   * Every flag reads OFF while unknown -- before the load, or after a failed
   * one -- so a feature depending on it is hidden rather than offered broken.
   */
  const vatApiSetup = computed(() => settings.value?.vat_api_setup ?? false)
  /**
   * Null while unknown, the default's counterpart of a flag read OFF: an
   * amount then shows as a bare number rather than with a guessed symbol.
   */
  const defaultCurrency = computed(() => settings.value?.default_currency ?? null)

  async function ensureLoaded(): Promise<void> {
    if (settings.value) return
    inFlight ??= fetchSystem()
      .then((loaded) => {
        settings.value = loaded
      })
      .catch((error: unknown) => {
        // Not fatal: a page without its optional features beats no page at
        // all. `settings` stays null, and the next navigation tries again.
        console.error('Could not load the system settings.', error)
      })
      .finally(() => {
        inFlight = null
      })
    return inFlight
  }

  /**
   * Reads the settings again, after a screen changed what they derive from
   * (the configuration's default currency). The previous copy is kept if the
   * read fails: stale settings beat every flag dropping to OFF.
   */
  async function reload(): Promise<void> {
    const previous = settings.value
    settings.value = null
    await ensureLoaded()
    settings.value ??= previous
  }

  return { settings, vatApiSetup, defaultCurrency, ensureLoaded, reload }
})
