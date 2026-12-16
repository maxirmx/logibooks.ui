<script setup>
// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import PageAlertRegion from '@/components/PageAlertRegion.vue'
import FieldError from '@/components/FieldError.vue'
import { focusFirstInvalidField } from '@/helpers/form.validation.helpers.js'
import { reportFormError, reportError, getServerFieldErrors } from '@/helpers/error.helpers.js'
import router from '@/router'
import { Form, Field } from 'vee-validate'
import * as Yup from 'yup'
import { useParcelsStore } from '@/stores/parcels.store.js'
import { useParcelStatusesStore } from '@/stores/parcel.statuses.store.js'
import { useStopWordsStore } from '@/stores/stop.words.store.js'
import { useKeyWordsStore } from '@/stores/key.words.store.js'
import { useFeacnOrdersStore } from '@/stores/feacn.orders.store.js'
import { useFeacnPrefixesStore } from '@/stores/feacn.prefixes.store.js'
import { useCountriesStore } from '@/stores/countries.store.js'
import { useParcelViewsStore } from '@/stores/parcel.views.store.js'
import { storeToRefs } from 'pinia'
import { useAuthStore } from '@/stores/auth.store.js'
import { useAlertStore } from '@/stores/alert.store.js'
import { computed, ref, watch, onMounted, onUnmounted } from 'vue'
import { useParcelEditorState } from '@/composables/useParcelEditorState.js'
import { useAppConfirm } from '@/composables/useAppConfirm.js'
import {
  ozonRegisterColumnTitles,
  ozonRegisterColumnTooltips
} from '@/helpers/ozon.register.mapping.js'
import { getCheckStatusInfo, getCheckStatusClass } from '@/helpers/parcels.check.helpers.js'
import { CheckStatusCode } from '@/helpers/check.status.code.js'
import { useRegistersStore } from '@/stores/registers.store.js'
import OzonFormField from '@/components/OzonFormField.vue'
import ParcelHeaderActionsBar from '@/components/ParcelHeaderActionsBar.vue'
import ErrorDialog from '@/l2/ErrorDialog.vue'
import PassportNumberWithActions from '@/components/PassportNumberWithActions.vue'
import ParcelWeightAutoField from '@/components/ParcelWeightAutoField.vue'
import ParcelStatusSection from '@/components/ParcelStatusSection.vue'
import FeacnCodeEditor from '@/components/FeacnCodeEditor.vue'
import ParcelNumberExt from '@/components/ParcelNumberExt.vue'
import ArticleWithH from '@/components/ArticleWithH.vue'
import ProductLinkWithActions from '@/components/ProductLinkWithActions.vue'
import ParcelImageOverlay from '@/components/ParcelImageOverlay.vue'
import DTagSection from '@/components/DTagSection.vue'
import { handleFellowsClick } from '@/helpers/parcel.number.ext.helpers.js'
import { isCustomsProcessingDisabled } from '@/helpers/parcel.statuses.helpers.js'
import {
  confirmCustomsExclusionStatusChange,
  confirmPassportCheckRestart
} from '@/helpers/lifecycle.warning.helpers.js'
import {
  isImportCustomsProcedure,
  isImportOrReexportCustomsProcedure
} from '@/helpers/customs.procedure.helpers.js'
import {
  isPassportCheckInProgress,
  resolveEffectivePassportCheckStatus
} from '@/helpers/passport.check.status.helpers.js'
import {
  validateParcelData,
  approveParcel as approveParcelHelper,
  approveParcelWithExcise as approveParcelWithExciseHelper,
  approveParcelWithNotification as approveParcelWithNotificationHelper,
  generateXml as generateXmlHelper,
  deleteProductImage as deleteProductImageHelper,
  runCheckStatusAction as runCheckStatusActionHelper,
  refreshParcelAfterMutation
} from '@/helpers/parcel.actions.helpers.js'
import { DEC_REPORT_UPLOADED_EVENT } from '@/helpers/dec.report.events.js'
import { SwValidationMatchMode } from '@/models/sw.validation.match.mode.js'
import { useParcelImageOverlay } from '@/helpers/parcel.image.overlay.js'
import {
  navigateParcel,
  buildParcelEditLocation,
  resolveParcelReturnLocation
} from '@/helpers/parcel.navigation.helpers.js'
import { OP_MODE_PAPERWORK } from '@/helpers/op.mode.js'

