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
export interface ViewSlot {
  attach(handle: RecordViewHandle): () => void
  current(): RecordViewHandle | null
}

export function createViewSlot(): ViewSlot {
  let current: RecordViewHandle | null = null
  return {
    attach(handle) {
      current = handle
      return () => {
        if (current === handle) current = null
      }
    },
    current: () => current,
  }
}
