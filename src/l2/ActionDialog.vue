<script setup>
// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application 

import { computed, watch, onUnmounted } from 'vue'
import AppDialogFrame from '@/components/AppDialogFrame.vue'
import PageAlertRegion from '@/components/PageAlertRegion.vue'
import { APP_DIALOG_BUTTON_PROPS, APP_DIALOG_MAX_WIDTH, APP_DIALOG_SIZES } from '@/helpers/dialog.helpers.js'

const props = defineProps({
  actionDialog: { type: Object, required: true },
  cancellable: { type: Boolean, default: false },
  showAlerts: { type: Boolean, default: false },
  cancelDisabled: { type: Boolean, default: false },
  cancelling: { type: Boolean, default: false }
})

const emit = defineEmits(['cancel', 'confirm', 'decline', 'close'])
function handleKeydown(event) {
  if (!props.actionDialog?.show || mode.value === 'progress') return
  if (event.key !== 'Enter' && event.key !== 'Escape') return
  if (event.key === 'Enter' && event.target instanceof window.Element && event.target.closest('button')) return
  event.preventDefault()
  event.stopPropagation()
  if (mode.value === 'error') emit('close')
  else if (!props.cancelDisabled && !props.cancelling) emit(event.key === 'Enter' ? 'confirm' : 'decline')
}
watch(() => props.actionDialog?.show, visible => {
  if (visible) document.addEventListener('keydown', handleKeydown)
  else document.removeEventListener('keydown', handleKeydown)
}, { immediate: true })
onUnmounted(() => document.removeEventListener('keydown', handleKeydown))
const mode = computed(() => props.actionDialog?.mode ?? 'progress')
const tone = computed(() => mode.value === 'error' ? 'error' : mode.value === 'confirmation' ? 'warning' : 'default')
const stageTitle = computed(() => ({ checking: 'Проверка кодов ТН ВЭД', preparing: 'Подготовка файлов', generating: 'Формирование XML архива', finalizing: 'Завершение обработки' })[props.actionDialog?.stage])

const progressPercent = computed(() => Number.isFinite(props.actionDialog?.percent) ? Math.max(0, Math.min(100, props.actionDialog.percent)) : null)

const actionDialogTitle = computed(
  () => (mode.value === 'progress' ? stageTitle.value : null) ?? props.actionDialog?.title ?? 'Пожалуйста, подождите'
)
const actionDialogVisible = computed(
  () => props.actionDialog?.show ?? false
)
</script>

<template>
  <v-dialog
    :model-value="actionDialogVisible"
    :width="mode === 'progress' ? APP_DIALOG_SIZES.progress : APP_DIALOG_SIZES.medium"
    :max-width="APP_DIALOG_MAX_WIDTH"
    :aria-label="actionDialogTitle"
    persistent
  >
    <AppDialogFrame :title="actionDialogTitle" :tone="tone" :compact="mode === 'progress'">
      <PageAlertRegion v-if="showAlerts && actionDialogVisible" />
      <p v-if="mode !== 'progress'" data-testid="operation-message">{{ actionDialog.message }}</p>
      <v-progress-circular v-if="mode === 'progress'" :model-value="progressPercent ?? 0" :indeterminate="progressPercent === null" :size="70" :width="7" color="primary">
        <span v-if="progressPercent !== null">{{ progressPercent }}%</span>
      </v-progress-circular>
      <template v-if="cancellable || mode !== 'progress'" #actions>
        <template v-if="mode === 'confirmation'">
          <v-btn v-bind="APP_DIALOG_BUTTON_PROPS.primary" :disabled="cancelDisabled || cancelling" data-testid="operation-confirm" @click="emit('confirm')">Да</v-btn>
          <v-btn v-bind="APP_DIALOG_BUTTON_PROPS.secondary" :disabled="cancelDisabled || cancelling" data-testid="operation-decline" @click="emit('decline')">Нет</v-btn>
        </template>
        <v-btn v-else-if="mode === 'error'" v-bind="APP_DIALOG_BUTTON_PROPS.primary" data-testid="operation-close" @click="emit('close')">Закрыть</v-btn>
        <v-btn v-else v-bind="APP_DIALOG_BUTTON_PROPS.progressCancel" :disabled="cancelDisabled || cancelling" data-testid="operation-cancel" @click="emit('cancel')">
          {{ cancelling ? 'Отмена…' : 'Отменить' }}
        </v-btn>
      </template>
    </AppDialogFrame>
  </v-dialog>
</template>
