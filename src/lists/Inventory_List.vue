<script setup>
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { computed, getCurrentScope, ref, watch, withKeys, withModifiers } from 'vue'
import { isNavigationFailure } from 'vue-router'
import { mdiMagnify } from '@mdi/js'
import { useAuthStore } from '@/stores/auth.store.js'
import router from '@/router'
import { OP_MODE_WAREHOUSE } from '@/helpers/op.mode.js'
import { getCurrentInternalRoute } from '@/helpers/parcel.navigation.helpers.js'
import { runWithAlert } from '@/helpers/notification.helpers.js'
import { listField } from '@/helpers/list.state.helpers.js'
import { useListState } from '@/composables/useListState.js'
import { inventoryPageFields, useInventoryPage, weight } from '@/composables/useInventoryPage.js'
import { useDebouncedFilterSync } from '@/composables/useDebouncedFilterSync.js'
import ActionButton from '@/components/ActionButton.vue'
import PageAlertRegion from '@/components/PageAlertRegion.vue'
import DataTablePaginationFooter from '@/components/DataTablePaginationFooter.vue'
import RegisterInvoiceCell from '@/components/RegisterInvoiceCell.vue'
import SenderRecipientCell from '@/components/SenderRecipientCell.vue'
import SortableMultilineHeader from '@/components/SortableMultilineHeader.vue'
import ResponsiveFilterBar from '@/components/ResponsiveFilterBar.vue'
import InventoryParcels from '@/components/InventoryParcels.vue'

const auth = useAuthStore()
const scope = getCurrentScope()
const counts = new Intl.NumberFormat('ru-RU', { useGrouping: 'always' })
const headings = { ready: 'На выдачу', stored: 'Остаток на СВХ', issued: 'Уже выдано', total: 'Всего' }
const amounts = Object.entries(headings).map(([key, title]) => ({
  key, title, lines: [`${title}, кг`, 'Посылок (товаров)'], align: 'end', sortable: false
}))
const headers = [
  { title: '', key: 'actions', sortable: false, align: 'center', width: 48, cellProps: { class: 'batch-actions' } },
  { title: '№', key: 'id' },
  { title: 'Номер сделки', key: 'dealNumber', lines: ['Номер', 'сделки'], nowrap: true },
  { title: 'ТСД', key: 'invoice', nowrap: true },
  { title: 'Отправитель/Получатель', key: 'senderRecipient', lines: ['Отправитель', 'Получатель'] },
  ...amounts,
  { title: 'Номер ДО1', key: 'do1ReportNumber', lines: ['Номер', 'ДО1'] }
]
const multiline = headers.filter(header => header.lines)
const categories = [
  { title: 'Все посылки', value: 'All' },
  { title: headings.ready, value: 'Ready' },
  { title: headings.stored, value: 'Stored' },
  { title: headings.issued, value: 'Issued' }
]
const state = useListState('inventory', {
  ...inventoryPageFields(headers, 10, 'id', 'desc'),
  warehouseId: listField(null, id => id === null || (Number.isInteger(id) && id > 0)),
  category: listField('All', value => categories.some(option => option.value === value)),
  search: listField(''),
  expanded: listField(null, value => Array.isArray(value) && value.every(Number.isInteger))
})
const { warehouseId, category, search, sortBy, expanded } = state
const term = ref(search.value.trim())
watch(state.restored, () => { term.value = search.value.trim() })
useDebouncedFilterSync({
  filters: [{ local: search }],
  debounceMs: 300,
  loadFn: () => { term.value = search.value?.trim() ?? '' }
})
const filters = computed(() => ({
  ...(warehouseId.value ? { warehouseId: warehouseId.value } : {}),
  search: term.value,
  category: category.value
}))
const criteria = computed(() => ({
  ...filters.value, sortBy: sortBy.value[0].key, sortOrder: sortBy.value[0].order
}))
const { data, loading, page, pageSize, footer, refresh } = useInventoryPage('', criteria, state)
const warehouses = ref([])
const openIds = computed(() => new Set(expanded.value))
const expandedIds = computed(() => data.value?.items
  .filter(batch => batch.summary && openIds.value.has(batch.id))
  .map(batch => batch.id) ?? [])
function batchRowProps({ item }) {
  if (!auth.hasLogistRole || loading.value) return {}
  const edit = () => runWithAlert(async () => {
    const failure = await router.push({
      name: 'Редактирование реестра',
      params: { id: item.id },
      query: { mode: OP_MODE_WAREHOUSE, returnUrl: getCurrentInternalRoute(router) }
    })
    if (isNavigationFailure(failure)) throw failure
  }, { fallback: 'Не удалось открыть карточку партии', scope })
  return {
    class: 'clickable-cell edit-register-link',
    tabindex: 0,
    onClick: withModifiers(event => {
      if (!event.target.closest('.batch-actions')) return edit()
    }, ['exact']),
    onKeydown: withKeys(withModifiers(edit, ['self', 'exact', 'prevent']), ['enter'])
  }
}
function toggle(id) {
  expanded.value = openIds.value.has(id)
    ? expanded.value.filter(value => value !== id)
    : [...openIds.value, id]
}
function toggleLabel(batch) {
  const action = !batch.summary ? 'Данные ДО1 недоступны' : openIds.value.has(batch.id) ? 'Свернуть' : 'Развернуть'
  return `${action} — партия № ${batch.id}, ${batch.warehouse}`
}
function invalidate(batch) {
  expanded.value = expanded.value.filter(id => id !== batch.id)
  refresh()
}
watch(data, result => {
  warehouses.value = result?.warehouses ?? []
  // Only a new session has no selection. An empty array means all batches were closed.
  if (!result || expanded.value !== null) return
  const first = result.items.find(batch => batch.summary)
  if (first) expanded.value = [first.id]
})
</script>

