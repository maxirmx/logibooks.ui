<script setup>
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { computed, shallowRef, watch } from 'vue'
import { formatIntegerThousands } from '@/helpers/number.formatters.js'
import { useAuthStore } from '@/stores/auth.store.js'

const props = defineProps({
  registerId: { type: Number, required: true },
  register: { type: Object, default: null }
})

const auth = useAuthStore()
const counters = [
  { field: 'withNonzeroCustomsPayments', label: 'Платных посылок' },
  { field: 'releasedWithoutPayment', label: 'Выпущено без уплаты' },
  { field: 'releasedWithPayment', label: 'Выпущено с уплатой' },
  { field: 'inspectionOrReleaseExtension', label: 'Досмотр/продление срока выпуска' },
  { field: 'releaseProhibited', label: 'Запрет выпуска' },
  { field: 'otherDecision', label: 'Иное решение' },
  { field: 'noDecision', label: 'Нет решения' }
]

const snapshot = shallowRef(null)
watch([() => auth.user?.id, () => props.registerId, () => props.register], ([account, id, register], previous) => {
  const [previousAccount, previousId, previousRegister] = previous
  if (account !== previousAccount || id !== previousId) {
    snapshot.value = null
    if (register === previousRegister) return
  }
  if (register?.loading || register?.error) return
  snapshot.value = register?.id === id ? register.customsTotals : null
}, { immediate: true, flush: 'sync' })

const rows = computed(() => {
  const totals = snapshot.value
  if (!totals?.shipments || !totals.parcels) return []

  const breakdown = counters.map(({ field, label }) => ({
    field, label, shipments: totals.shipments[field], parcels: totals.parcels[field]
  }))
  const isCount = value => Number.isInteger(value) && value >= 0
  if (!breakdown.every(row => isCount(row.shipments) && isCount(row.parcels))) return []

  const hasCount = row => row.shipments > 0 || row.parcels > 0
  if (!breakdown.some(row => row.field !== 'noDecision' && hasCount(row))) return []

  const outcomes = breakdown.slice(1)
  const shipmentsTotal = outcomes.reduce((sum, row) => sum + row.shipments, 0)
  const goodsTotal = outcomes.reduce((sum, row) => sum + row.parcels, 0)
  const totalsDiffer = shipmentsTotal !== goodsTotal
  const total = {
    field: 'total',
    label: totalsDiffer ? 'Всего посылок (товаров)' : 'Всего посылок',
    shipments: shipmentsTotal,
    parcels: goodsTotal
  }
  return [total, ...breakdown].filter(hasCount).map(row => ({
    ...row,
    showGoodsCount: totalsDiffer || row.shipments !== row.parcels
  }))
})
</script>

<template>
  <dl v-if="rows.length" class="register-customs-summary" aria-label="Таможенные показатели">
    <div v-for="row in rows" :key="row.field" class="register-customs-summary__row">
      <dt>{{ row.label }}</dt>
      <dd>{{ formatIntegerThousands(row.shipments) }}<template v-if="row.showGoodsCount">
        ({{ formatIntegerThousands(row.parcels) }})</template></dd>
    </div>
  </dl>
</template>

<style scoped>
.register-customs-summary {
  display: flex;
  flex-wrap: wrap;
  align-self: flex-start;
  gap: 0.25rem 1rem;
  max-width: 100%;
  margin: 0;
  padding: 0.375rem 0.625rem;
  color: var(--action-icon-color);
  background: #fff;
  border: 1px solid #74777c;
  border-radius: 0.5rem;
}

.register-customs-summary__row {
  display: flex;
  align-items: baseline;
  gap: 0.375rem;
  min-width: 0;
}

.register-customs-summary dt {
  min-width: 0;
  overflow-wrap: anywhere;
}

.register-customs-summary dd {
  margin: 0;
  font-weight: 600;
  white-space: nowrap;
}
</style>
