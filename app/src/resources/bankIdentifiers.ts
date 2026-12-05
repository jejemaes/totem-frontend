/**
 * Bank identifiers as people read them, whichever resource holds them.
 *
 * The backend stores an IBAN or a BIC in its electronic form (upper case, no
 * spaces) on several models -- a payment method, a contact's bank account --
 * and validates both in one shared module (`base/validators.py`). Their
 * printing lives here for the same reason: a contact screen must not import the
 * payment module to show an IBAN.
 */

/**
 * An IBAN in its printed form, by groups of four (`FR76 3000 6000 ...`): the
 * electronic form the backend stores is 27 characters nobody can read back.
 * `null` for no IBAN.
 */
export function formatIban(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const compact = value.replace(/\s+/g, '').toUpperCase()
  if (compact === '') return null
  return compact.match(/.{1,4}/g)?.join(' ') ?? compact
}
