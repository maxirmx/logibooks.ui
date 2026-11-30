<script setup>
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { computed, getCurrentScope, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import ClickableCell from '@/components/ClickableCell.vue'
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
  loading: Boolean,
  paginationDisabled: Boolean
})
const itemsPerPage = defineModel('itemsPerPage', { type: Number, required: true })
const page = defineModel('page', { type: Number, required: true })
const sortBy = defineModel('sortBy', { type: Array, required: true })

const authStore = useAuthStore()
const tableRef = ref(null)
const componentScope = getCurrentScope()
const { decisionSources, decisionBadges } = storeToRefs(useCustomsReportsStore())
const sourceNames = computed(() =>
  new Map(decisionSources.value?.map(({ value, name }) => [value, name]))
)
const badgeNames = computed(() =>
  new Map(decisionBadges.value?.map(({ value, name }) => [value, name]))
)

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

function joinDisplayParts(...parts) {
  return parts
    .filter((part) => part !== null && part !== undefined && String(part).trim() !== '')
    .join(' ')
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
          :lines="['Код ТНВЭД', 'Предшествующий']"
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
        <tr :class="{ 'v-data-table__tr selected-parcel-row': item.id === selectedDecisionId }">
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
              :disabled="!isParcelRowClickable(item)"
              @click="openParcel"
            >
              <!-- DTag column: two-line display with secondary muted line for rowNumber -->
              <template v-if="col.key === 'dTag'">
                <div class="two-line-cell">
                  <div class="primary-line">{{ item.dTag }}</div>
                  <div class="secondary-line">{{ formatPosition(item) }}</div>
                </div>
              </template>

              <!-- TN VED column: current code with previous code on the second line -->
              <template v-else-if="col.key === 'tnVed'">
                <div class="two-line-cell">
                  <div class="primary-line">{{ item.tnVed }}</div>
                  <div class="secondary-line tnved-previous-line">{{ item.prevTnVed || '' }}</div>
                </div>
              </template>

              <!-- Combined value/unit columns -->
              <template v-else-if="col.key === 'totalWeight'">
                <span class="nowrap-cell">{{
                  joinDisplayParts(item.totalWeight, item.weightUnit)
                }}</span>
              </template>
              <template v-else-if="col.key === 'totalCost'">
                <span class="nowrap-cell">{{
                  joinDisplayParts(item.totalCost, item.currency)
                }}</span>
              </template>

              <template v-else-if="col.key === 'processingResult'">
                <div class="two-line-cell">
                  <div class="primary-line">{{ item.processingResult }}</div>
                  <div v-if="item.badgeCodes?.length">
                    <template v-for="code in item.badgeCodes" :key="code">
                      <v-chip v-if="badgeNames.has(code)" size="small" variant="tonal" class="mr-1">
                        {{ badgeNames.get(code) }}
                      </v-chip>
                    </template>
                  </div>
                </div>
              </template>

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

              <template v-else>
                {{ item[col.key] }}
              </template>
            </ClickableCell>
          </td>
        </tr>
        <slot name="expanded-row" :item="item" :columns="columns" :can-open-parcel="isParcelRowClickable" :open-parcel="openParcel" />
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
.two-line-cell {
  display: flex;
  flex-direction: column;
}
.two-line-cell .primary-line {
  font-weight: 400;
}
.two-line-cell .secondary-line {
  font-size: 0.85em;
  color: #2a2c2d; /* muted gray */
}
.tnved-previous-line {
  min-height: 1em;
}
.nowrap-cell {
  white-space: nowrap;
}

/* Minimal width for truncation columns */
.col-text {
  min-width: 140px;
}
</style>
