<script setup>
// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import PageAlertRegion from '@/components/PageAlertRegion.vue'
import { useWbSyncAvailability, useWbSyncCompanyFlag, WB_STATUS_ACTION_TEXT } from '@/composables/useWbSyncAvailability.js'
import FieldError from '@/components/FieldError.vue'
import { focusFirstInvalidField } from '@/helpers/form.validation.helpers.js'
import { reportFormError, reportError, getServerFieldErrors, getErrorMessage } from '@/helpers/error.helpers.js'
import router from '@/router'
import { LOGIN_REQUIRED_MESSAGE, recoverPageLoad } from '@/helpers/login.navigation.js'
import { buildParcelHistoryLocation } from '@/helpers/parcel.history.helpers.js'
import { APP_DIALOG_BUTTON_PROPS } from '@/helpers/dialog.helpers.js'
import { Form, Field } from 'vee-validate'
import * as Yup from 'yup'
import { useParcelsStore } from '@/stores/parcels.store.js'
import { useParcelStatusesStore } from '@/stores/parcel.statuses.store.js'
import { useStopWordsStore } from '@/stores/stop.words.store.js'
import { useKeyWordsStore } from '@/stores/key.words.store.js'
import { useFeacnOrdersStore } from '@/stores/feacn.orders.store.js'
import { useFeacnPrefixesStore } from '@/stores/feacn.prefixes.store.js'
import { useParcelViewsStore } from '@/stores/parcel.views.store.js'
import { useRegistersStore } from '@/stores/registers.store.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { useAlertStore } from '@/stores/alert.store.js'
import { storeToRefs } from 'pinia'
import { computed, ref, reactive, watch, onMounted, onUnmounted } from 'vue'
import WbSyncDialogs from '@/l2/WbSyncDialogs.vue'
import { wbSyncSummary, isWbSyncServerError } from '@/helpers/wb.sync.helpers.js'
import { useParcelEditorState } from '@/composables/useParcelEditorState.js'
import { useAppConfirm } from '@/composables/useAppConfirm.js'
import {
  wbrnRegisterColumnTitles,
  wbrnRegisterColumnTooltips
} from '@/helpers/wbrn.register.mapping.js'
import { getCheckStatusInfo, getCheckStatusClass } from '@/helpers/parcels.check.helpers.js'
import { CheckStatusCode } from '@/helpers/check.status.code.js'
import { isImportCustomsProcedure } from '@/helpers/customs.procedure.helpers.js'
import {
  isPassportCheckInProgress,
  resolveEffectivePassportCheckStatus
} from '@/helpers/passport.check.status.helpers.js'
import WbrNFormField from '@/components/WbrNFormField.vue'
import ActionButton from '@/components/ActionButton.vue'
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
const isComponentMounted = ref(true)

const parcelsStore = useParcelsStore()
const registersStore = useRegistersStore()
const authStore = useAuthStore()
const statusStore = useParcelStatusesStore()
const stopWordsStore = useStopWordsStore()
const keyWordsStore = useKeyWordsStore()
const feacnOrdersStore = useFeacnOrdersStore()
const feacnPrefixesStore = useFeacnPrefixesStore()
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
    await registersStore.getById(props.registerId)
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

const { item } = storeToRefs(parcelsStore)
const { item: registerItem } = storeToRefs(registersStore)
const { stopWords } = storeToRefs(stopWordsStore)
const { orders: feacnOrders } = storeToRefs(feacnOrdersStore)
const { prefixes: feacnPrefixes } = storeToRefs(feacnPrefixesStore)

const wbSyncReady = computed(() => editorReady.value && Number(item.value?.id) === Number(currentParcelId.value) &&
  Number(item.value?.registerId) === Number(props.registerId))
const wbSyncCompanyEnabled = useWbSyncCompanyFlag({
  register: registerItem,
  registerId: () => props.registerId,
  ready: wbSyncReady
})
const showWbStatusAction = useWbSyncAvailability({
  register: registerItem,
  registerId: () => props.registerId,
  ready: wbSyncReady,
  isAdmin: () => authStore.isAdmin,
  companyWbSync: wbSyncCompanyEnabled
})

