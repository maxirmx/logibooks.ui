// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { computed, onBeforeUnmount, ref, toValue, watch } from 'vue'
import { useCompaniesStore } from '@/stores/companies.store.js'
import { useAlertStore } from '@/stores/alert.store.js'
import { reportError } from '@/helpers/error.helpers.js'
import { WBR_COMPANY_ID, WBRN_REGISTER_ID } from '@/helpers/company.constants.js'
import { CUSTOMS_PROCEDURE_EXPORT, normalizeCustomsProcedureCode } from '@/helpers/customs.procedure.helpers.js'

export const WB_STATUS_ACTION_TEXT = 'Синхронизировать статус'

export function useWbSyncCompanyFlag({ register, registerId, ready }) {
  const companies = useCompaniesStore()
  const alerts = useAlertStore()
  const visible = ref(false)
  let active = true
  let version = 0
  let notificationId = null

  const scope = computed(() => {
    const current = toValue(register)
    const otherCompanyId = Number(current?.theOtherCompanyId)
    if (!toValue(ready) || !current?.id ||
        Number(current.id) !== Number(toValue(registerId)) ||
        !Number.isInteger(otherCompanyId) || otherCompanyId <= 0) return null
    return String(current.id) + ':' + otherCompanyId
  })

  function dismissNotification() {
    if (notificationId != null) alerts.dismiss(notificationId)
    notificationId = null
  }

  watch(scope, async key => {
    const requestVersion = ++version
    visible.value = false
    dismissNotification()
    if (!key) return
    const otherCompanyId = Number(toValue(register).theOtherCompanyId)
    try {
      const list = await companies.fetchList()
      if (!active || version !== requestVersion || scope.value !== key) return
      visible.value = list.find(company => Number(company.id) === otherCompanyId)?.wbSync === true
    } catch (error) {
      reportError(error, { context: 'WB synchronization company lookup' })
      if (active && version === requestVersion && scope.value === key) {
        notificationId = alerts.error(error, { fallback: 'Не удалось загрузить настройки синхронизации с ООО "РВБ"' })
      }
    }
  }, { immediate: true, flush: 'sync' })

  onBeforeUnmount(() => {
    active = false
    ++version
    dismissNotification()
  })

  return visible
}

export function useWbSyncAvailability({ register, registerId, ready, isAdmin, companyWbSync }) {
  const eligible = computed(() => {
    const current = toValue(register)
    return Boolean(toValue(ready) && toValue(isAdmin) && current?.id &&
      Number(current.id) === Number(toValue(registerId)) &&
      Number(current.companyId) === WBR_COMPANY_ID &&
      Number(current.registerType) === WBRN_REGISTER_ID &&
      normalizeCustomsProcedureCode(current.customsProcedureCode) === CUSTOMS_PROCEDURE_EXPORT)
  })
  const companyEnabled = companyWbSync ?? useWbSyncCompanyFlag({ register, registerId, ready: eligible })
  return computed(() => eligible.value && toValue(companyEnabled))
}
