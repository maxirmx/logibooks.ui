<script setup>
// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { useParcelBoxScope } from '@/composables/useParcelBoxScope.js'
import { useParcelCustomsChargeSort } from '@/composables/useParcelCustomsChargeSort.js'
import { useInlineTnVed } from '@/composables/useInlineTnVed.js'
import { useListPageBounds } from '@/composables/useListPageBounds.js'
import PageAlertRegion from '@/components/PageAlertRegion.vue'
import ParcelReadOnlyNotice from '@/components/ParcelReadOnlyNotice.vue'
import { useWbSyncAvailability, WB_STATUS_ACTION_TEXT } from '@/composables/useWbSyncAvailability.js'
import { watch, ref, computed, onMounted, onUnmounted, provide, nextTick, unref, toRef } from 'vue'
import { useParcelsStore } from '@/stores/parcels.store.js'
import { useRegistersStore } from '@/stores/registers.store.js'
import { useParcelStatusesStore } from '@/stores/parcel.statuses.store.js'
import { useStopWordsStore } from '@/stores/stop.words.store.js'
import { useFeacnOrdersStore } from '@/stores/feacn.orders.store.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { useAlertStore } from '@/stores/alert.store.js'
import router from '@/router'
import { useRoute } from 'vue-router'
import { itemsPerPageOptions } from '@/helpers/items.per.page.js'
import { buildPageOptions } from '@/helpers/pagination.helpers.js'
import { buildParcelListHeading } from '@/helpers/register.heading.helpers.js'
import RegisterHeadingWithStats from '@/components/RegisterHeadingWithStats.vue'
import RegisterCustomsSummary from '@/components/RegisterCustomsSummary.vue'
import { useBulkTnVed } from '@/composables/useBulkTnVed.js'
import { storeToRefs } from 'pinia'
import { wbrnRegisterColumnTitles } from '@/helpers/wbrn.register.mapping.js'
import { getCheckStatusClass } from '@/helpers/parcels.check.helpers.js'
import {
  CheckStatusCode,
  SWCheckStatusNames,
  FCCheckStatusNames,
  createCheckStatusFilterOptions
} from '@/helpers/check.status.code.js'
import { formatPrice } from '@/helpers/number.formatters.js'
import { ensureHttps } from '@/helpers/url.helpers.js'
import { isImportCustomsProcedure } from '@/helpers/customs.procedure.helpers.js'
import { createPassportCheckStatusOptions } from '@/helpers/passport.check.status.helpers.js'
import {
  navigateToEditParcel,
  getRowPropsForParcel,
  filterGenericTemplateHeadersForParcel,
  previousDocumentHeaders,
  getFrozenOrderSortDir,
  loadParcels,
  formatCustomsCharge
} from '@/helpers/parcels.list.helpers.js'
import { handleFellowsClick } from '@/helpers/parcel.number.ext.helpers.js'
import { OP_MODE_PAPERWORK } from '@/helpers/op.mode.js'
import {
  refreshAfterCheckStatusFreeze,
  useRegisterHeaderActions
} from '@/helpers/register.actions.js'
import { formatPreviousDo1Number } from '@/helpers/dTagFormatControl.js'
import ClickableCell from '@/components/ClickableCell.vue'
import ParcelStatusLabel from '@/components/ParcelStatusLabel.vue'
import { getEligibleSplitTargetPosition } from '@/helpers/parcel.statuses.helpers.js'
import CorrectedWeightDisplay from '@/components/CorrectedWeightDisplay.vue'
import PassportCheckStatusIndicator from '@/components/PassportCheckStatusIndicator.vue'
import ActionButton from '@/components/ActionButton.vue'
import RegisterWeightUpdate from '@/l2/RegisterWeightUpdate.vue'
import RegisterHeaderActionsBar from '@/components/RegisterHeaderActionsBar.vue'
import FeacnCodeSelector from '@/components/FeacnCodeSelector.vue'
import FeacnCodeCurrent from '@/components/FeacnCodeCurrent.vue'
import ParcelNumberExt from '@/components/ParcelNumberExt.vue'
import { useRegisterReconciliation } from '@/composables/useRegisterReconciliation.js'
import RegisterReconciliationDialogs from '@/l2/RegisterReconciliationDialogs.vue'
import { useRegisterSplit } from '@/composables/useRegisterSplit.js'
import RegisterSplitDialogs from '@/l2/RegisterSplitDialogs.vue'
import { useWbRegisterSync } from '@/composables/useWbRegisterSync.js'
import WbSyncDialogs from '@/l2/WbSyncDialogs.vue'
import { APP_DIALOG_BUTTON_PROPS } from '@/helpers/dialog.helpers.js'
import RegisterActionsDialogs from '@/l2/RegisterActionsDialogs.vue'
import AssignTnvedDialog from '@/l2/AssignTnvedDialog.vue'
import ParcelStatusBulkChangeDialog from '@/l2/ParcelStatusBulkChangeDialog.vue'
import PaginationFooter from '@/components/PaginationFooter.vue'
import ParcelFilterSelectors from '@/components/ParcelFilterSelectors.vue'
import { useDebouncedFilterSync } from '@/composables/useDebouncedFilterSync.js'
import { useParcelSelectionRestore } from '@/composables/useParcelSelectionRestore.js'
import { useParcelMultiSelect } from '@/composables/useParcelMultiSelect.js'
// Removed DEC_REPORT_UPLOADED_EVENT import