const wbSyncState = reactive({ issues: [], detailsVisible: false, fieldErrors: {} })
let wbSyncNotificationId = null
function dismissWbSyncNotification() {
  if (wbSyncNotificationId != null) alertStore.dismiss(wbSyncNotificationId)
  wbSyncNotificationId = null
}
watch([currentParcelId, () => props.registerId, () => authStore.user?.id, () => authStore.isAdmin], () => {
  wbSyncState.detailsVisible = false; wbSyncState.issues = []; wbSyncState.fieldErrors = {}
  dismissWbSyncNotification()
})
async function sendWbStatus(isSubmitting = false) {
  if (!isComponentMounted.value || !showWbStatusAction.value || readOnly.value || runningAction.value || loading.value || isSubmitting) return
  const parcelId = Number(currentParcelId.value), registerId = Number(props.registerId)
  const userId = authStore.user?.id
  const current = () => isComponentMounted.value && Number(currentParcelId.value) === parcelId &&
    Number(props.registerId) === registerId && authStore.isAdmin && authStore.user?.id === userId
  runningAction.value = true
  wbSyncState.detailsVisible = false; wbSyncState.fieldErrors = {}
  dismissWbSyncNotification()
  try {
    const result = await parcelsStore.syncWbStatus(parcelId)
    if (!current()) return
    wbSyncState.issues = result.issues || []
    wbSyncState.detailsVisible = wbSyncState.issues.length > 0
    wbSyncNotificationId = alertStore.info(wbSyncSummary(result), { timeout: wbSyncState.detailsVisible ? null : undefined })
  } catch (error) {
    if (!current()) { reportError(error, { context: 'WB parcel synchronization after navigation' }); return }
    if (error?.status === 401) {
      await recoverPageLoad(router, error, LOGIN_REQUIRED_MESSAGE, {
        diagnosticContext: 'WB parcel synchronization session recovery', message: LOGIN_REQUIRED_MESSAGE
      })
      return
    }
    reportError(error, { context: 'WB parcel synchronization' })
    const serverError = isWbSyncServerError(error)
    const result = serverError && typeof error.data.code === 'string' && error.data.code.startsWith('WbSync')
      ? error.data.details?.result : null
    wbSyncState.issues = result?.issues || []
    wbSyncState.detailsVisible = wbSyncState.issues.length > 0
    const fallback = 'Результат передачи статуса РВБ неизвестен. Проверьте историю посылки перед повторной передачей'
    if (result) {
      const message = getErrorMessage(error, fallback)
      wbSyncNotificationId = alertStore.error(message + '. ' + wbSyncSummary(result))
    } else if (serverError) {
      reportFormError(error, {
        setErrors: fields => { wbSyncState.fieldErrors = fields },
        alertStore: { error: (...args) => { wbSyncNotificationId = alertStore.error(...args) } },
        fallback
      })
    } else wbSyncNotificationId = alertStore.error(fallback)
  } finally {
    if (isComponentMounted.value && Number(currentParcelId.value) === parcelId && Number(props.registerId) === registerId)
      runningAction.value = false
  }
}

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
    const parcelUpdate = { ...values }
    delete parcelUpdate.dangerousGoods
    delete parcelUpdate.trackingNumber
    await parcelsStore.update(id, parcelUpdate)
    return true
  } catch (error) {
    if (!getServerFieldErrors(error).shk || !formRef.value?.setErrors) throw error
    reportFormError(error, { setErrors: formRef.value.setErrors, alertStore })
    return false
  }
}

function confirmPassportRestart(action = 'check') {
  return confirmPassportCheckRestart({
    registerId: props.registerId,
    registersStore,
    confirm,
    parcelCount: 1,
    action
  })
}
const markedByPartnerActionsDisabled = computed(() =>
  CheckStatusCode.isMarkedByPartner(item.value?.checkStatus)
)
const readOnly = computed(
  () => item.value?.readOnly === true || registerItem.value?.readOnly === true
)
const showPassportVerification = computed(
  () =>
    authStore.isSrLogistPlus && isImportCustomsProcedure(registerItem.value?.customsProcedureCode)
)
const passportCheckStatuses = computed(() => registersStore.ops?.passportCheckStatuses || [])
const passportIdentityFields = ['lastName', 'firstName', 'passportNumber']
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
        registerId: props.registerId,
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

const isDescriptionVisible = ref(false)

// Pre-fetch next parcels after component is mounted
onMounted(async () => {
  window.addEventListener(DEC_REPORT_UPLOADED_EVENT, refreshParcelAfterReportUpload)
})

