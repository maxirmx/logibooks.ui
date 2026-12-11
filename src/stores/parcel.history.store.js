// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { defineStore } from 'pinia'
import { ref } from 'vue'
import { apiUrl } from '@/helpers/config.js'
import { fetchWrapper } from '@/helpers/fetch.wrapper.js'

export const useParcelHistoryStore = defineStore('parcel-history', () => {
  const items = ref([])
  const totalCount = ref(0)
  const userOptions = ref([])
  const reasonOptions = ref([])
  const loading = ref(false)
  const error = ref(null)
  let latestRequestId = 0

  function reset() {
    latestRequestId += 1
    items.value = []
    totalCount.value = 0
    userOptions.value = []
    reasonOptions.value = []
    loading.value = false
    error.value = null
  }

  async function getParcelNumber(parcelId, { signal } = {}) {
    const parcel = await fetchWrapper.get(
      apiUrl + '/parcels/a/' + parcelId,
      undefined,
      { signal }
    )
    return parcel.shk || parcel.postingNumber || ''
  }

  async function getHistory(
    parcelId,
    {
      page = 1,
      pageSize = 50,
      sortBy = 'changedAt',
      sortOrder = 'desc',
      userId = null,
      reason = null,
      signal
    } = {}
  ) {
    const requestId = ++latestRequestId
    const current = () => requestId === latestRequestId && !signal?.aborted
    loading.value = true
    error.value = null

    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(pageSize),
      sortBy,
      sortOrder
    })
    if (userId !== null) params.set('userId', String(userId))
    if (reason) params.set('reason', reason)

    try {
      const result = await fetchWrapper.get(
        apiUrl + '/parcels/' + parcelId + '/history?' + params.toString(),
        undefined,
        { signal }
      )
      if (current()) {
        items.value = result.items
        totalCount.value = result.pagination.totalCount
        userOptions.value = result.filterOptions.users
        reasonOptions.value = result.filterOptions.reasons
      }
      return result
    } catch (failure) {
      if (current()) {
        items.value = []
        totalCount.value = 0
        userOptions.value = []
        reasonOptions.value = []
        error.value = failure
      }
      throw failure
    } finally {
      if (requestId === latestRequestId) loading.value = false
    }
  }

  return {
    items,
    totalCount,
    userOptions,
    reasonOptions,
    loading,
    error,
    getHistory,
    getParcelNumber,
    reset
  }
})
