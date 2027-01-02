<script setup>
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks UI application

import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { APP_DIALOG_BUTTON_PROPS } from '@/helpers/dialog.helpers.js'
import { useActionDialog } from '@/composables/useActionDialog.js'
import { getErrorMessage, reportError } from '@/helpers/error.helpers.js'
import { EXCEL_ARCHIVE_FILE_ACCEPT, openExcelFilePicker, takeSelectedExcelFile } from '@/helpers/excel.file.helpers.js'
import { canChangeParcelWeights } from '@/helpers/weight.correction.helpers.js'
import { useAlertStore } from '@/stores/alert.store.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { useParcelsStore } from '@/stores/parcels.store.js'
import { useRegistersStore } from '@/stores/registers.store.js'
import ActionDialog from '@/l2/ActionDialog.vue'
import ErrorDialog from '@/l2/ErrorDialog.vue'

const props = defineProps({
  registerId: { type: Number, required: true },
  disabled: Boolean
})
const emit = defineEmits(['running'])
const route = useRoute()
const registers = useRegistersStore()
const parcels = useParcelsStore()
const auth = useAuthStore()
const alerts = useAlertStore()
const input = ref(null)
const failure = ref(null)
const retryStatus = ref(null)
const { actionDialogState, showActionDialog, hideActionDialog } = useActionDialog()
let scope = 0
let current = null
const phases = {
  queued: 'Ожидание обновления веса',
  reading: 'Чтение файла реестра',
  matching: 'Сопоставление посылок',
  saving: 'Обновление веса посылок',
  finalizing: 'Расчёт итогов реестра',
  committing: 'Сохранение изменений',
  cleaning: 'Завершение обработки',
  cancelling: 'Отмена обновления веса'
}
const unknownOutcome = 'Не удалось определить результат обновления веса. Обновите страницу и проверьте вес посылок перед повторной загрузкой.'

function detach() {
  const retry = retryStatus.value
  retryStatus.value = null
  retry?.()
  if (current?.alertId != null) alerts.dismiss(current.alertId)
  current = null
  actionDialogState.cancellable = false
  actionDialogState.cancelling = false
}

async function cancelUpload() {
  const run = current
  if (!run || !actionDialogState.cancellable || actionDialogState.cancelling) return
  actionDialogState.cancelling = true
  run.cancelRequested = true
  try {
    await registers.cancelWeightUpdate(run.id, run.handle)
    // Only the progress loop closes the dialog, after rollback or commit.
  } catch (error) {
    reportError(error, { context: 'Register weight update cancellation' })
    if (current === run) {
      run.cancelRequested = false
      actionDialogState.cancelling = false
      run.alertId = alerts.error(error, { fallback: 'Не удалось отменить обновление веса' })
    }
  }
}

async function waitForUpdate(run) {
  if (!run.handle) throw new Error(unknownOutcome)
  let retryDelay = 1000
  // Continue tracking a replacement view for this account, without touching its dialog.
  while (run.accountId === auth.user?.id) {
    let progress
    const cancelling = run.cancelRequested
    try {
      progress = await registers.getWeightUpdateProgress(run.id, run.handle)
      retryDelay = 1000
    } catch (error) {
      if (!cancelling && run.cancelRequested) {
        reportError(error, { context: 'Superseded weight update status before cancellation' })
        continue
      }
      if ([400, 401, 403, 404].includes(error?.status)) {
        throw new Error(unknownOutcome, { cause: error })
      }
      if (retryDelay === 1000) reportError(error, { context: 'Register weight update progress' })
      if (current === run) {
        hideActionDialog()
        run.alertId = alerts.error('Не удалось получить состояние обновления веса. Проверьте результат операции.')
        await new Promise(resolve => { retryStatus.value = resolve })
      }
      if (current === run) {
        retryStatus.value = null
        alerts.dismiss(run.alertId)
        showActionDialog('update-register-weights')
      } else {
        // Navigation can release a pending retry or precede the failure. Only the dialog
        // has gone away, so keep polling the admitted handle with backoff.
        await new Promise(resolve => setTimeout(resolve, retryDelay))
        retryDelay = Math.min(retryDelay * 2, 30000)
      }
      continue
    }
    if (run.accountId !== auth.user?.id) return false
    if (progress?.handleId !== run.handle || typeof progress.finished !== 'boolean') throw new Error(unknownOutcome)
    if (progress.finished) {
      if (progress.error || progress.phase === 'cancelled') return progress
      if (progress.phase !== 'completed' || !progress.result?.success) throw new Error(unknownOutcome)
      return progress
    }
    if (!Object.hasOwn(phases, progress.phase)) throw new Error(unknownOutcome)
    if (current === run) {
      actionDialogState.title = phases[progress.phase]
      actionDialogState.cancellable = !['committing', 'cleaning'].includes(progress.phase)
      actionDialogState.cancelling = run.cancelRequested || progress.phase === 'cancelling'
      actionDialogState.percent = progress.total > 0
        ? Math.min(99, Math.floor(100 * progress.processed / progress.total)) : null
    }
    await new Promise(resolve => setTimeout(resolve, 1000))
  }
  return false
}

