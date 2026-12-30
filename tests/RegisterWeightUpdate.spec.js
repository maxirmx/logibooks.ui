// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks UI application

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { reactive } from 'vue'
import { routeLocationKey } from 'vue-router'
import { flushPromises, mount } from '@vue/test-utils'
import RegisterWeightUpdate from '@/l2/RegisterWeightUpdate.vue'
import InvoiceSettings from '@/dialogs/Invoice_Settings.vue'
import * as errors from '@/helpers/error.helpers.js'
import { fetchWrapper } from '@/helpers/fetch.wrapper.js'
import { useAlertStore } from '@/stores/alert.store.js'
import { useBoxesStore } from '@/stores/boxes.store.js'
import { useParcelsStore } from '@/stores/parcels.store.js'
import { useRegistersStore } from '@/stores/registers.store.js'

vi.mock('@/composables/useAppConfirm.js', () => ({ useAppConfirm: () => vi.fn() }))
vi.mock('@/helpers/config.js', () => ({ apiUrl: '/api' }))
vi.mock('@/router', () => ({ default: { go: vi.fn() } }))
vi.mock('@/helpers/fetch.wrapper.js', () => ({ fetchWrapper: { postFile: vi.fn(), get: vi.fn() } }))
vi.mock('@/stores/auth.store.js', () => ({ useAuthStore: () => auth }))

let auth, registers, parcels, boxes, wrapper, diagnostic, route, pinia

async function startUpload() {
  const upload = Promise.withResolvers()
  fetchWrapper.postFile.mockReturnValueOnce(upload.promise)
  const input = wrapper.get('input')
  Object.defineProperty(input.element, 'files', { configurable: true, value: [new File(['data'], 'weights.xlsx')] })
  await input.trigger('change')
  expect(wrapper.vm.progressVisible).toBe(true)
  return upload
}

