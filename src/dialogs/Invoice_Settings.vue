<script setup>
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (http://www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

// Invoice settings dialog implemented to follow Register_EditDialog style & approach
import PageAlertRegion from '@/components/PageAlertRegion.vue'
import { focusFirstInvalidField } from '@/helpers/form.validation.helpers.js'
import { runWithAlert } from '@/helpers/notification.helpers.js'
import router from '@/router'
import { Form } from 'vee-validate'
import * as Yup from 'yup'
import { storeToRefs } from 'pinia'
import { ref, computed, watch, onMounted, onScopeDispose } from 'vue'
import { useAppConfirm } from '@/composables/useAppConfirm.js'
import { runWithConfirmation } from '@/helpers/confirmation.helpers.js'
import { getErrorMessage } from '@/helpers/error.helpers.js'
import ActionButton from '@/components/ActionButton.vue'
import ActionDialog from '@/l2/ActionDialog.vue'
import { useRegistersStore } from '@/stores/registers.store.js'
import { useAlertStore } from '@/stores/alert.store.js'
import { InvoiceOptionalColumns } from '@/models/invoice.optional.columns.js'
import { InvoiceParcelSelection } from '@/models/invoice.parcel.selection.js'
import { useActionDialog } from '@/composables/useActionDialog.js'
import { isImportCustomsProcedure, isReimportCustomsProcedure } from '@/helpers/customs.procedure.helpers.js'

const props = defineProps({
  id: { type: Number, required: true },
  selection: { type: String, required: false },
  documentType: { type: String, default: 'invoice' }
})

const registersStore = useRegistersStore()
const { item, loading } = storeToRefs(registersStore)

function resolveParcelSelection(value) {
  // Accept supported route selections and default missing or invalid values to All.
  return [
    InvoiceParcelSelection.WithExcise,
    InvoiceParcelSelection.WithNotifications,
    InvoiceParcelSelection.Ordinal
  ].includes(value)
    ? value
    : InvoiceParcelSelection.All
}

// State mirrors register dialog style (item used as initial values provider)
const parcelSelection = ref(resolveParcelSelection(props.selection))
const optionalColumns = ref(InvoiceOptionalColumns.None)
const isSubmitting = ref(false)

const alertStore = useAlertStore()
const confirm = useAppConfirm()
let active = true
onScopeDispose(() => { active = false })
const { actionDialogState, showActionDialog, hideActionDialog } = useActionDialog()

const allOptionalColumnOptions = [
  { id: 1, label: 'Номер мешка', value: InvoiceOptionalColumns.BagNumber },
  { id: 2, label: 'ФИО', value: InvoiceOptionalColumns.FullName },
  { id: 3, label: 'Предшествующий ДТЭГ', value: InvoiceOptionalColumns.PreviousDteg },
  { id: 4, label: 'УИН', value: InvoiceOptionalColumns.Uin },
  { id: 5, label: 'Ссылка', value: InvoiceOptionalColumns.Url }
]
const do1OptionalColumnValues = [
  InvoiceOptionalColumns.BagNumber,
  InvoiceOptionalColumns.Uin,
  InvoiceOptionalColumns.Url
]

const currentRegister = computed(() => item.value?.id === props.id ? item.value : null)

const isDo1 = computed(() => props.documentType === 'do1')
const heading = computed(() => {
  const number = currentRegister.value?.invoiceNumber
  const title = isDo1.value ? 'Настройки формы ДО1' : 'Настройки инвойса'
  return number ? `${title} (${number})` : title
})

const isReimportRegister = computed(() =>
  isReimportCustomsProcedure(currentRegister.value?.customsProcedureCode)
)
const optionalColumnOptions = computed(() => {
  if (isDo1.value) {
    return allOptionalColumnOptions.filter((column) =>
      do1OptionalColumnValues.includes(column.value)
    )
  }

  return isReimportRegister.value
    ? allOptionalColumnOptions
    : allOptionalColumnOptions.filter((column) => column.value !== InvoiceOptionalColumns.PreviousDteg)
})
const sanitizedOptionalColumns = computed(() =>
  optionalColumns.value & optionalColumnOptions.value.reduce((mask, column) => mask | column.value, 0)
)
const isFormDisabled = computed(() => isSubmitting.value || loading.value || !currentRegister.value ||
  currentRegister.value.derivedTotalsPending === true ||
  (isDo1.value && !isImportCustomsProcedure(currentRegister.value.customsProcedureCode)))

function isColumnSelected(column) {
  return (optionalColumns.value & column) === column
}

function isColumnAvailable(column) {
  return optionalColumnOptions.value.some((option) => option.value === column)
}

function toggleColumn(column) {
  if (!isColumnAvailable(column)) return
  if (isColumnSelected(column)) {
    optionalColumns.value &= ~column
  } else {
    optionalColumns.value |= column
  }
}

const schema = Yup.object().shape({}) // no form-bound fields; using external state

async function onSubmit() {
  if (isFormDisabled.value) return
  isSubmitting.value = true
  try {
    if (isDo1.value) {
      const { id, invoiceNumber } = currentRegister.value
      const columns = sanitizedOptionalColumns.value
      const completed = await runWithConfirmation({
        code: 'Do1ReplacementConfirmationRequired',
        confirmationText: 'Продолжить',
        cancellationText: 'Отменить',
        isActive: () => active && isDo1.value && currentRegister.value?.id === id,
        confirm,
        submit: async token => {
          showActionDialog('download-do1')
          try {
            await registersStore.downloadDo1File(id, invoiceNumber, columns, token)
          } finally {
            hideActionDialog()
          }
        }
      })
      if (!completed) return
    } else {
      showActionDialog('download-invoice')
      await registersStore.downloadInvoiceFile(
        currentRegister.value.id,
        currentRegister.value.invoiceNumber,
        parcelSelection.value,
        sanitizedOptionalColumns.value
      )
    }
    router.go(-1)
  } catch (err) {
    alertStore.error(getErrorMessage(err, isDo1.value
      ? 'Не удалось сформировать форму ДО1'
      : 'Не удалось сформировать инвойс'))
  } finally {
    hideActionDialog()
    isSubmitting.value = false
  }
}

function onCancel() {
  router.go(-1)
}

watch(
  () => props.selection,
  (value) => {
    parcelSelection.value = resolveParcelSelection(value)
  }
)

onMounted(() => {
  return runWithAlert(() => registersStore.getById(props.id), {
    fallback: 'Не удалось загрузить данные реестра'
  })
})
</script>

<template>
  <div class="settings form-3 form-compact invoice-settings-dialog">
    <Form
      :initial-values="{}"
      :validation-schema="schema"
      @submit="onSubmit"
      @invalid-submit="focusFirstInvalidField"
    >
      <div class="header-with-actions">
        <h1 class="primary-heading">{{ heading }}</h1>
        <div class="header-actions-bar">
          <div class="header-actions header-actions-group">
            <ActionButton
              :item="{}"
              icon="fa-solid fa-check-double"
              icon-size="2x"
              tooltip-text="Сформировать"
              :disabled="isFormDisabled"
              @click="onSubmit()"
            />
            <ActionButton
              :item="{}"
              icon="fa-solid fa-xmark"
              icon-size="2x"
              tooltip-text="Отменить"
              :disabled="isSubmitting"
              @click="onCancel()"
            />
          </div>
        </div>
      </div>
      <hr class="hr" />

      <PageAlertRegion />

      <!-- action dialog shown during invoice preparation -->

      <div class="form-section">
        <div class="form-row-1 optional-columns-row">
          <div class="form-group optional-columns-group">
            <label class="label">Дополнительные колонки:</label>
            <div class="checkbox-wrapper">
              <div class="checkbox-grid">
                <label v-for="c in optionalColumnOptions" :key="c.id" class="custom-checkbox">
                  <input
                    type="checkbox"
                    class="custom-checkbox-input"
                    :disabled="isFormDisabled"
                    :checked="isColumnSelected(c.value)"
                    @change="toggleColumn(c.value)"
                  />
                  <span class="custom-checkbox-box"></span>
                  <span class="custom-checkbox-label">{{ c.label }}</span>
                </label>
              </div>
            </div>
          </div>
        </div>

      </div>
    </Form>
    <ActionDialog :action-dialog="actionDialogState" />
  </div>
</template>

<style scoped>
.invoice-settings-dialog .form-section,
.invoice-settings-dialog .form-row,
.invoice-settings-dialog .form-group {
  overflow: visible;
}

.optional-columns-row {
  margin-top: 0.5rem;
}

.input-wrapper {
  border: 1px solid #d0d7de;
  border-radius: 6px;
  padding: 0.5rem;
  background-color: #fff;
}

.input-wrapper .form-control {
  border: none;
  padding: 0;
  background: transparent;
}

.input-wrapper .form-control:focus {
  box-shadow: none;
  outline: none;
}

.checkbox-wrapper {
  border: 1px solid #d0d7de;
  border-radius: 6px;
  padding: 0.75rem;
  width: 100%;
  background-color: #fff;
}

.checkbox-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr); /* force two columns */
  gap: 0.5rem 1rem;
}

@media (max-width: 640px) {
  .checkbox-grid {
    grid-template-columns: 1fr;
  } /* stack on narrow screens */
}

.custom-checkbox-box {
  margin-top: 0.1rem;
}

</style>
