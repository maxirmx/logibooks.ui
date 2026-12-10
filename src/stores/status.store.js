// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application 

import { defineStore } from 'pinia'
import { ref } from 'vue'
import { fetchWrapper } from '@/helpers/fetch.wrapper.js'
import { apiUrl } from '@/helpers/config.js'

const baseUrl = `${apiUrl}/status`

export const useStatusStore = defineStore('status', () => {
  const coreVersion = ref('')
  const dbVersion = ref('')
  const exchangeRates = ref([])
  const eurUzs = ref(null)
  const eurTjs = ref(null)

  async function fetchStatus() {
    coreVersion.value = undefined
    dbVersion.value = undefined
    exchangeRates.value = []
    eurUzs.value = null
    eurTjs.value = null
    const res = await fetchWrapper.get(`${baseUrl}/status`)
    coreVersion.value = res.appVersion
    dbVersion.value = res.dbVersion
    exchangeRates.value = Array.isArray(res.exchangeRates?.rates) ? res.exchangeRates.rates : []
    eurUzs.value = res.exchangeRates?.eurUzs ?? null
    eurTjs.value = res.exchangeRates?.eurTjs ?? null
  }

  async function fetchAltaStatus(signal) {
    const snapshot = await fetchWrapper.get(`${baseUrl}/alta`, undefined, { signal })
    if (typeof snapshot?.online !== 'boolean' && snapshot?.online !== null) {
      throw new Error('The server returned an invalid Alta synchronization status')
    }
    return snapshot.online
  }

  return { coreVersion, dbVersion, exchangeRates, eurUzs, eurTjs, fetchStatus, fetchAltaStatus }
})
