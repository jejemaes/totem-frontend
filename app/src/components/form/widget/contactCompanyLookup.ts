/*
 * The decisions of ContactCompanyLookupName.vue, kept Vue-free so they run under
 * the node test environment: when to ask the register, what a pick writes into
 * the form, and how an entry and a refusal read.
 *
 * The prefill is the treacherous part. The register leaves out what it does not
 * know, and a pick must then LEAVE THE FIELD ALONE -- an email typed before the
 * pick survives it. Writing `null` for an absent key would wipe it.
 */

import { ApiError } from '@/api/client'
import type { FormData } from '@/components/form/context'
import type { CompanyLookup } from '@/resources/contacts'

/** The backend's own `min_length` on `search`: a shorter term is a 422. */
export const COMPANY_LOOKUP_MIN_LENGTH = 2

/** The scalar keys a pick copies as they are. Never `id` (null, it names no
    record) and never `is_company` (the form is already on the company side). */
const PREFILL_KEYS = [
  'name',
  'vat',
  'email',
  'mobile',
  'number',
  'street',
  'zip',
  'city',
] as const satisfies readonly (keyof CompanyLookup)[]

export function canLookup(term: string | null | undefined): boolean {
  return (term ?? '').trim().length >= COMPANY_LOOKUP_MIN_LENGTH
}

/**
 * What a pick writes into the draft: only the keys the register filled, and the
 * country as its id -- the draft holds what a payload sends, not the nested
 * object.
 */
export function companyPrefill(company: CompanyLookup): FormData {
  const values: FormData = {}
  for (const key of PREFILL_KEYS) {
    const value = company[key]
    if (typeof value === 'string' && value.trim() !== '') values[key] = value
  }
  if (company.country?.id) values.country = company.country.id
  return values
}

/** The second line of an entry: "Brussels · BE0123456789", without the parts
    the register does not know. */
export function companySubtitle(company: CompanyLookup): string {
  return [company.city, company.vat].filter((part) => part && part.trim() !== '').join(' · ')
}

/** A refusal, worded for the field. The input stays usable whatever it says. */
export function lookupErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 503) return 'The VAT register is not set up.'
    if (error.status === 502) return 'The company register is unreachable.'
  }
  return 'Could not search the company register.'
}
