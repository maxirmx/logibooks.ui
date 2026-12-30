<script setup>
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import router from '@/router'
import { useAuthStore } from '@/stores/auth.store.js'
import { useAlertStore } from '@/stores/alert.store.js'
import { useParcelHistoryStore } from '@/stores/parcel.history.store.js'
import { useParcelStatusesStore } from '@/stores/parcel.statuses.store.js'
import { useStopWordsStore } from '@/stores/stop.words.store.js'
import { useWarehousesStore } from '@/stores/warehouses.store.js'
import { useKeyWordsStore } from '@/stores/key.words.store.js'
import { useListState } from '@/composables/useListState.js'
import { useListPageBounds } from '@/composables/useListPageBounds.js'
import { listField, pageField, pageSizeField, scalarField } from '@/helpers/list.state.helpers.js'
import { itemsPerPageOptions } from '@/helpers/items.per.page.js'
import { buildParcelEditLocation, buildParcelListLocation, getCurrentInternalRoute, navigateParcel } from '@/helpers/parcel.navigation.helpers.js'
import { formatParcelHistoryChange } from '@/helpers/parcel.history.helpers.js'
import { formatDateTime } from '@/helpers/date.formatters.js'
import { reportError } from '@/helpers/error.helpers.js'
import { recoverPageLoad } from '@/helpers/login.navigation.js'
import { OP_MODE_PAPERWORK } from '@/helpers/op.mode.js'
import ActionButton from '@/components/ActionButton.vue'
import ClickableCell from '@/components/ClickableCell.vue'
import PageAlertRegion from '@/components/PageAlertRegion.vue'
import PaginationFooter from '@/components/PaginationFooter.vue'
import ResponsiveFilterBar from '@/components/ResponsiveFilterBar.vue'
import UserDisplay from '@/components/UserDisplay.vue'

const props = defineProps({
  parcelId: { type: Number, required: true },
  parcelNumber: { type: String, default: null },
  registerId: { type: Number, required: true },
  mode: { type: String, default: OP_MODE_PAPERWORK },
  returnUrl: { type: String, default: null },
  boxId: { type: Number, default: null }
})

const authStore = useAuthStore()
const alertStore = useAlertStore()
const historyStore = useParcelHistoryStore()
const { items, totalCount, userOptions, reasonOptions, loading } = storeToRefs(historyStore)
const warehouses = useWarehousesStore()
const dictionaries = {
  StatusId: [useParcelStatusesStore(), 'parcelStatuses', 'title'],
  StopWordIds: [useStopWordsStore(), 'stopWords', 'word'],
  KeyWordIds: [useKeyWordsStore(), 'keyWords', 'word']
}
const pageFields = computed(() => new Set(items.value.flatMap(item =>
  (item.changes ?? []).map(change => change.field)
)))
const neededDictionaries = computed(() => Object.entries(dictionaries)
  .filter(([field]) => pageFields.value.has(field)))
const prefixCodes = ref(new Map())
const lookups = computed(() => ({
  FeacnPrefixIds: prefixCodes.value,
  Zone: new Map(warehouses.ops.zones.map(zone => [Number(zone.value), zone.name])),
  ...Object.fromEntries(neededDictionaries.value.map(
    ([field, [store, collection, label]]) => [field, new Map(store[collection].map(row => [row.id, row[label]]))]
  ))
}))
const canView = computed(() => Boolean(authStore.isAdmin))
const fetchedParcelNumber = ref('')
const providedParcelNumber = computed(() => props.parcelNumber?.trim() ? props.parcelNumber : null)
const displayParcelNumber = computed(() => providedParcelNumber.value ?? fetchedParcelNumber.value)
const pageLoading = ref(false)
const { page, itemsPerPage, sortBy, selectedUserId, selectedReason } = useListState('parcelHistory', {
  page: pageField(),
  itemsPerPage: pageSizeField(50),
  sortBy: listField([{ key: 'changedAt', order: 'desc' }]),
  selectedUserId: scalarField(null),
  selectedReason: scalarField(null)
}, () => props.parcelId)

const maxPage = computed(() => Math.max(1, Math.ceil(totalCount.value / itemsPerPage.value)))
const historyDataLoaded = useListPageBounds(page, maxPage, () => !pageLoading.value && !loading.value)
const historyItemsPerPageOptions = itemsPerPageOptions.filter(
  option => option.value > 0 && option.value <= 100
)
const activeSort = computed(() => {
  const value = sortBy.value[0]
  return {
    key: ['changedAt', 'user', 'reason'].includes(value?.key) ? value.key : 'changedAt',
    order: value?.order === 'asc' ? 'asc' : 'desc'
  }
})

