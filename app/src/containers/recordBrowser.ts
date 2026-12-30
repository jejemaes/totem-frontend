/*
 * What RecordBrowser.vue decides, with no dependency on Vue.
 */

import type { RecordViewHandle } from '@/components/records/context'

/**
 * The view a container currently talks to: the bar's refresh, a reload after
 * an action. ONE at a time, and the last attached wins.
 *
 * On a switch, Vue mounts the new view BEFORE it unmounts the old one, so the
 * old view's detach arrives second: a plain `current = null` there would leave
 * the container with no view at all, and the refresh button doing nothing.
 * A detach therefore only clears the view it attached.
 */
export interface ViewSlot<H = RecordViewHandle> {
  attach(handle: H): () => void
  current(): H | null
}

/**
 * `onChange` is told every change, for a container that must REACT to which
 * view is there (RecordEditor draws its form's actions): the slot itself holds
 * a plain variable, and stays Vue-free.
 */
export function createViewSlot<H = RecordViewHandle>(
  onChange?: (handle: H | null) => void,
): ViewSlot<H> {
  let current: H | null = null
  return {
    attach(handle) {
      current = handle
      onChange?.(current)
      return () => {
        if (current !== handle) return
        current = null
        onChange?.(null)
      }
    },
    current: () => current,
  }
}
