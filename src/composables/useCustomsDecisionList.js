// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { reportError } from '@/helpers/error.helpers.js'
import { useAlertStore } from '@/stores/alert.store.js'
import { useCustomsReportsStore } from '@/stores/customs.reports.store.js'

const DESCRIPTION_WIDTH = '360px'
// Zero-percent widths keep surplus table space out of compact columns.
const allHeaders = [
  { title: 'Номер записи', key: 'id', align: 'start', width: '72px' },
  { title: 'Номер отправления', key: 'parcelNumber', align: 'start', width: '140px' },
  { title: 'Результат обработки', key: 'processingResult', align: 'start', minWidth: '180px' },
//  { title: 'УИН', key: 'uin', align: 'start', width: '160px' },
  { title: 'ДТЭГ/ПТДЭГ', key: 'dTag', align: 'start', width: '216px' },
//  { title: 'Мастер накладная', key: 'masterInvoice', align: 'start', width: '150px' },
  { title: 'Получатель', key: 'recipient', align: 'start', width: '0%', minWidth: '164px', maxWidth: '164px' },
  { title: 'Описание', key: 'description', align: 'start', width: DESCRIPTION_WIDTH, minWidth: DESCRIPTION_WIDTH },
  { title: 'Код ТНВЭД', secondaryTitle: 'Предшествующий', key: 'tnVed', align: 'start', width: '150px' },
  { title: 'Количество', key: 'quantity', align: 'end', width: '90px' },
  { title: 'Вес', key: 'totalWeight', align: 'end', width: '130px' },
  { title: 'Стоимость', key: 'totalCost', align: 'end', width: '140px' },
//  { title: 'Пред. месяц', key: 'previousMonthValueOrWeight', align: 'start' },
//  { title: 'Пошлины, налоги', key: 'customsDutiesAndTaxes', align: 'start' },
//  { title: 'Сборы', key: 'customsFees', align: 'start' },
//  { title: 'Запреты и ограничения',  key: 'prohibitionsAndRestrictions', align: 'start', width: '220px' },
//  { title: 'ID резервирования', key: 'customsPaymentReservationId', align: 'start' },
  { title: 'Дата и время', key: 'dateTime', align: 'start', width: '0%', minWidth: '112px', maxWidth: '112px' },
  { title: 'Комментарии', key: 'comments', align: 'start', width: '250px' },
  { title: 'Источник', key: 'source', align: 'start', sortable: false }
]

export function useCustomsDecisionHeaders(columns, sortBy, defaultSort) {
  const visibleKeys = computed(() => {
    const keys = columns.value
    return Array.isArray(keys) && keys.length > 0 ? new Set(keys) : null
  })

  watch(columns, () => {
    const keys = visibleKeys.value
    const sortKey = sortBy.value[0]?.key
    if (keys && sortKey && sortKey !== 'rowNumber' && !keys.has(sortKey)) {
      sortBy.value = [{ ...defaultSort }]
    }
  })

  return computed(() => {
    const keys = visibleKeys.value
    return keys ? allHeaders.filter(header => keys.has(header.key)) : allHeaders
  })
}

export function useCustomsDecisionOps(scopeSources, onScopeChange) {
  const store = useCustomsReportsStore()
  const { accountVersion } = storeToRefs(store)
  const alerts = useAlertStore()
  const scope = ref(0)
  const isMounted = ref(true)
  let opsLoad = null
  let opsAlertId

  function dismissOpsAlert() {
    if (opsAlertId === undefined) return
    alerts.dismiss(opsAlertId)
    opsAlertId = undefined
  }

  watch([...scopeSources, accountVersion], () => {
    scope.value++
    dismissOpsAlert()
    onScopeChange()
  }, { flush: 'sync' })

  onBeforeUnmount(() => {
    isMounted.value = false
    dismissOpsAlert()
  })

  async function loadDecisionOps() {
    const version = accountVersion.value
    if (opsLoad?.version === version) {
      opsLoad.scope = scope.value
      return
    }
    const load = { version, scope: scope.value }
    opsLoad = load
    const isCurrent = () => isMounted.value && load.scope === scope.value

    try {
      await store.ensureOpsLoaded()
      if (isCurrent()) dismissOpsAlert()
    } catch (error) {
      if (isCurrent()) {
        opsAlertId = alerts.error(error, { fallback: 'Не удалось загрузить справочники решений о выпуске' })
      } else {
        reportError(error, { context: 'customs decision metadata after its scope changed' })
      }
    } finally {
      if (opsLoad === load) opsLoad = null
    }
  }

  return { accountVersion, scope, isMounted, loadDecisionOps }
}