const props = defineProps({
  registerId: { type: Number, required: true }
})
const emit = defineEmits(['close'])

const parcelsStore = useParcelsStore()
const registersStore = useRegistersStore()
const parcelStatusStore = useParcelStatusesStore()
const stopWordsStore = useStopWordsStore()
const feacnOrdersStore = useFeacnOrdersStore()
const authStore = useAuthStore()
const route = useRoute()

const alertStore = useAlertStore()
const { items, loading, totalCount } = storeToRefs(parcelsStore)
const {
  parcels_per_page,
  parcels_sort_by,
  parcels_page,
  parcels_status,
  parcels_check_status_sw,
  parcels_check_status_fc,
  parcels_passport_check_status,
  parcels_hide_legacy_restrictions,
  parcels_tnved,
  parcels_number,
  parcels_product_name,
  selectedParcelId
} = storeToRefs(authStore)

const { chargeHeaders, sortBy } = useParcelCustomsChargeSort({
  registerId: () => props.registerId,
  register: () => registersStore.item,
  preference: parcels_sort_by,
  pageAvailability: () => parcelsStore.customsChargeSortAvailability
})

const localTnvedSearch = ref(parcels_tnved.value || '')
const localParcelNumberSearch = ref(parcels_number.value || '')
const localProductNameSearch = ref(parcels_product_name.value || '')

const onListControlsChange = useParcelBoxScope({
  mode: 'paperwork', boxId: () => props.boxId ?? null,
  page: parcels_page,
  onChange: () => { if (!inlineTnVed.isPageAlreadyLoaded()) triggerLoad() }
})

function parseSelectedParcelIdFromQuery(value) {
  const rawValue = Array.isArray(value) ? value[0] : value
  const parsedValue = Number(rawValue)
  return Number.isInteger(parsedValue) && parsedValue > 0 ? parsedValue : null
}

const selectedParcelIdFromQuery = parseSelectedParcelIdFromQuery(route.query.selectedParcelId)
if (selectedParcelIdFromQuery != null) {
  selectedParcelId.value = selectedParcelIdFromQuery
}

// Template ref for the data table
const dataTableRef = ref(null)

const {
  selectedParcelIds,
  lastClickedId,
  handleRowClick,
  handleRowContextMenu,
  updateSelectedParcelIds,
  scrollToSelectedItem,
  getRowProps: getRowPropsForWbrParcel,
  stop: stopMultiSelect
} = useParcelMultiSelect({
  isPageAlreadyLoaded: () => inlineTnVed.isPageAlreadyLoaded(),
  items,
  loading,
  selectedParcelId,
  page: parcels_page,
  dataTableRef,
  getBaseRowClass: (data) =>
    getRowPropsForParcel(data, showPassportVerification.value)
      .class,
  onContextMenu: () => {
    if (registersStore.item?.readOnly !== true) showAssignTnvedDialog.value = true
  }
})

const showAssignTnvedDialog = ref(false)
const showParcelStatusBulkDialog = ref(false)
const bulkStatusProgressVisible = ref(false)
const assignTnvedProgressVisible = ref(false)

async function handleParcelStatusBulkUpdated() {
  await loadParcelsWrapper()
}

const maxPage = computed(() =>
  Math.max(1, Math.ceil((totalCount.value || 0) / parcels_per_page.value))
)
const isReProcedure = computed(() => {
  const procedureId = registersStore.item?.customsProcedureCode
  if (procedureId == null) return false
  const procedure = registersStore.ops?.customsProcedures?.find(
    (proc) => Number(proc.value) === Number(procedureId)
  )
  return procedure?.isRe
})
const showPassportVerification = computed(
  () =>
    authStore.isSrLogistPlus && isImportCustomsProcedure(registersStore.item?.customsProcedureCode)
)
const passportCheckStatuses = computed(() => registersStore.ops?.passportCheckStatuses || [])
const passportCheckStatusOptions = computed(() =>
  createPassportCheckStatusOptions(passportCheckStatuses.value)
)

