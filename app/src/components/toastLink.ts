/*
 * A link inside a toast: `toast.add({ ..., data: { to, label } })` draws it
 * under the summary (AdminLayout's <Toast>, mounted once). The toast outlives
 * the page that raised it, so the link is a ROUTE, not a callback -- a closure
 * over an unmounted page would act on nothing.
 *
 * `to` is typed structurally, so a router-free module can build one; vue-router
 * accepts it as a RouteLocationRaw.
 */

export interface ToastLink {
  to: { name: string; params?: Record<string, string>; query?: Record<string, string> }
  label: string
}

/** PrimeVue types `data` as `any`: what the layout checks before drawing it. */
export function isToastLink(data: unknown): data is ToastLink {
  if (typeof data !== 'object' || data === null) return false
  const { to, label } = data as Partial<ToastLink>
  return typeof label === 'string' && typeof to === 'object' && to !== null && 'name' in to
}
