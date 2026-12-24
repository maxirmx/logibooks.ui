<script setup>
// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import DataTablePaginationFooter from '@/components/DataTablePaginationFooter.vue'
import PageAlertRegion from '@/components/PageAlertRegion.vue'
import { getCurrentScope, onMounted, ref, watch, watchEffect } from 'vue'
import { reportError } from '@/helpers/error.helpers.js'
import { storeToRefs } from 'pinia'
import { useParcelsStore } from '@/stores/parcels.store.js'
import { useParcelStatusesStore } from '@/stores/parcel.statuses.store.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { useAlertStore } from '@/stores/alert.store.js'
import { getCheckStatusClass } from '@/helpers/parcels.check.helpers.js'
import { CheckStatusCode } from '@/helpers/check.status.code.js'
import { navigateToEditParcel } from '@/helpers/parcels.list.helpers.js'
import { itemsPerPageOptions } from '@/helpers/items.per.page.js'
import router from '@/router'
import ActionButton from '@/components/ActionButton.vue'
import TruncateTooltipCell from '@/components/TruncateTooltipCell.vue'
import ClickableCell from '@/components/ClickableCell.vue'
import { getCurrentInternalRoute } from '@/helpers/parcel.navigation.helpers.js'
import { OP_MODE_PAPERWORK } from '@/helpers/op.mode.js'

const parcelsStore = useParcelsStore()
const parcelStatusStore = useParcelStatusesStore()
const authStore = useAuthStore()
const alertStore = useAlertStore()

const { parcels_number, parcels_bn_per_page, parcels_bn_page, parcels_bn_sort_by } =
  storeToRefs(authStore)

const scope = getCurrentScope()
const results = ref([])
const loading = ref(false)
const inputNumber = ref()
let searchVersion = 0
let searchAlertId

const headers = [
  { title: '№', key: 'id', align: 'center', width: '170px' },
  { title: 'Номер', key: 'number', align: 'center', width: '170px' },
  { title: 'Сделка', key: 'registerDealNumber', align: 'center', width: '170px' },
  { title: 'Описание', key: 'productName', align: 'center', minWidth: '300px' },
  { title: 'Код ТН ВЭД', key: 'tnVed', align: 'center', width: '170px' },
  { title: 'ДТЭГ/ПТДЭГ', key: 'dTag', align: 'center', width: '170px' },
  { title: 'Номер ДО1', key: 'do1Number', align: 'center', width: '220px' },
  {
    title: 'Предшествующий ДТЭГ/ПТДЭГ',
    key: 'previousDTagComment',
    align: 'center',
    width: '170px'
  },
  { title: 'Статус', key: 'statusId', align: 'center', width: '170px' },
  { title: 'Проверка', key: 'checkStatus', align: 'center', width: '170px' }
]

const truncatedKeys = [
  'number',
  'registerDealNumber',
  'productName',
  'tnVed',
  'dTag',
  'do1Number',
  'previousDTagComment'
]

const clickableColumns = [
  { key: 'id', useTruncate: false },
  ...truncatedKeys.map((key) => ({ key, useTruncate: true }))
]

// Session storage can restore the removed comment sort even after mount.
watchEffect(() => {
  if (parcels_bn_sort_by.value.some(sort => (sort.key ?? sort) === 'dTagComment')) {
    parcels_bn_sort_by.value = [{ key: 'id', order: 'asc' }]
  }
})

function getRegisterId(item) {
  return item?.registerId
}

function openRegister(item) {
  const registerId = getRegisterId(item)
  if (!registerId) return
  router.push(`/register/edit/${registerId}`)
}

function openParcel(item) {
  const registerId = getRegisterId(item)
  if (!registerId || !item?.id) return
  navigateToEditParcel(router, item, 'Редактирование посылки', {
    registerId,
    mode: OP_MODE_PAPERWORK,
    returnUrl: getCurrentInternalRoute(router)
  })
}

function handleCellClick(item, key) {
  if (key === 'registerDealNumber') {
    openRegister(item)
  } else {
    openParcel(item)
  }
}

function getCellClass(useTruncate) {
  return useTruncate ? 'truncated-cell clickable-cell' : 'clickable-cell'
}

function editNumber(value) {
  inputNumber.value = value ?? ''
  parcels_number.value = inputNumber.value
  results.value = []
}

function loadParcelsByNumber() {
  if (loading.value) return
  return search(inputNumber.value.trim())
}