// Provide page options for a select control. For very large page counts, return a compact set
const pageOptions = computed(() => buildPageOptions(maxPage.value, parcels_page.value))

// When max page decreases (e.g. due to filters), clamp current page

const registerLoading = computed(() => Boolean(registersStore.item?.loading))
const isInitializing = ref(true)
const parcelsLoaded = useListPageBounds(parcels_page, maxPage,
  () => !loading.value && !isInitializing.value && !unref(parcelsStore.error),
  () => parcelsStore.visibleListPageAccepted)
const isComponentMounted = ref(true)
const runningAction = ref(false)
const weightUpdate = ref(null)
const registerHeading = computed(() => {
  if (registerLoading.value) return 'Загрузка...'
  return buildParcelListHeading(
    registersStore.item,
    (id) => registersStore.getTransportationDocument(id),
    'Реестр'
  )
})

async function fetchRegister() {
  if (isComponentMounted.value) await registersStore.getById(props.registerId)
}

async function loadParcelsWrapper(options = {}) {
  parcelsLoaded.value = false
  parcelsLoaded.value = await loadParcels(props.registerId, parcelsStore, isComponentMounted, alertStore, options)
  return parcelsLoaded.value
}

const handleAssignTnvedConfirm = useBulkTnVed({
  scope: () => [authStore.user?.id, props.registerId],
  isComponentMounted,
  runningAction,
  loadParcels: loadParcelsWrapper,
  onSaved: () => {
    showAssignTnvedDialog.value = false
    selectedParcelIds.value = new Set()
    selectedParcelId.value = null
    lastClickedId.value = null
  }
})

const inlineTnVed = useInlineTnVed({
  scope: () => [authStore.user?.id, props.registerId],
  page: parcels_page,
  isComponentMounted,
  isBusy: () => runningAction.value || loading.value || isInitializing.value ||
    registersStore.item?.readOnly === true || registerLoading.value,
  runningAction,
  parcelsStore,
  alertStore,
  refresh: () => triggerLoad()
})
provide('selectTnVed', inlineTnVed.selectTnVed)

const {
  validationState,
  progressPercent,
  actionDialog: actionDialogState,
  companyFormatName,
  generalActionsDisabled,
  validateRegisterSw: validateRegisterSwHeader,
  validateRegisterSwEx: validateRegisterSwHeaderEx,
  validateRegisterFc: validateRegisterFcHeader,
  lookupFeacnCodes: lookupRegisterFeacnCodes,
  lookupFeacnCodesEx: lookupRegisterFeacnCodesEx,
  exportAllXmlOrdinary: exportRegisterXmlOrdinary,
  exportAllXmlExcise: exportRegisterXmlExcise,
  exportAllXmlNotifications: exportRegisterXmlNotifications,
  downloadRegister: downloadRegisterFile,
  downloadAdditionalRestrictions: downloadAdditionalRestrictionsFile,
  downloadPackingList: downloadPackingListFile,
  downloadTajikistanManifest: downloadTajikistanManifestFile,
  downloadTechdoc: downloadTechdocFile,
  freezeCheckStatus: freezeCheckStatusHeader,
  freezeTnVedOrder: freezeTnVedOrderHeader,
  calculateCustomsCharges: calculateCustomsChargesHeader,
  checkPassports: checkPassportsHeader,
  finishPassportCheck: finishPassportCheckHeader,
  cancelValidation: cancelRegisterValidation,
  xmlDialog,
  cancelXmlArchive,
  stop: stopRegisterHeaderActions
} = useRegisterHeaderActions({
  registersStore,
  alertStore,
  runningAction,
  tableLoading: loading,
  registerLoading,
  registerId: toRef(props, 'registerId'),
  loadParcels: loadParcelsWrapper,
  isComponentMounted
})

const showWbStatusAction = useWbSyncAvailability({
  register: () => registersStore.item,
  registerId: () => props.registerId,
  ready: () => !isInitializing.value && !registerLoading.value,
  isAdmin: () => authStore.isAdmin
})

const wbSync = useWbRegisterSync({
  store: registersStore, authStore, alertStore, router, register: () => registersStore.item,
  registerId: () => props.registerId, eligible: () => showWbStatusAction.value,
  busy: () => generalActionsDisabled.value || isInitializing.value,
  runningAction, mounted: isComponentMounted
})
const { state: wbSyncState } = wbSync
function sendWbStatus() { return wbSync.start() }

const reconciliation = useRegisterReconciliation({
  store: registersStore, authStore, alertStore, router, register: () => registersStore.item,
  busy: () => generalActionsDisabled.value || isInitializing.value,
  runningAction, mounted: isComponentMounted, registerId: () => props.registerId
})
const { state: reconciliationState, fileInput: reconciliationFileInput } = reconciliation
const split = useRegisterSplit({
  store: registersStore, authStore, alertStore, router, register: () => registersStore.item,
  busy: () => generalActionsDisabled.value || isInitializing.value,
  runningAction, mounted: isComponentMounted, registerId: () => props.registerId
})
const { state: splitState } = split

