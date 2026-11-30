// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { SupersededReportsRequestError, useCustomsReportsStore } from '@/stores/customs.reports.store.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { fetchWrapper } from '@/helpers/fetch.wrapper.js'

vi.mock('@/helpers/fetch.wrapper.js', () => ({
  fetchWrapper: {
    postFile: vi.fn(),
    get: vi.fn(),
    delete: vi.fn()
  }
}))

vi.mock('@/helpers/config.js', () => ({
  apiUrl: 'http://localhost:8080/api'
}))

describe('customs.reports.store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.resetAllMocks()
  })

  it('coalesces and caches decision metadata for the current account', async () => {
    const store = useCustomsReportsStore()
    const decisionSources = [{ value: 0, name: 'Отчёт о выпуске' }]
    const decisionBadges = [{ value: 'decUpdated', name: 'Обновлено' }]
    fetchWrapper.get.mockResolvedValue({ decisionSources, decisionBadges })

    await Promise.all([store.ensureOpsLoaded(), store.ensureOpsLoaded()])
    await store.ensureOpsLoaded()

    expect(fetchWrapper.get).toHaveBeenCalledExactlyOnceWith('http://localhost:8080/api/customsreports/ops')
    expect(store.decisionSources).toEqual(decisionSources)
    expect(store.decisionBadges).toEqual(decisionBadges)
  })

  it.each([
    [{ value: '0', name: 'Отчёт' }]
  ])('rejects invalid decision source metadata and allows retry (%j)', async (decisionSources) => {
    const store = useCustomsReportsStore()
    const validSources = [{ value: 0, name: 'Отчёт о выпуске' }]
    fetchWrapper.get.mockResolvedValueOnce({ decisionSources }).mockResolvedValueOnce({ decisionSources: validSources })

    await expect(store.ensureOpsLoaded()).rejects.toThrow('Сервер вернул некорректный справочник')
    expect(store.decisionSources).toBeNull()
    await store.ensureOpsLoaded()
    expect(store.decisionSources).toEqual(validSources)
    expect(store.decisionBadges).toEqual([])
  })

  it.each([
    { decisionBadges: null },
    { decisionBadges: [null] },
    { decisionBadges: [{ value: 0, name: 'Отметка' }] },
    { decisionBadges: [{ value: ' ', name: 'Отметка' }] },
    { decisionBadges: [{ value: 'decUpdated' }] },
    { decisionBadges: [{ value: 'decUpdated', name: ' ' }] }
  ])('rejects malformed badge metadata without publishing sources and retries (%j)', async (badOps) => {
    const store = useCustomsReportsStore()
    const decisionSources = [{ value: 0, name: 'Отчёт о выпуске' }]
    const decisionBadges = [{ value: 'decRestored', name: 'Восстановлено' }]
    fetchWrapper.get.mockResolvedValueOnce({ decisionSources, ...badOps })
      .mockResolvedValueOnce({ decisionSources, decisionBadges })

    await expect(store.ensureOpsLoaded()).rejects.toThrow('Сервер вернул некорректный справочник отметок решений')
    expect(store.decisionSources).toBeNull()
    expect(store.decisionBadges).toBeNull()
    await store.ensureOpsLoaded()
    expect(store.decisionSources).toEqual(decisionSources)
    expect(store.decisionBadges).toEqual(decisionBadges)
  })

  it('ignores old ops data and keeps the new request in flight after account changes', async () => {
    const authStore = useAuthStore()
    authStore.user = { id: 1 }
    const store = useCustomsReportsStore()
    let resolveOld
    let resolveNew
    fetchWrapper.get
      .mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve }))
      .mockImplementationOnce(() => new Promise(resolve => { resolveNew = resolve }))

    const oldRequest = store.ensureOpsLoaded()
    authStore.user = { id: 2 }
    const newRequest = store.ensureOpsLoaded()
    resolveOld({
      decisionSources: [{ value: 0, name: 'Старый источник' }],
      decisionBadges: [{ value: 'decUpdated', name: 'Старая отметка' }]
    })
    await oldRequest
    expect(store.decisionSources).toBeNull()
    expect(store.decisionBadges).toBeNull()

    const coalesced = store.ensureOpsLoaded()
    const decisionSources = [{ value: 0, name: 'Отчёт о выпуске' }]
    const decisionBadges = [{ value: 'decUpdated', name: 'Обновлено' }]
    resolveNew({ decisionSources, decisionBadges })
    await Promise.all([newRequest, coalesced])
    expect(fetchWrapper.get).toHaveBeenCalledTimes(2)
    expect(store.decisionSources).toEqual(decisionSources)
    expect(store.decisionBadges).toEqual(decisionBadges)
  })

  it('uploads file using fetchWrapper.postFile', async () => {
    const store = useCustomsReportsStore()
    const file = new File(['content'], 'dec.xlsx', { type: 'application/vnd.ms-excel' })
    const response = { success: true }
    fetchWrapper.postFile.mockResolvedValue(response)

    const promise = store.upload(file)
    expect(store.loading).toBe(true)
    await expect(promise).resolves.toBe(response)

    expect(fetchWrapper.postFile).toHaveBeenCalledTimes(1)
    const [url, formData] = fetchWrapper.postFile.mock.calls[0]
    expect(url).toBe('http://localhost:8080/api/customsreports/upload-report')
    expect(formData).toBeInstanceOf(FormData)
    expect(formData.get('file')).toBe(file)
    expect(store.loading).toBe(false)
    expect(store.error).toBeNull()
  })

  it('stores error and rethrows when upload fails', async () => {
    const store = useCustomsReportsStore()
    const file = new File(['bad'], 'dec.xlsx')
    const error = new Error('upload failed')
    fetchWrapper.postFile.mockRejectedValue(error)

    await expect(store.upload(file)).rejects.toThrow('upload failed')
    expect(store.error).toBe(error)
    expect(store.loading).toBe(false)
  })

  it('includes search when fetching reports', async () => {
    const authStore = useAuthStore()
    authStore.uploadcustomsreports_page = 2
    authStore.uploadcustomsreports_per_page = 50
    authStore.uploadcustomsreports_sort_by = [{ key: 'errorCount', order: 'desc' }]
    authStore.uploadcustomsreports_search = 'MASTER-001'

    const store = useCustomsReportsStore()
    fetchWrapper.get.mockResolvedValue({ items: [], pagination: { totalCount: 0 } })

    await store.getReports()

    expect(fetchWrapper.get).toHaveBeenCalledWith(
      'http://localhost:8080/api/customsreports?page=2&pageSize=50&sortBy=errorCount&sortOrder=desc&search=MASTER-001'
    )
  })

  it('uses empty report fallbacks when paged response is null', async () => {
    const store = useCustomsReportsStore()
    fetchWrapper.get.mockResolvedValue(null)

    await store.getReports()

    expect(store.reports).toEqual([])
    expect(store.reportsTotalCount).toBe(0)
    expect(store.reportsHasNextPage).toBe(false)
    expect(store.reportsHasPreviousPage).toBe(false)
  })

  it('does not publish errors or clear loading when the delete refresh is superseded', async () => {
    const store = useCustomsReportsStore()
    const refreshStarted = Promise.withResolvers()
    const refresh = Promise.withResolvers()
    const current = Promise.withResolvers()
    fetchWrapper.delete.mockResolvedValueOnce(undefined)
    fetchWrapper.get.mockImplementationOnce(() => {
      refreshStarted.resolve()
      return refresh.promise
    }).mockReturnValueOnce(current.promise)

    await store.remove(1)
    const deleting = store.getReports()
    await refreshStarted.promise
    const loading = store.getReports()
    const error = new Error('Delete refresh failed')
    refresh.reject(error)
    await expect(deleting).rejects.toBeInstanceOf(SupersededReportsRequestError)
    await expect(deleting).rejects.toHaveProperty('cause', error)
    expect(store.error).toBeNull()
    expect(store.loading).toBe(true)

    current.resolve({ items: [{ id: 2 }] })
    await loading
    expect(store.reports).toEqual([{ id: 2 }])
    expect(store.loading).toBe(false)
  })

  it('stores error when getReports fails', async () => {
    const store = useCustomsReportsStore()
    const error = new Error('fetch failed')
    fetchWrapper.get.mockRejectedValue(error)

    const promise = store.getReports()
    expect(store.loading).toBe(true)
    await expect(promise).rejects.toBe(error)

    expect(store.error).toBe(error)
    expect(store.reports).toEqual([])
    expect(store.reportsTotalCount).toBe(0)
    expect(store.loading).toBe(false)
  })

  it('remove propagates 404 error and sets error', async () => {
    const err = { status: 404, message: 'Not found' }
    fetchWrapper.delete.mockRejectedValue(err)

    const store = useCustomsReportsStore()

    await expect(store.remove(999)).rejects.toEqual(err)
    expect(fetchWrapper.delete).toHaveBeenCalledWith('http://localhost:8080/api/customsreports/999')
    expect(store.loading).toBe(false)
    expect(store.error).toEqual(err)
  })

  it('includes search when fetching report rows', async () => {
    const authStore = useAuthStore()
    authStore.customsdecisions_page = 3
    authStore.customsdecisions_per_page = 25
    authStore.customsdecisions_sort_by = [{ key: 'uin', order: 'desc' }]
    authStore.customsdecisions_search = 'UIN-001'

    const store = useCustomsReportsStore()
    fetchWrapper.get.mockResolvedValue({ items: [], pagination: { totalCount: 0 } })

    await store.getDecisions(5)

    expect(fetchWrapper.get).toHaveBeenCalledWith(
      'http://localhost:8080/api/customsreports/5/decisions?page=3&pageSize=25&sortBy=uin&sortOrder=desc&search=UIN-001'
    )
  })

  it('uses empty row fallbacks when paged response is null', async () => {
    const store = useCustomsReportsStore()
    fetchWrapper.get.mockResolvedValue(null)

    await store.getDecisions(10)

    expect(store.decisions).toEqual([])
    expect(store.decisionsTotalCount).toBe(0)
    expect(store.decisionsHasNextPage).toBe(false)
    expect(store.decisionsHasPreviousPage).toBe(false)
    expect(store.decisionsColumns).toEqual([])
    expect(store.decisionsCustomsProcedure).toBeNull()
  })

  it('passes the exact decision to follow to the report endpoint', async () => {
    const response = { items: [{ id: 41 }], pagination: { currentPage: 3, totalCount: 41 } }
    fetchWrapper.get.mockResolvedValue(response)
    const store = useCustomsReportsStore()

    await expect(store.getDecisions(10, { followDecisionId: 41 })).resolves.toEqual(response)
    const url = new URL(fetchWrapper.get.mock.calls[0][0])
    expect(url.pathname).toBe('/api/customsreports/10/decisions')
    expect(url.searchParams.get('followDecisionId')).toBe('41')
    expect(store.decisions).toEqual([{ id: 41 }])
  })

  it.each(['getReports'])('discards late data from the previous account for %s', async (load) => {
    const auth = useAuthStore()
    auth.user = { id: 1 }
    const store = useCustomsReportsStore()
    let resolve
    fetchWrapper.get.mockImplementationOnce(() => new Promise(done => { resolve = done }))
    const loading = store[load](5)
    auth.user = { id: 2 }
    resolve({ items: [{ id: 5, uploadedByUserName: 'Previous account' }] })

    await expect(loading).resolves.toBeUndefined()
    expect(store.reports).toEqual([])
    expect(store.decisions).toEqual([])
  })

  it.each(['upload', 'remove'])('keeps stale %s failures out of the active account state', async (method) => {
    const auth = useAuthStore()
    auth.user = { id: 1 }
    const store = useCustomsReportsStore()
    const error = new Error('Previous account')
    fetchWrapper.get.mockRejectedValueOnce(error)
    fetchWrapper.postFile.mockRejectedValueOnce(error)
    fetchWrapper.delete.mockRejectedValueOnce(error)
    const pending = store[method](method === 'upload' ? new File(['file'], 'report.xlsx') : 5)
    auth.user = { id: 2 }
    if (method === 'getReports') {
      await expect(pending).rejects.toBeInstanceOf(SupersededReportsRequestError)
      await expect(pending).rejects.toHaveProperty('cause', error)
    } else {
      await expect(pending).rejects.toBe(error)
    }
    expect(store.error).toBeNull()
    expect(store.loading).toBe(false)
  })

  it('clears the previous report immediately and discards its response before the next load starts', async () => {
    const store = useCustomsReportsStore()
    const oldResponse = {
      items: [{ id: 50 }], columns: ['parcelNumber'], customsProcedure: 'ИМ 40',
      pagination: { totalCount: 2, hasNextPage: true, hasPreviousPage: true }
    }
    fetchWrapper.get.mockResolvedValueOnce(oldResponse)
    await store.getDecisions(5)

    const { promise, resolve } = Promise.withResolvers()
    fetchWrapper.get.mockReturnValueOnce(promise)
    const pending = store.getDecisions(5)
    expect(store.decisionsLoading).toBe(true)
    store.resetDecisions()
    expect(store.decisions).toEqual([])
    expect(store.decisionsColumns).toEqual([])
    expect(store.decisionsCustomsProcedure).toBeNull()
    expect(store.decisionsTotalCount).toBe(0)
    expect(store.decisionsHasNextPage).toBe(false)
    expect(store.decisionsHasPreviousPage).toBe(false)
    expect(store.decisionsLoading).toBe(false)

    resolve(oldResponse)
    await expect(pending).resolves.toBeUndefined()
    expect(store.decisions).toEqual([])
    expect(store.decisionsCustomsProcedure).toBeNull()
  })

  it('keeps the active loading state when an older request rejects', async () => {
    const store = useCustomsReportsStore()
    const old = Promise.withResolvers()
    const current = Promise.withResolvers()
    fetchWrapper.get.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise)
    const oldLoad = store.getDecisions(5)
    const currentLoad = store.getDecisions(6)
    const staleError = new Error('Previous report')
    old.reject(staleError)
    await expect(oldLoad).rejects.toBe(staleError)
    expect(store.error).toBeNull()
    expect(store.decisionsLoading).toBe(true)

    current.resolve({ items: [{ id: 60 }] })
    await currentLoad
    expect(store.decisions).toEqual([{ id: 60 }])
    expect(store.decisionsLoading).toBe(false)
  })

  it('stores error when getDecisions fails', async () => {
    const store = useCustomsReportsStore()
    store.decisionsColumns = ['id', 'parcelNumber']
    store.decisionsCustomsProcedure = 'ЭК 10'
    const error = new Error('fetch rows failed')
    fetchWrapper.get.mockRejectedValue(error)

    const promise = store.getDecisions(10)
    expect(store.loading).toBe(true)
    await expect(promise).rejects.toBe(error)

    expect(store.error).toBe(error)
    expect(store.decisions).toEqual([])
    expect(store.decisionsColumns).toEqual([])
    expect(store.decisionsCustomsProcedure).toBeNull()
    expect(store.loading).toBe(false)
  })
})
