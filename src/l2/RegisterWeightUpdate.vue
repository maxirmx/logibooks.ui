<script setup>
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks UI application

import { computed, onUnmounted, ref } from 'vue'
import { useActionDialog } from '@/composables/useActionDialog.js'
import { getErrorMessage, reportError } from '@/helpers/error.helpers.js'
import { EXCEL_ARCHIVE_FILE_ACCEPT, openExcelFilePicker, takeSelectedExcelFile } from '@/helpers/excel.file.helpers.js'
import { canChangeParcelWeights } from '@/helpers/weight.correction.helpers.js'
import { useAlertStore } from '@/stores/alert.store.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { useRegistersStore } from '@/stores/registers.store.js'
import ActionDialog from '@/l2/ActionDialog.vue'
import ErrorDialog from '@/l2/ErrorDialog.vue'

const props = defineProps({
  registerId: { type: Number, required: true },
  disabled: Boolean
})
const emit = defineEmits(['running'])
const registers = useRegistersStore()
const auth = useAuthStore()
const alerts = useAlertStore()
const input = ref(null)
const failure = ref(null)
const { actionDialogState, showActionDialog, hideActionDialog } = useActionDialog()
let mounted = true
onUnmounted(() => { mounted = false })

function allowed() {
  return auth.isSrLogistPlus && !props.disabled && !actionDialogState.show &&
    !registers.item?.readOnly && canChangeParcelWeights(registers.item)
}

function open() {
  if (allowed()) openExcelFilePicker(input.value)
}

function showError(error) {
  const payload = error?.data?.details ?? error?.data ?? error
  failure.value = {
    message: payload?.errMsg || getErrorMessage(error, 'Не удалось обновить вес посылок из файла реестра'),
    missingHeaders: payload?.missingHeaders || [],
    missingColumns: payload?.missingColumns || []
  }
}

async function selectFile(event) {
  const file = takeSelectedExcelFile(event)
  if (!file || !allowed()) return

  const id = props.registerId
  emit('running', true)
  showActionDialog('update-register-weights')
  let updated = false
  try {
    const result = await registers.updateWeightsFromFile(id, file)
    if (result?.success === false) {
      if (mounted && id === props.registerId) showError(result)
      return
    }

    updated = true
    await registers.refreshDerived(id, { afterMutation: true })
  } catch (error) {
    if (!mounted || id !== props.registerId) {
      reportError(error, { context: 'Register weight update after navigation' })
    } else if (updated) {
      alerts.error(error, { fallback: 'Веса обновлены, но не удалось обновить данные реестра' })
    } else {
      showError(error)
    }
  } finally {
    hideActionDialog()
    emit('running', false)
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
  <ActionDialog :action-dialog="actionDialogState" />
  <ErrorDialog
    v-if="failure"
    :show="true"
    title="Ошибка обновления посылок"
    v-bind="failure"
    @close="failure = null"
  />
</template>
