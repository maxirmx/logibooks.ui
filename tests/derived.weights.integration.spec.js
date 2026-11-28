// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises } from '@vue/test-utils'
import { useParcelsStore } from '@/stores/parcels.store.js'
import { useRegistersStore } from '@/stores/registers.store.js'
import { useBoxesStore } from '@/stores/boxes.store.js'
import { fetchWrapper } from '@/helpers/fetch.wrapper.js'
import { createValidationState, pollValidation } from '@/helpers/register.actions.js'
afterEach(() => {
  vi.restoreAllMocks()
})

vi.mock('@/helpers/fetch.wrapper.js', () => ({ fetchWrapper: { get: vi.fn(), put: vi.fn(), post: vi.fn() } }))
vi.mock('@/helpers/config.js', () => ({ apiUrl: '/api' }))
vi.mock('@/stores/auth.store.js', () => ({ useAuthStore: () => ({ parcels_page: 1, parcels_per_page: 10, parcels_wh_page: 1, parcels_wh_per_page: 10 }) }))
const parcel = (extra = {}) => ({ id: 1, registerId: 12, weightKg: null, quantity: 1, adjustedWeightKg: .001, derivedTotalsPending: false, ...extra })
let register, row, box, fail
beforeEach(() => {
  setActivePinia(createPinia())
  vi.resetAllMocks()
  register = { id: 12, realWeightKg: 1, totalWeightKgToRelease: 3, derivedTotalsPending: false }
  row = parcel()
  box = { id: 5, registerId: 12, weightKg: 1, derivedTotalsPending: false }
  fail = null
  fetchWrapper.get.mockImplementation(async url => {
    if (fail) throw fail
    if (url.includes('/parcels/a/')) return { ...row }
    if (url.includes('/parcels?') || url.includes('/parcels/a?')) return { items: [{ ...row }], pagination: {} }
    if (url.includes('/boxes?')) return [{ ...box }]
    return { ...register }
  })
  fetchWrapper.put.mockResolvedValue(undefined)
  fetchWrapper.post.mockResolvedValue(undefined)
})