function finishUpload() {
  detach()
  hideActionDialog()
  emit('running', false)
}

watch([() => props.registerId, () => auth.user?.id], () => {
  ++scope
  failure.value = null
  if (current || actionDialogState.show) finishUpload()
}, { flush: 'sync' })
onBeforeUnmount(() => {
  ++scope
  detach()
})

function displaysWeights(id) {
  if (route.name === 'Коробки') return Number(route.params.registerId) === id
  return ['Посылки', 'Настройки инвойса', 'Настройки формы ДО1', 'Настройки CMR', 'Редактирование реестра'].includes(route.name) &&
    Number(route.params.id) === id
}

function allowed() {
  return !current && auth.isSrLogistPlus && !props.disabled && !actionDialogState.show &&
    !registers.item?.readOnly && canChangeParcelWeights(registers.item)
}

function open() {
  if (allowed()) openExcelFilePicker(input.value)
}

function showError(error, warning) {
  const payload = error?.data?.details ?? error?.data ?? error
  const message = getErrorMessage(payload?.errMsg || error, 'Не удалось обновить вес посылок из файла реестра')
  failure.value = {
    message: warning ? `${message} ${warning}` : message,
    missingHeaders: payload?.missingHeaders || [],
    missingColumns: payload?.missingColumns || []
  }
}

async function selectFile(event) {
  const file = takeSelectedExcelFile(event)
  if (!file || !allowed()) return

  const id = props.registerId
  const accountId = auth.user?.id
  const uploadScope = scope
  const originParams = route.params
  const replacementVisible = () => route.params !== originParams && displaysWeights(id)
  emit('running', true)
  showActionDialog('update-register-weights')
  let terminal
  let refreshWarning
  try {
    const admission = await registers.updateWeightsFromFile(id, file)
    const run = { id, accountId, handle: admission?.id, cancelRequested: false }
    if (uploadScope === scope) current = run
    terminal = await waitForUpdate(run)
    if (!terminal) return
    if (current === run) {
      detach()
      actionDialogState.title = 'Обновление данных реестра'
      actionDialogState.percent = terminal.phase === 'completed' ? 100 : null
    }

    if (accountId !== auth.user?.id) return
    // A replacement list or form for this register also needs the committed weights.
    if (uploadScope !== scope && !replacementVisible()) {
      parcels.invalidateDerived(id)
      return
    }

    // Refresh the committed snapshot once, including after cancellation or an uncertain commit.
    const options = { afterMutation: true }
    if (route.name === 'Редактирование реестра') options.preserveEdits = true
    await registers.refreshDerived(id, options)
  } catch (error) {
    if (terminal && accountId === auth.user?.id && (uploadScope === scope || replacementVisible())) {
      const fallback = terminal.phase === 'completed'
        ? 'Веса обновлены, но не удалось обновить данные реестра'
        : 'Не удалось обновить данные реестра. Обновите страницу и проверьте вес посылок.'
      if (terminal.error) reportError(error, { context: 'Register weight update refresh' })
      // Only the original upload dialog can present both failures together.
      if (terminal.error && uploadScope === scope) refreshWarning = fallback
      else alerts.error(error, { fallback })
    } else if (uploadScope === scope) {
      if (current) reportError(error, { context: 'Register weight update progress' })
      showError(error)
    } else {
      reportError(error, { context: 'Register weight update after navigation' })
    }
  } finally {
    if (uploadScope === scope) {
      finishUpload()
      if (terminal?.error) showError(terminal.result ?? { errMsg: terminal.error }, refreshWarning)
    }
  }
}

defineExpose({ open, progressVisible: computed(() => actionDialogState.show) })
</script>

<template>
  <input
    v-if="auth.isSrLogistPlus"
    ref="input"
    type="file"
    :accept="EXCEL_ARCHIVE_FILE_ACCEPT"
    data-testid="register-weight-update-file-input"
    hidden
    @change="selectFile"
  />
  <div v-if="retryStatus" class="header-actions-bar">
    <v-btn v-bind="APP_DIALOG_BUTTON_PROPS.primary" data-testid="weight-retry-status" @click="retryStatus()">
      Проверить результат обновления веса
    </v-btn>
  </div>
  <ActionDialog
    :action-dialog="actionDialogState"
    :cancellable="actionDialogState.cancellable"
    :cancelling="actionDialogState.cancelling"
    show-alerts
    @cancel="cancelUpload"
  />
  <ErrorDialog
    v-if="failure"
    :show="true"
    title="Ошибка обновления посылок"
    v-bind="failure"
    @close="failure = null"
  />
</template>
