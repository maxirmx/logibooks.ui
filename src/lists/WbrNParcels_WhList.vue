<script setup>
// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks UI application

import { useParcelBoxScope } from '@/composables/useParcelBoxScope.js'
import { useParcelCustomsChargeSort } from '@/composables/useParcelCustomsChargeSort.js'
import { useListPageBounds } from '@/composables/useListPageBounds.js'
import PageAlertRegion from '@/components/PageAlertRegion.vue'
import { watch, ref, computed, onMounted, onUnmounted, unref, provide } from 'vue'
import LocalLabelPrinting from '@/components/LocalLabelPrinting.vue'
import MonitorLabelActions from '@/components/MonitorLabelActions.vue'
import { LABEL_PRINTING_KEY } from '@/helpers/label.printing.helpers.js'
import { useParcelsStore } from '@/stores/parcels.store.js'
import { useScanjobsStore } from '@/stores/scanjobs.store.js'
import { useParcelStatusesStore } from '@/stores/parcel.statuses.store.js'
import { useRegistersStore } from '@/stores/registers.store.js'
import { useWarehousesStore } from '@/stores/warehouses.store.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { useAlertStore } from '@/stores/alert.store.js'
import router from '@/router'
import { itemsPerPageOptions } from '@/helpers/items.per.page.js'
import { buildPageOptions } from '@/helpers/pagination.helpers.js'
import { buildParcelListHeading } from '@/helpers/register.heading.helpers.js'
import { reportError } from '@/helpers/error.helpers.js'
import { loadParcels } from '@/helpers/parcels.list.helpers.js'
import {
  scanjobCheckStatusProjectionKind,
  getScanjobCheckStatusClass,
  scanjobCheckStatusReason
} from '@/helpers/scanjob.check-status.helpers.js'
import { wbrnRegisterColumnTitles } from '@/helpers/wbrn.register.mapping.js'
import RegisterHeadingWithStats from '@/components/RegisterHeadingWithStats.vue'
import RegisterCustomsSummary from '@/components/RegisterCustomsSummary.vue'
import PaginationFooter from '@/components/PaginationFooter.vue'
import RegisterWhHeaderActionBar from '@/components/RegisterWhHeaderActionBar.vue'
import ParcelWhFilterSelectors from '@/components/ParcelWhFilterSelectors.vue'
import ParcelStatusBulkChangeDialog from '@/l2/ParcelStatusBulkChangeDialog.vue'
import ClickableCell from '@/components/ClickableCell.vue'
import CustomsChargeDisplay from '@/components/CustomsChargeDisplay.vue'
import { isCustomsChargeSort } from '@/helpers/customs.charges.helpers.js'
import CorrectedWeightDisplay from '@/components/CorrectedWeightDisplay.vue'
import ActionButton from '@/components/ActionButton.vue'
import ParcelScanAction from '@/components/ParcelScanAction.vue'
import { useParcelMultiSelect } from '@/composables/useParcelMultiSelect.js'
import { useManualParcelScan } from '@/composables/useManualParcelScan.js'
import {
  canClearParcelDefect,
  canSetParcelDefect,
  getClearParcelDefectErrorMessage,
  getSetParcelDefectErrorMessage
} from '@/helpers/parcel.defect.helpers.js'
import {
  canClearParcelExtId,
  getClearParcelExtIdErrorMessage
} from '@/helpers/parcel.ext-id.helpers.js'
import { storeToRefs } from 'pinia'
import { useDebouncedFilterSync } from '@/composables/useDebouncedFilterSync.js'
import { useParcelEditAccess } from '@/composables/useParcelEditAccess.js'
import { OP_MODE_WAREHOUSE } from '@/helpers/op.mode.js'
import { getCurrentInternalRoute } from '@/helpers/parcel.navigation.helpers.js'

const props = defineProps({
  registerId: { type: Number, required: true },
  boxId: { type: Number, default: null },
  boxCode: { type: String, default: null }
})
const emit = defineEmits(['close', 'clear-box-scope'])

