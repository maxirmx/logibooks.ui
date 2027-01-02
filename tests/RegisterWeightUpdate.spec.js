// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks UI application

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { reactive } from 'vue'
import { routeLocationKey } from 'vue-router'
import { flushPromises, mount } from '@vue/test-utils'
import PageAlertRegion from '@/components/PageAlertRegion.vue'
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

let auth, registers, parcels, boxes, wrapper, diagnostic, route, pinia, pageAlerts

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
    vi.spyOn(registers, 'getWeightUpdateProgress').mockResolvedValue({
      handleId: 'op', phase: 'completed', finished: true, result: { success: true }
    })
    parcels = useParcelsStore()
    boxes = useBoxesStore()
    registers.item = { id: 7 }
    registers.items = [{ id: 7 }, { id: 8 }]
    parcels.items = [7, 8].map(registerId => ({ registerId, adjustedWeightKg: 3 }))
    boxes.boxes = [7, 8].map(registerId => ({ registerId, weightKg: 3 }))
    // Mount the alert host first so the retry button uses the upload wrapper's stubs.
    pageAlerts = mount(PageAlertRegion, { global: { plugins: [pinia] } })
    wrapper = mount(RegisterWeightUpdate, {
      props: { registerId: 7 },
      global: { plugins: [pinia], provide: { [routeLocationKey]: route }, stubs: {
        'v-btn': { template: '<button type="button"><slot /></button>' },
        ActionDialog: {
          props: ['actionDialog', 'cancellable', 'cancelling'],
          emits: ['cancel'],
          template: '<div v-if="actionDialog.show">{{ actionDialog.title }} {{ actionDialog.percent }}<button v-if="cancellable" :disabled="cancelling" @click="$emit(\'cancel\')">Отменить</button><span>{{ alert?.message }}</span></div>',
          computed: { alert: () => useAlertStore().alert }
        },
        'v-dialog': { template: '<div role="alert"><slot /></div>' },
        AppDialogFrame: { template: '<div><slot /><slot name="actions" /></div>' }
      } }
    })
  })

  afterEach(() => {
    if (wrapper.exists()) wrapper.unmount()
    pageAlerts.unmount()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('reloads the committed snapshot once after terminal cancellation cleanup', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    registers.getWeightUpdateProgress
      .mockResolvedValueOnce({ handleId: 'op', phase: 'saving', finished: false, total: 4, processed: 2 })
      .mockResolvedValueOnce({ handleId: 'op', phase: 'cancelling', finished: false })
      .mockResolvedValueOnce({ handleId: 'op', phase: 'cancelled', finished: true })
    fetchWrapper.get.mockResolvedValueOnce({ id: 7, totalWeightKg: 3 })
    const cancel = vi.spyOn(registers, 'cancelWeightUpdate').mockResolvedValue({ finished: false })
    const upload = await startUpload()
    upload.resolve({ id: 'op' })
    await flushPromises()
    expect(wrapper.text()).toContain('Обновление веса посылок 50')
    await wrapper.get('button').trigger('click')
    expect(cancel).toHaveBeenCalledExactlyOnceWith(7, 'op')
    await vi.advanceTimersByTimeAsync(1000)
    expect(wrapper.text()).toContain('Отмена обновления веса')
    expect(wrapper.get('button').element.disabled).toBe(true)
    expect(fetchWrapper.get).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)
    expect(wrapper.vm.progressVisible).toBe(false)
    expect(fetchWrapper.get).toHaveBeenCalledExactlyOnceWith('/api/registers/7')
    expect(registers.item.totalWeightKg).toBe(3)
    expect(useAlertStore().alert).toBeNull()
  })

  it('shows cancellation failure once, keeps polling and reloads a committed update', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    registers.getWeightUpdateProgress
      .mockResolvedValueOnce({ handleId: 'op', phase: 'reading', finished: false })
      .mockResolvedValueOnce({ handleId: 'op', phase: 'committing', finished: false })
    vi.spyOn(registers, 'cancelWeightUpdate').mockRejectedValue(new Error('offline'))
    fetchWrapper.get.mockResolvedValueOnce({ id: 7 })
    const upload = await startUpload()
    upload.resolve({ id: 'op' })
    await flushPromises()
    await wrapper.get('button').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Не удалось отменить обновление веса')
    await vi.advanceTimersByTimeAsync(1000)
    expect(wrapper.find('button').exists()).toBe(false)
    await vi.advanceTimersByTimeAsync(1000)
    expect(fetchWrapper.get).toHaveBeenCalledExactlyOnceWith('/api/registers/7')
    expect(useAlertStore().alert).toBeNull()
  })

  it('keeps the operation locked and retries only the failed progress read', async () => {
    registers.getWeightUpdateProgress.mockRejectedValueOnce(new Error('offline'))
    fetchWrapper.get.mockResolvedValueOnce({ id: 7 })
    const upload = await startUpload()
    upload.resolve({ id: 'op' })
    await flushPromises()
    expect(pageAlerts.get('[role="alert"]').text()).toContain('Не удалось получить состояние обновления веса')
    expect(wrapper.vm.progressVisible).toBe(false)
    expect(wrapper.emitted('running')).toEqual([[true]])
    await wrapper.get('input').trigger('change')
    await wrapper.get('[data-testid="weight-retry-status"]').trigger('click')
    await flushPromises()
    expect(registers.getWeightUpdateProgress.mock.calls).toEqual([[7, 'op'], [7, 'op']])
    expect(fetchWrapper.postFile).toHaveBeenCalledOnce()
    expect(fetchWrapper.get).toHaveBeenCalledExactlyOnceWith('/api/registers/7')
    expect(wrapper.emitted('running')).toEqual([[true], [false]])
    expect(pageAlerts.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="weight-retry-status"]').exists()).toBe(false)
  })

  it.each(['before', 'after'])('tracks a status failure %s navigation until the replacement boxes page is current', async timing => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    const pending = Promise.withResolvers()
    const error = new Error('offline')
    registers.getWeightUpdateProgress
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce({ handleId: 'op', phase: 'cleaning', finished: false })
    const upload = await startUpload()
    upload.resolve({ id: 'op' })
    await flushPromises()
    if (timing === 'before') {
      pending.reject(error)
      await flushPromises()
      expect(wrapper.find('[data-testid="weight-retry-status"]').exists()).toBe(true)
    }

    wrapper.unmount()
    Object.assign(route, { name: 'Коробки', params: { registerId: '7' } })
    fetchWrapper.get.mockResolvedValueOnce([{ registerId: 7, weightKg: 3 }])
    await boxes.getAll(7)
    fetchWrapper.get.mockClear()
    if (timing === 'after') pending.reject(error)
    await flushPromises()
    expect(diagnostic).toHaveBeenCalledOnce()
    expect(pageAlerts.find('[role="alert"]').exists()).toBe(false)
    expect(registers.getWeightUpdateProgress).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(1000)
    expect(fetchWrapper.get).not.toHaveBeenCalled()
    expect(boxes.boxes[0].weightKg).toBe(3)

    fetchWrapper.get.mockResolvedValueOnce({ id: 7, totalWeightKg: 5 })
      .mockResolvedValueOnce([{ registerId: 7, weightKg: 5 }])
    await vi.advanceTimersByTimeAsync(1000)
    expect(registers.getWeightUpdateProgress.mock.calls).toEqual([[7, 'op'], [7, 'op'], [7, 'op']])
    expect(fetchWrapper.postFile).toHaveBeenCalledOnce()
    expect(fetchWrapper.get).toHaveBeenCalledTimes(2)
    expect(registers.item.totalWeightKg).toBe(5)
    expect(boxes.boxes[0].weightKg).toBe(5)
    expect(useAlertStore().alert).toBeNull()
  })

  it('backs off after navigation and stops retries when the account changes', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    registers.getWeightUpdateProgress.mockRejectedValue(new Error('offline'))
    const upload = await startUpload()
    upload.resolve({ id: 'op' })
    await flushPromises()
    wrapper.unmount()
    await flushPromises()
    await vi.advanceTimersByTimeAsync(2999)
    expect(registers.getWeightUpdateProgress).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(1)
    expect(registers.getWeightUpdateProgress).toHaveBeenCalledTimes(3)
    auth.user = { id: 2 }
    await vi.advanceTimersByTimeAsync(4000)
    expect(registers.getWeightUpdateProgress).toHaveBeenCalledTimes(3)
    expect(diagnostic).toHaveBeenCalledOnce()
    expect(fetchWrapper.get).not.toHaveBeenCalled()
    expect(useAlertStore().alert).toBeNull()
  })

  it('stops tracking an expired handle after navigation without publishing to the new page', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    const upload = await startUpload()
    wrapper.unmount()
    registers.getWeightUpdateProgress.mockRejectedValueOnce(Object.assign(new Error('expired'), { status: 404 }))
    upload.resolve({ id: 'op' })
    await flushPromises()
    await vi.advanceTimersByTimeAsync(30000)
    expect(registers.getWeightUpdateProgress).toHaveBeenCalledOnce()
    expect(diagnostic).toHaveBeenCalledOnce()
    expect(fetchWrapper.get).not.toHaveBeenCalled()
    expect(useAlertStore().alert).toBeNull()
  })

  it('releases the retry control and invalidates the original register when it finishes off screen', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    registers.getWeightUpdateProgress.mockRejectedValueOnce(new Error('offline'))
    const upload = await startUpload()
    upload.resolve({ id: 'op' })
    await flushPromises()
    await wrapper.setProps({ registerId: 8 })
    await flushPromises()
    expect(wrapper.find('[data-testid="weight-retry-status"]').exists()).toBe(false)
    expect(useAlertStore().alert).toBeNull()
    expect(registers.getWeightUpdateProgress).toHaveBeenCalledOnce()
    expect(wrapper.emitted('running')).toEqual([[true], [false]])
    await vi.advanceTimersByTimeAsync(1000)
    expect(registers.items[0].derivedTotalsPending).toBe(true)
    expect(fetchWrapper.get).not.toHaveBeenCalled()
  })

  it.each(['expired', 'wrong handle', 'invalid phase', 'invalid result', 'missing handle'])('fails closed on %s without reporting success', async cause => {
    if (cause === 'expired') registers.getWeightUpdateProgress.mockRejectedValueOnce(Object.assign(new Error('expired'), { status: 404 }))
    else if (cause !== 'missing handle') registers.getWeightUpdateProgress.mockResolvedValueOnce({
      handleId: cause === 'wrong handle' ? 'other' : 'op', phase: 'invalid', finished: cause !== 'invalid phase'
    })
    const upload = await startUpload()
    upload.resolve(cause === 'missing handle' ? {} : { id: 'op' })
    await flushPromises()
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.text()).toContain('Обновите страницу и проверьте вес посылок')
    expect(diagnostic).toHaveBeenCalledOnce()
    expect(fetchWrapper.get).not.toHaveBeenCalled()
    expect(wrapper.vm.progressVisible).toBe(false)
  })

  it('refreshes an uncertain commit without presenting it as successful', async () => {
    registers.getWeightUpdateProgress.mockResolvedValueOnce({
      handleId: 'op', phase: 'unknown', finished: true, error: 'Результат обновления веса неизвестен.'
    })
    fetchWrapper.get.mockResolvedValueOnce({ id: 7, totalWeightKg: 5 })
    const upload = await startUpload()
    upload.resolve({ id: 'op' })
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Результат обновления веса неизвестен')
    expect(fetchWrapper.get).toHaveBeenCalledExactlyOnceWith('/api/registers/7')
    expect(registers.item.totalWeightKg).toBe(5)
    expect(useAlertStore().alert).toBeNull()
  })

  it('keeps waiting for cleanup when a pre-cancellation progress read fails', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    const pending = Promise.withResolvers()
    registers.getWeightUpdateProgress
      .mockResolvedValueOnce({ handleId: 'op', phase: 'reading', finished: false })
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce({ handleId: 'op', phase: 'cancelled', finished: true })
    vi.spyOn(registers, 'cancelWeightUpdate').mockResolvedValue({ finished: false })
    fetchWrapper.get.mockResolvedValueOnce({ id: 7 })
    const upload = await startUpload()
    upload.resolve({ id: 'op' })
    await flushPromises()
    await vi.advanceTimersByTimeAsync(1000)
    await wrapper.get('button').trigger('click')
    pending.reject(new Error('offline'))
    await flushPromises()
    expect(registers.getWeightUpdateProgress).toHaveBeenCalledTimes(3)
    expect(fetchWrapper.get).toHaveBeenCalledExactlyOnceWith('/api/registers/7')
    expect(wrapper.vm.progressVisible).toBe(false)
    expect(useAlertStore().alert).toBeNull()
  })

  it('shows the worker validation message and workbook columns once after admission', async () => {
    const message = 'Файл не соответствует формату реестра.'
    registers.getWeightUpdateProgress.mockResolvedValueOnce({
      handleId: 'op', phase: 'failed', finished: true, error: message,
      result: { success: false, errMsg: message, missingHeaders: ['OldWeight'], missingColumns: ['Вес брутто'] }
    })
    fetchWrapper.get.mockResolvedValueOnce({ id: 7 })
    const upload = await startUpload()
    upload.resolve({ id: 'op' })
    await flushPromises()
    expect(registers.getWeightUpdateProgress).toHaveBeenCalledExactlyOnceWith(7, 'op')
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="error-dialog-message"]').text()).toBe(message)
    expect(wrapper.get('[data-testid="error-dialog-missing-headers"] li').text()).toBe('OldWeight')
    expect(wrapper.get('[data-testid="error-dialog-missing-columns"] li').text()).toBe('Вес брутто')
    expect(useAlertStore().alert).toBeNull()
    await wrapper.get('[data-testid="error-dialog-close"]').trigger('click')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(fetchWrapper.postFile).toHaveBeenCalledOnce()
  })

  it.each(['failed', 'unknown'])('combines worker outcome "%s" and a refresh failure in one dialog', async phase => {
    const message = phase === 'failed' ? 'Неизвестный столбец в файле ABC.xlsx.' : 'Результат обновления веса неизвестен.'
    const result = phase === 'failed'
      ? { success: false, errMsg: message, missingHeaders: ['OldWeight'], missingColumns: ['Вес брутто'] }
      : null
    registers.getWeightUpdateProgress.mockResolvedValueOnce({ handleId: 'op', phase, finished: true, error: message, result })
    const error = new Error('internal refresh exception')
    fetchWrapper.get.mockRejectedValueOnce(error)
    const publish = vi.spyOn(useAlertStore(), 'error')
    const upload = await startUpload()
    upload.resolve({ id: 'op' })
    await flushPromises()

    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="error-dialog-message"]').text()).toBe(
      message + ' Не удалось обновить данные реестра. Обновите страницу и проверьте вес посылок.'
    )
    if (result) {
      expect(wrapper.get('[data-testid="error-dialog-missing-headers"] li').text()).toBe('OldWeight')
      expect(wrapper.get('[data-testid="error-dialog-missing-columns"] li').text()).toBe('Вес брутто')
    }
    expect(publish).not.toHaveBeenCalled()
    expect(pageAlerts.find('[role="alert"]').exists()).toBe(false)
    expect(diagnostic).toHaveBeenCalledExactlyOnceWith(error, { context: 'Register weight update refresh' })
    await wrapper.get('[data-testid="error-dialog-close"]').trigger('click')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(useAlertStore().alert).toBeNull()
    expect(fetchWrapper.postFile).toHaveBeenCalledOnce()
    expect(fetchWrapper.get).toHaveBeenCalledExactlyOnceWith('/api/registers/7')
  })

  it('keeps the refresh alert on a replacement page after the worker failed', async () => {
    registers.getWeightUpdateProgress.mockResolvedValueOnce({
      handleId: 'op', phase: 'failed', finished: true, error: 'Ошибка обработки файла.'
    })
    const refresh = Promise.withResolvers()
    fetchWrapper.get.mockReturnValueOnce(refresh.promise)
    const upload = await startUpload()
    upload.resolve({ id: 'op' })
    await flushPromises()
    expect(fetchWrapper.get).toHaveBeenCalledExactlyOnceWith('/api/registers/7')
    wrapper.unmount()
    Object.assign(route, { name: 'Коробки', params: { registerId: '7' } })
    const error = new Error('offline')
    refresh.reject(error)
    await flushPromises()

    expect(pageAlerts.findAll('[role="alert"]')).toHaveLength(1)
    expect(pageAlerts.get('[role="alert"]').text()).toContain('Не удалось обновить данные реестра.')
    expect(diagnostic).toHaveBeenCalledExactlyOnceWith(error, { context: 'Register weight update refresh' })
  })

  it('shows a worker error without workbook details in the dialog once', async () => {
    registers.getWeightUpdateProgress.mockResolvedValueOnce({
      handleId: 'op', phase: 'failed', finished: true, error: 'Изменения запрещены для реестра [id=7]'
    })
    const upload = await startUpload()
    upload.resolve({ id: 'op' })
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Изменения запрещены')
    expect(useAlertStore().alert).toBeNull()
    expect(fetchWrapper.get).toHaveBeenCalledExactlyOnceWith('/api/registers/7')
  })

  it('stops polling when the account changes', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    registers.getWeightUpdateProgress.mockResolvedValueOnce({ handleId: 'op', phase: 'queued', finished: false })
    const upload = await startUpload()
    upload.resolve({ id: 'op' })
    await flushPromises()
    auth.user = null
    await vi.advanceTimersByTimeAsync(1000)
    expect(registers.getWeightUpdateProgress).toHaveBeenCalledOnce()
    expect(wrapper.vm.progressVisible).toBe(false)
  })

  it('invalidates only the original cached weights after unmount without starting a read', async () => {
    const upload = await startUpload()
    wrapper.unmount()
    route.params = { id: '8' }
    registers.item = { id: 8 }
    upload.resolve({ id: 'op' })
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
    upload.resolve({ id: 'op' })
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
    upload.resolve({ id: 'op' })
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
    upload.resolve({ id: 'op' })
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
    upload.resolve({ id: 'op' })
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
    upload.resolve({ id: 'op' })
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
    first.resolve({ id: 'op' })
    await flushPromises()
    expect(fetchWrapper.get).not.toHaveBeenCalled()
    expect(registers.items[0].derivedTotalsPending).toBe(true)
    expect(wrapper.vm.progressVisible).toBe(true)
    expect(wrapper.emitted('running')).toEqual([[true], [false], [true]])

    fetchWrapper.get.mockResolvedValueOnce({ id: 8, totalWeightKg: 5 })
    second.resolve({ id: 'op' })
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
    upload.resolve({ id: 'op' })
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
    upload.resolve({ id: 'op' })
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
      upload.resolve({ id: 'op' })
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
