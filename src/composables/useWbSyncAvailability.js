// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { computed, onBeforeUnmount, ref, toValue, watch } from 'vue'
import { useCompaniesStore } from '@/stores/companies.store.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { getErrorMessage, reportError } from '@/helpers/error.helpers.js'
import router from '@/router'
import { LOGIN_REQUIRED_MESSAGE, recoverPageLoad } from '@/helpers/login.navigation.js'
import { WBR_COMPANY_ID, WBRN_REGISTER_ID } from '@/helpers/company.constants.js'
import { CUSTOMS_PROCEDURE_EXPORT, normalizeCustomsProcedureCode } from '@/helpers/customs.procedure.helpers.js'

export const WB_STATUS_ACTION_TEXT = 'Синхронизировать статус'

export function useWbSyncCompanyFlag({ register, registerId, ready }) {
  const companies = useCompaniesStore()
  const auth = useAuthStore()
  const visible = ref(false)
  let active = true
  let version = 0

  const scope = computed(() => {
    const current = toValue(register)
    const otherCompanyId = Number(current?.theOtherCompanyId)
    if (!toValue(ready) || !current?.id ||
        Number(current.id) !== Number(toValue(registerId)) ||
        !Number.isInteger(otherCompanyId) || otherCompanyId <= 0) return null
    return String(current.id) + ':' + otherCompanyId
  })

  watch(scope, async key => {
    const requestVersion = ++version
    visible.value = false
    if (!key) return
    const requestUser = auth.user
    const otherCompanyId = Number(toValue(register).theOtherCompanyId)
    try {
      const list = await companies.fetchList()
      if (!active || version !== requestVersion || scope.value !== key || auth.user !== requestUser) return
      visible.value = list.find(company => Number(company.id) === otherCompanyId)?.wbSync === true
    } catch (error) {
      if (active && version === requestVersion && scope.value === key && auth.user === requestUser) {
        const unauthorized = (error?.status ?? error?.response?.status) === 401
        const fallback = 'Не удалось загрузить настройки синхронизации с ООО "РВБ"'
        const message = unauthorized ? LOGIN_REQUIRED_MESSAGE : getErrorMessage(error, fallback)
        await recoverPageLoad(router, error, fallback, {
          diagnosticContext: 'WB synchronization company lookup recovery',
          // fetchWrapper supplies a bare status when the server has no useful explanation.
          message: /^Ошибка \d{3}$/.test(message) ? fallback : message
        })
        return
      }
      reportError(error, { context: 'WB synchronization company lookup' })
    }
  }, { immediate: true, flush: 'sync' })

  onBeforeUnmount(() => {
    active = false
    ++version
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
