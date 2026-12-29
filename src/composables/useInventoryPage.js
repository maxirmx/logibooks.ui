// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { computed, ref, shallowRef, watch } from 'vue'
import { listField, pageField } from '@/helpers/list.state.helpers.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { apiUrl } from '@/helpers/config.js'
import { fetchWrapper } from '@/helpers/fetch.wrapper.js'
import { recoverPageLoad } from '@/helpers/login.navigation.js'
import { itemsPerPageOptions } from '@/helpers/items.per.page.js'
import router from '@/router'

const sizes = itemsPerPageOptions.filter(option => option.value > 0)
const kg = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
export const weight = value => value == null ? '—' : kg.format(value)

export function inventoryPageFields(headers, size, key, order) {
  return {
    page: pageField(),
    filterKey: listField(''),
    pageSize: listField(size, value => sizes.some(option => option.value === value)),
    sortBy: listField([{ key, order }], value =>
      Array.isArray(value) && value.length === 1 &&
      headers.some(h => h.sortable !== false && h.key === value[0]?.key) &&
      ['asc', 'desc'].includes(value[0].order))
  }
}

export function useInventoryPage(path, filters, { page: savedPage, pageSize, filterKey }, invalidate, documentId) {
  const auth = useAuthStore()
  const data = shallowRef(null)
  const loading = ref(false)
  const revision = ref(0)
  const page = computed({
    get: () => savedPage.value,
    set(value) {
      savedPage.value = value
      revision.value++
    }
  })
  const footer = computed(() => ({
    page: page.value,
    maxPage: data.value?.pagination.totalPages,
    totalCount: data.value?.pagination.totalCount,
    itemsPerPage: pageSize.value,
    itemsPerPageOptions: sizes,
    loading: loading.value
  }))
  // A refresh during debounce or a collapsed batch can restore a page for an older query.
  watch([filters, pageSize], ([criteria, size]) => {
    const key = JSON.stringify([criteria, size])
    if (filterKey.value !== key) {
      savedPage.value = 1
      filterKey.value = key
    }
  }, { immediate: true, flush: 'sync' })
  const warehouseScope = computed(() => {
    if (!auth.isWhManagerPlus) return null
    return auth.isShiftLeadPlus ? 'all' : JSON.stringify(auth.user?.warehouseIds ?? [])
  })
  watch([() => auth.user?.id, warehouseScope, filters, pageSize, revision], async ([userId, scope, criteria], previous, cleanup) => {
    // Retain the header and page count only while the same user has the same warehouse access.
    data.value = scope && userId === previous[0] && scope === previous[1] && data.value
      ? { ...data.value, items: [] } : null
    if (!scope) return
    const controller = new globalThis.AbortController()
    const { signal } = controller
    cleanup(() => controller.abort())
    loading.value = true
    try {
      const params = new URLSearchParams({ ...criteria, page: page.value, pageSize: pageSize.value })
      const response = await fetchWrapper.get(`${apiUrl}/inventory${path}?${params}`, undefined, { signal })
      if (signal.aborted) return
      if (invalidate && response.documentId !== documentId) {
        invalidate()
        return
      }
      // Remember a server correction without requesting the same page again.
      savedPage.value = response.pagination.currentPage
      data.value = response
    } catch (error) {
      // Changing the active page or leaving it cancels the previous request.
      if (signal.aborted) return
      if (invalidate && error.status === 404) {
        // The batch no longer qualifies. Re-read eligibility before showing any details.
        invalidate()
        return
      }
      await recoverPageLoad(router, error, 'Не удалось загрузить данные инвентаризации', {
        diagnosticContext: 'Inventory page load'
      })
    } finally {
      if (!signal.aborted) loading.value = false
    }
  }, { immediate: true })
  return { data, loading, page, pageSize, footer, refresh: () => { revision.value++ } }
}
