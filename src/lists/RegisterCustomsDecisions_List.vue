<script setup>
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { computed, getCurrentScope, onBeforeUnmount, ref, toRef, watch } from 'vue'
import { mdiMagnify } from '@mdi/js'
import ActionButton from '@/components/ActionButton.vue'
import ClickableCell from '@/components/ClickableCell.vue'
import CustomsDecisionCellValue from '@/components/CustomsDecisionCellValue.vue'
import CustomsDecisionsTable from '@/components/CustomsDecisionsTable.vue'
import PageAlertRegion from '@/components/PageAlertRegion.vue'
import RegisterCustomsSummary from '@/components/RegisterCustomsSummary.vue'
import ResponsiveFilterBar from '@/components/ResponsiveFilterBar.vue'
import SortableMultilineHeader from '@/components/SortableMultilineHeader.vue'
import { useCustomsDecisionHeaders, useCustomsDecisionOps } from '@/composables/useCustomsDecisionList.js'
import { useDebouncedFilterSync } from '@/composables/useDebouncedFilterSync.js'
import { useRegisterCustoms } from '@/composables/useRegisterCustoms.js'
import { reportError } from '@/helpers/error.helpers.js'
import { buildCustomsReportDecisionsLocation } from '@/helpers/customs.navigation.helpers.js'
import { itemsPerPageOptions } from '@/helpers/items.per.page.js'
import { runWithAlert } from '@/helpers/notification.helpers.js'
import { getRegisterNouns, OP_MODE_PAPERWORK } from '@/helpers/op.mode.js'
import { getCurrentInternalRoute } from '@/helpers/parcel.navigation.helpers.js'
import { buildParcelListHeading } from '@/helpers/register.heading.helpers.js'
import router from '@/router'
import { useAlertStore } from '@/stores/alert.store.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { useRegistersStore } from '@/stores/registers.store.js'

const props = defineProps({
  registerId: { type: Number, required: true },
  decId: { type: Number, default: null }
})
const registerId = toRef(props, 'registerId')
const decId = toRef(props, 'decId')
const { summary, summaryLoading, deleting, getDecisions, remove } = useRegisterCustoms(registerId, decId)
const registers = useRegistersStore()
const alertStore = useAlertStore()
const authStore = useAuthStore()
const componentScope = getCurrentScope()

const DEFAULT_SORT = { key: 'id', order: 'desc' }
const REPORT_SOURCE = 0
const SYNC_SOURCE = 1
const registerPageOptions = itemsPerPageOptions.filter(option => option.value > 0)
const search = ref('')
const localSearch = ref('')
const page = ref(1)
const itemsPerPage = ref(100)
const sortBy = ref([{ ...DEFAULT_SORT }])
const decisions = ref([])
const decisionsLoading = ref(false)
const decisionsTotalCount = ref(0)
const decisionsColumns = ref([])
const scopeChangePending = ref(false)
const displayedFilterKey = ref(null)
const expandedDecisionId = ref(null)
const { accountVersion, scope, isMounted, loadDecisionOps } = useCustomsDecisionOps([registerId, decId], () => {
  scopeChangePending.value = true
  page.value = 1
  decisions.value = []
  decisionsTotalCount.value = 0
  displayedFilterKey.value = null
  decisionsLoading.value = false
})

const registerHeading = computed(() => buildParcelListHeading(
  summary.value?.register, registers.getTransportationDocument, getRegisterNouns(OP_MODE_PAPERWORK).singular
))
const loading = computed(() => scopeChangePending.value || decisionsLoading.value || summaryLoading.value)
const canDelete = computed(() => authStore.isShiftLeadPlus)
const decisionFilterKey = computed(() => JSON.stringify([localSearch.value, page.value, itemsPerPage.value, sortBy.value]))
const deleteDisabled = computed(() => deleting.value || summary.value?.register?.readOnly !== false ||
  displayedFilterKey.value !== decisionFilterKey.value)

const HIDDEN_COLUMN_KEYS = new Set(['recipient', 'comments'])
const SORTABLE_COLUMN_KEYS = new Set(['id', 'dTag', 'parcelNumber', 'processingResult'])
const GOODS_COLUMN_KEYS = new Set(['description', 'tnVed', 'quantity', 'totalCost'])
const visibleHeaders = useCustomsDecisionHeaders(decisionsColumns, sortBy, DEFAULT_SORT)
const headers = computed(() => [
  // Keep both icon columns at the button's intrinsic width plus cell padding.
  ...(canDelete.value ? [{ title: '', key: 'actions', sortable: false, width: '0%' }] : []),
  ...(decisions.value.some(hasExpandableGoods) ? [{ title: '', key: 'goods', sortable: false, width: '0%' }] : []),
  ...visibleHeaders.value
    .filter(header => !HIDDEN_COLUMN_KEYS.has(header.key))
    .map(header => ({ ...header, sortable: !deleting.value && SORTABLE_COLUMN_KEYS.has(header.key) }))
])
const goodsColumns = computed(() => headers.value.filter(header => GOODS_COLUMN_KEYS.has(header.key)))
const goodsStart = computed(() => headers.value.findIndex(header => GOODS_COLUMN_KEYS.has(header.key)))
const goodsEnd = computed(() => headers.value.findLastIndex(header => GOODS_COLUMN_KEYS.has(header.key)) + 1)
const goodsExpansionDisabled = computed(() =>
  loading.value || displayedFilterKey.value !== decisionFilterKey.value || !goodsColumns.value.length
)