describe('register weight upload ownership', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    diagnostic = vi.spyOn(errors, 'reportError').mockImplementation(() => {})
    auth = reactive({ user: { id: 1 }, isSrLogistPlus: true })
    route = reactive({ name: 'Посылки', params: { id: '7' } })
    pinia = createPinia()
    setActivePinia(pinia)
    registers = useRegistersStore()
    parcels = useParcelsStore()
    boxes = useBoxesStore()
    registers.item = { id: 7 }
    registers.items = [{ id: 7 }, { id: 8 }]
    parcels.items = [7, 8].map(registerId => ({ registerId, adjustedWeightKg: 3 }))
    boxes.boxes = [7, 8].map(registerId => ({ registerId, weightKg: 3 }))
    wrapper = mount(RegisterWeightUpdate, {
      props: { registerId: 7 },
      global: { plugins: [pinia], provide: { [routeLocationKey]: route }, stubs: { ActionDialog: true, ErrorDialog: true } }
    })
  })

  afterEach(() => {
    if (wrapper.exists()) wrapper.unmount()
    vi.restoreAllMocks()
  })

  it('invalidates only the original cached weights after unmount without starting a read', async () => {
    const upload = await startUpload()
    wrapper.unmount()
    route.params = { id: '8' }
    registers.item = { id: 8 }
    upload.resolve({ success: true })
    await flushPromises()

    expect(fetchWrapper.get).not.toHaveBeenCalled()
    expect(registers.item).toEqual({ id: 8 })
    expect(registers.items).toEqual([{ id: 7, derivedTotalsPending: true }, { id: 8 }])
    expect(parcels.items).toEqual([
      { registerId: 7, adjustedWeightKg: null, derivedTotalsPending: true },
      { registerId: 8, adjustedWeightKg: 3 }
    ])
    expect(boxes.boxes).toEqual([
      { registerId: 7, weightKg: 3, derivedTotalsPending: true },
      { registerId: 8, weightKg: 3 }
    ])
    expect(diagnostic).not.toHaveBeenCalled()
  })

  it.each([
    ['Посылки', { id: '7' }],
    ['Коробки', { registerId: '7' }]
  ])('refreshes a replacement %s page for the original register once', async (name, params) => {
    const upload = await startUpload()
    wrapper.unmount()
    Object.assign(route, { name, params })
    const isBoxes = name === 'Коробки'
    const snapshot = weight => isBoxes
      ? [{ registerId: 7, weightKg: weight }]
      : { items: [{ registerId: 7, adjustedWeightKg: weight }] }
    fetchWrapper.get.mockResolvedValueOnce(snapshot(3))
    if (isBoxes) await boxes.getAll(7)
    else await parcels.getAll(7)
    fetchWrapper.get.mockClear()
    fetchWrapper.get.mockResolvedValueOnce({ id: 7, totalWeightKg: 5 }).mockResolvedValueOnce(snapshot(5))
    upload.resolve({ success: true })
    await flushPromises()
    expect(fetchWrapper.get).toHaveBeenCalledTimes(2)
    expect(registers.item).toMatchObject({ id: 7, totalWeightKg: 5 })
    if (isBoxes) expect(boxes.boxes).toEqual(snapshot(5))
    else expect(parcels.items).toEqual(snapshot(5).items)
    expect(diagnostic).not.toHaveBeenCalled()
  })

  it.each([true, false])('keeps invoice selections when the replacement refresh succeeds=%s', async success => {
    const upload = await startUpload()
    wrapper.unmount()
    Object.assign(route, { name: 'Настройки инвойса', params: { id: '7' } })
    const register = { id: 7, invoiceNumber: 'INV-7' }
    vi.spyOn(registers, 'getById').mockResolvedValue(register)
    registers.item = register
    wrapper = mount(InvoiceSettings, {
      props: { id: 7 },
      global: { plugins: [pinia], stubs: { ActionButton: true, ActionDialog: true } }
    })
    await flushPromises()
    const option = wrapper.get('input[type="checkbox"]')
    await option.setValue(true)
    const refresh = Promise.withResolvers()
    fetchWrapper.get.mockReturnValueOnce(refresh.promise)
    upload.resolve({ success: true })
    await flushPromises()
    expect(option.element.disabled).toBe(true)
    if (success) refresh.resolve({ ...register, totalWeightKg: 5 })
    else refresh.reject(new Error('offline'))
    await flushPromises()
    expect(option.element.checked).toBe(true)
    expect(option.element.disabled).toBe(!success)
    expect(fetchWrapper.get).toHaveBeenCalledExactlyOnceWith('/api/registers/7')
    const alerts = wrapper.findAll('[role="alert"]')
    expect(alerts).toHaveLength(success ? 0 : 1)
    if (!success) expect(alerts[0].text()).toContain('Веса обновлены, но не удалось обновить данные реестра')
    expect(diagnostic).not.toHaveBeenCalled()
  })

  it('updates the register editor totals without replacing the draft or putting edits in the list', async () => {
    const upload = await startUpload()
    wrapper.unmount()
    Object.assign(route, { name: 'Редактирование реестра', params: { id: '7' } })
    registers.item = { id: 7, transportationTypeCode: 2, totalWeightKg: 3, totalWeightKgToRelease: 2 }
    const saved = { id: 7, transportationTypeCode: 1, totalWeightKg: 5, totalWeightKgToRelease: 4, derivedTotalsPending: false }
    fetchWrapper.get.mockResolvedValueOnce({ ...saved })
    upload.resolve({ success: true })
    await flushPromises()
    expect(registers.item).toEqual({ ...saved, transportationTypeCode: 2 })
    expect(registers.items[0]).toMatchObject(saved)
    expect(fetchWrapper.get).toHaveBeenCalledExactlyOnceWith('/api/registers/7')
  })

  it('skips boxes that closed during the register read', async () => {
    fetchWrapper.get.mockResolvedValueOnce([])
    await boxes.getAll(7)
    const upload = await startUpload()
    const register = Promise.withResolvers()
    fetchWrapper.get.mockReturnValueOnce(register.promise)
    upload.resolve({ success: true })
    await flushPromises()
    boxes.clearVisibleList(7)
    register.resolve({ id: 7 })
    await flushPromises()
    expect(fetchWrapper.get).toHaveBeenCalledTimes(2)
    expect(diagnostic).not.toHaveBeenCalled()
  })

  it('keeps a new account’s box detail busy when the previous box refresh fails', async () => {
    fetchWrapper.get.mockResolvedValueOnce([])
    await boxes.getAll(7)
    const upload = await startUpload()
    const old = Promise.withResolvers()
    const current = Promise.withResolvers()
    fetchWrapper.get.mockResolvedValueOnce({ id: 7 }).mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise)
    upload.resolve({ success: true })
    await flushPromises()
    auth.user = { id: 2 }
    const load = boxes.getById(42)
    const error = new Error('offline')
    old.reject(error)
    await flushPromises()
    expect(boxes.loading).toBe(true)
    expect(boxes.error).toBeNull()
    expect(diagnostic).toHaveBeenCalledExactlyOnceWith(error, { context: 'Register weight update after navigation' })
    current.resolve({ id: 42, registerId: 8 })
    await load
    expect(boxes.loading).toBe(false)
  })

  it('keeps the next register upload running when the previous one finishes', async () => {
    const first = await startUpload()
    registers.item = { id: 8 }
    await wrapper.setProps({ registerId: 8 })
    expect(wrapper.vm.progressVisible).toBe(false)
    const second = await startUpload()
    first.resolve({ success: true })
    await flushPromises()
    expect(fetchWrapper.get).not.toHaveBeenCalled()
    expect(registers.items[0].derivedTotalsPending).toBe(true)
    expect(wrapper.vm.progressVisible).toBe(true)
    expect(wrapper.emitted('running')).toEqual([[true], [false], [true]])

    fetchWrapper.get.mockResolvedValueOnce({ id: 8, totalWeightKg: 5 })
    second.resolve({ success: true })
    await flushPromises()
    expect(fetchWrapper.get).toHaveBeenCalledExactlyOnceWith('/api/registers/8')
    expect(registers.item.totalWeightKg).toBe(5)
    expect(wrapper.vm.progressVisible).toBe(false)
  })

  it.each([true, false])('leaves a different account untouched after success=%s', async success => {
    const upload = await startUpload()
    auth.user = { id: 2 }
    upload.resolve({ success, errMsg: 'Ошибка загрузки' })
    await flushPromises()
    expect(fetchWrapper.get).not.toHaveBeenCalled()
    expect(registers.item).toEqual({ id: 7 })
    expect(parcels.items[0].adjustedWeightKg).toBe(3)
    expect(wrapper.vm.progressVisible).toBe(false)
    expect(wrapper.findComponent({ name: 'ErrorDialog' }).exists()).toBe(false)
    expect(useAlertStore().alert).toBeNull()
  })

  it('does not share a pending register refresh across accounts or apply the old response', async () => {
    const upload = await startUpload()
    const old = Promise.withResolvers()
    const current = Promise.withResolvers()
    fetchWrapper.get.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise)
    upload.resolve({ success: true })
    await flushPromises()
    expect(fetchWrapper.get).toHaveBeenCalledOnce()

    auth.user = { id: 2 }
    registers.item = { id: 7, totalWeightKg: 10 }
    registers.items = [{ ...registers.item }]
    const refresh = registers.refreshDerived(7)
    await flushPromises()
    expect(fetchWrapper.get).toHaveBeenCalledTimes(2)
    old.resolve({ id: 7, totalWeightKg: 5 })
    await flushPromises()
    expect(registers.item.totalWeightKg).toBe(10)
    expect(registers.items[0].totalWeightKg).toBe(10)
    const shared = registers.refreshDerived(7)
    current.resolve({ id: 7, totalWeightKg: 11 })
    await Promise.all([refresh, shared])
    expect(fetchWrapper.get).toHaveBeenCalledTimes(2)
    expect(registers.item.totalWeightKg).toBe(11)
  })

  it.each(['register', 'boxes', 'parcels'])('discards the pending %s read on logout and stops the refresh', async phase => {
    fetchWrapper.get.mockResolvedValueOnce([]).mockResolvedValueOnce({ items: [] })
    await boxes.getAll(7)
    await parcels.getAll(7)
    fetchWrapper.get.mockClear()
    const upload = await startUpload()
    const pending = Promise.withResolvers()
    if (phase !== 'register') fetchWrapper.get.mockResolvedValueOnce({ id: 7 })
    if (phase === 'parcels') fetchWrapper.get.mockResolvedValueOnce([])
    fetchWrapper.get.mockReturnValueOnce(pending.promise)
    upload.resolve({ success: true })
    await flushPromises()
    const calls = ['register', 'boxes', 'parcels'].indexOf(phase) + 1
    expect(fetchWrapper.get).toHaveBeenCalledTimes(calls)
    auth.user = null
    registers.item = {}
    registers.items = []
    const stale = { id: 7, registerId: 7 }
    pending.resolve({ register: stale, boxes: [stale], parcels: { items: [stale] } }[phase])
    await flushPromises()
    expect(registers.item).toEqual({})
    expect(registers.items).toEqual([])
    expect(boxes.boxes).toEqual([])
    expect(parcels.items).toEqual([])
    expect(fetchWrapper.get).toHaveBeenCalledTimes(calls)
    expect(diagnostic).not.toHaveBeenCalled()
  })

  it.each(['upload', 'refresh'])('reports a late %s rejection only to diagnostics', async phase => {
    const upload = await startUpload()
    const pending = Promise.withResolvers()
    if (phase === 'refresh') {
      fetchWrapper.get.mockReturnValueOnce(pending.promise)
      upload.resolve({ success: true })
      await flushPromises()
      expect(fetchWrapper.get).toHaveBeenCalledOnce()
    }
    auth.user = null
    const error = new Error('offline')
    const request = phase === 'refresh' ? pending : upload
    request.reject(error)
    await flushPromises()
    expect(diagnostic).toHaveBeenCalledExactlyOnceWith(error, { context: 'Register weight update after navigation' })
    expect(wrapper.findComponent({ name: 'ErrorDialog' }).exists()).toBe(false)
    expect(useAlertStore().alert).toBeNull()
  })
})