onUnmounted(() => {
  isComponentMounted.value = false
  dismissWbSyncNotification()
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
  statusId: Yup.number().required('Необходимо выбрать статус'),
  tnVed: Yup.string()
    .required('Необходимо указать ТН ВЭД')
    .matches(/^\d{10}$/, 'Код ТН ВЭД должен содержать ровно 10 цифр'),
  invoiceDate: Yup.date().nullable(),
  weightKg: Yup.number().nullable().min(0, 'Вес не может быть отрицательным'),
  quantity: Yup.number().nullable().min(0, 'Количество не может быть отрицательным'),
  unitPrice: Yup.number().nullable().min(0, 'Цена не может быть отрицательной')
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
          registerId: props.registerId,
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
    alertStore.error(error?.message || String(error))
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
          registerId: Number(prevParcel.registerId ?? props.registerId),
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
    await registersStore.getById(props.registerId)

    const generated = await generateXmlHelper(item, parcelsStore, String(item.value?.shk || '').padStart(20, '0'), {
      confirm,
      errorDialog: xmlGenerationError,
      isComponentMounted,
      register: registersStore.item
    })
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
  handleFellowsClick(item.value.registerId, item.value.shk)
}

// Lookup FEACN codes triggered from header actions
async function onLookup(values, setFieldValue) {
  if (!editorReady.value) return
  if (
    readOnly.value ||
    !isComponentMounted.value ||
    runningAction.value ||
    currentParcelId.value != values.id
  )
    return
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
async function showHistory() {
  if (!editorReady.value || !authStore.isAdmin) return
  const parcelId = currentParcelId.value
  try {
    if (formRef.value?.meta?.dirty && !await confirm({
      title: 'История посылки',
      content: 'При переходе к истории несохранённые изменения будут потеряны.',
      confirmationText: 'Перейти без сохранения',
      cancellationText: 'Отмена',
      confirmationButtonProps: APP_DIALOG_BUTTON_PROPS.destructive
    })) return
    if (!isComponentMounted.value || currentParcelId.value !== parcelId) return
    await navigateParcel(router, buildParcelHistoryLocation({
      registerId: props.registerId, parcelId,
      parcelNumber: item.value.shk,
      mode: props.mode, returnUrl: props.returnUrl, boxId: props.boxId
    }))
  } catch (error) {
    if (!isComponentMounted.value || currentParcelId.value !== parcelId) {
      reportError(error, { context: 'Parcel history navigation after leaving the editor' })
      return
    }
    alertStore.error(error, { fallback: 'Не удалось открыть историю посылки' })
  }
}
</script>

<template>
  <div class="settings form-4 form-compact">
    <Form
      ref="formRef"
      @invalid-submit="focusFirstInvalidField"
      @submit="onSubmit"
      :validation-schema="editorReady ? schema : undefined"
      v-slot="{ errors, values, isSubmitting, setFieldValue, setErrors }"
      :class="{ 'form-disabled': overlayActive || imageOverlayOpen, 'read-only-form': readOnly }"
    >
      <div class="header-with-actions">
        <h1 class="primary-heading responsive-edit-heading">
          {{ `№ ${currentParcelId} -- ` }} посылка
          {{ editorReady && item?.shk ? item.shk : '[без номера]' }}
        </h1>
        <!-- Action buttons moved inside Form scope -->
        <ParcelHeaderActionsBar
          :disabled="isSubmitting || runningAction || loading || !!xmlGenerationError"
          :actions-disabled="!editorReady || markedByPartnerActionsDisabled"
          :mutation-disabled="!editorReady || readOnly"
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
        >
          <template #after-download>
            <div v-if="authStore.isAdmin && editorReady" class="header-actions header-actions-group">
              <ActionButton :item="item" icon="fa-solid fa-clock-rotate-left" icon-size="2x"
                tooltip-text="История посылки" aria-label="История посылки"
                :disabled="isSubmitting || runningAction || loading"
                data-testid="parcel-history-action" @click="showHistory" />
              <ActionButton v-if="showWbStatusAction" :item="item" icon="fa-solid fa-w" variant="magenta" icon-size="2x"
                :tooltip-text="WB_STATUS_ACTION_TEXT" :aria-label="WB_STATUS_ACTION_TEXT"
                :disabled="readOnly || isSubmitting || runningAction || loading"
                data-testid="parcel-wb-status-action" @click="sendWbStatus(isSubmitting)" />
            </div>
          </template>
        </ParcelHeaderActionsBar>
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
          show-split-badge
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
          :columnTitles="wbrnRegisterColumnTitles"
          :columnTooltips="wbrnRegisterColumnTooltips"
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

        <!-- Product Name and description Section -->
        <div class="form-section">
          <div class="form-row-1 product-name-row">
            <ActionButton
              :item="item"
              :icon="isDescriptionVisible ? 'fa-solid fa-arrow-up' : 'fa-solid fa-arrow-down'"
              :tooltip-text="isDescriptionVisible ? 'Скрыть описание' : 'Показать описание'"
              :disabled="markedByPartnerActionsDisabled"
              @click="isDescriptionVisible = !isDescriptionVisible"
              :iconSize="'1x'"
            />
            <label for="productName" class="label-1 product-name-label">
              {{ wbrnRegisterColumnTitles.productName }}:
            </label>
            <Field
              name="productName"
              id="productName"
              :class="['form-control', 'input-1', { 'is-invalid': errors && errors.productName }]"
            />
          </div>
          <div class="form-row-0" v-show="isDescriptionVisible">
            <div class="form-group-0">
              <label for="description" class="label-0">Описание:</label>
              <Field
                as="textarea"
                name="description"
                id="description"
                rows="5"
                class="form-control input-0"
                :class="{ 'is-invalid': errors && errors.description }"
              />
            </div>
          </div>
        </div>

        <!-- Product Identification & Details Section -->
        <div class="form-section">
          <div class="form-row">
            <div class="form-group">
              <label for="shk" class="label">{{ wbrnRegisterColumnTitles.shk }}:</label>
              <ParcelNumberExt
                live-category
                :tn-ved="values.tnVed"
                :customs-procedure-code="registerItem?.customsProcedureCode"
                :item="item"
                field-name="shk"
                :disabled="isSubmitting || runningAction || loading || markedByPartnerActionsDisabled"
                class="readonly-parcel-number"
                @click="
                  () => {
                    /* No action needed for readonly display */
                  }
                "
                @fellows="handleFellows"
              />
              <FieldError name="shk" :errors="{ ...errors, ...wbSyncState.fieldErrors }" />
            </div>
            <ProductLinkWithActions
              :label="wbrnRegisterColumnTitles.productLink"
              :item="item"
              :disabled="isSubmitting || runningAction || loading || markedByPartnerActionsDisabled"
              :mutation-disabled="readOnly"
              @view-image="viewProductImage"
              @delete-image="() => deleteProductImage(values)"
            />
            <ArticleWithH
              :item="item"
              :errors="errors"
              :disabled="
                readOnly || isSubmitting || runningAction || loading || markedByPartnerActionsDisabled
              "
              :approval-disabled="CheckStatusCode.isEUR1000(item?.checkStatus)"
              :column-titles="wbrnRegisterColumnTitles"
              :fullWidth="false"
              @approve-notification="approveParcelWithNotification(values, setErrors)"
            />
            <WbrNFormField name="productCountryName" :errors="errors" :fullWidth="false" />
            <ParcelWeightAutoField
              :field-component="WbrNFormField"
              :item="item"
              :register="registerItem"
              :label="wbrnRegisterColumnTitles.weightKg"
              :errors="errors"
              :fullWidth="false"
            />
            <WbrNFormField
              name="quantity"
              type="number"
              step="1.0"
              :errors="errors"
              :fullWidth="false"
            />
            <WbrNFormField
              name="unitPrice"
              type="number"
              step="1.0"
              :errors="errors"
              :fullWidth="false"
            />
            <WbrNFormField name="currency" :errors="errors" :fullWidth="false" readonly />
          </div>
          <div class="form-row">
            <WbrNFormField
              name="lastName"
              :errors="errors"
              :fullWidth="false"
              :disabled="passportCheckInProgress"
            />
            <WbrNFormField
              name="firstName"
              :errors="errors"
              :fullWidth="false"
              :disabled="passportCheckInProgress"
            />
            <WbrNFormField name="patronymic" :errors="errors" :fullWidth="false" />
            <PassportNumberWithActions
              :label="wbrnRegisterColumnTitles.passportNumber"
              :errors="errors"
              :show-actions="showPassportVerification"
              :status-value="item?.passportCheckStatus"
              :statuses="passportCheckStatuses"
              :status="effectivePassportCheckStatus(values)"
              :disabled="isSubmitting || runningAction || loading || markedByPartnerActionsDisabled"
              :input-disabled="passportCheckInProgress"
              :check-disabled="passportCheckInProgress"
              @check="(validateWithAgredator) => runCheckStatusAction(values, (id) => parcelsStore.checkPassport(id, validateWithAgredator), 'check')"
              @clear="runCheckStatusAction(values, parcelsStore.clearPassportCheck, 'clear')"
            />
          </div>
        </div>
        <!-- DTag -->
        <DTagSection :item="item" />
        <div v-if="wbSyncCompanyEnabled" class="form-section" data-testid="tracking-number-section">
          <div class="form-row">
            <div class="form-group">
              <span class="label">{{ wbrnRegisterColumnTitles.trackingNumber }}:</span>
              <div class="form-control input readonly-field text-pre-wrap text-break h-auto" id="trackingNumber" name="trackingNumber">
                {{ item?.trackingNumber || '-' }}
              </div>
              <FieldError name="trackingNumber" :errors="wbSyncState.fieldErrors" />
            </div>
          </div>
        </div>
      </template>
    </Form>
  </div>
  <WbSyncDialogs :state="wbSyncState" @close="wbSyncState.detailsVisible = false" />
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
  width: calc(18.5% - 30px);
}

/* Override product name row alignment */
.product-name-row {
  display: flex;
  align-items: center;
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