const parcelsStore = useParcelsStore()
const scanJobsStore = useScanjobsStore()
const parcelStatusStore = useParcelStatusesStore()
const registersStore = useRegistersStore()
const warehousesStore = useWarehousesStore()
const authStore = useAuthStore()
const alertStore = useAlertStore()
const printingPanel = ref(null)
provide(LABEL_PRINTING_KEY, {
  busy: computed(() => printingPanel.value?.busy ?? true),
  print: (target) => printingPanel.value?.printParcel(target)
})
const { items, loading, totalCount } = storeToRefs(parcelsStore)
const {
  parcels_wh_per_page,
  parcels_wh_sort_by,
  parcels_wh_page,
  parcels_wh_status,
  parcels_wh_check_status_projection,
  parcels_wh_zone,
  parcels_wh_number,
  parcels_wh_box_number,
  parcels_wh_sticker,
  parcels_wh_product_name
} = storeToRefs(authStore)

const { chargeHeaders, sortBy } = useParcelCustomsChargeSort({
  registerId: () => props.registerId,
  register: () => registersStore.item,
  preference: parcels_wh_sort_by,
  pageAvailability: () => parcelsStore.customsChargeSortAvailability,
  warehouse: true
})
const { ops } = storeToRefs(warehousesStore)

const localParcelNumberSearch = ref(parcels_wh_number.value || '')
const localBoxNumberSearch = ref(props.boxId ? '' : parcels_wh_box_number.value || '')
const localStickerSearch = ref(parcels_wh_sticker.value || '')
const localProductNameSearch = ref(parcels_wh_product_name.value || '')

const onListControlsChange = useParcelBoxScope({
  mode: 'warehouse', boxId: () => props.boxId ?? null,
  page: parcels_wh_page,
  boxNumber: parcels_wh_box_number, localBoxNumber: localBoxNumberSearch,
  onChange: () => triggerLoad()
})

const registerLoading = computed(() => Boolean(registersStore.item?.loading))
const isInitializing = ref(true)
const isComponentMounted = ref(true)
const runningAction = ref(false)
const isAdminUser = computed(() => Boolean(authStore.isAdmin?.value ?? authStore.isAdmin))
const readOnly = computed(() => registersStore.item?.readOnly === true)
const scanScopeKey = computed(() => JSON.stringify([
  props.registerId, props.boxId, authStore.parcels_filter_id,
  parcels_wh_per_page.value, parcels_wh_sort_by.value, parcels_wh_status.value,
  parcels_wh_check_status_projection.value, parcels_wh_zone.value, localParcelNumberSearch.value,
  localBoxNumberSearch.value, localStickerSearch.value, localProductNameSearch.value
]))
const manualScan = useManualParcelScan({
  registerId: () => props.registerId,
  scopeKey: scanScopeKey,
  readOnly,
  disabled: () => loading.value || isInitializing.value || runningAction.value,
  refresh: async () => {
    const scope = scanScopeKey.value
    const page = parcels_wh_page.value
    const result = await parcelsStore.getAll(props.registerId, { showMarkedByPartner: true, boxId: props.boxId, updateStore: false })
    if (isComponentMounted.value && scope === scanScopeKey.value && page === parcels_wh_page.value) parcelsStore.updateItems(result)
  }
})
const selection = useParcelMultiSelect({
  items, loading, selectedParcelId: ref(null), page: parcels_wh_page,
  scopeKey: scanScopeKey,
  onContextMenu: () => manualScan.run(selection.selectedItems.value, null, true),
  disabled: () => isInitializing.value || runningAction.value || manualScan.locked.value
})
onUnmounted(selection.stop)
watch(manualScan.completedBatchIds, ids => selection.removeSelected(ids))

const showParcelStatusBulkDialog = ref(false)

const maxPage = computed(() =>
  Math.max(1, Math.ceil((totalCount.value || 0) / parcels_wh_per_page.value))
)

const pageOptions = computed(() => buildPageOptions(maxPage.value, parcels_wh_page.value))

