<script setup>
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { computed, getCurrentScope, ref, toRef } from 'vue'
import DataTablePaginationFooter from '@/components/DataTablePaginationFooter.vue'
import ActionButton from '@/components/ActionButton.vue'
import PageAlertRegion from '@/components/PageAlertRegion.vue'
import RegisterCustomsSummary from '@/components/RegisterCustomsSummary.vue'
import { useRegisterCustoms } from '@/composables/useRegisterCustoms.js'
import { runWithAlert } from '@/helpers/notification.helpers.js'
import { buildParcelListHeading } from '@/helpers/register.heading.helpers.js'
import { formatIntegerThousands } from '@/helpers/number.formatters.js'
import { OP_MODE_PAPERWORK, getRegisterNouns } from '@/helpers/op.mode.js'
import { itemsPerPageOptions } from '@/helpers/items.per.page.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { useRegistersStore } from '@/stores/registers.store.js'
import router from '@/router'

const props = defineProps({ registerId: { type: Number, required: true } })
const auth = useAuthStore()
const registers = useRegistersStore()
const componentScope = getCurrentScope()
const itemsPerPage = ref(100)
const { summary, summaryLoading, deleting, remove } = useRegisterCustoms(toRef(props, 'registerId'))
const registerHeading = computed(() => buildParcelListHeading(
  summary.value?.register, registers.getTransportationDocument, getRegisterNouns(OP_MODE_PAPERWORK).singular
))
const countColumns = [
  { key: 'decisionCount', goodsKey: 'decisionGoodsCount', title: 'Всего решений' },
  { key: 'appliedShipmentCount', goodsKey: 'appliedGoodsCount', title: 'Применено' },
  { key: 'notAppliedShipmentCount', goodsKey: 'notAppliedGoodsCount', title: 'Не применено' }
]
const headers = computed(() => [
  { title: '', key: 'actions', sortable: false },
  { title: 'ДТЭГ/ПТДЭГ', key: 'number' },
  ...countColumns.map(({ key, goodsKey, title }) => {
    const showGoodsCount = (summary.value?.items ?? []).some(item => item[key] !== item[goodsKey])
    return { title: `${title}${showGoodsCount ? ' (товаров)' : ''}`, key, align: 'end' }
  })
])
function formatCount(item, { key, goodsKey }) {
  const value = formatIntegerThousands(item[key])
  return item[key] !== item[goodsKey] ? `${value} (${formatIntegerThousands(item[goodsKey])})` : value
}
const busy = computed(() => summaryLoading.value || deleting.value)

function openDecisions(dec) {
  return runWithAlert(() => router.push({
    name: 'Решения реестра',
    params: { registerId: props.registerId },
    query: dec ? { decId: dec.id } : {}
  }), { fallback: 'Не удалось открыть решения реестра', scope: componentScope })
}

function close() {
  return runWithAlert(
    () => router.push({ path: '/registers', query: { mode: OP_MODE_PAPERWORK } }),
    { fallback: 'Не удалось открыть список реестров', scope: componentScope }
  )
}
</script>

<template>
  <div class="settings table-3 list-with-filters">
    <div class="header-with-actions">
      <h1 class="primary-heading">ДТЭГ/ПТДЭГ — {{ registerHeading }}</h1>
      <div class="header-actions-bar">
        <div v-if="busy" class="header-actions header-actions-group">
          <span class="spinner-border spinner-border-m"></span>
        </div>
        <div class="header-actions header-actions-group">
          <ActionButton :item="null" icon="fa-solid fa-list" icon-size="2x" tooltip-text="Все решения" aria-label="Все решения"
            :disabled="busy || !summary" @click="() => openDecisions()" />
          <ActionButton :item="null" icon="fa-solid fa-xmark" icon-size="2x" tooltip-text="Закрыть" aria-label="Закрыть" @click="close" />
        </div>
      </div>
    </div>
    <RegisterCustomsSummary :register-id="registerId" :register="summary?.register" />
    <hr class="hr" />
    <PageAlertRegion />
    <v-card class="table-card">
      <v-data-table v-model:items-per-page="itemsPerPage" :headers="headers" :items="summary?.items ?? []"
        :loading="busy" item-value="id" density="compact" class="elevation-1 interlaced-table"
        no-data-text="Нет ДТЭГ/ПТДЭГ">
        <template v-for="column in countColumns" :key="column.key" #[`item.${column.key}`]="{ item }">
          {{ formatCount(item, column) }}
        </template>
        <template #bottom>
          <DataTablePaginationFooter :items-per-page-options="itemsPerPageOptions" />
        </template>
        <template #[`item.actions`]="{ item }">
          <div class="actions-container">
            <ActionButton :item="item" icon="fa-solid fa-list" tooltip-text="Список решений" aria-label="Список решений"
              :disabled="busy" @click="openDecisions" />
            <ActionButton v-if="auth.isShiftLeadPlus" :item="item" icon="fa-solid fa-trash-can"
              tooltip-text="Удалить все решения по ДТЭГ/ПТДЭГ" aria-label="Удалить все решения по ДТЭГ/ПТДЭГ"
              :disabled="busy || summary?.register?.readOnly || !item.decisionCount"
              @click="() => remove({ dec: item })" />
          </div>
        </template>
      </v-data-table>
    </v-card>
  </div>
</template>