const props = defineProps({
  registerId: { type: Number, required: true },
  id: { type: Number, required: true },
  mode: { type: String, default: OP_MODE_PAPERWORK },
  returnUrl: { type: String, default: null },
  boxId: { type: Number, default: null }
})

// This editor instance belongs to one route identity.
const currentParcelId = ref(props.id)
const currentRegisterId = ref(props.registerId)
const isComponentMounted = ref(true)

const parcelsStore = useParcelsStore()
const registersStore = useRegistersStore()
const authStore = useAuthStore()
const statusStore = useParcelStatusesStore()
const stopWordsStore = useStopWordsStore()
const keyWordsStore = useKeyWordsStore()
const feacnOrdersStore = useFeacnOrdersStore()
const feacnPrefixesStore = useFeacnPrefixesStore()
const countriesStore = useCountriesStore()
const parcelViewsStore = useParcelViewsStore()
const alertStore = useAlertStore()
const formRef = ref(null)
const { phase: initializationPhase, ready: editorReady } = useParcelEditorState({
  parcelId: currentParcelId,
  formRef,
  loadDependencies: async () => {
    await statusStore.ensureLoaded()
    await stopWordsStore.ensureLoaded()
    await keyWordsStore.ensureLoaded()
    await feacnOrdersStore.ensureLoaded()
    await feacnPrefixesStore.ensureLoaded()
    await countriesStore.ensureLoaded()
    await registersStore.getById(currentRegisterId.value)
  },
  onReady: () => {
    authStore.selectedParcelId = currentParcelId.value
    initNextParcelsPromise(currentParcelId.value)
  }
})

const confirm = useAppConfirm()
const xmlGenerationError = ref('')
const { imageOverlayOpen, imageUrl, imageLoading, openImageOverlay, closeImageOverlay } =
  useParcelImageOverlay(parcelsStore, alertStore)

async function updateParcelWithLifecycleGuard(id, values) {
  if (!editorReady.value) return false
  if (readOnly.value) return false

  const confirmed = await confirmCustomsExclusionStatusChange({
    values,
    currentParcel: item.value,
    statusStore,
    confirm
  })
  if (!confirmed) return false
  try {
    await parcelsStore.update(id, values)
    return true
  } catch (error) {
    if (!getServerFieldErrors(error).postingNumber || !formRef.value?.setErrors) throw error
    reportFormError(error, { setErrors: formRef.value.setErrors, alertStore })
    return false
  }
}

function confirmPassportRestart(action = 'check') {
  return confirmPassportCheckRestart({
    registerId: currentRegisterId.value,
    registersStore,
    confirm,
    parcelCount: 1,
    action
  })
}

const { item } = storeToRefs(parcelsStore)
const { item: registerItem } = storeToRefs(registersStore)
const { stopWords } = storeToRefs(stopWordsStore)
const { orders: feacnOrders } = storeToRefs(feacnOrdersStore)
const { prefixes: feacnPrefixes } = storeToRefs(feacnPrefixesStore)
const { countries } = storeToRefs(countriesStore)
const markedByPartnerActionsDisabled = computed(() =>
  CheckStatusCode.isMarkedByPartner(item.value?.checkStatus)
)
const readOnly = computed(
  () => item.value?.readOnly === true || registerItem.value?.readOnly === true
)

const showImportConsigneeFields = computed(() => {
  return isImportOrReexportCustomsProcedure(registerItem.value?.customsProcedureCode)
})
const showPassportVerification = computed(
  () =>
    authStore.isSrLogistPlus && isImportCustomsProcedure(registerItem.value?.customsProcedureCode)
)
const passportCheckStatuses = computed(() => registersStore.ops?.passportCheckStatuses || [])
const passportIdentityFields = ['lastName', 'firstName', 'passportSeries', 'passportNumber']
const passportCheckInProgress = computed(() =>
  isPassportCheckInProgress(item.value?.passportCheckStatus)
)