const { triggerLoad, stop: stopFilterSync } = useDebouncedFilterSync({
  filters: [
    { local: localTnvedSearch, store: parcels_tnved },
    { local: localParcelNumberSearch, store: parcels_number },
    { local: localProductNameSearch, store: parcels_product_name }
  ],
  loadFn: loadParcelsWrapper,
  isComponentMounted
})

const watcherStop = watch(
  [
    () => authStore.parcels_filter_id,
    parcels_page,
    parcels_per_page,
    parcels_sort_by,
    parcels_status,
    parcels_check_status_sw,
    parcels_check_status_fc,
    parcels_passport_check_status,
    parcels_hide_legacy_restrictions
  ],
  onListControlsChange,
  { immediate: false }
)

async function initializeList() {
  try {
    if (!isComponentMounted.value) return

    // DEC_REPORT_UPLOADED_EVENT listener removed per request

    await registersStore.ensureOpsLoaded()
    if (!isComponentMounted.value) return

    await parcelStatusStore.ensureLoaded()
    if (!isComponentMounted.value) return

    await feacnOrdersStore.ensureLoaded()
    if (!isComponentMounted.value) return
    await stopWordsStore.ensureLoaded()
    if (!isComponentMounted.value) return

    if (items.value?.length > 0) {
      updateSelectedParcelIds()
      // If any parcels are selected after updating selection on mount,
      // scroll them into view (restores behavior of single-select logic
      // and aligns with OzonParcels_List.vue).
      if (selectedParcelIds.value && selectedParcelIds.value.size > 0) {
        await nextTick()
        scrollToSelectedItem()
      }
    }

    // Restore parcel selection from extension snapshot after all cleanups
    // This ensures that if the user invoked an extension and returned,
    // the previously selected parcel will be highlighted with the dashed border
    const { restoreSelectedParcelIdSnapshot } = useParcelSelectionRestore()
    const restoredParcelId = restoreSelectedParcelIdSnapshot()
    if (restoredParcelId != null && items.value?.some((item) => item.id === restoredParcelId)) {
      selectedParcelIds.value = new Set([restoredParcelId])
      selectedParcelId.value = restoredParcelId
      lastClickedId.value = restoredParcelId
      // Scroll to the restored selection
      await nextTick()
      scrollToSelectedItem()
    }
  } catch (error) {
    if (isComponentMounted.value) {
      alertStore.error(error, {
        fallback: 'Ошибка при инициализации компонента'
      })
      parcelsStore.error = error?.message || 'Ошибка при загрузке данных'
    }
  } finally {
    if (isComponentMounted.value) {
      isInitializing.value = false
    }
  }
}

onMounted(initializeList)

onUnmounted(() => {
  isComponentMounted.value = false
  stopMultiSelect()
  stopRegisterHeaderActions()
  reconciliation.stop()
  split.stop()
  wbSync.stop()
  stopFilterSync()
  if (watcherStop) {
    watcherStop()
  }
})

const statusOptions = computed(() => [
  { value: null, title: 'Все' },
  ...parcelStatusStore.parcelStatuses.map((status) => ({
    value: status.id,
    title: status.title
  }))
])

const checkStatusOptionsSw = computed(() => createCheckStatusFilterOptions(SWCheckStatusNames))

const checkStatusOptionsFc = computed(() => createCheckStatusFilterOptions(FCCheckStatusNames))