let lastRequest = 0

async function loadDecisions() {
  const requestScope = scope.value
  const request = ++lastRequest
  const sort = sortBy.value[0]
  const filter = {
    page: page.value,
    pageSize: itemsPerPage.value,
    sortBy: sort?.key ?? 'id',
    sortOrder: sort?.order ?? 'desc',
    search: search.value
  }
  const ownsRequest = () => isMounted.value && requestScope === scope.value && request === lastRequest
  const isCurrent = () => ownsRequest() && filter.page === page.value && filter.pageSize === itemsPerPage.value &&
    sort === sortBy.value[0] && filter.search === localSearch.value

  scopeChangePending.value = false
  void loadDecisionOps()
  decisionsLoading.value = true
  try {
    const response = await getDecisions(filter)
    if (!isCurrent()) return
    decisions.value = response.items
    decisionsTotalCount.value = response.pagination.totalCount
    decisionsColumns.value = response.columns
    if (page.value !== response.pagination.currentPage) page.value = response.pagination.currentPage
    displayedFilterKey.value = decisionFilterKey.value
  } catch (error) {
    if (isCurrent()) {
      decisions.value = []
      decisionsTotalCount.value = 0
      displayedFilterKey.value = null
      alertStore.error(error, { fallback: 'Не удалось загрузить решения о выпуске' })
    } else {
      reportError(error, { context: 'customs decisions after their scope changed' })
    }
  } finally {
    if (ownsRequest()) decisionsLoading.value = false
  }
}

const { triggerLoad, stop: stopFilterSync } = useDebouncedFilterSync({
  filters: [{ local: localSearch, store: search }],
  loadFn: loadDecisions,
  isComponentMounted: isMounted,
  debounceMs: 300
})
watch([page, itemsPerPage, sortBy, registerId, decId, accountVersion], () => triggerLoad())
onBeforeUnmount(stopFilterSync)

watch([decisionFilterKey, registerId, decId, accountVersion], () => {
  expandedDecisionId.value = null
}, { flush: 'sync' })

function hasExpandableGoods(item) {
  return (item.items?.length ?? 0) > 1
}

function toggleGoods(id) {
  if (goodsExpansionDisabled.value) return
  expandedDecisionId.value = expandedDecisionId.value === id ? null : id
}

function canOpenSourceReport(item) {
  return item.source === REPORT_SOURCE && Boolean(item.customsReportId && item.id)
}

function openReportSource(item) {
  return runWithAlert(() => router.push(buildCustomsReportDecisionsLocation(item.customsReportId, {
    masterInvoice: item.masterInvoice,
    decisionId: item.id,
    returnUrl: getCurrentInternalRoute(router)
  })), { fallback: 'Не удалось открыть решения о выпуске', scope: componentScope })
}

function selectDec(id) {
  return runWithAlert(() => router.replace({
    name: 'Решения реестра', params: { registerId: registerId.value },
    query: id ? { decId: id } : {}
  }), { fallback: 'Не удалось применить фильтр по ДТЭГ/ПТДЭГ', scope: componentScope })
}

function deleteDecisions(decision) {
  if (deleteDisabled.value || loading.value) return
  const confirmedFilter = decisionFilterKey.value
  return remove({
    decision,
    refresh: loadDecisions,
    canSubmit: () => decisionFilterKey.value === confirmedFilter
  })
}

function closeDecisions() {
  return runWithAlert(() => router.push({
    name: 'ДТЭГ/ПТДЭГ реестра', params: { registerId: registerId.value }
  }), { fallback: 'Не удалось открыть ДТЭГ/ПТДЭГ реестра', scope: componentScope })
}
</script>

