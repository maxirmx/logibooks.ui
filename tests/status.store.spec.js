// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { useStatusStore } from '@/stores/status.store.js'
import { fetchWrapper } from '@/helpers/fetch.wrapper.js'
import { apiUrl } from '@/helpers/config.js'

vi.mock('@/helpers/fetch.wrapper.js', () => ({
  fetchWrapper: {
    get: vi.fn()
  }
}))

vi.mock('@/helpers/config.js', () => ({
  apiUrl: 'http://localhost:8080/api'
}))

describe('status store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('fetchStatus sets versions and exchange rates from API', async () => {
    fetchWrapper.get.mockResolvedValue({
      appVersion: '1.2.3',
      dbVersion: '20240624',
      exchangeRates: {
        rates: [
          { alphabeticCode: 'USD', rate: 92.12, date: '2024-06-24' },
          { alphabeticCode: 'EUR', rate: 101.98, date: '2024-06-24' },
          { alphabeticCode: 'TJS', rate: 84.8238, units: 10, date: '2024-06-24' }
        ],
        eurUzs: {
          baseAlphabeticCode: 'EUR',
          quoteAlphabeticCode: 'UZS',
          rate: 15586.1234,
          date: '2024-06-24'
        },
        eurTjs: {
          baseAlphabeticCode: 'EUR',
          quoteAlphabeticCode: 'TJS',
          rate: 12.0234,
          date: '2024-06-24'
        }
      }
    })

    const store = useStatusStore()
    await store.fetchStatus()

    expect(fetchWrapper.get).toHaveBeenCalledWith(`${apiUrl}/status/status`)
    expect(store.coreVersion).toBe('1.2.3')
    expect(store.dbVersion).toBe('20240624')
    expect(store.exchangeRates).toEqual([
      { alphabeticCode: 'USD', rate: 92.12, date: '2024-06-24' },
      { alphabeticCode: 'EUR', rate: 101.98, date: '2024-06-24' },
      { alphabeticCode: 'TJS', rate: 84.8238, units: 10, date: '2024-06-24' }
    ])
    expect(store.eurUzs).toEqual({
      baseAlphabeticCode: 'EUR',
      quoteAlphabeticCode: 'UZS',
      rate: 15586.1234,
      date: '2024-06-24'
    })
    expect(store.eurTjs).toEqual({
      baseAlphabeticCode: 'EUR',
      quoteAlphabeticCode: 'TJS',
      rate: 12.0234,
      date: '2024-06-24'
    })
  })

  it.each([null, true, false])('reads Alta state %s with the supplied cancellation signal', async (online) => {
    const { signal } = new globalThis.AbortController()
    fetchWrapper.get.mockResolvedValue({ online })
    await expect(useStatusStore().fetchAltaStatus(signal)).resolves.toBe(online)
    expect(fetchWrapper.get).toHaveBeenCalledWith(`${apiUrl}/status/alta`, undefined, { signal })
  })

  it.each([null, undefined, {}, { online: undefined }, { online: 'false' }, { online: 0 }])(
    'rejects malformed Alta snapshot %j', async (snapshot) => {
      fetchWrapper.get.mockResolvedValueOnce(snapshot)
      await expect(useStatusStore().fetchAltaStatus()).rejects.toThrow('invalid Alta synchronization status')
    }
  )

  it('rejects malformed or unavailable Alta snapshots', async () => {
    const store = useStatusStore()
    const error = new Error('test network error')
    fetchWrapper.get.mockResolvedValueOnce({ online: 'false' }).mockRejectedValueOnce(error)
    await expect(store.fetchAltaStatus()).rejects.toThrow('invalid Alta synchronization status')
    await expect(store.fetchAltaStatus()).rejects.toBe(error)
  })

})
