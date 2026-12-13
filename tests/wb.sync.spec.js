// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, onUnmounted, reactive, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useWbRegisterSync } from '@/composables/useWbRegisterSync.js'
import { useAlertStore } from '@/stores/alert.store.js'
import PageAlertRegion from '@/components/PageAlertRegion.vue'
import WbSyncDialogs from '@/l2/WbSyncDialogs.vue'
import WbSyncRecovery from '@/l2/WbSyncRecovery.vue'
import { useAuthStore } from '@/stores/auth.store.js'
import { useRegistersStore } from '@/stores/registers.store.js'
import { roleAdmin } from '@/helpers/user.roles.js'
import { wbSyncIssueText, wbSyncSummary } from '@/helpers/wb.sync.helpers.js'
import { reportError } from '@/helpers/error.helpers.js'
import { vuetifyStubs } from './helpers/test-utils.js'

vi.mock('@/composables/useAppConfirm.js', () => ({ useAppConfirm: () => vi.fn().mockResolvedValue(false) }))
vi.mock('@/helpers/error.helpers.js', async original => ({ ...await original(), reportError: vi.fn() }))
const id = '11111111-2222-3333-4444-555555555555'
const result = { simulation: true, total: 3, processed: 3, reported: 0, duplicates: 0, simulated: 2, skipped: 1, rejected: 0, conflicts: 0,
  issues: [{ parcelId: 1, parcelNumber: '0001', trackingNumber: 'Track-AbC', kind: 'MissingIdentifiers' }] }
const complete = { operationId: id, registerId: 7, simulation: true, percent: 100, finished: true, phase: 'completed', result }
const failure = (status = 503, code = 'Network') => Object.assign(new Error('Сервер не ответил вовремя. Повторите операцию.'), {
  status, data: { msg: 'Не удалось выполнить синхронизацию', code, errors: {} }
})
const stubs = { ...vuetifyStubs,
  'v-dialog': { name: 'WbModalStub', props: ['modelValue'], emits: ['update:modelValue'], template: '<section v-if="modelValue" role="dialog"><slot /></section>' },
  'v-btn': { props: ['disabled'], template: '<button :disabled="disabled"><slot /></button>' },
  'v-progress-circular': { props: ['modelValue', 'indeterminate'], template: '<div data-testid="percent" :data-indeterminate="indeterminate"><slot /></div>' }
}
let wrappers
function harness(options = {}) {
  const store = { startWbSync: vi.fn().mockResolvedValue({ ...complete, finished: false, result: null, percent: 0 }),
    getWbSync: vi.fn().mockResolvedValue(globalThis.structuredClone(complete)), cancelWbSync: vi.fn().mockResolvedValue({ ...complete, phase: 'cancelled' }) }
  const authStore = reactive({ user: { id: 42 }, isAdmin: true })
  const register = reactive({ id: 7, readOnly: false }), registerId = ref(7), runningAction = ref(false), mounted = ref(true)
  const alertStore = useAlertStore(), confirm = vi.fn().mockResolvedValue(false)
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:pathMatch(.*)*', component: { template: '<div />' } }] })
  let flow
  const wrapper = mount(defineComponent({ components: { PageAlertRegion, WbSyncDialogs }, setup() {
    flow = useWbRegisterSync({ store, authStore, alertStore, router, register: () => register, registerId: () => registerId.value,
      eligible: () => true, busy: () => false, runningAction, mounted, makeId: () => id, confirm, ...options })
    onUnmounted(flow.stop)
    return { flow }
  }, template: '<main><hr><PageAlertRegion/><WbSyncDialogs :state="flow.state" @retry="flow.retry" @cancel="flow.cancel" @acknowledge="flow.acknowledgeUnknown" @close="flow.state.detailsVisible = false"/></main>' }), { global: { stubs } })
  wrappers.push(wrapper)
  return { flow, store, wrapper, authStore, register, registerId, runningAction, mounted, alertStore, confirm, router }
}
beforeEach(() => { setActivePinia(createPinia()); sessionStorage.clear(); wrappers = []; vi.clearAllMocks() })
afterEach(() => { wrappers.forEach(w => w.unmount()); vi.useRealTimers(); vi.restoreAllMocks() })

