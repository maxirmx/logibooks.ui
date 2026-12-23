<script setup>
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { RouterLink } from 'vue-router'
import ActionButton from '@/components/ActionButton.vue'
import TruncateTooltipCell from '@/components/TruncateTooltipCell.vue'
import ActionDialog from '@/l2/ActionDialog.vue'
import AppDialogFrame from '@/components/AppDialogFrame.vue'
import { APP_DIALOG_BUTTON_PROPS, APP_DIALOG_MAX_WIDTH, APP_DIALOG_SIZES } from '@/helpers/dialog.helpers.js'
import { formatParcelCount } from '@/helpers/manual.scan.messages.js'
import { buildParcelListLocation } from '@/helpers/parcel.navigation.helpers.js'
import { OP_MODE_PAPERWORK } from '@/helpers/op.mode.js'

defineProps({
  state: { type: Object, required: true },
  openOutput: { type: Function, default: null }
})
const emit = defineEmits(['retry', 'acknowledge', 'close', 'cancel'])
const location = output => buildParcelListLocation({ registerId: output.id, mode: OP_MODE_PAPERWORK })

function outputLabel(output) {
  return output.manifestFileName
    ? `${output.name} · Манифест № ${output.manifestPosition} · ${output.manifestFileName}`
    : output.name
}
</script>

<template>
  <ActionDialog :action-dialog="state.progress" cancellable :cancel-disabled="!state.canCancel" :cancelling="state.cancelling" @cancel="emit('cancel')" />
  <div v-if="['recovery', 'unknown'].includes(state.phase)" class="header-actions-bar">
    <v-btn v-if="state.phase === 'recovery'" v-bind="APP_DIALOG_BUTTON_PROPS.primary" data-testid="split-retry" @click="emit('retry')">Проверить результат разделения</v-btn>
    <v-btn v-if="state.phase === 'unknown'" v-bind="APP_DIALOG_BUTTON_PROPS.primary" :to="{ path: '/registers', query: { mode: OP_MODE_PAPERWORK } }" data-testid="split-register-list">Список реестров</v-btn>
    <v-btn v-if="state.phase === 'unknown'" v-bind="APP_DIALOG_BUTTON_PROPS.destructive" data-testid="split-allow-new" @click="emit('acknowledge')">Разрешить новое разделение</v-btn>
  </div>
  <v-dialog :model-value="state.summaryVisible" :width="APP_DIALOG_SIZES.medium" :max-width="APP_DIALOG_MAX_WIDTH"
    aria-label="Результаты разделения реестра" @update:model-value="value => { if (!value) emit('close') }">
    <AppDialogFrame title="Результаты разделения реестра">
      <div v-if="state.result" class="d-flex flex-column ga-3" data-testid="split-results">
        <div v-for="output in state.result.outputs" :key="output.id" class="split-row d-flex align-center ga-2" data-testid="split-output">
          <TruncateTooltipCell :text="outputLabel(output)" />
          <span class="ml-auto flex-shrink-0 text-no-wrap">{{ formatParcelCount(output.count) }}</span>
          <RouterLink v-if="output.available" :to="location(output)" custom v-slot="{ navigate }">
            <ActionButton :item="output" icon="fa-solid fa-list" tooltip-text="Список посылок"
              :aria-label="`Открыть реестр ${output.name}`" :data-testid="`split-open-${output.id}`" @click="openOutput ? openOutput(location(output)) : navigate()" />
          </RouterLink>
          <TruncateTooltipCell v-else text="Реестр недоступен" />
        </div>
        <p v-if="state.result.sourceOnlyCount != null" class="split-row d-flex align-center ga-2 mb-0" data-testid="split-source-only">
          <TruncateTooltipCell text="Только в исходном реестре" />
          <span class="flex-shrink-0 text-no-wrap">{{ formatParcelCount(state.result.sourceOnlyCount) }}</span>
        </p>
      </div>
      <template #actions><v-btn v-bind="APP_DIALOG_BUTTON_PROPS.primary" @click="emit('close')">Закрыть</v-btn></template>
    </AppDialogFrame>
  </v-dialog>
</template>

<style scoped>
.split-row :deep(.truncate-cell.file-text) {
  min-width: 0;
  max-width: none;
}
</style>