const headers = computed(() => {
  // Always keep FEACN lookup column at its original position.
  const feacnLookupColumn = {
    title: 'Подбор ТН ВЭД',
    key: 'feacnLookup',
    sortable: true,
    align: 'center',
    width: '120px'
  }

  return [
    // Actions - Always first for easy access
    { title: '', key: 'frozenOrder', sortable: true, align: 'center', width: '50px' },
    // Order Identification & Status - Key identifiers and current state
    { title: '№', key: 'id', align: 'start', width: '120px' },
    {
      title: wbrnRegisterColumnTitles.shk,
      sortable: true,
      key: 'shk',
      align: 'start',
      width: '120px'
    },
    {
      title: wbrnRegisterColumnTitles.checkStatus,
      key: 'checkStatus',
      align: 'start',
      width: '170px'
    },
    { title: wbrnRegisterColumnTitles.tnVed, key: 'tnVed', align: 'start', width: '120px' },
    // Insert FEACN lookup column only when not reimport procedure
    ...(!isReProcedure.value ? [feacnLookupColumn] : []),

    // Product Identification & Details - What the parcel contains
    {
      title: wbrnRegisterColumnTitles.productName,
      sortable: false,
      key: 'productName',
      align: 'start',
      headerProps: { class: 'parcel-product-name-column' },
      cellProps: { class: 'parcel-product-name-column' }
    },
    {
      title: wbrnRegisterColumnTitles.productLink,
      sortable: false,
      key: 'productLink',
      align: 'start',
      width: '150px'
    },
    {
      title: wbrnRegisterColumnTitles.article,
      sortable: false,
      key: 'article',
      align: 'start',
      width: '120px'
    },

    // Physical Properties - Tangible characteristics
    {
      title: wbrnRegisterColumnTitles.productCountryName,
      sortable: false,
      key: 'productCountryName',
      align: 'start',
      width: '100px'
    },
    {
      title: wbrnRegisterColumnTitles.weightKg,
      sortable: false,
      key: 'weightKg',
      align: 'start',
      width: '100px'
    },

    // Financial Information - Pricing and currency
    {
      title: wbrnRegisterColumnTitles.unitPrice,
      sortable: false,
      key: 'unitPrice',
      align: 'start',
      width: '100px'
    },
    {
      title: wbrnRegisterColumnTitles.currency,
      sortable: false,
      key: 'currency',
      align: 'start',
      width: '80px'
    },
    {
      title: wbrnRegisterColumnTitles.quantity,
      sortable: false,
      key: 'quantity',
      align: 'start',
      width: '80px'
    },

    // Recipient Information - Who receives the parcel
    {
      title: wbrnRegisterColumnTitles.lastName,
      sortable: false,
      key: 'lastName',
      align: 'start',
      width: '120px'
    },
    {
      title: wbrnRegisterColumnTitles.firstName,
      sortable: false,
      key: 'firstName',
      align: 'start',
      width: '120px'
    },
    {
      title: wbrnRegisterColumnTitles.patronymic,
      sortable: false,
      key: 'patronymic',
      align: 'start',
      width: '120px'
    },
    {
      title: wbrnRegisterColumnTitles.passportNumber,
      sortable: false,
      key: 'passportNumber',
      align: 'start',
      width: '120px'
    },

    // Status Information - Current state of the parcel
    { title: wbrnRegisterColumnTitles.statusId, key: 'statusId', align: 'start', width: '120px' },
    { title: 'ДТЭГ/ПТДЭГ', key: 'dTag', align: 'start', width: '120px' },
    ...chargeHeaders.value,
    ...previousDocumentHeaders(registersStore.item?.customsProcedureCode)
  ]
})

const frozenOrderSortDir = computed(() => getFrozenOrderSortDir(parcels_sort_by.value))

async function freezeTnVedOrderAndRefetch() {
  await freezeTnVedOrderHeader()
  if (frozenOrderSortDir.value !== null) {
    await loadParcelsWrapper()
  }
}

async function freezeCheckStatusAndRefetch() {
  await refreshAfterCheckStatusFreeze({
    succeeded: await freezeCheckStatusHeader(),
    hideLegacyRestrictions: parcels_hide_legacy_restrictions,
    fetchRegister,
    loadParcels: () => loadParcels(props.registerId, parcelsStore, isComponentMounted, alertStore),
    isComponentMounted,
    alertStore
  })
}

function editParcel(item) {
  selectedParcelId.value = item.id
  navigateToEditParcel(router, item, 'Редактирование посылки', {
    registerId: props.registerId,
    mode: OP_MODE_PAPERWORK
  })
}

function handleFellows(item) {
  handleFellowsClick(item.registerId, item.shk)
}

function closeList() {
  emit('close')
}

// Function to filter headers that need generic templates
function getGenericTemplateHeaders() {
  return filterGenericTemplateHeadersForParcel(headers.value)
}
</script>