function effectivePassportCheckStatus(values) {
  return resolveEffectivePassportCheckStatus(
    passportCheckStatuses.value,
    item.value?.passportCheckStatus,
    item.value,
    values,
    passportIdentityFields
  )
}

// Track loading state from store and running actions
const { loading } = storeToRefs(parcelsStore)
const runningAction = ref(false)

// Pre-fetch next parcels - will be populated in onMounted
const nextParcelsResult = ref({ withoutIssues: null, withIssues: null })
let nextParcelsPromise = null
let nextParcelsParcelId = null

function initNextParcelsPromise(id) {
  if (nextParcelsPromise != null && nextParcelsParcelId === id) {
    // already initialized for this parcel
    return
  }

  nextParcelsParcelId = id
  nextParcelsResult.value = { withoutIssues: null, withIssues: null }

  nextParcelsPromise = registersStore
    .nextParcels(id, { mode: props.mode, ...(props.boxId ? { boxId: props.boxId } : {}) })
    .then((result) => {
      if (isComponentMounted.value) nextParcelsResult.value = result
      return result
    })
    .catch((error) => {
      if (!isComponentMounted.value) {
        // The request can finish after route navigation; the destination page must not show it.
        reportError(error, { context: 'parcel neighbors after editor disposal' })
        return null
      }

      alertStore.error(error, { fallback: 'Не удалось определить соседние посылки' })
      return null
    })
}

function ensureNextParcelsPromise() {
  if (!nextParcelsPromise) {
    initNextParcelsPromise(currentParcelId.value)
  }
  return nextParcelsPromise
}

async function goToParcelsList() {
  try {
    await navigateParcel(router,
      resolveParcelReturnLocation({
        returnUrl: props.returnUrl,
        boxId: props.boxId,
        registerId: currentRegisterId.value,
        parcelId: currentParcelId.value,
        mode: props.mode
      })
    )
  } catch (error) {
    alertStore.error(error, { fallback: 'Не удалось закрыть карточку посылки' })
  }
}

// Track overlay state for disabling form elements
const overlayActive = ref(false)

// Pre-fetch next parcels after component is mounted
onMounted(() => {
  window.addEventListener(DEC_REPORT_UPLOADED_EVENT, refreshParcelAfterReportUpload)
})

onUnmounted(() => {
  isComponentMounted.value = false
  window.removeEventListener(DEC_REPORT_UPLOADED_EVENT, refreshParcelAfterReportUpload)
  // Clean up keyboard event listener if still attached
  document.removeEventListener('keydown', handleImageOverlayEscape)
})

function handleImageOverlayEscape(event) {
  if (event.key === 'Escape' && imageOverlayOpen.value) {
    closeImageOverlay()
  }
}

watch(imageOverlayOpen, (isOpen) => {
  if (isOpen) {
    document.addEventListener('keydown', handleImageOverlayEscape)
  } else {
    document.removeEventListener('keydown', handleImageOverlayEscape)
  }
})

const schema = Yup.object().shape({
  statusId: Yup.number(),
  checkStatus: Yup.number(),
  tnVed: Yup.string()
    .required('Необходимо указать ТН ВЭД')
    .matches(/^\d{10}$/, 'Код ТН ВЭД должен содержать ровно 10 цифр'),
  countryCode: Yup.number().required('Необходимо выбрать страну'),
  invoiceDate: Yup.date().nullable(),
  weightKg: Yup.number().nullable().min(0, 'Вес не может быть отрицательным'),
  quantity: Yup.number().nullable().min(0, 'Количество не может быть отрицательным'),
  unitPrice: Yup.number().nullable().min(0, 'Цена не может быть отрицательной'),
  phone: Yup.string()
    .nullable()
    .matches(/^\+?\d{7,15}$/, { message: 'Неверный формат телефона', excludeEmptyString: true }),
  email: Yup.string().nullable().email('Неверный формат email')
})

async function deleteProductImage(values) {
  if (!editorReady.value) return
  await deleteProductImageHelper(
    values,
    isComponentMounted,
    runningAction,
    currentParcelId,
    confirm,
    parcelsStore
  )
}

