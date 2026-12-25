<script setup lang="ts" generic="V extends object, T">
/*
 * An "Upload" button: opens the browser's file picker, checks the pick against
 * the limits BEFORE any request, then either sends it at once or opens a Dialog
 * holding the caller's form first (`#form` slot) -- the shared values of the
 * batch, as the documents' tags, contact and user.
 *
 * Generic over `V`, the body values, and `T`, what the request answers. The
 * request is the `upload` CALLBACK, never a `resources/` import: the same
 * button serves `/document/documents/upload/` and
 * `/accounting/expenses/upload/`, and knows neither.
 *
 * The form is a SLOT rather than a list of fields: its fields, their defaults
 * fetched from the server and its 422 routing are the caller's view
 * (DocumentUploadView, a useResourceForm create branch). The button owns the
 * pick, the limits, the Dialog and its remount per pick, and the send: the
 * slot's `send(files, values)` merges `defaults` under `values`, closes the
 * Dialog on success and RETHROWS a failure, so the form keeps its banners.
 *
 * What comes after -- reload a list -- is NOT here: a component never imports
 * the router. It emits `uploaded` with the answer, and the page decides; it
 * emits `failed` rather than drawing a banner, which would not fit in a page
 * header.
 *
 * The success TOAST, though, is raised HERE, from the `toast` prop: an OCR
 * batch takes seconds, the user may leave the page meanwhile, and Vue drops
 * every `emit` of an unmounted component -- a toast raised by the page's
 * `uploaded` handler was lost exactly then. The toast service is app-wide and
 * outlives the button. For the same reason a failure that lands after the
 * button is gone becomes an error toast: its banner went with the page.
 */
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import type { ToastMessageOptions } from 'primevue/toast'
import { useToast } from 'primevue/usetoast'
import { onUnmounted, ref, shallowRef, useSlots, useTemplateRef } from 'vue'

import { uploadFailureMessage, uploadRefusal, uploadValues } from './upload'

const props = withDefaults(
  defineProps<{
    /** The request: the files picked (and kept by the form), and the body values. */
    upload: (files: File[], values: V) => Promise<T>
    /** Sent with every batch, under whatever the form fills. */
    defaults?: Partial<V>
    /** OFF by default: one file per pick unless the caller asks for more. */
    multiple?: boolean
    /** The picker's hint (`application/pdf,image/*`); the backend still decides. */
    accept?: string
    /** Per file, mirroring the backend's limit. */
    maxBytes?: number
    /** Per batch, mirroring the backend's limit. */
    maxCount?: number
    label?: string
    icon?: string
    outlined?: boolean
    dialogWidth?: string
    /**
     * The toast of a success, built from the answer (see `uploadedToast`). A
     * route in it, never a closure over the page: it may be shown after the
     * page is gone.
     */
    toast?: (result: T) => ToastMessageOptions
  }>(),
  {
    defaults: undefined,
    multiple: false,
    accept: undefined,
    maxBytes: undefined,
    maxCount: undefined,
    label: 'Upload',
    icon: 'pi pi-upload',
    outlined: false,
    dialogWidth: '36rem',
    toast: undefined,
  },
)

const emit = defineEmits<{
  /** What `upload` answered. */
  uploaded: [result: T]
  /** Why the files were refused, in a sentence; `null` when a new pick starts. */
  failed: [message: string | null]
}>()

defineSlots<{
  form?(props: {
    /** The pick, already checked against the limits. */
    files: File[]
    /** Sends the batch; rejects with the request's error, for the form to show. */
    send: (files: File[], values: Partial<V>) => Promise<T>
    cancel: () => void
    /** The Dialog's header. */
    setTitle: (title: string) => void
  }): unknown
}>()

const slots = useSlots()
const toast = useToast()

/** Set once the page is left: what settles afterwards can only be a toast. */
let unmounted = false
onUnmounted(() => {
  unmounted = true
})

const input = useTemplateRef<HTMLInputElement>('input')

/*
 * The Dialog, remounted per pick through `dialogKey`: the form of a previous
 * batch must not open over the next one.
 */
const files = shallowRef<File[]>([])
const dialogVisible = ref(false)
const dialogKey = ref(0)
const dialogTitle = ref('')

/** A send with no form in flight: the OCR of a batch takes seconds. */
const sending = ref(false)

async function send(picked: File[], values: Partial<V>): Promise<T> {
  const result = await props.upload(picked, uploadValues(props.defaults, values))
  dialogVisible.value = false
  if (props.toast) toast.add(props.toast(result))
  emit('uploaded', result)
  return result
}

/** No form: the batch leaves at once, and a failure is the page's banner. */
async function sendNow(picked: File[]): Promise<void> {
  sending.value = true
  try {
    await send(picked, {})
  } catch (error) {
    const message = uploadFailureMessage(error)
    if (unmounted) toast.add({ severity: 'error', summary: message, life: 8000 })
    else emit('failed', message)
  } finally {
    sending.value = false
  }
}

function onChange(event: Event): void {
  const target = event.target as HTMLInputElement
  const picked = Array.from(target.files ?? [])
  // Reset, so picking the same files again after a refusal fires `change`.
  target.value = ''
  if (!picked.length) return
  const refusal = uploadRefusal(picked, props)
  if (refusal) {
    emit('failed', refusal)
    return
  }
  if (!slots.form) {
    void sendNow(picked)
    return
  }
  files.value = picked
  dialogKey.value += 1
  dialogVisible.value = true
}

function browse(): void {
  emit('failed', null)
  input.value?.click()
}
</script>

<template>
  <input
    ref="input"
    type="file"
    :multiple="multiple"
    :accept="accept"
    class="upload__native"
    @change="onChange"
  />
  <Button
    :label="label"
    :icon="icon"
    :outlined="outlined"
    :loading="sending"
    :disabled="sending"
    @click="browse"
  />

  <Dialog
    v-if="slots.form"
    v-model:visible="dialogVisible"
    modal
    :header="dialogTitle"
    :style="{ width: dialogWidth }"
  >
    <!-- A keyed wrapper: a key on <slot> itself remounts nothing. And
         `setTitle` in camelCase: slot props, unlike component props, are not
         normalised, so `set-title` would reach the slot under that name. -->
    <div :key="dialogKey">
      <slot
        name="form"
        :files="files"
        :send="send"
        :cancel="() => (dialogVisible = false)"
        :setTitle="(title: string) => (dialogTitle = title)"
      />
    </div>
  </Dialog>
</template>

<style scoped>
/* Never shown: the button opens it. */
.upload__native {
  display: none;
}
</style>
