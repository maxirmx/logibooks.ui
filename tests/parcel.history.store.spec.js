/* @vitest-environment jsdom */
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useParcelHistoryStore } from '@/stores/parcel.history.store.js'

const get = vi.hoisted(() => vi.fn())
vi.mock('@/helpers/fetch.wrapper.js', () => ({ fetchWrapper: { get } }))
vi.mock('@/helpers/config.js', () => ({ apiUrl: '/api' }))
const page = id => ({
  items: [{ id }], pagination: { totalCount: id },
  filterOptions: { users: [{ userId: id }], reasons: ['event-' + id] }
})

describe('parcel history store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    get.mockReset()
  })

  it.each([
    [{ shk: '00000-AbC', postingNumber: 'other' }, '00000-AbC'],
    [{ shk: null, postingNumber: '0000-POST' }, '0000-POST'],
    [{ shk: null, postingNumber: null }, '']
  ])('reads the parcel number from the existing detail endpoint', async (parcel, expected) => {
    get.mockResolvedValue(parcel)
    const controller = new window.AbortController()
    const store = useParcelHistoryStore()
    expect(await store.getParcelNumber(42, { signal: controller.signal })).toBe(expected)
    expect(get).toHaveBeenCalledWith('/api/parcels/a/42', undefined, { signal: controller.signal })
  })

  it('propagates parcel-number failures to the page', async () => {
    const failure = new Error('parcel read failed')
    get.mockRejectedValue(failure)
    await expect(useParcelHistoryStore().getParcelNumber(42)).rejects.toBe(failure)
  })

  it('sends paging, sorting, filters and abort signal and stores the result', async () => {
    get.mockResolvedValue(page(3))
    const store = useParcelHistoryStore()
    const controller = new window.AbortController()
    await store.getHistory(42, {
      page: 2, pageSize: 25, sortBy: 'reason', sortOrder: 'asc',
      userId: 0, reason: 'wb-status-reported', signal: controller.signal
    })
    expect(get).toHaveBeenCalledWith(
      '/api/parcels/42/history?page=2&pageSize=25&sortBy=reason&sortOrder=asc&userId=0&reason=wb-status-reported',
      undefined, { signal: controller.signal }
    )
    expect(store.items).toEqual([{ id: 3 }])
    expect(store.totalCount).toBe(3)
    expect(store.userOptions).toEqual([{ userId: 3 }])
    expect(store.reasonOptions).toEqual(['event-3'])
    expect(store.loading).toBe(false)
  })

  it('propagates failure and clears prior results without presenting an alert', async () => {
    const store = useParcelHistoryStore()
    const failure = new Error('transport failed')
    get.mockResolvedValueOnce(page(3)).mockRejectedValueOnce(failure)
    await store.getHistory(42)
    await expect(store.getHistory(42)).rejects.toBe(failure)
    expect(get.mock.calls[0][0]).toBe('/api/parcels/42/history?page=1&pageSize=50&sortBy=changedAt&sortOrder=desc')
    expect(store.items).toEqual([])
    expect(store.userOptions).toEqual([])
    expect(store.reasonOptions).toEqual([])
    expect(store.totalCount).toBe(0)
    expect(store.error).toBe(failure)
    expect(store.loading).toBe(false)
  })

  it.each(['resolve', 'reject'])('ignores a superseded request that later %ss', async outcome => {
    let finish
    get.mockImplementationOnce(() => new Promise((resolve, reject) => {
      finish = outcome === 'resolve' ? resolve : reject
    })).mockResolvedValueOnce(page(2))
    const store = useParcelHistoryStore()
    const first = store.getHistory(1)
    const observed = first.catch(error => error)
    await store.getHistory(2)
    finish(outcome === 'resolve' ? page(1) : new Error('old failure'))
    await observed
    expect(store.items).toEqual([{ id: 2 }])
    expect(store.error).toBeNull()
    expect(store.loading).toBe(false)
  })

  it.each(['reset', 'abort'])('does not repopulate invalidated history after %s', async mode => {
    let finish
    get.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    const controller = new window.AbortController()
    const store = useParcelHistoryStore()
    const pending = store.getHistory(1, { signal: controller.signal })
    if (mode === 'reset') store.reset()
    else controller.abort()
    finish(page(1))
    await pending
    expect(store.items).toEqual([])
    expect(store.loading).toBe(false)
  })
})