async function viewProductImage() {
  if (!editorReady.value) return
  await openImageOverlay(item.value?.id)
}

async function validateParcel(values, sw, matchMode, setErrors) {
  if (!editorReady.value) return
  if (readOnly.value || !isComponentMounted.value || runningAction.value) return
  runningAction.value = true
  try {
    // Wait for next parcels info to complete before calling helper
    await ensureNextParcelsPromise()

    await validateParcelData(values, item, parcelsStore, sw, matchMode, updateParcelWithLifecycleGuard, { setErrors })
  } catch (error) {
    alertStore.error(error?.message || String(error))
  } finally {
    if (isComponentMounted.value) runningAction.value = false
  }
}

async function runCheckStatusAction(values, actionFn, passportAction = null) {
  if (!editorReady.value) return
  if (readOnly.value) return false

  return runCheckStatusActionHelper(
    values,
    actionFn,
    isComponentMounted,
    runningAction,
    currentParcelId,
    ensureNextParcelsPromise,
    parcelsStore,
    {
      updateParcel: updateParcelWithLifecycleGuard,
      beforeAction: passportAction ? () => confirmPassportRestart(passportAction) : null
    }
  )
}

// Approve the parcel
async function approveParcel(values, setErrors) {
  if (!editorReady.value) return
  if (readOnly.value || !isComponentMounted.value || runningAction.value) return
  runningAction.value = true
  try {
    // Wait for next parcels info to complete before calling helper
    await ensureNextParcelsPromise()

    await approveParcelHelper(values, item, parcelsStore, undefined, updateParcelWithLifecycleGuard, { setErrors })
  } catch (error) {
    alertStore.error(error?.message || String(error))
  } finally {
    if (isComponentMounted.value) runningAction.value = false
  }
}

// Approve the parcel with excise
async function approveParcelWithExcise(values, setFieldValue, setErrors) {
  if (!editorReady.value) return
  if (readOnly.value || !isComponentMounted.value || runningAction.value) return
  runningAction.value = true
  try {
    // Wait for next parcels info to complete before calling helper
    await ensureNextParcelsPromise()

    await approveParcelWithExciseHelper(values, item, parcelsStore, updateParcelWithLifecycleGuard, {
      setErrors,
      onRefreshed: result => {
        if (isComponentMounted.value && currentParcelId.value == values.id && result?.tnVed != null) {
          setFieldValue('tnVed', result.tnVed)
        }
      }
    })
  } catch (error) {
    alertStore.error(error?.message || String(error))
  } finally {
    if (isComponentMounted.value) runningAction.value = false
  }
}

// Approve the parcel with notification
async function approveParcelWithNotification(values, setErrors) {
  if (!editorReady.value) return
  if (readOnly.value || !isComponentMounted.value || runningAction.value) return
  runningAction.value = true
  try {
    await ensureNextParcelsPromise()

    await approveParcelWithNotificationHelper(values, item, parcelsStore, updateParcelWithLifecycleGuard, { setErrors })
  } catch (error) {
    alertStore.error(error?.message || String(error))
  } finally {
    if (isComponentMounted.value) runningAction.value = false
  }
}

async function refreshParcelAfterReportUpload() {
  if (!editorReady.value) return
  if (!isComponentMounted.value || runningAction.value) return
  runningAction.value = true

  try {
    await parcelsStore.getById(currentParcelId.value)
  } catch (error) {
    if (isComponentMounted.value) {
      alertStore.error(error)
    } else {
      // The report refresh belongs to the disposed editor, not the destination page.
      reportError(error, { context: 'parcel report refresh after editor disposal' })
    }
  } finally {
    if (isComponentMounted.value) runningAction.value = false
  }
}