async function search(number, { restored = false } = {}) {
  const version = ++searchVersion
  const isCurrent = () => scope.active && version === searchVersion
  results.value = []
  parcels_bn_page.value = 1
  if (searchAlertId != null) alertStore.dismiss(searchAlertId)
  if (!number) {
    loading.value = false
    if (!restored) searchAlertId = alertStore.error('Введите номер посылки')
    return
  }
  loading.value = true
  try {
    const rows = await parcelsStore.getByNumber(number)
    if (isCurrent()) results.value = rows ?? []
  } catch (err) {
    if (isCurrent()) {
      searchAlertId = alertStore.error(err, { fallback: 'Ошибка при загрузке информации о посылках' })
    } else {
      reportError(err, { context: 'Parcel number search after leaving the page or changing the filter' })
    }
  } finally {
    if (isCurrent()) loading.value = false
  }
}

// A restored filter can arrive after mount. Edits already match the input and wait for Find.
watch(parcels_number, value => {
  if (value === inputNumber.value) return
  inputNumber.value = value ?? ''
  return search(inputNumber.value.trim(), { restored: true })
}, { immediate: true })

onMounted(async () => {
  try {
    await parcelStatusStore.ensureLoaded()
  } catch (err) {
    if (scope.active) alertStore.error(err, { fallback: 'Не удалось загрузить статусы посылок' })
    else reportError(err, { context: 'Parcel statuses after leaving parcel number search' })
  }
})

defineExpose({
  loadParcelsByNumber
})
</script>

<template>
  <div class="settings table-3 list-with-filters" data-testid="parcels-by-number-list">
    <div class="header-with-actions">
      <h1 class="primary-heading">Поиск посылки по номеру</h1>
      <div class="header-actions-row">
        <div v-if="loading" class="header-actions header-actions-group">
          <span class="spinner-border spinner-border-m"></span>
        </div>
        <div class="header-actions header-actions-group parcels-number-search-actions">
          <v-text-field
            :model-value="inputNumber"
            @update:model-value="editNumber"
            density="compact"
            class="parcels-number-input"
            label="Номер посылки"
            variant="outlined"
            hide-details
            :disabled="loading"
            @keydown.enter="loadParcelsByNumber"
          />
          <ActionButton
            tooltip-text="Найти"
            iconSize="2x"
            icon="fa-solid fa-magnifying-glass"
            :item="null"
            :disabled="loading"
            data-testid="parcels-by-number-search"
            @click="loadParcelsByNumber"
          />
        </div>
      </div>
    </div>

    <hr class="hr" />

    <PageAlertRegion />

    <v-card class="table-card">
      <v-data-table
        v-model:items-per-page="parcels_bn_per_page"
        v-model:page="parcels_bn_page"
        :headers="headers"
        :items="results"
        v-model:sort-by="parcels_bn_sort_by"
        :loading="loading"
        density="compact"
        class="elevation-1 interlaced-table"
        fixed-header
      >
        <template #bottom>
          <DataTablePaginationFooter
            :items-per-page-options="itemsPerPageOptions"
            items-per-page-label="Посылок на странице"
          />
        </template>
        <template
          v-for="column in clickableColumns"
          :key="column.key"
          #[`item.${column.key}`]="{ item }"
        >
          <ClickableCell
            :item="item"
            :display-value="column.useTruncate ? '' : item[column.key]"
            :cell-class="getCellClass(column.useTruncate)"
            :data-testid="`parcels-by-number-cell-${column.key}-${item.id}`"
            @click="() => handleCellClick(item, column.key)"
          >
            <template v-if="column.useTruncate">
              <TruncateTooltipCell :text="item[column.key] || ''" />
            </template>
          </ClickableCell>
        </template>

        <template #[`item.statusId`]="{ item }">
          <ClickableCell
            :item="item"
            :display-value="parcelStatusStore.getStatusTitle(item.statusId)"
            cell-class="truncated-cell clickable-cell"
            :data-testid="`parcels-by-number-cell-statusId-${item.id}`"
            @click="() => handleCellClick(item, 'statusId')"
          />
        </template>

        <template #[`item.checkStatus`]="{ item }">
          <ClickableCell
            :item="item"
            :display-value="new CheckStatusCode(item.checkStatus).toString()"
            :cell-class="`truncated-cell status-cell clickable-cell ${getCheckStatusClass(
              item.checkStatus
            )}`"
            :data-testid="`parcels-by-number-cell-checkStatus-${item.id}`"
            @click="() => handleCellClick(item, 'checkStatus')"
          />
        </template>
      </v-data-table>
    </v-card>
  </div>
</template>

<style scoped>
@import '@/assets/styles/scrollable-table.css';

.header-actions-row {
  display: flex;
  flex: 0 1 auto;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  max-width: 100%;
  min-width: 0;
}

.parcels-number-search-actions {
  flex: 0 1 auto;
  max-width: 100%;
  min-width: 0;
}

.parcels-number-input {
  flex: 0 1 250px;
  width: 250px;
  max-width: 250px;
  min-width: 0;
}
</style>