const parcelsLoaded = useListPageBounds(parcels_wh_page, maxPage,
  () => !loading.value && !isInitializing.value && !unref(parcelsStore.error),
  () => parcelsStore.visibleListPageAccepted)

const headers = computed(() => [
  { title: '', key: 'actions', align: 'center', sortable: false, width: '144px' },
  { title: '№', key: 'id', align: 'start' },
  {
    title: 'Проверка',
    key: 'checkStatusProjection',
    align: 'center',
    width: '170px',
    sortable: true
  },
  { title: 'Зона', key: 'zone', align: 'start' },
  { title: wbrnRegisterColumnTitles.statusId, key: 'statusId', align: 'start' },
  { title: wbrnRegisterColumnTitles.extId, key: 'extId', align: 'start' },
  { title: wbrnRegisterColumnTitles.shk, key: 'shk', align: 'start' },
  { title: wbrnRegisterColumnTitles.sticker, key: 'sticker', align: 'start', sortable: false },
  {
    title: wbrnRegisterColumnTitles.stickerCode,
    key: 'stickerCode',
    align: 'start',
    sortable: false
  },
  { title: wbrnRegisterColumnTitles.boxNumber, key: 'boxNumber', align: 'start', sortable: false },
  {
    title: wbrnRegisterColumnTitles.productName,
    sortable: false,
    key: 'productName',
    align: 'start'
  },
  { title: wbrnRegisterColumnTitles.weightKg, key: 'weightKg', align: 'start', sortable: false },
  { title: wbrnRegisterColumnTitles.quantity, key: 'quantity', align: 'start', sortable: false },
  ...chargeHeaders.value
])

const genericClickableHeaders = computed(() =>
  headers.value.filter(
    (header) =>
      !isCustomsChargeSort(header.key) && ![
        'actions',
        'checkStatusProjection',
        'zone',
        'statusId',
        'productName',
        'weightKg',
        'quantity'
      ].includes(header.key)
  )
)

const registerHeading = computed(() => {
  if (registerLoading.value) return 'Загрузка...'
  return buildParcelListHeading(
    registersStore.item,
    (id) => registersStore.getTransportationDocument(id),
    'Партия'
  )
})

async function loadParcelsWrapper() {
  parcelsLoaded.value = false
  parcelsLoaded.value = await loadParcels(props.registerId, parcelsStore, isComponentMounted, alertStore, {
    showMarkedByPartner: true,
    ...(props.boxId ? { boxId: props.boxId } : {})
  })
}

async function handleParcelStatusBulkUpdated() {
  await loadParcelsWrapper()
}

const statusOptions = computed(() => [
  { value: null, title: 'Все' },
  ...(parcelStatusStore.parcelStatuses || []).map((status) => ({
    value: status.id,
    title: status.title
  }))
])

const checkStatusProjectionOptions = [
  { value: null, title: 'Все' },
  { value: scanjobCheckStatusProjectionKind.NotChecked, title: 'Не проверено' },
  { value: scanjobCheckStatusProjectionKind.Restriction, title: 'Запрет' },
  { value: scanjobCheckStatusProjectionKind.Defect, title: 'Брак' },
  { value: scanjobCheckStatusProjectionKind.Checked, title: 'Проверено' }
]

const warehouseZoneNoneValue = 1
const zoneOptions = computed(() => [
  { value: null, title: 'Все' },
  { value: warehouseZoneNoneValue, title: 'Не задана' },
  ...(ops.value?.zones || [])
    .filter((zone) => Number(zone.value) !== warehouseZoneNoneValue)
    .map((zone) => ({
      value: zone.value,
      title: zone.name || String(zone.value)
    }))
])

const { triggerLoad, stop: stopFilterSync } = useDebouncedFilterSync({
  filters: [
    { local: localParcelNumberSearch, store: parcels_wh_number },
    { local: localBoxNumberSearch, store: parcels_wh_box_number },
    { local: localStickerSearch, store: parcels_wh_sticker },
    { local: localProductNameSearch, store: parcels_wh_product_name }
  ],
  loadFn: loadParcelsWrapper,
  isComponentMounted
})

