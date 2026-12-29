<script setup>
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks UI application

import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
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
const { actionDialogState, showActionDialog, hideActionDialog } = useActionDialog()
let scope = 0

function finishUpload() {
  hideActionDialog()
  emit('running', false)
}

watch([() => props.registerId, () => auth.user?.id], () => {
  ++scope
  failure.value = null
  if (actionDialogState.show) finishUpload()
}, { flush: 'sync' })
onBeforeUnmount(() => { ++scope })

function displaysWeights(id) {
  if (route.name === 'Коробки') return Number(route.params.registerId) === id
  return ['Посылки', 'Настройки инвойса', 'Настройки формы ДО1', 'Настройки CMR', 'Редактирование реестра'].includes(route.name) &&
    Number(route.params.id) === id
}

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
  const accountId = auth.user?.id
  const uploadScope = scope
  const originParams = route.params
  const replacementVisible = () => route.params !== originParams && displaysWeights(id)
  emit('running', true)
  showActionDialog('update-register-weights')
  let updated = false
  try {
    const result = await registers.updateWeightsFromFile(id, file)
    if (result?.success === false) {
      if (uploadScope === scope) showError(result)
      return
    }

    if (accountId !== auth.user?.id) return
    // A replacement list or form for this register also needs the committed weights.
    if (uploadScope !== scope && !replacementVisible()) {
      parcels.invalidateDerived(id)
      return
    }

    updated = true
    const options = { afterMutation: true }
    if (route.name === 'Редактирование реестра') options.preserveEdits = true
    await registers.refreshDerived(id, options)
  } catch (error) {
    if (updated && accountId === auth.user?.id && (uploadScope === scope || replacementVisible())) {
      alerts.error(error, { fallback: 'Веса обновлены, но не удалось обновить данные реестра' })
    } else if (uploadScope === scope) {
      showError(error)
    } else {
      reportError(error, { context: 'Register weight update after navigation' })
    }
  } finally {
    if (uploadScope === scope) finishUpload()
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
