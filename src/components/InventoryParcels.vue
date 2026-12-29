<script setup>
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { computed, getCurrentScope, withKeys, withModifiers } from 'vue'
import ActionButton from '@/components/ActionButton.vue'
import ClickableCell from '@/components/ClickableCell.vue'
import { useAuthStore } from '@/stores/auth.store.js'
import { runWithAlert } from '@/helpers/notification.helpers.js'
import { OP_MODE_WAREHOUSE } from '@/helpers/op.mode.js'
import { buildParcelEditLocation, getCurrentInternalRoute, navigateParcel } from '@/helpers/parcel.navigation.helpers.js'
import { buildParcelEditCellClass, hasParcelEditRouteAccess } from '@/helpers/parcels.list.helpers.js'
import router from '@/router'
import { listField } from '@/helpers/list.state.helpers.js'
import { useListState } from '@/composables/useListState.js'
import { inventoryPageFields, useInventoryPage, weight } from '@/composables/useInventoryPage.js'
import DataTablePaginationFooter from '@/components/DataTablePaginationFooter.vue'
import SortableMultilineHeader from '@/components/SortableMultilineHeader.vue'

const props = defineProps({
  batch: { type: Object, required: true },
  filters: { type: Object, required: true }
})
const emit = defineEmits(['invalidate'])
const parcelHeaders = [
  { title: '№', key: 'id' },
  { title: 'Наименование', key: 'goods', sortable: false },
  { title: 'Номер посылки', key: 'number' },
  { title: 'ФИО', key: 'recipient', sortable: false },
  { title: 'Вес, кг', key: 'weight', sortable: false },
  { title: 'Выпуск', key: 'released' },
  { title: 'Статус СВХ', key: 'zone' },
  { title: 'Дата и время выпуска', key: 'releaseDate' }
]
const state = useListState('inventoryParcels', {
  ...inventoryPageFields(parcelHeaders, 50, 'number', 'asc'),
  expanded: listField([], value => Array.isArray(value) && value.every(number => typeof number === 'string'))
}, () => [props.batch.id, props.batch.documentId])
const { sortBy, expanded } = state
const criteria = computed(() => ({
  ...props.filters,
  sortBy: sortBy.value[0].key,
  sortOrder: sortBy.value[0].order
}))
const { data, loading, page, pageSize, footer } = useInventoryPage(
  `/${props.batch.id}/parcels`, criteria, state, () => emit('invalidate'), props.batch.documentId
)
const goodsSpan = parcelHeaders.findIndex(column => column.key === 'weight') + 1
const hasExpandableGoods = item => item.goods.length > 1
const zoneLabels = { 1: 'Выдано', 10: 'Зеленая зона', 20: 'Красная зона' }
const pluralRules = new Intl.PluralRules('ru')
const goodsForms = { one: 'товар', few: 'товара', many: 'товаров' }
function goodsName(item) {
  if (!hasExpandableGoods(item)) return item.goods[0].product
  const count = item.goods.length
  return `${count} ${goodsForms[pluralRules.select(count)]}`
}
const headers = computed(previous => {
  // Keep the focused column in place while the server replaces the rows.
  if (loading.value && previous) return previous
  return data.value?.items.some(hasExpandableGoods)
    ? [{ title: '', key: 'toggleGoods', width: '0%', sortable: false }, ...parcelHeaders]
    : parcelHeaders
})
const expandedNumber = computed(() => expanded.value.at(-1))
function toggleGoods(number) {
  expanded.value = expandedNumber.value === number ? [] : [number]
}
const auth = useAuthStore()
const scope = getCurrentScope()
function canOpenParcel(goods) {
  return auth.isWhManagerPlus && hasParcelEditRouteAccess(auth) && !loading.value && !!goods.id
}
function openParcel(goods) {
  if (!canOpenParcel(goods)) return
  return runWithAlert(() => navigateParcel(router, buildParcelEditLocation({
    registerId: props.batch.id,
    parcelId: goods.id,
    mode: OP_MODE_WAREHOUSE,
    returnUrl: getCurrentInternalRoute(router)
  })), { fallback: 'Не удалось открыть карточку посылки', scope })
}
function editRowProps(goods) {
  const enabled = canOpenParcel(goods)
  return {
    tag: 'tr',
    item: goods,
    cellClass: buildParcelEditCellClass(enabled),
    disabled: !enabled,
    tabindex: enabled ? 0 : undefined,
    onClick: openParcel,
    onKeydown: withKeys(withModifiers(() => openParcel(goods), ['self', 'exact', 'prevent']), ['enter'])
  }
}
function rowProps(item) {
  if (!hasExpandableGoods(item)) return editRowProps(item.goods[0])
  const toggle = () => toggleGoods(item.number)
  return {
    class: 'expandable-goods-row',
    tabindex: 0,
    'aria-expanded': expandedNumber.value === item.number,
    onClick: withModifiers(event => {
      if (!event.target.closest('button, a[href], [role="button"]')) toggle()
    }, ['exact']),
    onKeydown: withKeys(withModifiers(toggle, ['self', 'exact']), ['enter'])
  }
}
</script>