describe('server-owned derived weight projections', () => {
  it('keeps refreshed totals and takes page membership and pagination from a late list response', async () => {
    const registers = useRegistersStore()
    registers.items = [{ ...register }, { id: 99, realWeightKg: 4 }]
    registers.item = { ...register }
    fetchWrapper.get.mockResolvedValueOnce({ customsProcedures: [1], transportationTypes: [1], incoterms: [1] })
    await registers.getOps()

    registers.invalidateDerived(12)
    registers.invalidateDerived(99)
    let resolveList
    fetchWrapper.get.mockImplementationOnce(() => new Promise(resolve => { resolveList = resolve }))
    const loading = registers.getAll()
    await flushPromises()

    register = { ...register, realWeightKg: 2 }
    await registers.refreshDerived(12)
    register = { ...register, id: 99, realWeightKg: 5 }
    await registers.refreshDerived(99)
    resolveList({
      items: [{ id: 77, realWeightKg: 6 }, { id: 12, realWeightKg: 1, derivedTotalsPending: false }],
      pagination: { totalCount: 8, hasNextPage: true }
    })
    await loading

    expect(registers.items).toEqual([
      expect.objectContaining({ id: 77, realWeightKg: 6 }),
      expect.objectContaining({ id: 12, realWeightKg: 2, derivedTotalsPending: false })
    ])
    expect(registers.totalCount).toBe(8)
    expect(registers.hasNextPage).toBe(true)
  })

  it.each([[12, 13], [13, 12]])(
    'refreshes both cached registers after a parcel moves when %i completes before %i',
    async (first, second) => {
      const registers = useRegistersStore()
      const parcels = useParcelsStore()
      registers.items = [{ ...register }, { ...register, id: 13, realWeightKg: 2 }]
      parcels.item = parcel()
      row = parcel({ registerId: 13 })
      const finish = new Map()
      const get = fetchWrapper.get.getMockImplementation()
      fetchWrapper.get.mockImplementation(url => {
        const id = Number(url.split('/').at(-1))
        if (url === '/api/registers/' + id) {
          return new Promise(resolve => { finish.set(id, resolve) })
        }
        return get(url)
      })

      const saving = parcels.update(1, { registerId: 13 })
      await flushPromises()
      expect([...finish.keys()].sort()).toEqual([12, 13])
      finish.get(first)({ ...register, id: first, realWeightKg: 9 })
      await flushPromises()
      finish.get(second)({ ...register, id: second, realWeightKg: 9 })
      await saving

      expect(registers.items).toEqual([
        expect.objectContaining({ id: 12, realWeightKg: 9, derivedTotalsPending: false }),
        expect.objectContaining({ id: 13, realWeightKg: 9, derivedTotalsPending: false })
      ])
      expect(parcels.item.registerId).toBe(13)
    }
  )

  it('reloads after a terminal write even when a pre-terminal refresh is still in flight', async () => {
    const registers = useRegistersStore()
    registers.item = { ...register, hasReconciliationBatch: false }
    let finishOld
    fetchWrapper.get.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve }))
    const oldRefresh = registers.refreshDerived(12)
    await flushPromises()
    const terminalRefresh = registers.refreshDerived(12, { afterMutation: true })
    register = { ...register, hasReconciliationBatch: true, totalWeightKgToRelease: 9 }
    finishOld({ ...register, hasReconciliationBatch: false, totalWeightKgToRelease: 3 })
    await Promise.all([oldRefresh, terminalRefresh])
    expect(fetchWrapper.get.mock.calls.filter(([url]) => url === '/api/registers/12')).toHaveLength(2)
    expect(registers.item).toMatchObject({ hasReconciliationBatch: true, totalWeightKgToRelease: 9 })
  })

  it('recovers the current detail when its older read fails before the terminal reload finishes', async () => {
    const registers = useRegistersStore()
    fetchWrapper.get.mockResolvedValueOnce({ customsProcedures: [1], transportationTypes: [1], incoterms: [1] })
    await registers.getOps()
    let failDetail, finishRefresh
    fetchWrapper.get.mockReturnValueOnce(new Promise((resolve, reject) => { failDetail = reject }))
    const failure = new Error('Не удалось загрузить реестр 12')
    const oldDetail = expect(registers.getById(12)).rejects.toBe(failure)
    await flushPromises()
    fetchWrapper.get.mockReturnValueOnce(new Promise(resolve => { finishRefresh = resolve }))
    const refresh = registers.refreshDerived(12)
    await flushPromises()
    failDetail(failure)
    await oldDetail
    expect(registers.item.error).toBe(failure)
    finishRefresh({ ...register, realWeightKg: 2 })
    await refresh
    expect(registers.item).toMatchObject({ id: 12, realWeightKg: 2 })
    expect(registers.item.error).toBeUndefined()
  })

  it('leaves a newer list load in charge of its filters and pagination', async () => {
    const registers = useRegistersStore()
    registers.item = { ...register }
    registers.items = [{ ...register }]
    fetchWrapper.get.mockResolvedValueOnce({ customsProcedures: [1], transportationTypes: [1], incoterms: [1] })
    await registers.getOps()
    let finishRefresh, finishList
    fetchWrapper.get.mockReturnValueOnce(new Promise(resolve => { finishRefresh = resolve }))
    const refresh = registers.refreshDerived(12)
    await flushPromises()
    fetchWrapper.get.mockReturnValueOnce(new Promise(resolve => { finishList = resolve }))
    const newList = registers.getAll({ mode: 'modeWarehouse' })
    await flushPromises()
    finishRefresh({ ...register, realWeightKg: 2 })
    await refresh
    finishList({ items: [{ id: 99, realWeightKg: 3 }], pagination: { totalCount: 1, hasPreviousPage: true } })
    await newList
    expect(registers.items).toEqual([expect.objectContaining({ id: 99, realWeightKg: 3 })])
    expect(registers.hasPreviousPage).toBe(true)
  })

  it.each([false, true])(
    'keeps a refresh that finishes during a newer list load with subsequent invalidation %s',
    async invalidateAgain => {
      const registers = useRegistersStore()
      registers.item = { ...register }
      registers.items = [{ ...register }, { id: 99, realWeightKg: 4 }]
      fetchWrapper.get.mockResolvedValueOnce({ customsProcedures: [1], transportationTypes: [1], incoterms: [1] })
      await registers.getOps()

      let finishRefresh, finishList
      fetchWrapper.get.mockReturnValueOnce(new Promise(resolve => { finishRefresh = resolve }))
      const refresh = registers.refreshDerived(12, { afterMutation: true })
      await flushPromises()
      fetchWrapper.get.mockReturnValueOnce(new Promise(resolve => { finishList = resolve }))
      const list = registers.getAll()
      await flushPromises()

      finishRefresh({ ...register, realWeightKg: 9, hasPendingPassportChecks: false })
      await refresh
      expect(registers.items[0]).toMatchObject({ id: 12, realWeightKg: 1 })
      registers.applyPassportCheckState(12, { revision: 1, hasPendingPassportChecks: true })
      registers.patchRegisterCharges({ registerId: 12, customsFee: 7, customsDuty: 8 })
      if (invalidateAgain) registers.invalidateDerived(12)
      finishList({
        items: [{ id: 77, realWeightKg: 6 }, { ...register, derivedTotalsPending: true }],
        pagination: { totalCount: 8, hasNextPage: true }
      })
      await list

      expect(registers.items).toEqual([
        expect.objectContaining({ id: 77, realWeightKg: 6 }),
        expect.objectContaining({
          id: 12, realWeightKg: 9, derivedTotalsPending: invalidateAgain,
          hasPendingPassportChecks: true, customsFee: 7, customsDuty: 8
        })
      ])
      expect(registers.totalCount).toBe(8)
      expect(registers.hasNextPage).toBe(true)
    }
  )

  it('allows a retry to load fresh rows after a list with a buffered refresh fails', async () => {
    const registers = useRegistersStore()
    registers.items = [{ ...register }]
    fetchWrapper.get.mockResolvedValueOnce({ customsProcedures: [1], transportationTypes: [1], incoterms: [1] })
    await registers.getOps()

    let failList
    fetchWrapper.get.mockReturnValueOnce(new Promise((_, reject) => { failList = reject }))
    const list = registers.getAll()
    const error = new Error('Не удалось загрузить список реестров')
    const rejected = expect(list).rejects.toBe(error)
    await flushPromises()
    register = { ...register, realWeightKg: 9 }
    await registers.refreshDerived(12)
    failList(error)
    await rejected
    expect(registers.error).toBe(error)

    fetchWrapper.get.mockResolvedValueOnce({
      items: [{ ...register, realWeightKg: 10 }],
      pagination: { totalCount: 1 }
    })
    await registers.getAll()
    expect(registers.items).toEqual([expect.objectContaining({ id: 12, realWeightKg: 10 })])
  })

  it('keeps a newer list row when terminal refresh finishes after it', async () => {
    const registers = useRegistersStore()
    registers.item = { ...register }
    registers.items = [{ ...register }]
    fetchWrapper.get.mockResolvedValueOnce({ customsProcedures: [1], transportationTypes: [1], incoterms: [1] })
    await registers.getOps()

    let finishRefresh
    fetchWrapper.get.mockImplementationOnce(() => new Promise(resolve => { finishRefresh = resolve }))
    const refresh = registers.refreshDerived(12, { afterMutation: true })
    await flushPromises()

    fetchWrapper.get.mockResolvedValueOnce({
      items: [{ ...register, realWeightKg: 9 }],
      pagination: { totalCount: 7, hasPreviousPage: true }
    })
    await registers.getAll({ mode: 'modeWarehouse' })
    finishRefresh({ ...register, realWeightKg: 2 })
    await refresh

    expect(registers.items[0].realWeightKg).toBe(9)
    expect(registers.totalCount).toBe(7)
    expect(registers.hasPreviousPage).toBe(true)
  })

  it('keeps a delayed box detail unavailable after invalidation', async () => {
    const boxes = useBoxesStore()
    let resolve
    fetchWrapper.get.mockImplementationOnce(() => new Promise(done => { resolve = done }))
    const loading = boxes.getById(5)
    boxes.invalidateDerived(12)
    resolve({ ...box, weightKg: 999 })
    await loading
    expect(boxes.box).toMatchObject({ weightKg: null, derivedTotalsPending: true })
  })

  it('does not overwrite invalidation during a mutation detail refresh', async () => {
    const parcels = useParcelsStore()
    parcels.item = parcel()
    let resolve
    const get = fetchWrapper.get.getMockImplementation()
    fetchWrapper.get.mockImplementation(url => url === '/api/parcels/a/1'
      ? new Promise(done => { resolve = done }) : get(url))
    const saving = parcels.update(1, { quantity: 2 })
    await Promise.resolve()
    await Promise.resolve()
    await flushPromises()
    parcels.invalidateDerived(12)
    resolve(parcel({ quantity: 2, adjustedWeightKg: 999 }))
    await saving
    expect(parcels.item).toMatchObject({ quantity: 2, adjustedWeightKg: null, derivedTotalsPending: true })
  })
  it('refreshes current register and visible boxes at outer validation completion', async () => {
    const registers = useRegistersStore(), boxes = useBoxesStore()
    registers.item = { ...register, derivedTotalsPending: true }
    await boxes.getAll(12)
    registers.getValidationProgress = vi.fn().mockResolvedValue({ total: 2, processed: 2, finished: true })
    registers.getAll = vi.fn().mockResolvedValue(undefined)
    const state = { ...createValidationState(), registerId: 12, handleId: 'operation', show: true }
    const alerts = { error: vi.fn() }
    await pollValidation(state, registers, alerts, vi.fn())
    expect(registers.item.derivedTotalsPending).toBe(false)
    expect(boxes.boxes[0].derivedTotalsPending).toBe(false)
    expect(state.show).toBe(false)
    expect(alerts.error).not.toHaveBeenCalled()
  })

  it('retains the warehouse request context when its DTO omits registerId', async () => {
    const parcels = useParcelsStore(), registers = useRegistersStore()
    registers.item = { ...register }
    const { registerId: omitted, ...warehouseRow } = row
    expect(omitted).toBe(12)
    row = warehouseRow
    await parcels.getAll(12, { showMarkedByPartner: true })
    expect(parcels.items[0].registerId).toBe(12)
    fetchWrapper.get.mockClear()
    await parcels.setDefect(1)
    expect(fetchWrapper.get.mock.calls.some(([url]) => url === '/api/registers/12')).toBe(true)
  })

  it('does not mark another register pending when an earlier register is invalidated', async () => {
    const parcels = useParcelsStore(), registers = useRegistersStore()
    let resolveParcel, resolveRegister
    fetchWrapper.get.mockImplementationOnce(() => new Promise(resolve => { resolveParcel = resolve }))
    const loadingParcel = parcels.getById(2)
    parcels.invalidateDerived(12)
    resolveParcel(parcel({ id: 2, registerId: 99 }))
    await loadingParcel
    expect(parcels.item.derivedTotalsPending).toBe(false)
    registers.ensureOpsLoaded = vi.fn()
    registers.items = [{ id: 99 }]
    fetchWrapper.get.mockImplementationOnce(() => new Promise(resolve => { resolveRegister = resolve }))
    const loadingRegister = registers.refreshDerived(99)
    await Promise.resolve()
    registers.invalidateDerived(12)
    resolveRegister({ id: 99, derivedTotalsPending: false })
    await loadingRegister
    expect(registers.items[0].derivedTotalsPending).toBe(false)
  })
  it('refreshes register, visible page and boxes once after a target change', async () => {
    const parcels = useParcelsStore(), registers = useRegistersStore(), boxes = useBoxesStore()
    registers.item = { ...register }
    await parcels.getAll(12, { updateStore: false }).then(parcels.updateItems)
    await boxes.getAll(12)
    registers.items = [{ ...register }, { id: 99 }]
    register = { ...register, realWeightKg: 2 }
    row = parcel({ adjustedWeightKg: .002 })
    box = { ...box, weightKg: 2 }
    fetchWrapper.get.mockClear()
    await registers.update(12, { realWeightKg: 2, adjustedWeightKg: 8, reconciliationParcelId: 123, derivedTotalsPending: false })
    expect(fetchWrapper.put).toHaveBeenCalledWith('/api/registers/12', { realWeightKg: 2 })
    expect(fetchWrapper.get).toHaveBeenCalledTimes(3)
    expect(registers.item.derivedTotalsPending).toBe(false)
    expect(registers.items[0].realWeightKg).toBe(2)
    expect(registers.items[1]).toEqual({ id: 99 })
    expect(parcels.items[0].adjustedWeightKg).toBe(.002)
    expect(boxes.boxes[0].weightKg).toBe(2)
  })

  it.each([false])('uses the saved list response without a detail read (row remains=%s)', async stays => {
    const parcels = useParcelsStore(), registers = useRegistersStore()
    registers.item = { ...register }
    row = parcel({ tnVed: '1111111111' })
    await parcels.getAll(12)
    parcels.item = parcel({ id: 3, customsFee: 100 })
    fetchWrapper.get.mockClear()
    const saved = parcel({ id: stays ? 1 : 2, tnVed: '8471300000', matchesExportFeeCategory: true })
    fetchWrapper.put.mockImplementationOnce(async () => { row = saved })

    await parcels.update(1, { ...row, tnVed: saved.tnVed }, { refreshDetail: false })

    expect(fetchWrapper.get.mock.calls.map(([url]) => url)).toEqual([
      '/api/registers/12', expect.stringMatching(/^\/api\/parcels\?registerId=12&/)
    ])
    expect(parcels.items).toEqual([saved])
  })

  it('ignores a page refresh that finishes after closing the list', async () => {
    const parcels = useParcelsStore()
    row = parcel({ customsFee: 10 })
    await parcels.getAll(12)
    parcels.item = parcel({ customsFee: 33 })
    const delayed = Promise.withResolvers()
    fetchWrapper.get.mockReturnValueOnce(delayed.promise)
    const refresh = parcels.refreshVisibleDerived(12)
    parcels.clearVisibleList()
    delayed.resolve({ items: [parcel({ customsFee: 20 })], pagination: {} })
    await refresh

    expect(parcels.items[0].customsFee).toBe(10)
    expect(parcels.item.customsFee).toBe(33)
    expect(parcels.loading).toBe(false)
  })

  it('rejects a failed final detail request without overwriting the refreshed list', async () => {
    const parcels = useParcelsStore(), registers = useRegistersStore()
    parcels.item = parcel()
    registers.item = { ...register }
    await parcels.getAll(12)
    const failure = new Error('Не удалось обновить данные посылки после сохранения')
    fetchWrapper.get.mockImplementation(async url => {
      if (url.includes('/parcels?')) return { items: [parcel({ quantity: 2, adjustedWeightKg: .002 })], pagination: {} }
      if (url === '/api/parcels/a/1') throw failure
      return { ...register }
    })
    await expect(parcels.update(1, { quantity: 2 })).rejects.toBe(failure)
    expect(parcels.items[0]).toMatchObject({ quantity: 2, adjustedWeightKg: .002, derivedTotalsPending: false })
    expect(parcels.item).toMatchObject({ quantity: 1, adjustedWeightKg: null, derivedTotalsPending: true })
  })

  it('never restores an old allocation from delayed detail or staged page reads', async () => {
    const parcels = useParcelsStore()
    parcels.item = parcel()
    let resolveDetail, resolvePage
    fetchWrapper.get.mockImplementationOnce(() => new Promise(resolve => { resolveDetail = resolve }))
      .mockImplementationOnce(() => new Promise(resolve => { resolvePage = resolve }))
    const detail = parcels.getById(1)
    const page = parcels.getAll(12, { updateStore: false })
    parcels.invalidateDerived(12)
    resolveDetail(parcel({ adjustedWeightKg: 999 }))
    resolvePage({ items: [parcel({ adjustedWeightKg: 999 })], pagination: {} })
    await detail
    parcels.updateItems(await page)
    expect(parcels.item.adjustedWeightKg).toBeNull()
    expect(parcels.items[0]).toMatchObject({ adjustedWeightKg: null, derivedTotalsPending: true })
  })

  it('coalesces register refresh bursts and rejects failures while keeping projections unavailable', async () => {
    const registers = useRegistersStore(), parcels = useParcelsStore()
    registers.item = { ...register }
    parcels.item = parcel()
    await Promise.all([registers.refreshDerived(12), registers.refreshDerived(12)])
    expect(fetchWrapper.get).toHaveBeenCalledTimes(1)
    parcels.invalidateDerived(12)
    fail = new Error('Не удалось обновить итоги')
    await expect(registers.refreshDerived(12)).rejects.toBe(fail)
    expect(registers.item.derivedTotalsPending).toBe(true)
    expect(parcels.item.adjustedWeightKg).toBeNull()
  })

  it('keeps failed submissions unchanged and propagates an adjustment conflict', async () => {
    const parcels = useParcelsStore()
    parcels.item = parcel()
    const error = { status: 409, data: { msg: 'Сначала снимите корректировку веса', code: 'ParcelWeightAdjustmentActive', errors: {} } }
    fetchWrapper.put.mockRejectedValue(error)
    await expect(parcels.update(1, { weightKg: 3 })).rejects.toBe(error)
    expect(parcels.item).toEqual(parcel())
  })

})