const { isParcelEditCellDisabled, parcelEditCellClass, openParcelEdit } = useParcelEditAccess({
  router,
  disabled: computed(() => loading.value || isInitializing.value || manualScan.locked.value),
  getQueryParams: () => ({
    registerId: props.registerId,
    mode: OP_MODE_WAREHOUSE,
    ...(props.boxId
      ? { boxId: props.boxId, returnUrl: getCurrentInternalRoute(router) }
      : {})
  })
})

const watcherStop = watch(
  [
    () => authStore.parcels_filter_id,
    parcels_wh_page,
    parcels_wh_per_page,
    parcels_wh_sort_by,
    parcels_wh_status,
    parcels_wh_check_status_projection,
    parcels_wh_zone
  ],
  onListControlsChange,
  { immediate: false }
)

async function initializeList() {
  try {
    await registersStore.ensureOpsLoaded()
    if (!isComponentMounted.value) return

    await parcelStatusStore.ensureLoaded()
    if (!isComponentMounted.value) return

    await warehousesStore.ensureOpsLoaded()
    if (!isComponentMounted.value) return

    await scanJobsStore.startParcelExtIdMonitor(props.registerId, {
      onChanged: handleParcelExtIdChanged
    })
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
  stopFilterSync()
  if (watcherStop) {
    watcherStop()
  }
  scanJobsStore.stopParcelExtIdMonitor().catch((error) => {
    reportError(error, { context: 'warehouse parcel monitor cleanup' })
  })
})

function closeList() {
  emit('close')
}

function editParcel(item) {
  openParcelEdit(item)
}

async function runParcelAction(item, action, getErrorMessage) {
  if (readOnly.value || runningAction.value || manualScan.locked.value || loading.value || !item?.id) return

  runningAction.value = true
  try {
    await action(item.id)
  } catch (error) {
    alertStore.error(getErrorMessage(error))
    runningAction.value = false
    return
  }

  try {
    await loadParcelsWrapper()
  } catch {
    alertStore.error('Ошибка при обновлении данных')
  } finally {
    runningAction.value = false
  }
}

async function setParcelDefect(item) {
  if (!canSetParcelDefect(item, authStore)) return
  await runParcelAction(item, parcelsStore.setDefect, getSetParcelDefectErrorMessage)
}

async function clearParcelDefect(item) {
  if (!canClearParcelDefect(item, authStore)) return
  await runParcelAction(item, parcelsStore.clearDefect, getClearParcelDefectErrorMessage)
}

async function clearParcelExtId(item) {
  if (!canClearParcelExtId(item, authStore)) return
  await runParcelAction(item, parcelsStore.clearExtId, getClearParcelExtIdErrorMessage)
}

function handleParcelExtIdChanged(change) {
  const changeRegisterId = change?.registerId
  if (changeRegisterId != null && Number(changeRegisterId) !== Number(props.registerId)) return
  parcelsStore.applyExtIdChange(change)
}
</script>