<template>
  <div v-if="loading && !data" role="status">Загрузка посылок…</div>
  <div v-else-if="data" :aria-label="'Посылки партии № ' + batch.id" role="region">
    <v-data-table-server
      v-model:page="page"
      v-model:items-per-page="pageSize"
      v-model:sort-by="sortBy"
      :expanded="expanded.slice(-1)"
      :headers="headers"
      :items="data.items"
      :items-length="data.pagination.totalCount"
      :loading="loading"
      loading-text="Загрузка посылок…"
      :mobile="false"
      item-value="number"
      density="compact"
      class="interlaced-table"
      no-data-text="Посылки не найдены"
      must-sort
    >
      <template #[`header.releaseDate`]="{ column, isSorted, getSortIcon }">
        <SortableMultilineHeader :lines="['Дата и время', 'выпуска']" :column="column"
          :is-sorted="isSorted" :get-sort-icon="getSortIcon" />
      </template>
      <template #item="{ item }">
        <component :is="hasExpandableGoods(item) ? 'tr' : ClickableCell" v-bind="rowProps(item)"
          class="v-data-table__tr parcel-row">
          <td v-if="headers[0].key === 'toggleGoods'" class="px-1">
            <ActionButton v-if="hasExpandableGoods(item)" :item="item.number" variant="blue"
              :icon="expandedNumber === item.number ? 'fa-solid fa-caret-down' : 'fa-solid fa-caret-right'"
              tooltip-text="Товары" :aria-label="'Товары посылки № ' + item.number"
              :aria-expanded="expandedNumber === item.number" @click="toggleGoods" />
          </td>
          <td>{{ hasExpandableGoods(item) ? '...' : item.goods[0].id }}</td>
          <td class="goods-name">{{ goodsName(item) }}</td>
          <td>{{ item.number }}</td>
          <td>{{ item.recipient }}</td>
          <td>{{ weight(item.weight) }}</td>
          <td>{{ item.released ? 'Да' : 'Нет' }}</td>
          <td>{{ zoneLabels[item.zone] ?? 'Неизвестно' }}</td>
          <td>
            <template v-if="item.releaseDate">{{ item.releaseDate.split('-').reverse().join('.') }} {{ item.releaseTime ?? '—' }}</template>
            <template v-else>—</template>
          </td>
        </component>
      </template>
      <template #expanded-row="{ item: parcel, columns }">
        <tr v-if="hasExpandableGoods(parcel)">
          <td aria-hidden="true"></td>
          <td :colspan="goodsSpan" class="px-0">
            <div class="table-card app-table-card">
              <div class="app-table-scroll">
                <table class="app-table interlaced-table" :aria-label="'Товары посылки ' + parcel.number">
                  <thead><tr><th scope="col">№</th><th scope="col">Наименование</th><th scope="col">Вес по ДО1, кг</th></tr></thead>
                  <tbody>
                    <ClickableCell v-for="goods in parcel.goods" :key="goods.id" v-bind="editRowProps(goods)">
                      <td>{{ goods.id }}</td><td>{{ goods.product }}</td><td>{{ weight(goods.weight) }}</td>
                    </ClickableCell>
                  </tbody>
                  <tfoot><tr><td></td><th scope="row">Итого</th><td>{{ weight(parcel.weight) }}</td></tr></tfoot>
                </table>
              </div>
            </div>
          </td>
          <td :colspan="columns.length - goodsSpan - 1" aria-hidden="true"></td>
        </tr>
      </template>
      <template #bottom>
        <DataTablePaginationFooter :items-per-page-options="footer.itemsPerPageOptions" :disabled="loading"
          items-per-page-label="Посылок на странице" />
      </template>
    </v-data-table-server>
  </div>
</template>

<style scoped>
.parcel-row > td { white-space: nowrap; }
.parcel-row > .goods-name { white-space: normal; min-width: 13rem; }
.v-data-table :is(.expandable-goods-row, .clickable-cell) > td { cursor: pointer !important; }
</style>
