<script setup lang="ts">
/*
 * /settings/configuration: the page chrome around ConfigurationView.
 *
 * Nothing beyond the header: a save stays on the form, which re-seeds itself,
 * and there is nowhere to go back to.
 */
import { ref } from 'vue'

import RecordEditor from '@/containers/RecordEditor.vue'
import ConfigurationView from '@/views/settings/ConfigurationView.vue'

const title = ref('')
</script>

<template>
  <section class="page">
    <header class="page__header">
      <div>
        <h1>{{ title }}</h1>
        <p class="page__subtitle">Parameters shared by the whole deployment.</p>
      </div>
    </header>

    <!-- No action: the editor is here for "Discard your changes?" on the way out. -->
    <RecordEditor>
      <ConfigurationView @title="title = $event" />
    </RecordEditor>
  </section>
</template>