// Handle saving and moving to the next parcel
async function onSubmit(values, submitContext = false) {
  if (!editorReady.value) return
  const useTheNext = submitContext === true
  const setErrors =
    submitContext && typeof submitContext === 'object' ? submitContext.setErrors : undefined
  if (!isComponentMounted.value || runningAction.value || currentParcelId.value != values.id) return
  runningAction.value = true
  try {
    if (!readOnly.value) {
      if ((await updateParcelWithLifecycleGuard(currentParcelId.value, values)) === false) return
    }

    // Wait for the appropriate next parcel promise to resolve
    const nextParcels = await ensureNextParcelsPromise()
    const nextParcel = useTheNext ? nextParcels?.withoutIssues : nextParcels?.withIssues

    if (nextParcel) {
      await navigateParcel(router,
        buildParcelEditLocation({
          registerId: currentRegisterId.value,
          parcelId: nextParcel.id,
          mode: props.mode,
          returnUrl: props.returnUrl,
          boxId: props.boxId
        }),
        { replace: true }
      )
    } else {
      await goToParcelsList()
    }
  } catch (error) {
    reportFormError(error, {
      setErrors,
      alertStore,
      fallback: 'Не удалось сохранить посылку'
    })
  } finally {
    if (isComponentMounted.value) runningAction.value = false
  }
}

async function onSave(values) {
  if (!editorReady.value) return
  if (readOnly.value) {
    await goToParcelsList()
    return Promise.resolve()
  }
  if (!isComponentMounted.value || runningAction.value || currentParcelId.value != values.id) return

  runningAction.value = true
  try {
    if ((await updateParcelWithLifecycleGuard(currentParcelId.value, values)) === false) return
    await goToParcelsList()
  } catch (error) {
    alertStore.error(error, { fallback: 'Не удалось сохранить посылку' })
  } finally {
    if (isComponentMounted.value) runningAction.value = false
  }
}

// Save current parcel and navigate to the previous one if available
async function onBack(values) {
  if (!editorReady.value) return
  if (!isComponentMounted.value || runningAction.value || currentParcelId.value != values.id) return
  runningAction.value = true
  try {
    // Wait for next parcels info to complete before processing
    await ensureNextParcelsPromise()
    if (!readOnly.value) {
      if ((await updateParcelWithLifecycleGuard(currentParcelId.value, values)) === false) return
    }
    const prevParcel = await parcelViewsStore.back()

    if (prevParcel) {
      await navigateParcel(router,
        buildParcelEditLocation({
          registerId: Number(prevParcel.registerId ?? currentRegisterId.value),
          parcelId: prevParcel.id,
          mode: props.mode,
          returnUrl: props.returnUrl,
          boxId: props.boxId
        }),
        { replace: true }
      )
    } else {
      await goToParcelsList()
    }
  } catch (error) {
    alertStore.error(error?.message || String(error))
  } finally {
    if (isComponentMounted.value) runningAction.value = false
  }
}

// Generate XML for this parcel
async function generateXml(values) {
  if (!editorReady.value || readOnly.value) return
  if (!isComponentMounted.value || runningAction.value || currentParcelId.value != values.id) return
  runningAction.value = true
  try {
    // Wait for next parcels info to complete before calling helper
    await ensureNextParcelsPromise()
    if (!readOnly.value && (await updateParcelWithLifecycleGuard(currentParcelId.value, values)) === false) return
    await registersStore.getById(currentRegisterId.value)

    const generated = await generateXmlHelper(
      item,
      parcelsStore,
      String(item.value?.postingNumber || '').padStart(20, '0'),
      { confirm, register: registerItem.value, errorDialog: xmlGenerationError, isComponentMounted }
    )
    if (!generated) return false
    await parcelsStore.getById(currentParcelId.value)
  } catch (error) {
    alertStore.error(error?.message || String(error))
  } finally {
    if (isComponentMounted.value) runningAction.value = false
  }
}

// Handle fellows click - redirect to parcels list with filter
function handleFellows() {
  if (!editorReady.value) return
  if (!isComponentMounted.value) return
  handleFellowsClick(item.value.registerId, item.value.postingNumber)
}

