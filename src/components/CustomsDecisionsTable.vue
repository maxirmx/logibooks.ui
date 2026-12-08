<script setup>
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { computed, getCurrentScope, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { faTurnDown, faTurnUp } from '@fortawesome/free-solid-svg-icons'
import ClickableCell from '@/components/ClickableCell.vue'
import CustomsDecisionCellValue from '@/components/CustomsDecisionCellValue.vue'
import PaginationFooter from '@/components/PaginationFooter.vue'
import SortableMultilineHeader from '@/components/SortableMultilineHeader.vue'
import TruncateTooltipCell from '@/components/TruncateTooltipCell.vue'
import { formatDateTimeLines } from '@/helpers/date.formatters.js'
import { reportError } from '@/helpers/error.helpers.js'
import { runWithAlert } from '@/helpers/notification.helpers.js'
import { OP_MODE_PAPERWORK } from '@/helpers/op.mode.js'
import { buildParcelEditLocation, getCurrentInternalRoute, navigateParcel } from '@/helpers/parcel.navigation.helpers.js'
import { hasParcelEditRouteAccess } from '@/helpers/parcels.list.helpers.js'
import { buildPageOptions } from '@/helpers/pagination.helpers.js'
import { scrollToLastMatchingTableRow } from '@/helpers/table.scroll.helpers.js'
import router from '@/router'
import { useAuthStore } from '@/stores/auth.store.js'
import { useCustomsReportsStore } from '@/stores/customs.reports.store.js'

const props = defineProps({
  headers: { type: Array, required: true },
  items: { type: Array, required: true },
  totalCount: { type: Number, required: true },
  itemsPerPageOptions: { type: Array, required: true },
  selectedDecisionId: { type: Number, default: null },
  getParcelReturnUrl: { type: Function, default: () => getCurrentInternalRoute(router) },
  hasExpandableGoods: { type: Function, default: () => false },
  expandedDecisionId: { type: Number, default: null },
  goodsExpansionDisabled: Boolean,
  loading: Boolean,
  paginationDisabled: Boolean
})
const emit = defineEmits(['toggle-goods'])
const itemsPerPage = defineModel('itemsPerPage', { type: Number, required: true })
const page = defineModel('page', { type: Number, required: true })
const sortBy = defineModel('sortBy', { type: Array, required: true })

const authStore = useAuthStore()
const tableRef = ref(null)
const componentScope = getCurrentScope()
const { decisionSources } = storeToRefs(useCustomsReportsStore())
const sourceNames = computed(() =>
  new Map(decisionSources.value?.map(({ value, name }) => [value, name]))
)
const DECISION_INDICATORS = new Map([
  ['decUpdated', { icon: faTurnUp, tooltip: 'Решение было обновлено' }],
  ['decRestored', { icon: faTurnDown, tooltip: 'После очистки было восстановлено старое решение' }]
])

const maxPage = computed(() => Math.max(1, Math.ceil((props.totalCount || 0) / itemsPerPage.value)))
const pageOptions = computed(() => buildPageOptions(maxPage.value, page.value))

watch(() => props.items.find(item => item.id === props.selectedDecisionId), (item) => {
  if (!item) return
  try {
    scrollToLastMatchingTableRow(tableRef.value, '.selected-parcel-row')
  } catch (error) {
    reportError(error, { context: 'scroll to selected customs decision' })
  }
}, { flush: 'post' })

const TRUNCATABLE_COLUMNS = [
  'recipient',
  'description',
  'previousMonthValueOrWeight',
  'customsDutiesAndTaxes',
  'customsFees',
  'prohibitionsAndRestrictions',
  'comments'
]

function isParcelRowClickable(item, registerId = item?.registerId) {
  return hasParcelEditRouteAccess(authStore) && Boolean(item?.parcelId && registerId)
}

function openParcel(item, registerId = item?.registerId) {
  if (!isParcelRowClickable(item, registerId)) return
  return runWithAlert(() => navigateParcel(router, buildParcelEditLocation({
    parcelId: item.parcelId,
    registerId,
    mode: OP_MODE_PAPERWORK,
    returnUrl: props.getParcelReturnUrl()
  })), {
    fallback: 'Не удалось открыть карточку посылки', scope: componentScope
  })
}

function canToggleGoods(item) {
  return props.hasExpandableGoods(item) && !props.goodsExpansionDisabled
}

function toggleGoodsFromRow(item, event) {
  if (canToggleGoods(item) && !event.target.closest('button, a[href], [role="button"]')) {
    emit('toggle-goods', item.id)
  }
}

function formatPosition(item) {
  if (!item.items?.length || item.rowNumber) return `Позиция ${item.rowNumber ?? ''}`
  const positions = [...new Set(item.items.map(goods => goods.rowNumber).filter(position => position > 0))]
  if (!positions.length) return ''
  return `${positions.length === 1 ? 'Позиция' : 'Позиции'} ${positions.join(', ')}`
}

function getColumnAlignmentClass(column) {
  return column.align === 'center'
    ? 'text-center'
    : column.align === 'end'
    ? 'text-right'
    : 'text-start'
}

</script>

<template>
  <v-card class="table-card">
    <v-data-table-server
      ref="tableRef"
      v-model:items-per-page="itemsPerPage"
      :items-per-page-options="itemsPerPageOptions"
      v-model:page="page"
      v-model:sort-by="sortBy"
      :headers="headers"
      :items="items"
      :items-length="totalCount"
      :loading="loading"
      density="compact"
      class="elevation-1 interlaced-table"
      item-value="id"
      hide-default-footer
    >
      <template #[`header.tnVed`]="{ column, isSorted, getSortIcon }">
        <SortableMultilineHeader
          :lines="[column.title, column.secondaryTitle]"
          :column="column"
          :is-sorted="isSorted"
          :get-sort-icon="getSortIcon"
        />
      </template>

      <template #[`header.totalWeight`]="{ column, isSorted, getSortIcon }">
        <SortableMultilineHeader
          :lines="['Вес']"
          :column="column"
          :is-sorted="isSorted"
          :get-sort-icon="getSortIcon"
        />
      </template>

      <template #[`header.totalCost`]="{ column, isSorted, getSortIcon }">
        <SortableMultilineHeader
          :lines="['Стоимость']"
          :column="column"
          :is-sorted="isSorted"
          :get-sort-icon="getSortIcon"
        />
      </template>

      <template #[`header.dateTime`]="{ column, isSorted, getSortIcon }">
        <SortableMultilineHeader
          :lines="['Дата', 'Время']"
          :column="column"
          :is-sorted="isSorted"
          :get-sort-icon="getSortIcon"
        />
      </template>

      <!-- Row-level slot -->
      <template #item="{ item, columns }">
        <tr
          :class="{
            'v-data-table__tr selected-parcel-row': item.id === selectedDecisionId,
            'expandable-goods-row': canToggleGoods(item)
          }"
          :tabindex="canToggleGoods(item) ? 0 : undefined"
          :aria-expanded="hasExpandableGoods(item) ? expandedDecisionId === item.id : undefined"
          @click.exact="toggleGoodsFromRow(item, $event)"
          @keydown.enter.self.exact="toggleGoodsFromRow(item, $event)"
        >
          <td
            v-for="col in columns"
            :key="col.key"
            :class="[col.class, getColumnAlignmentClass(col)]"
            :data-column-key="col.key"
          >
            <slot v-if="col.key === 'actions' || col.key === 'goods'" :name="col.key" :item="item" />
            <slot v-else-if="col.key === 'source' && $slots.source" name="source" :item="item"
              :label="sourceNames.get(item.source) ?? '—'" :can-open-parcel="isParcelRowClickable" :open-parcel="openParcel" />
            <ClickableCell v-else
              :item="item"
              cell-class="clickable-cell"
              :disabled="hasExpandableGoods(item) ? goodsExpansionDisabled : !isParcelRowClickable(item)"
              @click="!hasExpandableGoods(item) && openParcel(item)"
            >
              <!-- DTag column: two-line display with secondary muted line for rowNumber -->
              <template v-if="col.key === 'dTag'">
                <div class="two-line-cell">
                  <div class="primary-line dtag-number">{{ item.dTag }}</div>
                  <div class="secondary-line">{{ formatPosition(item) }}</div>
                </div>
              </template>

              <span v-else-if="col.key === 'processingResult'" class="processing-result">
                <template v-for="code in item.badgeCodes" :key="code">
                  <v-tooltip v-if="DECISION_INDICATORS.has(code)" :text="DECISION_INDICATORS.get(code).tooltip" location="top">
                    <template #activator="{ props: activatorProps }">
                      <span v-bind="activatorProps" class="processing-result-icon" role="img" tabindex="0"
                        :aria-label="DECISION_INDICATORS.get(code).tooltip">
                        <font-awesome-icon :icon="DECISION_INDICATORS.get(code).icon" aria-hidden="true" />
                      </span>
                    </template>
                  </v-tooltip>
                </template>
                <TruncateTooltipCell :text="item.processingResult" />
              </span>

              <template v-else-if="col.key === 'dateTime'">
                <div class="two-line-cell">
                  <div
                    v-for="(line, index) in formatDateTimeLines(item.dateTime)"
                    :key="index"
                    :class="index === 0 ? 'primary-line' : 'secondary-line'"
                  >
                    {{ line }}
                  </div>
                </div>
              </template>

              <!-- Text columns with conditional truncation tooltip -->
              <TruncateTooltipCell
                v-else-if="TRUNCATABLE_COLUMNS.includes(col.key)"
                :text="item[col.key]"
              />

              <template v-else-if="col.key === 'source'">
                {{ sourceNames.get(item.source) ?? '—' }}
              </template>

              <CustomsDecisionCellValue v-else :item="item" :column-key="col.key" />
            </ClickableCell>
          </td>
        </tr>
        <slot name="expanded-row" :item="item" :columns="columns" :can-open-parcel="isParcelRowClickable"
          :open-parcel="openParcel" :get-column-alignment-class="getColumnAlignmentClass" />
      </template>
    </v-data-table-server>
    <div class="v-data-table-footer">
      <PaginationFooter
        v-model:items-per-page="itemsPerPage"
        v-model:page="page"
        :items-per-page-options="itemsPerPageOptions"
        :page-options="pageOptions"
        :total-count="totalCount"
        :max-page="maxPage"
        :disabled="paginationDisabled"
      />
    </div>
  </v-card>
</template>

<style scoped>
.v-data-table .expandable-goods-row > td {
  cursor: pointer !important;
}

:deep(td:is([data-column-key='recipient'], [data-column-key='description']) .truncate-cell) {
  display: block;
  min-width: 0;
  max-width: none;
  contain: inline-size;
}

.two-line-cell {
  display: flex;
  flex-direction: column;
}
.two-line-cell .primary-line {
  font-weight: 400;
}
.dtag-number {
  white-space: nowrap;
}
.processing-result {
  display: flex;
  align-items: baseline;
  gap: 0.375em;
  min-width: 0;
  contain: inline-size;
}
.processing-result :deep(.truncate-cell) {
  flex: 1;
  display: block;
  min-width: 0;
  max-width: none;
}
.processing-result-icon {
  flex-shrink: 0;
}
.two-line-cell .secondary-line {
  font-size: 0.85em;
  color: #2a2c2d; /* muted gray */
}
/* Minimal width for truncation columns */
.col-text {
  min-width: 140px;
}
</style>