function getUserOptionTitle(user) {
  const name = typeof user.userName === 'string' ? user.userName.trim() : ''
  const email = typeof user.userEmail === 'string' ? user.userEmail.trim() : ''
  if (name && email && name !== email) return name + ' (' + email + ')'
  return name || email || 'Пользователь ' + user.userId
}

const userFilterItems = computed(() => [
  { title: 'Все пользователи', value: null },
  ...userOptions.value.map(user => ({
    title: getUserOptionTitle(user),
    value: user.userId
  }))
])
const reasonFilterItems = computed(() => [
  { title: 'Все причины', value: null },
  ...reasonOptions.value.map(reason => ({ title: reason, value: reason }))
])
const headers = [
  { title: 'Дата и время', key: 'changedAt', sortable: true },
  { title: 'Пользователь', key: 'user', sortable: true },
  { title: 'Причина', key: 'reason', sortable: true },
  { title: 'Номер сделки', key: 'dealNumber', sortable: false },
  { title: 'Что изменилось', key: 'changes', sortable: false }
]

let active = true
let latestLoadRequestId = 0
let controller
let parcelNumberLoadedFor = null

async function loadHistory() {
  const request = ++latestLoadRequestId
  historyDataLoaded.value = false
  pageLoading.value = false
  controller?.abort()
  if (!canView.value) {
    historyStore.reset()
    return
  }

  controller = new window.AbortController()
  const currentController = controller
  const parcelId = props.parcelId
  pageLoading.value = true
  try {
    const numberRequest = providedParcelNumber.value !== null || parcelNumberLoadedFor === parcelId
      ? Promise.resolve()
      : historyStore.getParcelNumber(parcelId, { signal: currentController.signal }).then(number => {
        if (active && request === latestLoadRequestId && !currentController.signal.aborted) {
          fetchedParcelNumber.value = number || '[без номера]'
          parcelNumberLoadedFor = parcelId
        }
      })
    const [, history] = await Promise.all([
      numberRequest,
      historyStore.getHistory(parcelId, {
        page: page.value,
        pageSize: itemsPerPage.value,
        sortBy: activeSort.value.key,
        sortOrder: activeSort.value.order,
        userId: selectedUserId.value,
        reason: selectedReason.value,
        signal: currentController.signal
      })
    ])
    if (!active || request !== latestLoadRequestId) return
    prefixCodes.value = new Map(Object.entries(history.feacnPrefixCodes ?? {}).map(([id, code]) => [Number(id), code]))
    historyDataLoaded.value = true
    const requests = neededDictionaries.value.map(([, [store]]) => store.ensureLoaded())
    if (pageFields.value.has('Zone')) requests.push(warehouses.ensureOpsLoaded())
    const results = await Promise.allSettled(requests)
    if (currentController.signal.aborted || !active || request !== latestLoadRequestId) return
    const failures = results.filter(result => result.status === 'rejected').map(result => result.reason)
    if (failures.length) {
      const primary = failures.find(error => error?.status === 401) ?? failures[0]
      for (const error of failures) {
        if (error !== primary) reportError(error, { context: 'Parcel history dictionary lookup' })
      }
      throw primary
    }
  } catch (error) {
    if (currentController.signal.aborted) {
      // Changing filters, parcel or route deliberately cancels the superseded read.
      return
    }
    if (active && request === latestLoadRequestId) {
      await recoverPageLoad(router, error, 'Не удалось загрузить историю посылки', {
        diagnosticContext: 'Parcel history page load'
      })
    }
  } finally {
    if (active && request === latestLoadRequestId) pageLoading.value = false
  }
}

function onUserFilterChange(value) {
  selectedUserId.value = value
  page.value = 1
}

function onReasonFilterChange(value) {
  selectedReason.value = value
  page.value = 1
}

function onPageSizeChange(value) {
  itemsPerPage.value = value
  page.value = 1
}

async function openParcels(item) {
  const location = buildParcelListLocation({
    registerId: item.registerId,
    parcelId: item.parcelId,
    mode: props.mode,
    returnUrl: getCurrentInternalRoute(router)
  })
  try {
    await navigateParcel(router, location)
  } catch (error) {
    if (active) {
      alertStore.error(error, { fallback: 'Не удалось открыть список посылок' })
    } else {
      reportError(error, { context: 'Parcel list navigation after history disposal' })
    }
  }
}