<template>
  <div class="settings table-3 list-with-filters">
    <div class="header-with-actions register-customs-heading">
      <RegisterHeadingWithStats
        :register="registersStore.item"
        :heading="registerHeading"
      />
      <div class="header-actions-bar">
        <LocalLabelPrinting ref="printingPanel" :disabled="manualScan.locked.value" />
        <RegisterWhHeaderActionBar
          :register="registersStore.item"
          :zones="ops.zones"
          :loading="registerLoading || isInitializing || manualScan.busy.value"
          icon-size="2x"
          :disabled="runningAction || manualScan.locked.value"
          @bulk-change-parcel-status="showParcelStatusBulkDialog = true"
          @close="closeList"
        />
      </div>
    </div>
    <RegisterCustomsSummary :register-id="props.registerId" :register="registersStore.item" />
    <hr class="hr" />

    <PageAlertRegion v-if="!showParcelStatusBulkDialog" />
    <div v-if="readOnly" class="alert alert-warning read-only-notice">
      Изменения запрещены. Просмотр, фильтрация и экспорт доступны.
    </div>

    <ParcelWhFilterSelectors
      class="list-filters"
      v-model:parcels-wh-status="parcels_wh_status"
      v-model:parcels-wh-check-status-projection="parcels_wh_check_status_projection"
      v-model:parcels-wh-zone="parcels_wh_zone"
      v-model:local-parcel-number-search="localParcelNumberSearch"
      v-model:local-box-number-search="localBoxNumberSearch"
      v-model:local-sticker-search="localStickerSearch"
      v-model:local-product-name-search="localProductNameSearch"
      :status-options="statusOptions"
      :check-status-projection-options="checkStatusProjectionOptions"
      :zone-options="zoneOptions"
      number-label="ШК"
      :running-action="runningAction || manualScan.locked.value"
      :loading="loading"
      :is-initializing="isInitializing"
      :box-scope-id="props.boxId"
      :box-scope-code="props.boxCode"
      @clear-box-scope="emit('clear-box-scope')"
    />


    <v-card class="table-card">
      <v-data-table-server
        :row-props="selection.getRowProps"
        @click:row="selection.handleRowClick"
        @contextmenu:row="selection.handleRowContextMenu"
        :inert="manualScan.locked.value || undefined"
        v-model:items-per-page="parcels_wh_per_page"
        items-per-page-text="Посылок на странице"
        :items-per-page-options="itemsPerPageOptions"
        page-text="{0}-{1} из {2}"
        v-model:page="parcels_wh_page"
        v-model:sort-by="sortBy"
        :headers="headers"
        :items="items"
        :items-length="totalCount"
        :loading="loading || isInitializing"
        density="compact"
        hide-default-footer
        class="elevation-1 single-line-table interlaced-table wbr-parcels-table"
      >
        <template #[`item.actions`]="{ item }">
          <div class="actions-container" @click.stop>
            <ParcelScanAction :parcels="[item]" :selection="selection" />
            <ActionButton
              :item="item"
              icon="fa-solid fa-broom"
              tooltip-text="Очистить номер КГТ"
              aria-label="Очистить номер КГТ"
              title="Очистить номер КГТ"
              data-testid="clear-ext-id-action"
              @click="clearParcelExtId"
              :disabled="
                readOnly || runningAction || manualScan.locked.value || loading || !canClearParcelExtId(item, authStore)
              "
              v-if="isAdminUser"
            />
            <ActionButton
              :item="item"
              icon="fa-solid fa-person-circle-xmark"
              tooltip-text="Брак"
              aria-label="Брак"
              title="Брак"
              data-testid="set-defect-action"
              @click="setParcelDefect"
              :disabled="
                readOnly || runningAction || manualScan.locked.value || loading || !canSetParcelDefect(item, authStore)
              "
            />
            <ActionButton
              :item="item"
              icon="fa-solid fa-person-circle-check"
              tooltip-text="Отменить брак"
              aria-label="Отменить брак"
              title="Отменить брак"
              data-testid="clear-defect-action"
              @click="clearParcelDefect"
              :disabled="
                readOnly || runningAction || manualScan.locked.value || loading || !canClearParcelDefect(item, authStore)
              "
            />
            <MonitorLabelActions :item="item" template="WBRN" :disabled="runningAction || manualScan.locked.value || loading || isInitializing" />
          </div>
        </template>
        <template
          v-for="header in genericClickableHeaders"
          :key="header.key"
          #[`item.${header.key}`]="{ item }"
        >
          <ClickableCell
            :item="item"
            :display-value="item[header.key] ?? ''"
            :cell-class="parcelEditCellClass('truncated-cell')"
            :disabled="isParcelEditCellDisabled"
            @click="editParcel"
          />
        </template>
        <template v-for="header in chargeHeaders" :key="header.key" #[`item.${header.key}`]="{ item }">
          <ClickableCell
            :item="item"
            :cell-class="parcelEditCellClass('truncated-cell numeric-panel')"
            :disabled="isParcelEditCellDisabled"
            @click="editParcel"
          >
            <CustomsChargeDisplay :item="item" :field="header.key" />
          </ClickableCell>
        </template>
        <template #[`item.productName`]="{ item }">
          <ClickableCell
            :item="item"
            :display-value="item.productName || ' '"
            :cell-class="parcelEditCellClass('truncated-cell warehouse-product-name-cell')"
            :disabled="isParcelEditCellDisabled"
            :title="item.productName || ''"
            @click="editParcel"
          />
        </template>
        <template #[`item.weightKg`]="{ item }">
          <ClickableCell
            :item="item"
            :cell-class="parcelEditCellClass('truncated-cell numeric-panel')"
            :disabled="isParcelEditCellDisabled"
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
            :cell-class="parcelEditCellClass('truncated-cell numeric-panel')"
            :disabled="isParcelEditCellDisabled"
            @click="editParcel"
          />
        </template>
        <template #[`item.statusId`]="{ item }">
          <ClickableCell
            :item="item"
            :display-value="parcelStatusStore.getStatusTitle(item.statusId)"
            :cell-class="parcelEditCellClass('truncated-cell')"
            :disabled="isParcelEditCellDisabled"
            @click="editParcel"
          />
        </template>
        <template #[`item.checkStatusProjection`]="{ item }">
          <v-tooltip
            v-if="scanjobCheckStatusReason(item.checkStatusProjection)"
            location="top"
            open-delay="150"
          >
            <template #activator="{ props: tooltipProps }">
              <ClickableCell
                v-bind="tooltipProps"
                :item="item"
                :display-value="item.checkStatusProjection?.title"
                :cell-class="
                  parcelEditCellClass(
                    'truncated-cell status-cell ' +
                      getScanjobCheckStatusClass(item.checkStatusProjection)
                  )
                "
                :disabled="isParcelEditCellDisabled"
                @click="editParcel"
              />
            </template>
            <template #default>
              <div style="white-space: pre-line">
                {{ scanjobCheckStatusReason(item.checkStatusProjection) }}
              </div>
            </template>
          </v-tooltip>
          <ClickableCell
            v-else
            :item="item"
            :display-value="item.checkStatusProjection?.title"
            :cell-class="
              parcelEditCellClass(
                'truncated-cell status-cell ' +
                  getScanjobCheckStatusClass(item.checkStatusProjection)
              )
            "
            :disabled="isParcelEditCellDisabled"
            @click="editParcel"
          />
        </template>
        <template #[`item.zone`]="{ item }">
          <ClickableCell
            :item="item"
            :display-value="ops.zones.find((z) => z.value === item.zone)?.name || ' '"
            :cell-class="parcelEditCellClass('truncated-cell')"
            :disabled="isParcelEditCellDisabled"
            @click="editParcel"
          />
        </template>
      </v-data-table-server>

      <div class="v-data-table-footer">
        <PaginationFooter
          :disabled="manualScan.locked.value"
          @update:page="manualScan.invalidateBatch"
          v-model:items-per-page="parcels_wh_per_page"
          v-model:page="parcels_wh_page"
          :items-per-page-options="itemsPerPageOptions"
          :page-options="pageOptions"
          :total-count="totalCount"
          :max-page="maxPage"
        />
      </div>
    </v-card>
    <ParcelStatusBulkChangeDialog
      :show="showParcelStatusBulkDialog"
      :register-id="props.registerId"
      :register="registersStore.item"
      :status-options="parcelStatusStore.parcelStatuses"
      :disabled="readOnly || runningAction || manualScan.locked.value || loading || isInitializing"
      @update:show="showParcelStatusBulkDialog = $event"
      @updated="handleParcelStatusBulkUpdated"
    />
  </div>
</template>

<style scoped>
:deep(.numeric-panel) {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  width: 100%;
  text-align: right;
}
</style>