<template>
  <div class="settings table-3 list-with-filters">
    <div class="header-with-actions register-customs-heading">
      <h1 class="primary-heading">Решения о выпуске — {{ registerHeading }}</h1>
      <div class="header-actions-bar">
        <div v-if="loading || deleting" class="header-actions header-actions-group">
          <span class="spinner-border spinner-border-m"></span>
        </div>
        <div class="header-actions header-actions-group">
          <ActionButton
            v-if="canDelete && !decId"
            :item="null"
            icon="fa-solid fa-broom"
            icon-size="2x"
            tooltip-text="Удалить все решения для реестра"
            aria-label="Удалить все решения для реестра"
            :disabled="deleteDisabled || loading || !decisionsTotalCount"
            @click="() => deleteDecisions()"
          />
          <ActionButton
            :item="null"
            icon="fa-solid fa-xmark"
            icon-size="2x"
            tooltip-text="Закрыть"
            aria-label="Закрыть"
            @click="closeDecisions"
          />
        </div>
      </div>
    </div>
    <RegisterCustomsSummary :register-id="registerId" :register="summary?.register" />
    <hr class="hr" />
    <PageAlertRegion />

    <ResponsiveFilterBar aria-label="Фильтры таможенных решений">
      <v-select :model-value="decId" :items="summary?.items ?? []" item-title="number" item-value="id"
        label="ДТЭГ/ПТДЭГ" placeholder="Все решения" :disabled="deleting || !summary" clearable
        density="compact" @update:model-value="selectDec" />
      <v-text-field v-model="localSearch" :append-inner-icon="mdiMagnify" label="Поиск по решениям"
        :disabled="deleting" density="compact" class="responsive-filter-bar__item--grow" />
    </ResponsiveFilterBar>

    <CustomsDecisionsTable
      v-model:items-per-page="itemsPerPage"
      v-model:page="page"
      v-model:sort-by="sortBy"
      :headers="headers"
      :items="decisions"
      :total-count="decisionsTotalCount"
      :items-per-page-options="registerPageOptions"
      :loading="loading"
      :pagination-disabled="deleting"
      :has-expandable-goods="hasExpandableGoods"
      :expanded-decision-id="expandedDecisionId"
      :goods-expansion-disabled="goodsExpansionDisabled"
      @toggle-goods="toggleGoods"
    >
      <template #actions="{ item }">
        <ActionButton :item="item" icon="fa-solid fa-trash-can"
          tooltip-text="Удалить решение" aria-label="Удалить решение"
          :disabled="deleteDisabled || loading" @click="deleteDecisions" />
      </template>
      <template #goods="{ item }">
        <ActionButton
          v-if="hasExpandableGoods(item)"
          :item="item.id"
          :icon="expandedDecisionId === item.id ? 'fa-solid fa-caret-down' : 'fa-solid fa-caret-right'"
          tooltip-text="Товары"
          aria-label="Товары"
          :aria-expanded="expandedDecisionId === item.id"
          :disabled="goodsExpansionDisabled"
          @click="toggleGoods"
        />
      </template>
      <template #source="{ item, label, canOpenParcel, openParcel }">
        <button v-if="canOpenSourceReport(item)" type="button" class="source-action" @click="openReportSource(item)">
          {{ label }}
        </button>
        <span v-else-if="item.source === SYNC_SOURCE || item.source === REPORT_SOURCE || hasExpandableGoods(item)"
          class="unlinked-source">{{ label }}</span>
        <ClickableCell v-else :item="item" :display-value="label"
          :disabled="!canOpenParcel(item)" @click="openParcel" />
      </template>
      <template #expanded-row="{ item, columns, canOpenParcel, openParcel, getColumnAlignmentClass }">
        <tr v-if="goodsColumns.length && expandedDecisionId === item.id && hasExpandableGoods(item)">
          <td v-if="goodsStart > 0" :colspan="goodsStart" aria-hidden="true"></td>
          <td :colspan="goodsEnd - goodsStart" class="goods-table-cell">
            <div class="table-card app-table-card">
              <div class="app-table-scroll">
                <table class="app-table interlaced-table goods-table" aria-label="Товары">
                  <thead>
                    <tr>
                      <th v-for="column in goodsColumns" :key="column.key" scope="col"
                        :class="getColumnAlignmentClass(column)">
                        <SortableMultilineHeader v-if="column.secondaryTitle" :column="column"
                          :lines="[column.title, column.secondaryTitle]" />
                        <template v-else>{{ column.title }}</template>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <ClickableCell v-for="(goods, index) in item.items" :key="index" tag="tr" :item="goods"
                      :disabled="!canOpenParcel(goods, registerId)" :tabindex="canOpenParcel(goods, registerId) ? 0 : undefined"
                      @click="openParcel(goods, registerId)" @keydown.enter.self.prevent="openParcel(goods, registerId)">
                      <td v-for="column in goodsColumns" :key="column.key" :class="getColumnAlignmentClass(column)">
                        <CustomsDecisionCellValue :item="goods" :column-key="column.key" />
                      </td>
                    </ClickableCell>
                  </tbody>
                </table>
              </div>
            </div>
          </td>
          <td v-if="goodsEnd < columns.length" :colspan="columns.length - goodsEnd" aria-hidden="true"></td>
        </tr>
      </template>
    </CustomsDecisionsTable>
  </div>
</template>

<style scoped>
:deep(.v-data-table td:is([data-column-key='actions'], [data-column-key='goods'])) {
  padding-inline: 4px;
}
:deep(.v-data-table td.goods-table-cell) {
  padding-inline: 0;
}

.unlinked-source {
  cursor: inherit;
}
.source-action {
  cursor: pointer;
  text-align: start;
}
.goods-table .clickable-cell:not(.clickable-cell-disabled) > td {
  cursor: pointer !important;
}
.goods-table td:first-child {
  overflow-wrap: anywhere;
}
</style>