// Lookup FEACN codes triggered from header actions
async function onLookup(values, setFieldValue) {
  if (!editorReady.value) return
  if (!isComponentMounted.value || runningAction.value || currentParcelId.value != values.id) return
  if (readOnly.value) return
  runningAction.value = true
  let mutationStarted = false
  let actionSucceeded = false
  try {
    // Wait for neighbor promises if present
    await ensureNextParcelsPromise()

    if ((await updateParcelWithLifecycleGuard(currentParcelId.value, values)) === false) return
    mutationStarted = true
    await parcelsStore.lookupFeacnCode(currentParcelId.value)
    actionSucceeded = true
  } catch (error) {
    alertStore.error(error?.message || String(error))
  } finally {
    if (isComponentMounted.value && mutationStarted) {
      const refreshed = await refreshParcelAfterMutation(parcelsStore, currentParcelId.value, alertStore, {
        errorAlreadyReported: !actionSucceeded
      })
      if (actionSucceeded && refreshed && isComponentMounted.value && item.value?.tnVed != null) {
        setFieldValue('tnVed', item.value.tnVed)
      }
    }
    if (isComponentMounted.value) {
      runningAction.value = false
    }
  }
}
</script>

<template>
  <div class="settings form-4 form-compact">
    <Form
      ref="formRef"
      @invalid-submit="focusFirstInvalidField"
      @submit="onSubmit"
      keep-values
      :validation-schema="editorReady ? schema : undefined"
      v-slot="{ errors, values, isSubmitting, setFieldValue, setErrors }"
      :class="{ 'form-disabled': overlayActive || imageOverlayOpen, 'read-only-form': readOnly }"
    >
      <div class="header-with-actions">
        <h1 class="primary-heading responsive-edit-heading">
          {{ `№ ${currentParcelId} -- ` }} посылка
          {{ editorReady && item?.postingNumber ? item.postingNumber : '[без номера]' }}
        </h1>
        <!-- Action buttons moved inside Form scope -->
        <ParcelHeaderActionsBar
          :disabled="isSubmitting || runningAction || loading || !!xmlGenerationError"
          :mutation-disabled="!editorReady || readOnly"
          :actions-disabled="!editorReady || markedByPartnerActionsDisabled"
          :download-disabled="
            isSubmitting ||
            runningAction ||
            loading ||
            CheckStatusCode.hasIssues(item?.checkStatus) ||
            CheckStatusCode.isDuplicate(item?.checkStatus) ||
            item?.blockedByFellowItem ||
            isCustomsProcessingDisabled(values.statusId, statusStore)
          "
          :lookup-disabled="CheckStatusCode.isDuplicate(item?.checkStatus)"
          @next-parcel="onSubmit(values, true)"
          @next-issue="onSubmit(values, false)"
          @back="onBack(values)"
          @save="onSave(values)"
          @lookup="onLookup(values, setFieldValue)"
          @cancel="goToParcelsList()"
          @download="generateXml(values)"
        />
      </div>
      <hr class="hr" />

      <PageAlertRegion />
      <div v-if="initializationPhase === 'loading'" role="status">Загрузка...</div>
      <template v-if="editorReady">
        <div v-if="readOnly" class="alert alert-warning read-only-notice">
          Изменения запрещены. Посылка доступна только для просмотра. Генерация XML накладных IndPost недоступна.
        </div>

        <!-- Order Identification & Status Section -->
        <ParcelStatusSection
          :the-other-country-code="registerItem?.theOtherCountryCode"
          :item="item"
          :values="values"
          :parcel-statuses="statusStore.parcelStatuses"
          :get-check-status-class="getCheckStatusClass"
          :check-status-info="getCheckStatusInfo(item, feacnOrders, stopWords, feacnPrefixes)"
          :has-check-status-issues="CheckStatusCode.hasIssues(item?.checkStatus)"
          :approval-disabled="CheckStatusCode.isEUR1000(item?.checkStatus)"
          :restriction-validation-disabled="registerItem?.theOtherCountryCode == null"
          :disabled="
            readOnly ||
            isSubmitting ||
            runningAction ||
            loading ||
            CheckStatusCode.isDuplicate(item?.checkStatus) ||
            markedByPartnerActionsDisabled
          "
          :clear-check-status-disabled="
            readOnly || isSubmitting || runningAction || loading || markedByPartnerActionsDisabled
          "
          @validate-sw="(vals) => validateParcel(vals, true, SwValidationMatchMode.NoSwMatch, setErrors)"
          @validate-sw-ex="(vals) => validateParcel(vals, true, SwValidationMatchMode.SwMatch, setErrors)"
          @validate-fc="(vals) => validateParcel(vals, false, undefined, setErrors)"
          @approve="(vals) => approveParcel(vals, setErrors)"
          @approve-excise="(vals) => approveParcelWithExcise(vals, setFieldValue, setErrors)"
          @clear-check-status="(vals) => runCheckStatusAction(vals, parcelsStore.clearCheckStatus)"
          @check-for-duplicate="(vals) => runCheckStatusAction(vals, parcelsStore.checkForDuplicate)"
        />
        <!-- Feacn Code Section -->
        <FeacnCodeEditor
          :item="item"
          :values="values"
          :errors="errors"
          :isSubmitting="isSubmitting"
          :columnTitles="ozonRegisterColumnTitles"
          :columnTooltips="ozonRegisterColumnTooltips"
          :setFieldValue="setFieldValue"
          :runningAction="runningAction"
          :disabled="
            readOnly ||
            CheckStatusCode.isDuplicate(item?.checkStatus) ||
            markedByPartnerActionsDisabled
          "
          @update:item="(updatedItem) => (item = updatedItem)"
          @overlay-state-changed="overlayActive = $event"
          @set-running-action="runningAction = $event"
        />

        <!-- Product Name Section -->
        <div class="form-section">
          <div class="form-row-1 product-name-row">
            <label for="productName" class="label-1 product-name-label">
              {{ ozonRegisterColumnTitles.productName }}:
            </label>
            <Field
              name="productName"
              id="productName"
              :class="['form-control', 'input-1', { 'is-invalid': errors && errors.productName }]"
            />
          </div>
        </div>
        <!-- Product Identification & Details Section -->
        <div class="form-section">
          <div class="form-row">
            <div class="form-group">
              <label for="postingNumber" class="label"
                >{{ ozonRegisterColumnTitles.postingNumber }}:</label
              >
              <ParcelNumberExt
                live-category
                :tn-ved="values.tnVed"
                :customs-procedure-code="registerItem?.customsProcedureCode"
                :item="item"
                field-name="postingNumber"
                :disabled="isSubmitting || runningAction || loading || markedByPartnerActionsDisabled"
                class="readonly-parcel-number"
                @click="
                  () => {
                    /* No action needed for readonly display */
                  }
                "
                @fellows="handleFellows"
              />
              <FieldError name="postingNumber" :errors="errors" />
            </div>
            <OzonFormField
              name="placesCount"
              type="number"
              step="1"
              :errors="errors"
              :fullWidth="false"
            />
            <ArticleWithH
              :item="item"
              :errors="errors"
              :disabled="
                readOnly || isSubmitting || runningAction || loading || markedByPartnerActionsDisabled
              "
              :approval-disabled="CheckStatusCode.isEUR1000(item?.checkStatus)"
              :fullWidth="false"
              @approve-notification="approveParcelWithNotification(values, setErrors)"
            />
            <ProductLinkWithActions
              :label="ozonRegisterColumnTitles.productLink"
              :item="item"
              :disabled="isSubmitting || runningAction || loading || markedByPartnerActionsDisabled"
              :mutation-disabled="readOnly"
              @view-image="viewProductImage"
              @delete-image="() => deleteProductImage(values)"
            />
            <OzonFormField name="countryCode" as="select" :errors="errors" :fullWidth="false">
              <option value="">Выберите страну</option>
              <option v-for="country in countries" :key="country.id" :value="country.isoNumeric">
                {{ country.nameRuOfficial }}
              </option>
            </OzonFormField>
            <ParcelWeightAutoField
              :field-component="OzonFormField"
              :item="item"
              :register="registerItem"
              :label="ozonRegisterColumnTitles.weightKg"
              :errors="errors"
              :fullWidth="false"
            />
            <OzonFormField
              name="quantity"
              type="number"
              step="1.0"
              :errors="errors"
              :fullWidth="false"
            />
            <OzonFormField
              name="unitPrice"
              type="number"
              step="1.0"
              :errors="errors"
              :fullWidth="false"
            />
            <OzonFormField name="currency" :errors="errors" :fullWidth="false" readonly />
          </div>
          <div class="form-row">
            <OzonFormField
              name="lastName"
              :errors="errors"
              :fullWidth="false"
              :disabled="passportCheckInProgress"
            />
            <OzonFormField
              name="firstName"
              :errors="errors"
              :fullWidth="false"
              :disabled="passportCheckInProgress"
            />
            <OzonFormField name="patronymic" :errors="errors" :fullWidth="false" />
            <OzonFormField
              v-if="showImportConsigneeFields"
              name="inn"
              :errors="errors"
              :fullWidth="false"
            />
            <PassportNumberWithActions
              v-else
              :label="ozonRegisterColumnTitles.passportNumber"
              :errors="errors"
              :show-actions="showPassportVerification"
              :status-value="item?.passportCheckStatus"
              :statuses="passportCheckStatuses"
              :status="effectivePassportCheckStatus(values)"
              :disabled="
                readOnly || isSubmitting || runningAction || loading || markedByPartnerActionsDisabled
              "
              :input-disabled="readOnly || passportCheckInProgress"
              :check-disabled="readOnly || passportCheckInProgress"
              @check="runCheckStatusAction(values, parcelsStore.checkPassport, 'check')"
              @clear="runCheckStatusAction(values, parcelsStore.clearPassportCheck, 'clear')"
            />
          </div>
          <template v-if="showImportConsigneeFields">
            <div class="form-row">
              <OzonFormField
                name="passportSeries"
                :errors="errors"
                :fullWidth="false"
                :disabled="passportCheckInProgress"
              />
              <PassportNumberWithActions
                :label="ozonRegisterColumnTitles.passportNumber"
                :errors="errors"
                :show-actions="showPassportVerification"
                :status-value="item?.passportCheckStatus"
                :statuses="passportCheckStatuses"
                :status="effectivePassportCheckStatus(values)"
                :disabled="
                  readOnly ||
                  isSubmitting ||
                  runningAction ||
                  loading ||
                  markedByPartnerActionsDisabled
                "
                :input-disabled="readOnly || passportCheckInProgress"
                :check-disabled="readOnly || passportCheckInProgress"
                @check="(validateWithAgredator) => runCheckStatusAction(values, (id) => parcelsStore.checkPassport(id, validateWithAgredator), 'check')"
                @clear="runCheckStatusAction(values, parcelsStore.clearPassportCheck, 'clear')"
              />
              <OzonFormField
                name="passportIssueDate"
                type="date"
                :errors="errors"
                :fullWidth="false"
              />
              <OzonFormField name="passportIssuedBy" :errors="errors" :fullWidth="false" />
            </div>
            <div class="form-row">
              <OzonFormField name="phone" :errors="errors" :fullWidth="false" />
              <OzonFormField name="email" :errors="errors" :fullWidth="false" />
            </div>
            <div class="form-row">
              <OzonFormField name="postalCode" :errors="errors" :fullWidth="false" />
              <OzonFormField name="city" :errors="errors" :fullWidth="false" />
              <OzonFormField name="address" :errors="errors" :fullWidth="false" />
            </div>
          </template>
        </div>

        <!-- DTag -->
        <DTagSection :item="item" />
      </template>
    </Form>
  </div>
  <ParcelImageOverlay
    :open="imageOverlayOpen"
    :image-url="imageUrl"
    :loading="imageLoading"
    @close="closeImageOverlay"
  />
  <ErrorDialog v-if="xmlGenerationError" :show="true" :message="xmlGenerationError" @close="xmlGenerationError = ''" />
</template>

<style scoped>
.form-section,
.form-row,
.form-group {
  overflow: visible !important;
}

/* Product name styling */
.product-name-label {
  width: 18.5%;
  min-width: 180px;
}

/* Overlay state styling */
.form-disabled .form-control,
.form-disabled button,
.form-disabled select,
.form-disabled textarea,
.form-disabled .v-field,
.form-disabled .v-btn {
  pointer-events: none;
  opacity: 0.5;
  cursor: not-allowed;
}

.form-disabled .feacn-search-wrapper {
  pointer-events: auto;
  opacity: 1;
}
</style>