async function close() {
  try {
    await navigateParcel(router, buildParcelEditLocation({
      registerId: props.registerId,
      parcelId: props.parcelId,
      mode: props.mode,
      returnUrl: props.returnUrl,
      boxId: props.boxId
    }))
  } catch (error) {
    if (active) {
      alertStore.error(error, { fallback: 'Не удалось закрыть историю посылки' })
    } else {
      reportError(error, { context: 'parcel history navigation after disposal' })
    }
  }
}

watch(
  () => props.parcelId,
  () => {
    latestLoadRequestId += 1
    controller?.abort()
    historyStore.reset()
    historyDataLoaded.value = false
    fetchedParcelNumber.value = ''
    parcelNumberLoadedFor = null
    pageLoading.value = false
  },
  { immediate: true, flush: 'sync' }
)
watch(
  [
    () => props.parcelId,
    providedParcelNumber,
    page,
    itemsPerPage,
    () => activeSort.value.key,
    () => activeSort.value.order,
    selectedUserId,
    selectedReason,
    canView
  ],
  loadHistory,
  { immediate: true }
)

onBeforeUnmount(() => {
  active = false
  latestLoadRequestId += 1
  controller?.abort()
})
</script>

<template>
  <div class="settings table-3 list-with-filters">
    <div class="header-with-actions">
      <h1 class="primary-heading">История изменений: Посылка {{ displayParcelNumber }}</h1>
      <div class="header-actions-bar">
        <div v-if="pageLoading || loading" class="header-actions header-actions-group">
          <span class="spinner-border spinner-border-m"></span>
        </div>
        <div class="header-actions header-actions-group">
          <ActionButton
            :item="{}"
            icon="fa-solid fa-xmark"
            icon-size="2x"
            tooltip-text="Закрыть"
            aria-label="Закрыть историю посылки"
            data-testid="parcel-history-close"
            @click="close"
          />
        </div>
      </div>
    </div>

    <hr class="hr" />

    <PageAlertRegion />

    <p v-if="!canView">История посылки доступна только администраторам.</p>
    <template v-else>
      <ResponsiveFilterBar aria-label="Фильтры истории посылки">
        <v-select
          :model-value="selectedUserId"
          :items="userFilterItems"
          label="Пользователь"
          item-title="title"
          item-value="value"
          variant="solo"
          hide-details
          class="responsive-filter-bar__item--regular"
          :disabled="pageLoading || loading"
          data-testid="parcel-history-user-filter"
          @update:model-value="onUserFilterChange"
        />
        <v-select
          :model-value="selectedReason"
          :items="reasonFilterItems"
          label="Причина"
          item-title="title"
          item-value="value"
          variant="solo"
          hide-details
          class="responsive-filter-bar__item--regular"
          :disabled="pageLoading || loading"
          data-testid="parcel-history-reason-filter"
          @update:model-value="onReasonFilterChange"
        />
      </ResponsiveFilterBar>

      <v-card v-if="historyDataLoaded" class="table-card">
        <v-data-table-server
          v-model:page="page"
          :items-per-page="itemsPerPage"
          v-model:sort-by="sortBy"
          :headers="headers"
          :items="items"
          :items-length="totalCount"
          :loading="pageLoading || loading"
          must-sort
          density="compact"
          class="interlaced-table"
          data-testid="parcel-history-table"
          @update:items-per-page="onPageSizeChange"
        >
          <template #[`item.changedAt`]="{ item }">
            {{ formatDateTime(item.changedAt) }}
          </template>
          <template #[`item.user`]="{ item }">
            <UserDisplay :name="item.userName" :email="item.userEmail" />
          </template>
          <template #[`item.dealNumber`]="{ item }">
            <ClickableCell
              v-if="item.dealNumber?.trim()"
              tag="button"
              type="button"
              :item="item"
              :display-value="item.dealNumber"
              cell-class="truncated-cell clickable-cell open-parcels-link"
              @click="openParcels"
            />
          </template>
          <template #[`item.changes`]="{ item }">
            <ul v-if="item.changes?.length" data-testid="parcel-history-changes">
              <li v-for="(change, index) in item.changes" :key="index">
                {{ formatParcelHistoryChange(change, lookups) }}
              </li>
            </ul>
            <span v-else>Нет данных</span>
          </template>
          <template #bottom>
            <PaginationFooter
              v-model:page="page"
              :items-per-page="itemsPerPage"
              :max-page="maxPage"
              :total-count="totalCount"
              :items-per-page-options="historyItemsPerPageOptions"
              :loading="pageLoading || loading"
              items-per-page-label="Записей на странице"
              @update:items-per-page="onPageSizeChange"
            />
          </template>
        </v-data-table-server>
      </v-card>
    </template>
  </div>
</template>