<template>
  <div class="settings table-3 list-with-filters">
    <div class="header-with-actions register-customs-heading">
      <RegisterHeadingWithStats
        :register="registersStore.item"
        :heading="registerHeading"
      />
      <RegisterHeaderActionsBar
        :item="registersStore.item"
        :company-format-name="companyFormatName"
        :disabled="generalActionsDisabled"
        :mutation-disabled="registersStore.item?.readOnly === true"
        :loading="runningAction || loading || isInitializing"
        :progress-dialog-visible="validationState?.show || actionDialogState?.show || bulkStatusProgressVisible || assignTnvedProgressVisible || splitState.progress.show || reconciliationState.progress.show || wbSyncState.progress.show || weightUpdate?.progressVisible"
        :show-passport-check="showPassportVerification"
        :show-weight-update="true"
        @update-weights-from-file="weightUpdate.open()"
        @validate-sw="validateRegisterSwHeader"
        @validate-sw-ex="validateRegisterSwHeaderEx"
        @validate-fc="validateRegisterFcHeader"
        @lookup="lookupRegisterFeacnCodes"
        @lookup-ex="lookupRegisterFeacnCodesEx"
        @export-ordinary="exportRegisterXmlOrdinary"
        @export-excise="exportRegisterXmlExcise"
        @export-notifications="exportRegisterXmlNotifications"
        @download="downloadRegisterFile"
        @download-packing-list="downloadPackingListFile"
        @download-tajikistan-manifest="downloadTajikistanManifestFile"
        @download-additional-restrictions="downloadAdditionalRestrictionsFile"
        @download-techdoc="downloadTechdocFile"
        @calculate-customs-charges="calculateCustomsChargesHeader"
        @check-passports="checkPassportsHeader"
        @finish-passport-check="finishPassportCheckHeader"
        @bulk-change-parcel-status="showParcelStatusBulkDialog = true"
        @freeze-check-status="freezeCheckStatusAndRefetch"
        @freeze-tnved-order="freezeTnVedOrderAndRefetch"
        @reconcile-register="reconciliation.openFile"
        @split-register="split.start"
        @close="closeList"
      >
        <template #before-reconciliation>
          <ActionButton v-if="showWbStatusAction" :item="registersStore.item"
            icon="fa-solid fa-w" variant="magenta" icon-size="2x"
            :tooltip-text="WB_STATUS_ACTION_TEXT" :aria-label="WB_STATUS_ACTION_TEXT"
            :disabled="registersStore.item?.readOnly || generalActionsDisabled || runningAction || loading || isInitializing"
            data-testid="register-wb-status-action" @click="sendWbStatus" />
        </template>
      </RegisterHeaderActionsBar>
    </div>
    <RegisterWeightUpdate
      ref="weightUpdate"
      :register-id="props.registerId"
      :disabled="generalActionsDisabled || runningAction || loading || isInitializing"
      @running="runningAction = $event"
    />
    <RegisterCustomsSummary :register-id="props.registerId" :register="registersStore.item" />
    <hr class="hr" />

    <PageAlertRegion v-if="!showAssignTnvedDialog && !showParcelStatusBulkDialog && !xmlDialog.cancellable && !weightUpdate?.progressVisible" />
    <WbSyncDialogs :state="wbSyncState" @cancel="wbSync.cancel" @retry="wbSync.retry" @acknowledge="wbSync.acknowledgeUnknown" @close="wbSyncState.detailsVisible = false" />
    <RegisterSplitDialogs :state="splitState" @cancel="split.cancel" @retry="split.retry" @acknowledge="split.acknowledgeUnknown" @close="splitState.summaryVisible = false" />
    <input ref="reconciliationFileInput" type="file" :accept="reconciliation.accept" multiple hidden data-testid="reconciliation-file-input" @change="reconciliation.selectFiles" />
    <div v-if="['retry-start', 'retry-status', 'unknown'].includes(reconciliationState.phase)" class="header-actions-bar">
      <v-btn v-if="reconciliationState.phase === 'retry-start'" v-bind="APP_DIALOG_BUTTON_PROPS.primary" data-testid="reconciliation-retry-start" @click="reconciliation.retry">Проверить результат отправки</v-btn>
      <v-btn v-if="reconciliationState.phase === 'retry-status'" v-bind="APP_DIALOG_BUTTON_PROPS.primary" data-testid="reconciliation-retry-status" @click="reconciliation.retry">Повторить получение результата</v-btn>
      <v-btn v-if="reconciliationState.phase === 'unknown'" v-bind="APP_DIALOG_BUTTON_PROPS.destructive" data-testid="reconciliation-new-run" @click="reconciliation.acknowledgeUnknown">Начать новую сверку</v-btn>
    </div>
    <RegisterReconciliationDialogs :state="reconciliationState" @cancel="reconciliation.cancel" @close-error="reconciliationState.error.show = false" @summary-visible="reconciliationState.summaryVisible = $event" />
    <ParcelReadOnlyNotice v-if="registersStore.item?.readOnly" view="list" />

    <ParcelFilterSelectors
      class="list-filters"
      v-model:parcels-status="parcels_status"
      v-model:parcels-check-status-sw="parcels_check_status_sw"
      v-model:parcels-check-status-fc="parcels_check_status_fc"
      v-model:parcels-passport-check-status="parcels_passport_check_status"
      v-model:parcels-hide-legacy-restrictions="parcels_hide_legacy_restrictions"
      v-model:local-tnved-search="localTnvedSearch"
      v-model:local-parcel-number-search="localParcelNumberSearch"
      v-model:local-product-name-search="localProductNameSearch"
      :status-options="statusOptions"
      :check-status-options-sw="checkStatusOptionsSw"
      :check-status-options-fc="checkStatusOptionsFc"
      :passport-check-status-options="passportCheckStatusOptions"
      :show-passport-check-status="showPassportVerification"
      :running-action="runningAction"
      :loading="loading"
      :is-initializing="isInitializing"
    />

    <v-card class="table-card">
      <v-data-table-server
        ref="dataTableRef"
        v-model:items-per-page="parcels_per_page"
        items-per-page-text="Посылок на странице"
        :items-per-page-options="itemsPerPageOptions"
        page-text="{0}-{1} из {2}"
        v-model:page="parcels_page"
        v-model:sort-by="sortBy"
        :headers="headers"
        :items="items"
        :row-props="getRowPropsForWbrParcel"
        @click:row="handleRowClick"
        @contextmenu:row="handleRowContextMenu"
        :items-length="totalCount"
        :loading="loading || isInitializing"
        density="compact"
        hide-default-footer
        class="elevation-1 single-line-table interlaced-table wbr-parcels-table"
      >
        <!-- Add tooltip templates for each data field -->
        <template
          v-for="header in getGenericTemplateHeaders()"
          :key="header.key"
          #[`item.${header.key}`]="{ item }"
        >
          <ClickableCell
            :item="item"
            :display-value="item[header.key] || ''"
            cell-class="truncated-cell clickable-cell"
            @click="editParcel"
          />
        </template>

        <!-- Special template for statusId -->
        <template #[`item.statusId`]="{ item }">
          <ClickableCell
            :item="item"
            :display-value="parcelStatusStore.getStatusTitle(item.statusId)"
            cell-class="truncated-cell clickable-cell"
            @click="editParcel"
          >
            <ParcelStatusLabel
              :dangerous-goods="item.dangerousGoods"
              :split-target-position="getEligibleSplitTargetPosition(item, parcelStatusStore)"
              :the-other-country-code="registersStore.item?.theOtherCountryCode"
            >{{ parcelStatusStore.getStatusTitle(item.statusId) }}</ParcelStatusLabel>
          </ClickableCell>
        </template>

        <template #[`item.dTag`]="{ item }">
          <ClickableCell
            :item="item"
            :display-value="item.dTag || ''"
            cell-class="truncated-cell clickable-cell"
            @click="editParcel"
          />
        </template>

        <template #[`item.customsFee`]="{ item }">
          <ClickableCell
            :item="item"
            :display-value="formatCustomsCharge(item.customsFee)"
            cell-class="truncated-cell clickable-cell numeric-panel"
            @click="editParcel"
          />
        </template>

        <template #[`item.customsDuty`]="{ item }">
          <ClickableCell
            :item="item"
            :display-value="formatCustomsCharge(item.customsDuty)"
            cell-class="truncated-cell clickable-cell numeric-panel"
            @click="editParcel"
          />
        </template>

        <!-- Special template for checkStatus to display check status title -->
        <template #[`item.checkStatus`]="{ item }">
          <ClickableCell
            :item="item"
            :display-value="new CheckStatusCode(item.checkStatus).toString()"
            :cell-class="`truncated-cell status-cell clickable-cell ${getCheckStatusClass(
              item.checkStatus
            )}`"
            :show-bookmark="CheckStatusCode.isInheritedSw(item.checkStatus)"
            @click="editParcel"
          />
        </template>

        <!-- Special template for tnVed to display with FEACN tooltip -->
        <template #[`item.tnVed`]="{ item }">
          <FeacnCodeCurrent
            :item="item"
            data-test="editable-cell"
            @click="editParcel"
          />
        </template>

        <!-- Special template for feacnLookup to display FEACN codes vertically -->
        <template #[`item.feacnLookup`]="{ item }">
          <FeacnCodeSelector :item="item" />
        </template>

        <!-- Special template for productLink to display as clickable URL -->
        <template #[`item.productLink`]="{ item }">
          <div class="product-link-in-list">
            <a
              v-if="item.productLink"
              :href="ensureHttps(item.productLink)"
              target="_blank"
              rel="noopener noreferrer"
              class="product-link-in-list"
              :title="ensureHttps(item.productLink)"
            >
              {{ ensureHttps(item.productLink) }}
            </a>
            <span v-else>-</span>
          </div>
        </template>

        <template #[`item.weightKg`]="{ item }">
          <ClickableCell
            :item="item"
            cell-class="truncated-cell clickable-cell numeric-panel"
            @click="editParcel"
          >
            <template #default>
              <CorrectedWeightDisplay
                :weight="item.weightKg"
                :adjusted-weight="item.adjustedWeightKg"
                :derived-totals-pending="item.derivedTotalsPending === true"
              />
            </template>
          </ClickableCell>
        </template>

        <template #[`item.quantity`]="{ item }">
          <ClickableCell
            :item="item"
            :display-value="item.quantity"
            cell-class="truncated-cell clickable-cell numeric-panel"
            @click="editParcel"
          />
        </template>

        <template #[`item.unitPrice`]="{ item }">
          <ClickableCell
            :item="item"
            :display-value="formatPrice(item.unitPrice)"
            cell-class="truncated-cell clickable-cell numeric-panel"
            @click="editParcel"
          />
        </template>

        <template #[`item.passportNumber`]="{ item }">
          <ClickableCell
            :item="item"
            :display-value="item.passportNumber || ''"
            cell-class="truncated-cell clickable-cell"
            @click="editParcel"
          >
            <template #default>
              <PassportCheckStatusIndicator
                v-if="showPassportVerification"
                :value="item.passportCheckStatus"
                :statuses="passportCheckStatuses"
              >
                {{ item.passportNumber || '' }}
              </PassportCheckStatusIndicator>
              <span v-else>{{ item.passportNumber || '' }}</span>
            </template>
          </ClickableCell>
        </template>

        <template #[`item.shk`]="{ item }">
          <ParcelNumberExt
            :item="item"
            field-name="shk"
            :disabled="runningAction || loading"
            @click="editParcel"
            @fellows="handleFellows"
          />
        </template>

        <template #[`item.previousDo1Number`]="{ item }">
          <ClickableCell
            :item="item"
            :display-value="formatPreviousDo1Number(item.previousDo1Number)"
            cell-class="text-no-wrap clickable-cell"
            @click="editParcel"
          />
        </template>

        <template #[`header.frozenOrder`]>
          <v-tooltip text="Фиксированная сортировка по кодам ТН ВЭД" location="top">
            <template #activator="{ props: tooltipProps }">
              <span v-bind="tooltipProps">
                <font-awesome-icon
                  v-if="frozenOrderSortDir === 'asc'"
                  icon="fa-solid fa-arrow-down-1-9"
                />
                <font-awesome-icon
                  v-else-if="frozenOrderSortDir === 'desc'"
                  icon="fa-solid fa-arrow-up-9-1"
                />
                <font-awesome-icon v-else icon="fa-solid fa-arrows-to-eye" />
              </span>
            </template>
          </v-tooltip>
        </template>

        <template #[`item.frozenOrder`]="{ item }">
          <div class="actions-container">
            <ActionButton
              :item="item"
              icon="fa-solid fa-pen"
              tooltip-text="Редактировать посылку"
              @click="editParcel"
              :disabled="runningAction || loading"
            />
          </div>
        </template>
      </v-data-table-server>

      <!-- Custom pagination controls outside the scrollable area -->
      <div class="v-data-table-footer">
        <PaginationFooter
          v-model:items-per-page="parcels_per_page"
          v-model:page="parcels_page"
          :items-per-page-options="itemsPerPageOptions"
          :page-options="pageOptions"
          :total-count="totalCount"
          :max-page="maxPage"
        />
      </div>
    </v-card>
    <RegisterActionsDialogs
      :validation-state="validationState"
      :progress-percent="progressPercent"
      :cancel-validation="cancelRegisterValidation"
      :action-dialog="actionDialogState"
      :xml-dialog="xmlDialog"
      :cancel-xml-archive="cancelXmlArchive"
    />

    <AssignTnvedDialog
      :show="showAssignTnvedDialog"
      :selected-ids="[...selectedParcelIds]"
      @update:show="showAssignTnvedDialog = $event"
      @progress-visible="assignTnvedProgressVisible = $event"
      @confirm="handleAssignTnvedConfirm"
    />
    <ParcelStatusBulkChangeDialog
      :show="showParcelStatusBulkDialog"
      :register-id="props.registerId"
      :register="registersStore.item"
      :status-options="parcelStatusStore.parcelStatuses"
      :disabled="
        registersStore.item?.readOnly === true || runningAction || loading || isInitializing
      "
      @update:show="showParcelStatusBulkDialog = $event"
      @progress-visible="bulkStatusProgressVisible = $event"
      @updated="handleParcelStatusBulkUpdated"
    />
  </div>
</template>

<style scoped>
.wbr-parcels-table {
  user-select: none;
}

.header-actions-group + .header-actions-group {
  margin-left: 8px;
  padding-left: 8px;
  border-left: 1px solid #d0d7de;
}

/* Right-align numeric stacked panels (weight, price, etc.).
   Use deep selector so styles apply to ClickableCell's internal DOM when
   the component renders the slot or display-value text. */
:deep(.numeric-panel) {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  width: 100%;
  text-align: right;
}
</style>