<template>
  <div v-if="auth.isAdmin" class="settings table-3 list-with-filters inventory">
    <div class="header-with-actions">
      <h1 class="primary-heading">Инвентаризация</h1>
      <div v-if="loading" class="header-actions header-actions-group">
        <span class="spinner-border spinner-border-m"></span>
      </div>
    </div>
    <hr class="hr" />
    <PageAlertRegion />
    <ResponsiveFilterBar class="list-filters" aria-label="Фильтры инвентаризации">
      <v-select v-model="warehouseId" label="СВХ" variant="solo" hide-details
        :items="[{ id: null, name: 'Все доступные' }, ...warehouses]" item-title="name" item-value="id" />
      <v-text-field v-model="search" :append-inner-icon="mdiMagnify" variant="solo" hide-details
        label="Поиск по партии, сделке, ТСД, ДО1 или номеру посылки"
        class="responsive-filter-bar__item--regular responsive-filter-bar__item--grow" />
      <v-select v-model="category" label="Посылки" variant="solo" hide-details :items="categories" />
    </ResponsiveFilterBar>
    <p v-if="!loading && data?.incomplete" role="status">Результаты неполные. Не показаны партии без данных ДО1 или сведений о выдаче.</p>
    <div v-if="data" class="table-card">
      <v-data-table-server
        v-model:page="page"
        v-model:items-per-page="pageSize"
        v-model:sort-by="sortBy"
        :headers="headers"
        :items="data.items"
        :items-length="data.pagination.totalCount"
        :expanded="expandedIds"
        :row-props="batchRowProps"
        :loading="loading"
        :mobile="false"
        item-value="id"
        density="compact"
        class="interlaced-table inventory-batches"
        no-data-text="Партии не найдены"
        loading-text="Загрузка партий…"
        must-sort
      >
        <template v-for="header in multiline" :key="header.key"
          #[`header.${header.key}`]="{ column, isSorted, getSortIcon }">
          <SortableMultilineHeader :lines="header.lines" :column="column"
            :is-sorted="isSorted" :get-sort-icon="getSortIcon" />
        </template>
        <template #[`item.actions`]="{ item }">
          <div class="app-table-actions">
            <ActionButton :item="item" class="batch-toggle" variant="blue" :disabled="!item.summary"
              :icon="item.summary && openIds.has(item.id) ? 'fa-solid fa-caret-down' : 'fa-solid fa-caret-right'"
              :tooltip-text="toggleLabel(item)" :aria-label="toggleLabel(item)"
              :aria-expanded="!!item.summary && openIds.has(item.id)"
              @click="toggle(item.id)" />
          </div>
        </template>
        <template #[`item.invoice`]="{ item }">
          <RegisterInvoiceCell :item="item" :formatted-invoice="item.invoice" />
        </template>
        <template #[`item.senderRecipient`]="{ item }">
          <SenderRecipientCell :item="item" :sender="item.sender" :recipient="item.recipient" />
        </template>
        <template v-for="{ key } in amounts" :key="key" #[`item.${key}`]="{ item }">
          <div v-if="item.summary?.[key]" class="text-no-wrap">
            <div>{{ weight(item.summary[key].weight) }}</div>
            <div>{{ counts.format(item.summary[key].count) }}<template
              v-if="item.summary[key].goodsCount > item.summary[key].count"> ({{ counts.format(item.summary[key].goodsCount) }})</template></div>
          </div>
          <template v-else>—</template>
        </template>
        <template #[`item.do1ReportNumber`]="{ item }">
          <span class="text-no-wrap">{{ item.do1ReportNumber }}</span>
          <div v-if="!item.summary" class="text-caption text-no-wrap">Данные ДО1 недоступны</div>
          <div v-else-if="!item.summary.issued" class="text-caption text-no-wrap">Данные о выдаче недоступны</div>
        </template>
        <template #expanded-row="{ item, columns }">
          <tr>
            <td :colspan="columns.length" class="pa-0">
              <div class="batch-parcels">
                <InventoryParcels :key="item.documentId" :batch="item" :filters="filters" @invalidate="invalidate(item)" />
              </div>
            </td>
          </tr>
        </template>
        <template #bottom>
          <DataTablePaginationFooter :items-per-page-options="footer.itemsPerPageOptions" :disabled="loading"
            items-per-page-label="Партий на странице" />
        </template>
      </v-data-table-server>
    </div>
  </div>
</template>

<style scoped>
.inventory { min-width: 0; max-width: 100%; }
.inventory > .table-card { flex-shrink: 0; container-type: inline-size; }
.inventory-batches :deep(.edit-register-link > td:not(.batch-actions)) { cursor: pointer !important; }
.batch-parcels { position: sticky; left: 0; width: min(100%, 100cqw); contain: inline-size; }
</style>