describe('manual WB register synchronization', () => {
  it('restores a cached operation from the read-error recovery component and lets the operator close its details', async () => {
    useAuthStore().user = { id: 42, roles: [roleAdmin] }
    const store = useRegistersStore()
    vi.spyOn(store, 'getWbSync').mockRejectedValueOnce(failure()).mockResolvedValue(complete)
    sessionStorage.setItem('wb-sync:42:7', JSON.stringify({ id, registerId: 7, userId: 42, simulation: true }))
    const wrapper = mount(WbSyncRecovery, { props: { registerId: 7 }, global: { stubs } }); wrappers.push(wrapper)
    await flushPromises(); await wrapper.get('[data-testid="wb-sync-retry"]').trigger('click'); await flushPromises()
    expect(wrapper.get('[data-testid="wb-sync-issues"]').text()).toContain('Track-AbC')
    await wrapper.findAll('button').find(b => b.text() === 'Закрыть').trigger('click')
    expect(wrapper.find('[data-testid="wb-sync-issues"]').exists()).toBe(false)
    wrapper.unmount(); wrappers.pop()
  })
  it('reports receipt cleanup or mode persistence failures without losing the known result', async () => {
    const storage = { getItem: () => null, setItem: vi.fn().mockImplementationOnce(() => {}).mockImplementation(() => { throw Error('mode write failed') }), removeItem: () => { throw Error('cleanup failed') } }
    const h = harness({ storage })
    await h.flow.start(); await flushPromises()
    expect(h.flow.state.phase).toBe('idle'); expect(reportError).toHaveBeenCalledTimes(3)
    expect(h.wrapper.get('[data-testid="page-alert-region"]').text()).toContain('Имитация')
  })
  it('closes the issues dialog on its existing model event and uses ID placeholders for missing identifiers', async () => {
    const state = reactive({ detailsVisible: true, issues: [{ parcelId: 9, kind: 'Rejected' }] })
    const wrapper = mount(WbSyncDialogs, { props: { state }, global: { stubs } }); wrappers.push(wrapper)
    expect(wrapper.get('[data-testid="wb-sync-issues"]').text()).toContain('9-')
    wrapper.getComponent({ name: 'WbModalStub' }).vm.$emit('update:modelValue', false); await flushPromises()
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
  it('stores the receipt before POST, displays simulation results and keeps the summary while reading issues', async () => {
    vi.useFakeTimers()
    const h = harness()
    h.store.startWbSync.mockImplementation(async () => {
      expect(JSON.parse(sessionStorage.getItem('wb-sync:42:7')).id).toBe(id)
      return { ...complete, finished: false, percent: 50, result: null }
    })
    await h.flow.start(); await flushPromises()
    expect(h.store.startWbSync).toHaveBeenCalledExactlyOnceWith(7, id)
    expect(h.wrapper.get('[data-testid="page-alert-region"]').text()).toContain('Имитация передачи статусов')
    expect(h.wrapper.text()).toContain('Track-AbC')
    expect(h.wrapper.get('[data-testid="page-alert-region"]').text()).toContain('имитировано: 2')
    expect(h.wrapper.get('[data-testid="page-alert-region"]').text()).not.toContain('передано:')
    await vi.advanceTimersByTimeAsync(6000)
    expect(h.wrapper.get('[data-testid="page-alert-region"]').text()).toContain('Обработано: 3 из 3')
    await h.wrapper.findAll('button').find(b => b.text() === 'Закрыть').trigger('click')
    expect(h.flow.state.detailsVisible).toBe(false); expect(h.runningAction.value).toBe(false)
    expect(sessionStorage.getItem('wb-sync:42:7')).toBeNull()
  })
  it.each(['role', 'busy', 'readonly', 'ineligible', 'mismatch', 'user'])('does not send when %s disallows it', async reason => {
    const h = harness({ busy: () => reason === 'busy', eligible: () => reason !== 'ineligible' })
    if (reason === 'role') h.authStore.isAdmin = false
    if (reason === 'readonly') h.register.readOnly = true
    if (reason === 'mismatch') h.register.id = 8
    if (reason === 'user') h.authStore.user = null
    expect(await h.flow.start()).toBe(false); expect(h.store.startWbSync).not.toHaveBeenCalled()
  })
  it.each(['start', 'progress', 'cancel'])('retains the original %s failure diagnostics while showing one safe message', async action => {
    vi.useFakeTimers()
    const h = harness()
    const error = Object.assign(new Error('technical failure'), { status: 502, data: { trace: 'response-context' }, cause: new Error('original cause') })
    const notify = vi.spyOn(h.alertStore, 'error')
    if (action === 'start') {
      h.store.startWbSync.mockRejectedValueOnce(error)
      await h.flow.start()
    } else if (action === 'progress') {
      h.store.getWbSync.mockRejectedValueOnce(error)
      await h.flow.start()
    } else {
      h.store.getWbSync.mockResolvedValue({ ...complete, finished: false, result: null, percent: 0 })
      await h.flow.start()
      h.store.cancelWbSync.mockRejectedValueOnce(error)
      await h.flow.cancel()
    }
    await flushPromises()
    expect(reportError).toHaveBeenCalledExactlyOnceWith(error, { context: 'WB register synchronization' })
    expect(notify).toHaveBeenCalledOnce()
    expect(notify.mock.calls[0][0]).toBe('Результат синхронизации РВБ неизвестен. Проверьте результат операции')
    if (action !== 'start') expect(h.wrapper.get('[role="alert"]').text()).toContain('Результат синхронизации РВБ неизвестен')
    expect(h.wrapper.text()).not.toContain('technical failure')
    expect(h.store.startWbSync).toHaveBeenCalledOnce()
  })
  it.each([undefined, 408, 499, 502])('recovers ambiguous POST failures %s through GET without replaying POST', async status => {
    const h = harness(); h.store.startWbSync.mockRejectedValueOnce(failure(status))
    await h.flow.start(); await flushPromises()
    expect(h.store.getWbSync).toHaveBeenCalledExactlyOnceWith(7, id)
    expect(h.store.startWbSync).toHaveBeenCalledOnce(); expect(h.flow.state.phase).toBe('idle')
  })
  it('retains the receipt after failed GET and requires acknowledgment when the cached result is gone', async () => {
    const h = harness(); h.store.getWbSync.mockRejectedValue(failure())
    await h.flow.start(); await flushPromises()
    expect(h.flow.state.phase).toBe('recovery'); expect(h.runningAction.value).toBe(true)
    expect(h.wrapper.get('[data-testid="page-alert-region"]').text()).toContain('Результат синхронизации РВБ неизвестен')
    expect(await h.flow.start()).toBe(false)
    h.store.getWbSync.mockRejectedValue(failure(404, 'WbSyncOperationUnavailable'))
    await h.wrapper.get('[data-testid="wb-sync-retry"]').trigger('click'); await flushPromises()
    expect(h.flow.state.phase).toBe('unknown')
    await h.flow.acknowledgeUnknown(); expect(h.flow.state.phase).toBe('unknown')
    h.confirm.mockResolvedValueOnce(true)
    await h.wrapper.get('[data-testid="wb-sync-acknowledge"]').trigger('click'); await flushPromises()
    expect(h.flow.state.phase).toBe('idle'); expect(h.store.startWbSync).toHaveBeenCalledOnce()
  })
  it.each([403])('shows code-less Core authorization denials on POST %s and releases its receipt', async status => {
    const h = harness(); const error = Object.assign(new Error('Недостаточно прав'), { status, data: { msg: 'Недостаточно прав', errors: {} } })
    h.store.startWbSync.mockRejectedValueOnce(error)
    await h.flow.start(); await flushPromises()
    expect(h.flow.state.phase).toBe('idle'); expect(h.store.getWbSync).not.toHaveBeenCalled()
    expect(h.wrapper.get('[role="alert"]').text()).toContain('Недостаточно прав')
    expect(sessionStorage.getItem('wb-sync:42:7')).toBeNull()
  })
  it.each(['start', 'progress', 'cancel'])('uses shared login recovery for a Core 401 during %s without replaying POST', async action => {
    vi.useFakeTimers()
    const h = harness(), auth = useAuthStore()
    auth.user = { id: 42, roles: [roleAdmin] }
    const path = '/registers/7/parcels?mode=paperwork#selected'
    await h.router.push(path)
    const error = Object.assign(Error('expired session'), { status: 401, data: { msg: 'Необходимо войти в систему', errors: {} } })
    const notify = vi.spyOn(h.alertStore, 'error')
    if (action === 'start') h.store.startWbSync.mockRejectedValueOnce(error)
    else if (action === 'progress') h.store.getWbSync.mockRejectedValueOnce(error)
    else h.store.getWbSync.mockResolvedValue({ ...complete, finished: false, result: null, percent: 30 })
    await h.flow.start()
    if (action === 'cancel') {
      h.store.cancelWbSync.mockRejectedValueOnce(error)
      await h.flow.cancel()
    }
    await flushPromises()
    expect(h.router.currentRoute.value.path).toBe('/login')
    expect(auth.returnUrl).toBe(path); expect(auth.user).toBeNull()
    expect(h.flow.state.progress.show).toBe(false)
    expect(notify).toHaveBeenCalledOnce()
    expect(h.wrapper.get('[role="alert"]').text()).toContain('Необходимо войти в систему')
    expect(h.wrapper.text()).not.toContain('expired session')
    expect(reportError).toHaveBeenCalledExactlyOnceWith(error, { context: 'WB register synchronization session recovery' })
    const receipt = sessionStorage.getItem('wb-sync:42:7')
    if (action === 'start') expect(receipt).toBeNull()
    else expect(JSON.parse(receipt).id).toBe(id)
    const reads = h.store.getWbSync.mock.calls.length
    await vi.advanceTimersByTimeAsync(5000)
    expect(h.store.startWbSync).toHaveBeenCalledOnce(); expect(h.store.getWbSync).toHaveBeenCalledTimes(reads)
  })
  it('retains the receipt but shows the actual denial when progress access is revoked', async () => {
    const h = harness(); h.store.getWbSync.mockRejectedValue(Object.assign(Error('Недостаточно прав'), { status: 403, data: { msg: 'Недостаточно прав', errors: {} } }))
    await h.flow.start(); await flushPromises()
    expect(h.flow.state.phase).toBe('recovery'); expect(sessionStorage.getItem('wb-sync:42:7')).not.toBeNull()
    expect(h.wrapper.get('[role="alert"]').text()).toContain('Недостаточно прав')
  })
  it('clears only its own prior result and dialog when administrator scope changes', async () => {
    const h = harness(); await h.flow.start(); await flushPromises()
    h.authStore.isAdmin = false; await flushPromises()
    expect(h.alertStore.alert).toBeNull(); expect(h.flow.state.issues).toEqual([])
    expect(h.flow.state.detailsVisible).toBe(false)
    h.authStore.isAdmin = true; await h.flow.start(); await flushPromises()
    h.alertStore.info('Следующее сообщение'); h.authStore.user.id = 99; await flushPromises()
    expect(h.alertStore.alert.message).toBe('Следующее сообщение')
    expect(h.flow.state.cancelling).toBe(false)
  })
  it('dismisses only the acknowledged unknown-result notification', async () => {
    const h = harness(); h.store.startWbSync.mockResolvedValue({ ...complete, result: null })
    await h.flow.start(); h.confirm.mockResolvedValue(true)
    await h.flow.acknowledgeUnknown()
    expect(h.alertStore.alert).toBeNull()
    await h.flow.start(); h.alertStore.error('Другое сообщение')
    await h.flow.acknowledgeUnknown()
    expect(h.alertStore.alert.message).toBe('Другое сообщение')
  })
  it('does not publish an expired confirmation failure after navigation', async () => {
    const h = harness(); h.store.startWbSync.mockResolvedValue({ ...complete, result: null })
    await h.flow.start()
    let reject
    h.confirm.mockReturnValue(new Promise((_, no) => { reject = no }))
    const pending = h.flow.acknowledgeUnknown()
    h.registerId.value = 8; h.alertStore.error('Сообщение новой страницы')
    const error = Error('confirmation failed'); reject(error); await pending
    expect(h.alertStore.alert.message).toBe('Сообщение новой страницы')
    expect(reportError).toHaveBeenCalledWith(error, { context: 'WB synchronization restart confirmation' })
  })
  it('dismisses its missing-result or storage error on disposal', async () => {
    const h = harness(); h.store.startWbSync.mockResolvedValue({ ...complete, result: null })
    await h.flow.start(); h.flow.stop()
    expect(h.alertStore.alert).toBeNull()
    const storage = { getItem: () => null, setItem: () => { throw Error('unavailable') } }
    const other = harness({ storage }); await other.flow.start()
    expect(other.alertStore.alert).not.toBeNull(); other.flow.stop()
    expect(other.alertStore.alert).toBeNull()
  })
  it('unlocks only on a typed admission rejection and displays its Russian error', async () => {
    const h = harness(); h.store.startWbSync.mockRejectedValueOnce(failure(409, 'WbSyncReadOnly'))
    await h.flow.start(); await flushPromises()
    expect(h.flow.state.phase).toBe('idle'); expect(h.store.getWbSync).not.toHaveBeenCalled()
    expect(h.wrapper.get('[data-testid="page-alert-region"]').text()).toContain('Не удалось выполнить синхронизацию')
  })
  it('does not start without durable receipt storage', async () => {
    const h = harness({ storage: { setItem: () => { throw Error('unavailable') } } })
    expect(await h.flow.start()).toBe(false)
    expect(h.store.startWbSync).not.toHaveBeenCalled()
    expect(h.wrapper.get('[data-testid="page-alert-region"]').text()).toContain('Операция не запущена')
  })
  it('recovers a known simulation label on F5 even while the source is missing', async () => {
    sessionStorage.setItem('wb-sync:42:7', JSON.stringify({ id, registerId: 7, userId: 42, simulation: true }))
    const pending = new Promise(() => {})
    const store = { getWbSync: vi.fn().mockReturnValue(pending) }
    const h = harness({ store, register: () => null })
    await flushPromises()
    expect(h.wrapper.text()).toContain('Имитация передачи статусов')
    expect(store.getWbSync).toHaveBeenCalledWith(7, id)
  })
  it('persists the returned mode, clamps progress and polls until terminal failure', async () => {
    vi.useFakeTimers()
    const h = harness(); h.store.getWbSync.mockResolvedValueOnce({ ...complete, finished: false, percent: 150, result: null })
      .mockResolvedValueOnce({ ...complete, error: 'Ошибка журнала', result: { ...result, failure: 'Unexpected' } })
    await h.flow.start(); await flushPromises()
    expect(h.flow.state.progress.percent).toBe(99)
    expect(JSON.parse(sessionStorage.getItem('wb-sync:42:7')).simulation).toBe(true)
    expect(h.wrapper.get('[data-testid="percent"]').text()).toBe('99%')
    await vi.advanceTimersByTimeAsync(1000)
    expect(h.wrapper.get('[data-testid="page-alert-region"]').text()).toContain('Ошибка журнала')
    expect(h.flow.state.phase).toBe('idle')
  })
  it.each([
    ['System.InvalidOperationException: database unavailable', 'Не удалось завершить синхронизацию РВБ'],
    ['System.InvalidOperationException: Не удалось открыть журнал Track-AbC', 'Не удалось завершить синхронизацию РВБ'],
    ['Не удалось передать документ "Track-AbC"', 'Не удалось передать документ "Track-AbC"']
  ])('normalizes a terminal error before appending the summary: %s', async (error, message) => {
    const h = harness()
    h.store.getWbSync.mockResolvedValue({ ...complete, error })
    const notify = vi.spyOn(h.alertStore, 'error')
    await h.flow.start(); await flushPromises()
    expect(h.wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(h.wrapper.get('[role="alert"]').text()).toContain(`${message}. ${wbSyncSummary(result)}`)
    expect(h.wrapper.text()).not.toContain('System.InvalidOperationException')
    expect(notify).toHaveBeenCalledOnce()
    expect(reportError).toHaveBeenCalledExactlyOnceWith(error, { context: 'WB register synchronization terminal result' })
    expect(h.flow.state.phase).toBe('idle')
    expect(sessionStorage.getItem('wb-sync:42:7')).toBeNull()
  })
  it('keeps cancellation in progress until known terminal results arrive', async () => {
    vi.useFakeTimers()
    const h = harness(); h.store.getWbSync.mockResolvedValue({ ...complete, finished: false, result: null, percent: 0 })
    await h.flow.start(); await flushPromises()
    expect(h.flow.state.canCancel).toBe(true)
    h.store.cancelWbSync.mockResolvedValue({ ...complete, phase: 'cancelled', result: { ...result, processed: 2 } })
    await h.wrapper.get('[data-testid="operation-cancel"]').trigger('click'); await flushPromises()
    expect(h.wrapper.get('[data-testid="page-alert-region"]').text()).toContain('Операция отменена')
    expect(h.store.cancelWbSync).toHaveBeenCalledExactlyOnceWith(7, id)
    expect(await h.flow.cancel()).toBe(false)
  })
  it('recovers from a lost cancellation response with GET only', async () => {
    vi.useFakeTimers()
    const h = harness(); h.store.getWbSync.mockResolvedValue({ ...complete, finished: false, result: null, percent: null })
    await h.flow.start(); h.store.cancelWbSync.mockRejectedValue(failure())
    await h.flow.cancel(); await flushPromises()
    expect(h.flow.state.phase).toBe('recovery')
    h.store.getWbSync.mockResolvedValue(complete); await h.flow.retry()
    expect(h.flow.state.phase).toBe('idle'); expect(h.store.startWbSync).toHaveBeenCalledOnce()
  })
  it('ignores late responses after the route or administrator changes', async () => {
    let reject
    const h = harness(); h.store.startWbSync.mockReturnValue(new Promise((_, no) => { reject = no }))
    const started = h.flow.start(); h.authStore.isAdmin = false
    reject(failure()); await started
    expect(h.runningAction.value).toBe(false); expect(h.alertStore.alert).toBeNull()
    expect(reportError).toHaveBeenCalled()
    h.registerId.value = 8; h.authStore.isAdmin = true
    expect(h.store.getWbSync).not.toHaveBeenCalled()
  })
  it.each(['route', 'account', 'unmount', 'replacement', 'cleanup failure'])('cleans only its rejected start receipt after a late 401: %s', async scope => {
    const storage = scope === 'cleanup failure' ? { getItem: vi.fn().mockReturnValue(null), setItem: vi.fn(), removeItem: vi.fn() } : sessionStorage
    const h = harness({ storage })
    let reject
    h.store.startWbSync.mockReturnValue(new Promise((_, no) => { reject = no }))
    const started = h.flow.start(), replacement = { id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', userId: 42, registerId: 7 }
    if (scope === 'account') h.authStore.user.id = 99
    else if (scope === 'unmount') h.wrapper.unmount()
    else h.registerId.value = 8
    if (scope === 'replacement') storage.setItem('wb-sync:42:7', JSON.stringify(replacement))
    const cleanupError = Error('receipt read failed')
    if (scope === 'cleanup failure') storage.getItem.mockImplementation(() => { throw cleanupError })
    h.alertStore.info('Сообщение текущей страницы')
    const error = failure(401)
    reject(error); await started
    expect(h.alertStore.alert.message).toBe('Сообщение текущей страницы')
    expect(h.router.currentRoute.value.path).not.toBe('/login')
    expect(h.store.getWbSync).not.toHaveBeenCalled(); expect(h.store.startWbSync).toHaveBeenCalledOnce()
    expect(reportError).toHaveBeenCalledWith(error, { context: 'WB operation after navigation' })
    if (scope === 'cleanup failure') expect(reportError).toHaveBeenCalledWith(cleanupError, { context: 'rejected WB operation receipt cleanup' })
    else if (scope === 'replacement') expect(JSON.parse(storage.getItem('wb-sync:42:7'))).toEqual(replacement)
    else expect(storage.getItem('wb-sync:42:7')).toBeNull()
  })
  it('keeps an unknown receipt if a terminal response has no result', async () => {
    const h = harness(); h.store.startWbSync.mockResolvedValue({ ...complete, result: null })
    await h.flow.start(); await flushPromises()
    expect(h.flow.state.phase).toBe('unknown'); expect(sessionStorage.getItem('wb-sync:42:7')).not.toBeNull()
    h.confirm.mockRejectedValueOnce(Error('failed'))
    await h.flow.acknowledgeUnknown()
    expect(h.wrapper.get('[data-testid="page-alert-region"]').text()).toContain('Не удалось подтвердить')
  })
  it('renders real counts and all structured issue kinds without third-party text', () => {
    expect(wbSyncSummary({ ...result, simulation: false, reported: 1, duplicates: 2 })).toContain('передано: 1, уже передано: 2')
    expect(wbSyncIssueText({ kind: 'SimulationHistoryNotSaved' })).toBe('Имитация выполнена, история не сохранена')
    expect(wbSyncSummary({ ...result, simulated: 0, issues: [{ kind: 'SimulationHistoryNotSaved' }] }))
      .toContain('имитаций сохранено в истории: 0')
    for (const kind of ['MissingIdentifiers', 'SourceConflict', 'Rejected', 'HistoryNotSaved', 'SimulationHistoryNotSaved', 'OutcomeUnknown', 'future']) {
      expect(wbSyncIssueText({ kind, wbCode: 121, remoteAccepted: true })).toContain('код ошибки: 121')
      expect(wbSyncIssueText({ kind })).toMatch(/[А-Яа-я]/)
    }
  })
})
