// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks UI application.

import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import LookupMonitorView from '@/views/Scanjob_LookupMonitor_View.vue'
import LoginView from '@/views/User_LoginView.vue'
import ParcelWhFilterSelectors from '@/components/ParcelWhFilterSelectors.vue'
import ParcelSavedFilterSelector from '@/components/ParcelSavedFilterSelector.vue'
import PaginationFooter from '@/components/PaginationFooter.vue'
import LocalLabelPrinting from '@/components/LocalLabelPrinting.vue'
import { WBRN_REGISTER_ID } from '@/helpers/company.constants.js'
import { scanjobMonitorArea } from '@/helpers/scanjob.monitor.helpers.js'
import { useAlertStore } from '@/stores/alert.store.js'
import { vuetifyStubs } from './helpers/test-utils.js'

const api = vi.hoisted(() => ({ listStart: vi.fn(), listStop: vi.fn(), restart: vi.fn(), load: vi.fn(), createChannel: vi.fn(), start: vi.fn(), stop: vi.fn(),
  followUser: vi.fn(), clearFollowUser: vi.fn(), loadFollowUsers: vi.fn(), setFollowUser: vi.fn(), followUserId: null,
  loadRegister: vi.fn(), downloadExcel: vi.fn(), resolveTarget: vi.fn(), exportStickers: vi.fn(),
  scanParcel: vi.fn(), scanParcels: vi.fn(), confirm: vi.fn(), ensureOpsLoaded: vi.fn(),
  isWhOperator: false, registerReadOnly: false,
  filters: vi.fn(), push: vi.fn(), replace: vi.fn(), back: vi.fn(),
  beforeResolve: vi.fn(), afterEach: vi.fn(), onError: vi.fn(),
  setScanjobMonitorMode: vi.fn(), clearSession: vi.fn(), canOpenParcel: true, returnUrl: null,
  routed: false, route: { query: {} }, currentRoute: { value: { fullPath: '/scanjobs/8/monitor/lookup' } } }))

vi.mock('vue-router', async importOriginal => {
  const original = await importOriginal()
  return {
    ...original,
    useRoute: () => api.routed ? original.useRoute() : api.route,
    useRouter: () => api
  }
})
vi.mock('@/router', () => ({ default: api }))
vi.mock('@/composables/useAppConfirm.js', () => ({ useAppConfirm: () => api.confirm }))
vi.mock('@/stores/scanjobs.store.js', () => ({
  useScanjobsStore: () => ({
    scanjobMonitorArea,
    ops: { constants: { inProgressStatus: 15, parcelOnlyType: 10, boxOnlyType: 20, lookupOperation: 30 } },
    ensureOpsLoaded: api.ensureOpsLoaded,
    restart: api.restart,
    createScanJobsListChannel: () => ({ start: api.listStart, stop: api.listStop }),
    scanParcel: api.scanParcel,
    scanParcels: api.scanParcels,
    loadLookupMonitorPage: api.load,
    downloadLookupExcel: api.downloadExcel,
    createLookupMonitorChannel: api.createChannel,
    loadMonitorFollowUsers: api.loadFollowUsers,
    resolveMonitorTarget: api.resolveTarget
  })
}))
vi.mock('@/stores/registers.store.js', () => ({
  useRegistersStore: () => ({ item: { id: 42, readOnly: api.registerReadOnly }, getById: api.loadRegister,
    getTransportationDocument: () => 'Авианакладная' })
}))
vi.mock('@/stores/boxes.store.js', () => ({
  useBoxesStore: () => ({ downloadRegisterStickers: api.exportStickers })
}))
vi.mock('@/stores/auth.store.js', () => ({ useAuthStore: () => ({
  hasLogistRole: api.canOpenParcel, isWhManagerPlus: !api.isWhOperator, isWhOperator: api.isWhOperator,
  setScanjobMonitorMode: api.setScanjobMonitorMode,
  clearSession: api.clearSession, set returnUrl(value) { api.returnUrl = value },
  scanjobmonitor_follow_user_id: api.followUserId, setScanjobMonitorFollowUserId: api.setFollowUser
}) }))
vi.mock('@/stores/parcel.filters.store.js', () => ({
  useParcelFiltersStore: () => ({ filters: [{ id: 9, name: 'Склад' }], getAll: api.filters })
}))

const trailingHeaders = ['Номер коробки', 'Статус', 'Пользователь\nВремя\nСканированный код',
  'Описание', 'Вес, кг', 'Количество']

function lookupSnapshot(overrides = {}) {
  return {
    scanJobId: 8, scanJobName: 'Поиск пропущенных посылок', type: 30, operation: 30, status: 15, registerId: 42, registerType: 1,
    totalBoxes: 5, boxesWithStickerScanned: 2, boxesWithStickerNotScanned: 3,
    totalParcels: 100, parcelsWithStickerScanned: 4, parcelsWithStickerNotScanned: 96,
    lookupFoundCount: 1, lookupNotFoundCount: 1,
    lookupPage: { page: 2, totalCount: 75, items: [
      { found: true, ozonId: '000-ID', boxId: 7, boxNumber: 'B-55', boxSticker: 'B-LABEL',
        boxStickerScanned: true, boxFoundCount: 2, boxTargetCount: 2,
        parcel: { parcelId: 312, parcelNumber: '0001-1', barcode: '001-LABEL', productName: 'Куртка', quantity: 3,
          weightKg: 2, adjustedWeightKg: 2.3, zoneName: 'Красная зона', statusTitle: 'Выпуск',
          stickerScanned: true, scannedUserName: 'Иванов Иван', scannedTime: '2026-11-25T14:35:00', scannedSticker: 'SCAN-01',
          checkStatusProjection: { kind: 20, title: 'Запрет', restrictionReason: 'Наименование запрещено' } } },
      { found: false, boxId: 9, boxNumber: 'B-56', boxStickerScanned: false, boxFoundCount: 0, boxTargetCount: 2,
        parcel: { parcelId: 313, parcelNumber: '0001-2' } }
    ] },
    ...overrides
  }
}

let wrapper
let handlers
let onConnectionError
const reconnecting = ref(false)

function openMonitor(navigation) {
  const table = vuetifyStubs['v-data-table-server']
  wrapper = mount(navigation ? RouterView : LookupMonitorView, {
    props: navigation ? {} : { id: 8 },
    global: {
      plugins: navigation ? [navigation] : [],
      stubs: {
        ...vuetifyStubs, LocalLabelPrinting: true, 'font-awesome-icon': true, 'v-btn': { template: '<button><slot /></button>' },
        'v-data-table-server': {
          ...table, props: [...table.props, 'rowProps'],
          template: table.template
            .replace('class="v-data-table-row"', 'class="v-data-table-row" v-bind="rowProps({ item })"')
            .replace('class="v-data-table-cell"', 'class="v-data-table-cell" v-bind="header.cellProps?.({ item })"')
        },
        'v-tooltip': { props: ['text'], template: '<div><slot name="activator" :props="{ \'aria-label\': text }"></slot><slot></slot></div>' }
      }
    }
  })
  return wrapper
}

async function openRoutedMonitor({ previousPath } = {}) {
  const navigation = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/scanjobs/:id/monitor/lookup', name: 'scanjob-monitor-lookup', component: LookupMonitorView,
      props: route => ({ id: Number(route.params.id) }) },
    { path: '/login', component: LoginView }
  ] })
  if (previousPath) await navigation.push(previousPath)
  await navigation.push(api.currentRoute.value.fullPath)
  api.routed = true
  api.currentRoute = navigation.currentRoute
  api.options = navigation.options
  api.replace.mockImplementation(navigation.replace)
  api.resolve = navigation.resolve
  api.beforeResolve.mockImplementation(navigation.beforeResolve)
  api.afterEach.mockImplementation(navigation.afterEach)
  api.onError.mockImplementation(navigation.onError)
  openMonitor(navigation)
  return navigation
}

function setLookupFilter(label, value) {
  const field = wrapper.getComponent(ParcelWhFilterSelectors).findAll('.v-text-field-stub')
    .find(field => field.get('span').text() === label)
  expect(field, `Lookup filter ${label}`).toBeDefined()
  return field.get('input').setValue(value)
}

function expectDiagnostics(...entries) {
  const expected = entries.map(([context, error]) => [`[${context}]`, error])
  const logError = console.error.bind(console)
  const diagnostics = vi.spyOn(console, 'error').mockImplementation((...args) => {
    if (!expected.some(call => call.length === args.length && call.every((arg, index) => arg === args[index]))) {
      logError(...args)
    }
  })
  onTestFinished(() => expect(diagnostics.mock.calls).toEqual(expected))
}

const followedRow = '.monitor-followed-parcel-row'

function scanEvent(scanCodeId, parcelId) {
  return { scanJobId: 8, userId: 21, scanCodeId, lookupParcelMatched: parcelId != null, followTarget: { parcelId } }
}

async function sendScan(event) {
  await api.followUser.mock.lastCall[2].onFollowEvent(event)
  await vi.advanceTimersByTimeAsync(150)
  await flushPromises()
}

function followedPage(page, parcelId) {
  const snapshot = lookupSnapshot()
  snapshot.lookupPage = { ...snapshot.lookupPage, page, followedParcelId: parcelId }
  return snapshot
}

beforeEach(() => {
  setActivePinia(createPinia())
  vi.resetAllMocks()
  api.canOpenParcel = true
  api.isWhOperator = false
  api.registerReadOnly = false
  api.returnUrl = null
  api.followUserId = null
  reconnecting.value = false
  api.loadRegister.mockResolvedValue(true)
  api.loadFollowUsers.mockResolvedValue([{ id: 21, displayName: 'Оператор 21' }])
  api.followUser.mockResolvedValue(true)
  api.clearFollowUser.mockResolvedValue(true)
  api.route.query = { page: '2', stickerPrefix: '00', parcelFilterId: '9' }
  api.routed = false
  api.currentRoute = { value: { name: 'scanjob-monitor-lookup', params: { id: '8' },
    fullPath: '/scanjobs/8/monitor/lookup?page=2&stickerPrefix=00&parcelFilterId=9' } }
  api.load.mockResolvedValue(lookupSnapshot())
  api.confirm.mockResolvedValue(true)
  api.listStart.mockResolvedValue(true)
  api.listStop.mockResolvedValue(true)
  api.beforeResolve.mockReturnValue(() => {})
  api.replace.mockImplementation(async location => {
    if (location === '/login') api.currentRoute.value = { path: '/login', fullPath: '/login' }
  })
  api.start.mockImplementation(async (_id, callbacks) => { handlers = callbacks })
  api.createChannel.mockImplementation(callback => {
    onConnectionError = callback
    return { start: api.start, reconnecting, followUser: api.followUser, clearFollowUser: api.clearFollowUser, stop: api.stop }
  })
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('Lookup monitor', () => {
  const exportSelector = 'button[aria-label="Выгрузить"]'

  it('restarts in lookup mode, resets filters and ignores delayed events for the source', async () => {
    api.load.mockImplementation(async id => lookupSnapshot({ scanJobId: id, lookupRemainingCount: 1,
      lookupPage: { page: id === 8 ? 2 : 1, totalCount: 1, items: [] } }))
    api.restart.mockResolvedValue(9)
    const navigation = await openRoutedMonitor()
    await flushPromises()
    const old = handlers
    expect(wrapper.findAll('.header-actions-bar button').slice(-2).map(button => button.attributes('aria-label')))
      .toEqual(['Перезапуск', 'Закрыть'])
    await wrapper.get('button[aria-label="Перезапуск"]').trigger('click')
    await flushPromises()
    expect(api.restart).toHaveBeenCalledExactlyOnceWith(8)
    expect(navigation.currentRoute.value.fullPath).toBe('/scanjobs/9/monitor/lookup')
    expect(api.stop).toHaveBeenCalled()
    expect(api.start).toHaveBeenLastCalledWith(9, expect.anything())
    old.onClosed(8, 20)
    await flushPromises()
    expect(wrapper.get('button[aria-label="Перезапуск"]').element.disabled).toBe(false)
  })

  it('coalesces overlapping paused lifecycle reads and ignores stale counts', async () => {
    let finishRead
    api.load.mockResolvedValueOnce(lookupSnapshot({ status: 18, lookupRemainingCount: 1 }))
      .mockReturnValueOnce(new Promise(resolve => { finishRead = resolve }))
      .mockResolvedValue(lookupSnapshot({ status: 20, lookupRemainingCount: 0 }))
    openMonitor()
    await flushPromises()
    const { onChanged } = api.listStart.mock.lastCall[0]
    await Promise.all([onChanged(), onChanged()])
    expect(api.load).toHaveBeenCalledTimes(2)
    finishRead(lookupSnapshot({ status: 18, lookupRemainingCount: 3 }))
    await flushPromises()
    expect(api.load).toHaveBeenCalledTimes(3)
    expect(wrapper.get('button[aria-label="Перезапуск"]').element.disabled).toBe(true)
    expect(api.listStop).toHaveBeenCalledOnce()
  })

  it('rechecks paused lookup counts and resumes observation after start', async () => {
    api.load.mockResolvedValue(lookupSnapshot({ lookupRemainingCount: 1 }))
    openMonitor()
    await flushPromises()
    api.load.mockResolvedValue(lookupSnapshot({ status: 18, lookupRemainingCount: 0 }))
    handlers.onClosed(8, 18)
    await flushPromises()
    expect(wrapper.get('button[aria-label="Перезапуск"]').element.disabled).toBe(true)
    api.load.mockResolvedValue(lookupSnapshot({ status: 15, lookupRemainingCount: 1 }))
    await api.listStart.mock.lastCall[0].onChanged()
    await flushPromises()
    expect(api.start).toHaveBeenCalledTimes(2)
    expect(api.listStop).toHaveBeenCalledOnce()
    expect(wrapper.get('button[aria-label="Перезапуск"]').element.disabled).toBe(false)
  })

  it.each(['RegisterReadOnly', 'ScanJobNoRemainingTargets'])('locks lookup restart after %s', async code => {
    api.load.mockResolvedValue(lookupSnapshot({ lookupRemainingCount: 1 }))
    api.restart.mockRejectedValueOnce({ status: 409, data: { code, msg: 'Перезапуск невозможен' } })
    openMonitor()
    await flushPromises()
    const action = wrapper.get('button[aria-label="Перезапуск"]')
    await action.trigger('click')
    await flushPromises()
    expect(action.element.disabled).toBe(true)
    expect(wrapper.get('[role="alert"]').text()).toContain('Перезапуск невозможен')
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.find('.read-only-notice').exists()).toBe(code === 'RegisterReadOnly')
  })

  it('disables restart when the final parcel is confirmed in a live lookup', async () => {
    vi.useFakeTimers()
    api.load.mockResolvedValue(lookupSnapshot({ lookupRemainingCount: 1 }))
    openMonitor()
    await flushPromises()
    const action = wrapper.get('button[aria-label="Перезапуск"]')
    expect(action.element.disabled).toBe(false)
    api.load.mockResolvedValue(lookupSnapshot({ lookupRemainingCount: 0 }))
    handlers.onSnapshot({ scanJobId: 8, area: scanjobMonitorArea.Lookup })
    await vi.advanceTimersByTimeAsync(150)
    await flushPromises()
    expect(action.element.disabled).toBe(true)
  })

  async function openExportMenu() {
    await wrapper.get(exportSelector).trigger('click')
    return wrapper.findAll('.action-button-2l__menu [role="menuitem"]')
  }

  it('exports from the header immediately before Close even for a completed read-only job without changing the view', async () => {
    api.isWhOperator = true
    api.canOpenParcel = false
    api.registerReadOnly = true
    api.load.mockResolvedValue(lookupSnapshot({ status: 20, readOnly: true }))
    Object.assign(api.route.query, { sortBy: 'postingNumber', sortOrder: 'desc' })
    let finish
    api.downloadExcel.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
    openMonitor()
    await flushPromises()
    const button = wrapper.get(exportSelector)
    const buttons = wrapper.findAll('.header-actions-bar button').map(item => item.element)
    const close = wrapper.get('button[data-testid="scanjob-monitor-close-action"]')
    expect(buttons[buttons.indexOf(close.element) - 1]).toBe(button.element)
    expect(button.get('font-awesome-icon-stub').attributes('icon')).toBe('fa-solid fa-file-export')
    expect(button.element.closest('div').textContent).toContain('Выгрузить')
    const options = await openExportMenu()
    expect(options.map(option => option.text())).toEqual(['Посылки'])
    expect(api.downloadExcel).not.toHaveBeenCalled()
    await options[0].trigger('click')
    expect(button.element.disabled).toBe(true)
    await button.trigger('click')
    expect(api.downloadExcel).toHaveBeenCalledExactlyOnceWith(8, { sortBy: 'postingNumber', sortOrder: 'desc' })
    finish(true)
    await flushPromises()
    expect(button.element.disabled).toBe(false)
    expect(api.load).toHaveBeenCalledOnce()
    expect(api.replace).not.toHaveBeenCalled()
    expect(api.route.query).toMatchObject({ page: '2', parcelFilterId: '9', stickerPrefix: '00' })
  })

  it('presents a download failure once, allows retry and ignores late alerts after closing', async () => {
    const alerts = vi.spyOn(useAlertStore(), 'error')
    const diagnostics = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const failure = new Error('Workbook failed')
    api.downloadExcel.mockRejectedValueOnce(failure)
    openMonitor()
    await flushPromises()
    const button = wrapper.get(exportSelector)
    const [parcels] = await openExportMenu()
    await parcels.trigger('click')
    await flushPromises()
    expect(alerts).toHaveBeenCalledOnce()
    expect(wrapper.text()).toContain('Не удалось выгрузить посылки для поиска в Excel')
    expect(wrapper.text()).not.toContain(failure.message)
    expect(button.element.disabled).toBe(false)
    let reject
    api.downloadExcel.mockReturnValueOnce(new Promise((_, fail) => { reject = fail }))
    const [retry] = await openExportMenu()
    await retry.trigger('click')
    expect(api.downloadExcel).toHaveBeenCalledTimes(2)
    wrapper.unmount()
    wrapper = null
    reject(failure)
    await flushPromises()
    expect(alerts).toHaveBeenCalledOnce()
    expect(diagnostics).toHaveBeenCalledTimes(2)
  })

  it('locks the export menu during the register CSV download and shows a single error before retry', async () => {
    const alerts = vi.spyOn(useAlertStore(), 'error')
    let reject
    api.exportStickers.mockReturnValueOnce(new Promise((_, fail) => { reject = fail }))
    openMonitor()
    await flushPromises()
    const [, stickers] = await openExportMenu()
    await stickers.trigger('click')
    expect(wrapper.get(exportSelector).element.disabled).toBe(true)
    reject(new Error('CSV failed'))
    await flushPromises()
    expect(alerts).toHaveBeenCalledOnce()
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось выгрузить коды стикеров всей партии')
    expect(wrapper.get(exportSelector).element.disabled).toBe(false)
    const [, retry] = await openExportMenu()
    await retry.trigger('click')
    await flushPromises()
    expect(api.exportStickers).toHaveBeenCalledTimes(2)
    expect(api.downloadExcel).not.toHaveBeenCalled()
  })

  it('switches back to boxes from the header and can close directly', async () => {
    openMonitor()
    await flushPromises()
    const button = wrapper.get('.header-actions-bar button[data-testid="scanjob-monitor-mode-toggle"]')
    expect(button.attributes('aria-label')).toBe('Монитор сканирования')
    expect(button.get('font-awesome-icon-stub').attributes('icon')).toBe('fa-solid fa-sort')
    expect(button.classes()).not.toContain('anti-btn-green')
    expect(button.element.closest('.header-actions-group')).toBe(
      wrapper.get('button[data-testid="scanjob-monitor-follow-user-open"]').element.closest('.header-actions-group')
    )
    expect(wrapper.getComponent(LocalLabelPrinting).props()).toMatchObject({ scanJobId: 8, active: true })
    expect(wrapper.get('button[data-testid="scanjob-monitor-jump-open"]').isVisible()).toBe(true)
    expect(wrapper.get('button[data-testid="scanjob-monitor-unregistered-action"]').isVisible()).toBe(true)
    expect(wrapper.find('button[data-testid="register-export-stickers"]').exists()).toBe(false)
    expect(wrapper.get(exportSelector).attributes('aria-haspopup')).toBe('menu')
    expect(wrapper.find('nav[aria-label="Режим монитора сканирования"]').exists()).toBe(false)
    api.replace.mockImplementationOnce(async location => {
      api.currentRoute.value = { ...location, fullPath: '/scanjobs/8/monitor' }
    })
    await button.trigger('click')
    await flushPromises()
    expect(api.replace).toHaveBeenCalledExactlyOnceWith({ name: 'scanjob-monitor-register', params: { id: 8 } })
    expect(api.setScanjobMonitorMode).toHaveBeenCalledExactlyOnceWith('boxes')
    await wrapper.get('.header-actions-bar button[data-testid="scanjob-monitor-close-action"]').trigger('click')
    expect(api.back).toHaveBeenCalledOnce()
  })

  it.each(['disabled'])('handles a pending scanner selection that is %s', async outcome => {
    api.followUserId = 21
    api.loadFollowUsers.mockResolvedValue([
      { id: 21, displayName: 'Оператор 21' }, { id: 22, displayName: 'Оператор 22' }
    ])
    openMonitor()
    await flushPromises()
    reconnecting.value = true
    handlers.onReconnecting()
    await wrapper.get('button[data-testid="scanjob-monitor-follow-user-open"]').trigger('click')
    const select = wrapper.findAllComponents({ name: 'v-select' })
      .find(component => component.props('label') === 'Следить за сканером')
    expect(select).toBeDefined()
    const apply = wrapper.get('button[data-testid="scanjob-monitor-follow-user-apply"]')
    let confirmSelection, rejectSelection
    api.followUser.mockImplementationOnce(() => new Promise((resolve, reject) => {
      confirmSelection = resolve
      rejectSelection = reject
    }))

    select.vm.$emit('update:modelValue', 22)
    await apply.trigger('click')
    await flushPromises()
    expect(api.followUser).toHaveBeenLastCalledWith(8, 22, expect.any(Object))
    expect(api.setFollowUser).not.toHaveBeenCalled()
    expect(apply.element.disabled).toBe(false)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)

    if (outcome === 'disabled') {
      select.vm.$emit('update:modelValue', null)
      await apply.trigger('click')
      await flushPromises()
      confirmSelection(false)
    } else {
      reconnecting.value = false
      if (outcome === 'refused') rejectSelection(new Error('Scanner not available'))
      else confirmSelection(true)
    }
    await flushPromises()

    if (outcome === 'refused') {
      expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
      expect(wrapper.get('[role="alert"]').text()).toContain('Ошибка при загрузке монитора сканирования')
      expect(api.setFollowUser).not.toHaveBeenCalled()
      expect(apply.element.disabled).toBe(false)
      return
    }
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(api.setFollowUser).toHaveBeenCalledExactlyOnceWith(outcome === 'disabled' ? null : 22)
    expect(wrapper.get('button[data-testid="scanjob-monitor-follow-user-open"]').classes().includes('anti-btn-green'))
      .toBe(outcome === 'applied')
  })

  it('retains an explicit parcel selection from the opening URL', async () => {
    api.currentRoute.value.fullPath += '&selectedParcelId=313'
    await openRoutedMonitor()
    await flushPromises()
    expect(wrapper.get(followedRow).text()).toContain('0001-2')
    expect(api.load.mock.lastCall[1]).not.toHaveProperty('followParcelId')
  })

  it('restores the previous URL if a box arrives as an automatic replacement finishes', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    api.followUserId = 21
    const navigation = await openRoutedMonitor()
    await flushPromises()
    const previous = navigation.currentRoute.value.fullPath
    let newerEvent
    const unguard = navigation.afterEach((to, _from, failure) => {
      if (!failure && to.query.page === '1') {
        newerEvent = api.followUser.mock.lastCall[2].onFollowEvent(scanEvent(2))
      }
    })
    api.load.mockResolvedValueOnce(followedPage(1, 313))
    await sendScan(scanEvent(1, 313))
    await newerEvent
    unguard()
    expect(newerEvent).toBeDefined()
    expect(navigation.currentRoute.value.fullPath).toBe(previous)
    expect(wrapper.getComponent(PaginationFooter).props('page')).toBe(2)
    expect(wrapper.find(followedRow).exists()).toBe(false)
    expect(api.replace).toHaveBeenCalledTimes(2)
  })

  it.each(['follow disabled'])('preserves the displayed URL if %s cancels a pending jump', async cancellation => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    api.followUserId = 21
    const navigation = await openRoutedMonitor()
    await flushPromises()
    const initial = navigation.currentRoute.value.fullPath
    const scroll = vi.fn()
    wrapper.findAll('.v-data-table-row')[0].element.scrollIntoView = scroll
    api.load.mockResolvedValueOnce(followedPage(2, 312))
    await sendScan(scanEvent(1, 312))
    let unblock
    const unguard = navigation.beforeResolve(to => Number(to.query.page) === 1
      ? new Promise(resolve => { unblock = resolve }) : true)
    api.load.mockResolvedValueOnce(followedPage(1, 313))
    await sendScan(scanEvent(2, 313))
    expect(unblock).toEqual(expect.any(Function))
    expect(wrapper.getComponent(PaginationFooter).props('loading')).toBe(false)
    const followButton = wrapper.get('button[data-testid="scanjob-monitor-follow-user-open"]')
    expect(followButton.element.disabled).toBe(false)

    if (cancellation === 'box scan') {
      await sendScan({ ...scanEvent(3), followTarget: { area: 1, boxId: 7 } })
    } else if (cancellation === 'reconnecting') {
      handlers.onReconnecting()
    } else {
      await followButton.trigger('click')
      const select = wrapper.findAllComponents({ name: 'v-select' })
        .find(component => component.props('label') === 'Следить за сканером')
      select.vm.$emit('update:modelValue', null)
      await wrapper.get('button[data-testid="scanjob-monitor-follow-user-apply"]').trigger('click')
      await flushPromises()
      expect(api.setFollowUser).toHaveBeenCalledWith(null)
    }
    unblock()
    await flushPromises()
    unguard()
    expect(navigation.currentRoute.value.fullPath).toBe(initial)
    expect(wrapper.getComponent(PaginationFooter).props('page')).toBe(2)
    expect(wrapper.get(followedRow).text()).toContain('0001-1')
    expect(scroll).toHaveBeenCalledOnce()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('lets a user change page during a slow follow read', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    api.followUserId = 21
    const navigation = await openRoutedMonitor()
    await flushPromises()
    let finishFollow
    api.load.mockImplementationOnce(() => new Promise(resolve => { finishFollow = resolve }))
    await sendScan(scanEvent(1, 313))
    const footer = wrapper.getComponent(PaginationFooter)
    const previous = footer.get('button[icon="$prev"]')
    expect(previous.element.disabled).toBe(false)
    await previous.trigger('click')
    api.load.mockResolvedValueOnce(followedPage(1, null))
    finishFollow(followedPage(2, 313))
    await flushPromises()
    expect(navigation.currentRoute.value.query.page).toBe('1')
    expect(footer.props('page')).toBe(1)
    expect(wrapper.find(followedRow).exists()).toBe(false)
    expect(api.load.mock.lastCall[1]).not.toHaveProperty('followParcelId')
  })

  it('defers the ordinary reload until an in-flight browser Back finishes', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    api.followUserId = 21
    const navigation = await openRoutedMonitor()
    await flushPromises()
    api.load.mockResolvedValueOnce(followedPage(1, null))
    await navigation.push({ query: { ...navigation.currentRoute.value.query, page: '1' } })
    await flushPromises()

    let finishFollow
    api.load.mockImplementationOnce(() => new Promise(resolve => { finishFollow = resolve }))
    await sendScan(scanEvent(1, 313))
    let finishBack
    const unguard = navigation.beforeEach(to => to.query.page === '2'
      ? new Promise(resolve => { finishBack = resolve }) : true)
    navigation.back()
    await flushPromises()
    expect(finishBack).toEqual(expect.any(Function))
    finishFollow(followedPage(2, 313))
    await sendScan(scanEvent(2, 313))
    expect(api.load).toHaveBeenCalledTimes(3)
    expect(navigation.currentRoute.value.query.page).toBe('1')
    expect(wrapper.find(followedRow).exists()).toBe(false)

    finishBack()
    await flushPromises()
    unguard()
    expect(navigation.currentRoute.value.query.page).toBe('2')
    expect(wrapper.getComponent(PaginationFooter).props('page')).toBe(2)
    expect(api.load.mock.lastCall[1]).not.toHaveProperty('followParcelId')
  })

  it.each(['rejected'])('resumes Lookup after a redirected browser Back is %s', async outcome => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    api.followUserId = 21
    const navigation = await openRoutedMonitor()
    await flushPromises()
    api.load.mockResolvedValueOnce(followedPage(1, null))
    await navigation.push({ query: { ...navigation.currentRoute.value.query, page: '1' } })
    await flushPromises()

    const error = new Error('Redirected navigation failed')
    const onError = vi.fn()
    const removeErrorHandler = navigation.onError(onError)
    const unguard = navigation.beforeEach(to => {
      if (to.query.page === '2') return { query: { ...to.query, page: '1', stickerPrefix: 'REDIRECTED' } }
      if (to.query.stickerPrefix === 'REDIRECTED') {
        if (outcome === 'aborted') return false
        if (outcome === 'rejected') throw error
      }
    })
    if (outcome === 'completed') api.load.mockResolvedValueOnce(followedPage(1, null))
    navigation.back()
    await flushPromises()
    unguard()
    removeErrorHandler()
    expect(navigation.currentRoute.value.query.stickerPrefix).toBe(outcome === 'completed' ? 'REDIRECTED' : '00')
    expect(onError).toHaveBeenCalledTimes(outcome === 'rejected' ? 1 : 0)

    api.load.mockResolvedValueOnce(followedPage(2, 313))
    await sendScan(scanEvent(1, 313))
    expect(api.load.mock.lastCall[1]).toMatchObject({
      page: '1', stickerPrefix: outcome === 'completed' ? 'REDIRECTED' : '00', followParcelId: '313'
    })
    expect(navigation.currentRoute.value.query.page).toBe('2')
    expect(wrapper.get(followedRow).text()).toContain('0001-2')
  })

  it('resumes Lookup after Back redirects through two routes and returns to the same monitor', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    api.followUserId = 21
    const navigation = await openRoutedMonitor({ previousPath: '/login' })
    await flushPromises()
    navigation.addRoute({ path: '/intermediate', component: LoginView })
    const unguard = navigation.beforeEach(to => {
      if (to.path === '/login') return '/intermediate'
      if (to.path === '/intermediate') {
        return { name: 'scanjob-monitor-lookup', params: { id: 8 }, query: { page: '1', stickerPrefix: 'RETURNED' } }
      }
    })
    api.load.mockResolvedValueOnce(followedPage(1, null))
    navigation.back()
    await flushPromises()
    unguard()
    expect(navigation.currentRoute.value.query).toMatchObject({ page: '1', stickerPrefix: 'RETURNED' })
    expect(api.load.mock.lastCall[1]).toMatchObject({ page: '1', stickerPrefix: 'RETURNED' })

    api.load.mockResolvedValueOnce(followedPage(2, 313))
    await sendScan(scanEvent(1, 313))
    expect(wrapper.get(followedRow).text()).toContain('0001-2')
  })

  it('keeps Back pending when an older autofollow replacement to the same URL is cancelled', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    api.followUserId = 21
    api.currentRoute.value.fullPath = '/scanjobs/8/monitor/lookup?page=2&pageSize=50&sortBy=id&sortOrder=asc&parcelFilterId=9&stickerPrefix=00'
    const navigation = await openRoutedMonitor()
    await flushPromises()
    const previous = navigation.currentRoute.value.fullPath
    api.load.mockResolvedValueOnce(followedPage(1, null))
    await navigation.push({ query: { ...navigation.currentRoute.value.query, page: '1' } })
    await flushPromises()
    const blocked = []
    const unguard = navigation.beforeEach(to => {
      if (to.fullPath === previous) return new Promise(resolve => { blocked.push(resolve) })
    })
    api.load.mockResolvedValueOnce(followedPage(2, 313))
    await sendScan(scanEvent(1, 313))
    navigation.back()
    await flushPromises()
    expect(blocked).toHaveLength(2)

    blocked[0]()
    await flushPromises()
    await sendScan(scanEvent(2, 312))
    expect(api.load).toHaveBeenCalledTimes(3)
    expect(navigation.currentRoute.value.query.page).toBe('1')
    expect(wrapper.find(followedRow).exists()).toBe(false)

    api.load.mockResolvedValueOnce(followedPage(2, null))
    blocked[1]()
    await flushPromises()
    unguard()
    expect(navigation.currentRoute.value.fullPath).toBe(previous)
    expect(api.load.mock.lastCall[1]).not.toHaveProperty('followParcelId')
    expect(wrapper.getComponent(PaginationFooter).props('page')).toBe(2)
  })

  it('reloads the current page when a navigation guard aborts autofollow', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    api.followUserId = 21
    const navigation = await openRoutedMonitor()
    await flushPromises()
    const unguard = navigation.beforeResolve(to => to.query.page !== '1')
    const diagnostics = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      api.load.mockResolvedValueOnce(followedPage(1, 313))
      await sendScan(scanEvent(1, 313))
      expect(navigation.currentRoute.value.query.page).toBe('2')
      expect(wrapper.getComponent(PaginationFooter).props('page')).toBe(2)
      expect(wrapper.find(followedRow).exists()).toBe(false)
      expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
      expect(wrapper.get('[role="alert"]').text()).toContain('Операция отменена.')
      expect(diagnostics).toHaveBeenCalledExactlyOnceWith('[Не удалось открыть страницу найденной посылки]', expect.any(Error))
      expect(api.load).toHaveBeenCalledTimes(3)
      expect(api.load.mock.lastCall[1]).not.toHaveProperty('followParcelId')
    } finally {
      diagnostics.mockRestore()
      unguard()
    }
  })

  it('refreshes the current page when a superseded follow request rejects', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    api.followUserId = 21
    const navigation = await openRoutedMonitor()
    await flushPromises()
    let rejectFollow
    api.load.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectFollow = reject }))
    await sendScan(scanEvent(1, 313))
    await sendScan(scanEvent(2))
    const error = new Error('Obsolete follow read failed')
    expectDiagnostics(['Ошибка устаревшего запроса посылок для поиска', error])
    rejectFollow(error)
    await flushPromises()
    expect(navigation.currentRoute.value.query.page).toBe('2')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(api.load).toHaveBeenCalledTimes(3)
    expect(api.load.mock.lastCall[1]).not.toHaveProperty('followParcelId')
  })

  it('opens parcel details from the jump action and exports stickers from the shared toolbar', async () => {
    api.resolveTarget.mockResolvedValue({ kind: 2, area: 1, boxId: 7, parcelId: 313 })
    openMonitor()
    await flushPromises()
    await wrapper.get('button[data-testid="scanjob-monitor-jump-open"]').trigger('click')
    await wrapper.get('input[data-testid="scanjob-monitor-jump-input"]').setValue('000-ID')
    await wrapper.get('button[data-testid="scanjob-monitor-jump-action"]').trigger('click')
    await flushPromises()
    expect(api.resolveTarget).toHaveBeenCalledExactlyOnceWith(8, '000-ID')
    expect(api.push).toHaveBeenLastCalledWith({ name: 'scanjob-monitor-box', params: { id: 8, boxId: 7 },
      query: { returnUrl: api.currentRoute.value.fullPath, selectedParcelId: '313' } })
    const options = await openExportMenu()
    expect(options.map(option => option.text())).toEqual(['Посылки', 'Стикеры'])
    await options[1].trigger('click')
    await flushPromises()
    expect(api.exportStickers).toHaveBeenCalledExactlyOnceWith(42)
    expect(api.downloadExcel).not.toHaveBeenCalled()
    expect(wrapper.get(exportSelector).attributes('aria-expanded')).toBe('false')
    expect(api.setScanjobMonitorMode).not.toHaveBeenCalled()
  })

  it('keeps the lookup list available when opening unregistered stickers fails and allows retry', async () => {
    const navigationError = new Error('Invalid route')
    expectDiagnostics(['Не удалось открыть стикеры вне реестра', navigationError])
    api.push.mockRejectedValueOnce(navigationError)
    openMonitor()
    await flushPromises()
    expect(wrapper.findAll('.v-data-table-row')).toHaveLength(2)
    const unregistered = wrapper.get('button[data-testid="scanjob-monitor-unregistered-action"]')
    await unregistered.trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось открыть стикеры вне реестра')
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    await unregistered.trigger('click')
    expect(api.push).toHaveBeenLastCalledWith({ path: '/registers/42/unregistered-parcels',
      query: { returnUrl: api.currentRoute.value.fullPath } })
  })

  it('keeps the view and preference when switching is blocked, and saves on retry', async () => {
    const navigationRouter = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: {} }, { path: '/blocked', component: {} }] })
    await navigationRouter.push('/')
    navigationRouter.beforeEach(() => false)
    const failure = await navigationRouter.push('/blocked')
    expectDiagnostics(['Не удалось переключить режим монитора', failure])
    api.replace.mockResolvedValueOnce(failure)
    openMonitor()
    await flushPromises()
    const button = wrapper.get('button[data-testid="scanjob-monitor-mode-toggle"]')
    await button.trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось переключить режим монитора')
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(api.currentRoute.value.name).toBe('scanjob-monitor-lookup')
    expect(api.setScanjobMonitorMode).not.toHaveBeenCalled()
    expect(button.element.disabled).toBe(false)

    api.replace.mockImplementationOnce(async location => { api.currentRoute.value = location })
    await button.trigger('click')
    await flushPromises()
    expect(api.setScanjobMonitorMode).toHaveBeenCalledExactlyOnceWith('boxes')
  })

  it('reports a preference write failure without exposing storage details', async () => {
    const error = new Error('Storage quota')
    expectDiagnostics(['Не удалось сохранить режим монитора', error])
    api.replace.mockImplementationOnce(async location => { api.currentRoute.value = location })
    api.setScanjobMonitorMode.mockImplementationOnce(() => { throw error })
    openMonitor()
    await flushPromises()
    await wrapper.get('button[data-testid="scanjob-monitor-mode-toggle"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось сохранить режим монитора')
    expect(wrapper.get('[role="alert"]').text()).not.toContain('Storage quota')
  })

  it('leaves the preference alone when the navigation is duplicated or redirected', async () => {
    const navigationRouter = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: {} }] })
    await navigationRouter.push('/')
    api.replace.mockResolvedValueOnce(await navigationRouter.push('/'))
    api.replace.mockImplementationOnce(async () => {
      api.currentRoute.value = { name: 'login', params: {}, fullPath: '/login' }
    })
    openMonitor()
    await flushPromises()
    const button = wrapper.get('button[data-testid="scanjob-monitor-mode-toggle"]')
    await button.trigger('click')
    await flushPromises()
    await button.trigger('click')
    await flushPromises()
    expect(api.replace).toHaveBeenCalledTimes(2)
    expect(api.setScanjobMonitorMode).not.toHaveBeenCalled()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('renders Ozon identifiers, status, scan details, and saved weights in separate cells', async () => {
    openMonitor()
    await flushPromises()
    expect(wrapper.findAll('.v-data-table-header-cell').map(cell => cell.text())).toEqual([
      'Поиск', 'Номер отправления', 'ID отправления', 'Штрихкод', ...trailingHeaders
    ])
    const [first, second] = wrapper.findAll('.v-data-table-row')
    expect(first.findAll('.v-data-table-cell').map(cell => cell.text())).toEqual([
      'Найдена', '0001-1', '000-ID', '001-LABEL', 'B-55',
      'Выпуск', 'Иванов Иван14:35 25.11SCAN-01', 'Куртка', '2.0002.300', '3'
    ])
    expect(first.findAll('.scanjob-monitor-scanned-info span').map(line => line.text())).toEqual([
      'Иванов Иван', '14:35 25.11', 'SCAN-01'
    ])
    expect(second.findAll('.scanjob-monitor-scanned-info span').map(line => line.text())).toEqual(['-', '-', '-'])
    const secondCells = second.findAll('.v-data-table-cell')
    expect([secondCells[2].text(), secondCells[3].text(), secondCells[5].text()]).toEqual(['-', '-', '-'])
    expect(first.get('.monitor-status-scanned').text()).toBe('Найдена')
    expect(first.get('button[aria-label="Открыть коробку № B-55"]').classes()).toContain('monitor-status-scanned')
    expect(second.get('button[aria-label="Открыть коробку № B-56"]').classes()).toContain('monitor-status-waiting')
    expect(second.get('.monitor-status-waiting').text()).toBe('Не сканирована')
    const cards = wrapper.get('[data-testid="scanjob-monitor-summary"]').findAll('.monitor-summary-item')
    expect(cards.map(card => [card.get('.monitor-summary-label').text(), card.get('.monitor-summary-value').text()])).toEqual([
      ['Коробки всего / сканировано / не сканировано', '5 / 2 / 3'],
      ['Посылки всего / сканировано / не сканировано', '100 / 4 / 96'],
      ['Найдено / Не найдено', '1 / 1']
    ])
    expect(wrapper.findComponent(ParcelWhFilterSelectors).props('numberLabel')).toBe('Номер отправления')
    expect(api.load).toHaveBeenCalledWith(8, expect.objectContaining({ page: '2', stickerPrefix: '00', parcelFilterId: '9' }))
    expect(api.start).toHaveBeenCalledOnce()

    expect(first.find('a, .link').exists()).toBe(false)
    expect(first.attributes('tabindex')).toBe('0')
    await first.trigger('keydown', { key: 'Tab' })
    await first.get('button[aria-label="Открыть коробку № B-55"]').trigger('keydown', { key: 'Enter' })
    expect(api.push).not.toHaveBeenCalled()
    await first.trigger('keydown', { key: 'Enter' })
    await flushPromises()
    expect(api.push).toHaveBeenCalledWith(expect.objectContaining({ params: { id: 312, registerId: 42 },
      query: { mode: 'modeWarehouse', returnUrl: api.currentRoute.value.fullPath } }))
  })

  it.each([null])('renders a WBR-N parcel without confirmation in blue (%s)', async found => {
    api.canOpenParcel = false
    api.load.mockResolvedValue(lookupSnapshot({ registerType: WBRN_REGISTER_ID, status: 20,
      lookupFoundCount: null, lookupNotFoundCount: null, lookupRemainingCount: 2,
      lookupPage: { page: 1, totalCount: 1, items: [
        { found, parcel: { parcelId: 20, parcelNumber: '001', sticker: 'У01', stickerCode: 'C01', barcode: 'BAR-01',
          stickerScanned: true, statusTitle: 'Выпуск без уплаты',
          productName: 'Чехол', derivedTotalsPending: true } }
      ] } }))
    openMonitor()
    await flushPromises()
    expect(wrapper.findAll('.v-data-table-header-cell').map(cell => cell.text())).toEqual([
      'Поиск', 'ШК', 'Стикер (УИН)', 'Код стикера', 'Баркод', ...trailingHeaders
    ])
    const row = wrapper.get('.v-data-table-row')
    expect(row.findAll('.v-data-table-cell').slice(2, 7).map(cell => cell.text())).toEqual([
      'У01', 'C01', 'BAR-01', 'Без коробки', 'Выпуск без уплаты'
    ])
    expect(row.findAll('.scanjob-monitor-scanned-info span').map(line => line.text())).toEqual(['-', '-', '-'])
    expect(wrapper.get('.monitor-status-waiting').text()).toBe('Не сканирована')
    expect(wrapper.text()).toContain('Осталось найти 2')
    expect(wrapper.text()).toContain('(пересчёт)')
    expect(row.attributes('tabindex')).toBeUndefined()
    await row.trigger('click')
    expect(api.push).not.toHaveBeenCalled()
    expect(api.replace).toHaveBeenCalledWith({ query: expect.objectContaining({ page: '1' }) })
    expect(api.start).not.toHaveBeenCalled()
  })

  it.each([
    { boxStickerScanned: false, boxFoundCount: 1 }
  ])('shows yellow for a partially processed box (%o)', async progress => {
    const snapshot = lookupSnapshot()
    Object.assign(snapshot.lookupPage.items[1], progress, { boxId: null })
    api.load.mockResolvedValue(snapshot)
    openMonitor()
    await flushPromises()
    const boxNumber = wrapper.get('span.monitor-status-partial')
    expect(boxNumber.text()).toBe('B-56')
    expect(boxNumber.element.closest('.lookup-box-cell-unavailable')).not.toBeNull()
    await boxNumber.trigger('click')
    expect(api.push).not.toHaveBeenCalled()
  })

  const manualScanButton = 'button[data-testid="manual-parcel-scan"]'
  const lookupRows = () => wrapper.findAll('.v-data-table-row')

  it('scans one parcel and refreshes its current sorted page without following its own scan', async () => {
    vi.useFakeTimers()
    api.isWhOperator = true
    api.followUserId = 21
    Object.assign(api.route.query, { sortBy: 'postingNumber', sortOrder: 'desc' })
    let finishScan
    api.scanParcel.mockImplementationOnce(() => new Promise(resolve => { finishScan = resolve }))
    openMonitor()
    await flushPromises()
    const row = lookupRows()[1]
    await row.trigger('click', { ctrlKey: true })
    await row.get(manualScanButton).trigger('click')
    expect(api.scanParcel).toHaveBeenCalledExactlyOnceWith(8, 313)
    expect(api.confirm).not.toHaveBeenCalled()
    expect(wrapper.get('button[data-testid="scanjob-monitor-close-action"]').element.disabled).toBe(true)
    await row.trigger('keydown', { key: 'Enter' })
    await api.followUser.mock.lastCall[2].onFollowEvent(scanEvent(603, 313))
    handlers.onSnapshot({ scanJobId: 8, area: scanjobMonitorArea.Lookup })

    const refreshed = lookupSnapshot({ lookupFoundCount: 2, lookupNotFoundCount: 0 })
    refreshed.lookupPage.items[1].found = true
    api.load.mockResolvedValueOnce(refreshed)
    finishScan({ id: 313, count: 1, scanCodeId: 603, lookupOutcome: 'confirmed',
      itemNumbers: ['0001-2'], extData: 'Посылка найдена' })
    await flushPromises()
    await sendScan(scanEvent(603, 313))

    const expectedQuery = { pageSize: '50', ...api.route.query }
    expect(api.load.mock.calls).toEqual([[8, expectedQuery], [8, expectedQuery]])
    expect(api.push).not.toHaveBeenCalled()
    expect(api.replace).not.toHaveBeenCalled()
    expect(wrapper.get('.selected-parcel-row').element).toBe(row.element)
    expect(row.text()).toContain('Найдена')
    expect(wrapper.get('[data-testid="page-alert-region"] [role="status"]').text()).toContain('0001-2 — Посылка найдена')
  })

  it('resumes the latest external follow event when a local scan event also arrives during the request', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    api.isWhOperator = true
    api.followUserId = 21
    let finishScan
    api.scanParcel.mockImplementationOnce(() => new Promise(resolve => { finishScan = resolve }))
    openMonitor()
    await flushPromises()

    await lookupRows()[1].get(manualScanButton).trigger('click')
    const { onFollowEvent } = api.followUser.mock.lastCall[2]
    await onFollowEvent(scanEvent(603, 312))
    await onFollowEvent(scanEvent(602, null))
    await onFollowEvent(scanEvent(604, 313))
    api.load.mockResolvedValueOnce(lookupSnapshot()).mockResolvedValueOnce(followedPage(2, 312))
    finishScan({ id: 313, count: 1, scanCodeId: 604 })
    await flushPromises()
    await vi.advanceTimersByTimeAsync(150)
    await flushPromises()

    expect(api.load).toHaveBeenCalledTimes(3)
    expect(api.load).toHaveBeenLastCalledWith(8, expect.objectContaining({ followParcelId: '312' }))
    expect(wrapper.get(followedRow).text()).toContain('0001-1')
  })

  it.each(['read'])('defers a follow %s that completes during batch confirmation', async phase => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    api.isWhOperator = true
    api.followUserId = 21
    const navigation = await openRoutedMonitor()
    await flushPromises()

    let finishFollow
    let removeGuard
    const followed = followedPage(1, 312)
    if (phase === 'read') {
      api.load.mockImplementationOnce(() => new Promise(resolve => { finishFollow = () => resolve(followed) }))
    } else {
      api.load.mockResolvedValueOnce(followed)
      removeGuard = navigation.beforeEach(to => to.query.page === '1'
        ? new Promise(resolve => { finishFollow = resolve }) : true)
    }
    await sendScan(scanEvent(603, 312))
    expect(finishFollow).toEqual(expect.any(Function))

    let confirmBatch
    api.confirm.mockImplementationOnce(() => new Promise(resolve => { confirmBatch = resolve }))
    const [first, second] = lookupRows()
    await first.trigger('click', { ctrlKey: true })
    await second.trigger('click', { shiftKey: true })
    await second.get(manualScanButton).trigger('click')
    expect(confirmBatch).toEqual(expect.any(Function))

    finishFollow()
    await flushPromises()
    removeGuard?.()
    expect(navigation.currentRoute.value.query.page).toBe('2')
    expect(wrapper.findAll('.selected-parcel-row')).toHaveLength(2)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)

    api.load.mockResolvedValueOnce(followed)
    confirmBatch(false)
    await flushPromises()
    expect(api.scanParcels).not.toHaveBeenCalled()
    expect(api.load).toHaveBeenLastCalledWith(8, expect.objectContaining({ followParcelId: '312' }))
    expect(navigation.currentRoute.value.query.page).toBe('1')
  })

  it.each(['контекстное меню'])('scans the selected rows through %s after confirmation', async action => {
    api.isWhOperator = true
    api.confirm.mockResolvedValueOnce(false)
    api.scanParcels.mockResolvedValue({ completed: [{ id: 312, count: 1 }, { id: 313, count: 1 }], skippedIds: [] })
    openMonitor()
    await flushPromises()
    const [first, second] = lookupRows()
    await first.trigger('click', { ctrlKey: true })
    await second.get('button[aria-label="Открыть коробку № B-56"]').trigger('click', { shiftKey: true })
    expect(wrapper.findAll('.selected-parcel-row')).toHaveLength(2)
    expect(api.push).not.toHaveBeenCalled()
    const scan = () => action === 'кнопка' ? second.get(manualScanButton).trigger('click') : second.trigger('contextmenu')
    await scan()
    await flushPromises()
    expect(api.scanParcels).not.toHaveBeenCalled()
    expect(wrapper.findAll('.selected-parcel-row')).toHaveLength(2)

    await scan()
    await flushPromises()
    expect(api.confirm).toHaveBeenCalledTimes(2)
    expect(api.confirm).toHaveBeenLastCalledWith(expect.objectContaining({
      title: 'Сканирование посылок', contentComponentProps: expect.objectContaining({
        count: 2, jobs: [{ id: 8, label: 'Поиск пропущенных посылок' }]
      })
    }))
    expect(api.scanParcels).toHaveBeenCalledExactlyOnceWith(8, [312, 313])
    expect(api.scanParcel).not.toHaveBeenCalled()
    expect(wrapper.findAll('.selected-parcel-row')).toHaveLength(0)
    expect(api.load).toHaveBeenCalledTimes(2)
  })

  it('reports a failed post-scan read once and keeps the current page open', async () => {
    const error = new Error('Lookup snapshot unavailable')
    expectDiagnostics(['manual scan failure refresh', error])
    api.isWhOperator = true
    api.scanParcel.mockResolvedValue({ id: 313, count: 1 })
    openMonitor()
    await flushPromises()
    api.load.mockRejectedValueOnce(error)
    await lookupRows()[1].get(manualScanButton).trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось обновить данные после сканирования')
    expect(wrapper.text()).not.toContain(error.message)
    expect(lookupRows()).toHaveLength(2)
    expect(api.replace).not.toHaveBeenCalled()
  })

  it('keeps the scan rejection visible when its refresh removes a deleted saved filter', async () => {
    api.isWhOperator = true
    api.scanParcel.mockRejectedValueOnce({ status: 422, data: { msg: 'Посылка недоступна' } })
    openMonitor()
    await flushPromises()
    api.load.mockRejectedValueOnce({ status: 404, data: { code: 'parcel_filter_not_found' } })
      .mockResolvedValueOnce(followedPage(1, null))

    await lookupRows()[1].get(manualScanButton).trigger('click')
    await flushPromises()
    expect(api.scanParcel).toHaveBeenCalledExactlyOnceWith(8, 313)
    expect(api.load.mock.lastCall[1]).not.toHaveProperty('parcelFilterId')
    expect(api.replace.mock.lastCall[0].query).not.toHaveProperty('parcelFilterId')
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.get('[role="alert"]').text()).toContain('Посылка недоступна')
  })

  it.each(['live read'])('clears the rows once when a job disappears with a %s', async pending => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    api.isWhOperator = true
    api.followUserId = 21
    api.scanParcel.mockResolvedValueOnce({ id: 313, count: 1 })
    openMonitor()
    await flushPromises()
    const error = { status: 404, data: { msg: 'Задание не найдено' } }
    let rejectRead
    if (pending === 'queued follow') {
      await api.followUser.mock.lastCall[2].onFollowEvent(scanEvent(603, 312))
    } else {
      api.load.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectRead = reject }))
      handlers.onSnapshot({ scanJobId: 8, area: scanjobMonitorArea.Lookup })
      await vi.advanceTimersByTimeAsync(150)
      expect(rejectRead).toEqual(expect.any(Function))
    }
    api.load.mockRejectedValue(error)
    const alert = vi.spyOn(useAlertStore(), 'error')

    await lookupRows()[1].get(manualScanButton).trigger('click')
    await flushPromises()
    rejectRead?.(error)
    await flushPromises()
    expect(api.scanParcel).toHaveBeenCalledExactlyOnceWith(8, 313)
    expect(api.load).toHaveBeenCalledTimes(2)
    expect(lookupRows()).toHaveLength(0)
    expect(wrapper.find(manualScanButton).exists()).toBe(false)
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.get('[role="alert"]').text()).toContain('Монитор поиска недоступен для задания «8»')
    expect(alert).toHaveBeenCalledExactlyOnceWith('Монитор поиска недоступен для задания «8»')
    expect(api.stop).toHaveBeenCalledOnce()
    expect(api.replace).not.toHaveBeenCalled()
  })

  it('presents a rejected box navigation once and retries the box route', async () => {
    const error = new Error('Box navigation failed')
    expectDiagnostics(['Не удалось открыть коробку', error])
    api.push.mockRejectedValueOnce(error)
    openMonitor()
    await flushPromises()
    const box = wrapper.get('button[aria-label="Открыть коробку № B-55"]')
    await box.trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось открыть коробку')
    expect(wrapper.text()).not.toContain('Box navigation failed')
    await box.trigger('click')
    await flushPromises()
    const boxRoute = {
      name: 'scanjob-monitor-box', params: { id: 8, boxId: 7 }, query: { returnUrl: api.currentRoute.value.fullPath }
    }
    expect(api.push.mock.calls).toEqual([[boxRoute], [boxRoute]])
  })

  it('coalesces live invalidations and refreshes the current filtered page again at completion', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    openMonitor()
    await flushPromises()
    handlers.onSnapshot({ scanJobId: 9, area: 4 })
    handlers.onSnapshot({ scanJobId: 8, area: 0 })
    await vi.advanceTimersByTimeAsync(200)
    expect(api.load).toHaveBeenCalledOnce()
    handlers.onSnapshot({ scanJobId: 8, area: 4 })
    await vi.advanceTimersByTimeAsync(100)
    handlers.onSnapshot({ scanJobId: 8, area: 4 })
    await vi.advanceTimersByTimeAsync(50)
    expect(api.load).toHaveBeenCalledTimes(2)
    expect(api.load.mock.calls[1]).toEqual(api.load.mock.calls[0])
    handlers.onClosed(9)
    expect(api.stop).not.toHaveBeenCalled()
    api.load.mockResolvedValueOnce(lookupSnapshot({ status: 20 }))
    handlers.onClosed(8)
    await flushPromises()
    expect(wrapper.getComponent(LocalLabelPrinting).props('active')).toBe(false)
    expect(api.load).toHaveBeenCalledTimes(3)
    expect(api.start).toHaveBeenCalledOnce()
    expect(api.stop).toHaveBeenCalledOnce()
  })

  it('replaces query filters and drops results from a superseded request', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    openMonitor()
    await flushPromises()
    let finishFirst
    api.load.mockImplementationOnce(() => new Promise(resolve => { finishFirst = resolve }))
    wrapper.getComponent(PaginationFooter).vm.$emit('update:page', 3)
    await flushPromises()
    expect(api.load).toHaveBeenLastCalledWith(8, expect.objectContaining({ page: '3' }))
    await setLookupFilter('Номер отправления', '00-1')
    await setLookupFilter('Номер коробки', '00-BOX')
    await setLookupFilter('Любой из стикеров', '00-CODE')
    await setLookupFilter('Товар', 'Юбка')
    await vi.advanceTimersByTimeAsync(250)
    api.load.mockResolvedValueOnce(lookupSnapshot({ lookupPage: { page: 1, totalCount: 0, items: [] } }))
    finishFirst(lookupSnapshot({ scanJobName: 'Устаревшее задание' }))
    await flushPromises()
    expect(wrapper.text()).not.toContain('Устаревшее задание')
    expect(api.load).toHaveBeenLastCalledWith(8, expect.objectContaining({ page: '1', numberPrefix: '00-1',
      boxNumberPrefix: '00-BOX', stickerPrefix: '00-CODE', productName: 'Юбка' }))
    expect(api.replace).toHaveBeenLastCalledWith({ query: api.load.mock.calls.at(-1)[1] })
  })

  it('shows a rejected query update once and keeps filtering and parcel navigation usable', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    openMonitor()
    await flushPromises()
    const alertError = vi.spyOn(useAlertStore(), 'error')
    const error = new Error('Invalid route update')
    const message = 'Не удалось сохранить параметры поиска'
    expectDiagnostics([message, error])
    const snapshot = lookupSnapshot()
    api.load.mockResolvedValue({ ...snapshot, lookupPage: { ...snapshot.lookupPage, page: 1 } })
    api.replace.mockRejectedValueOnce(error)

    await setLookupFilter('Любой из стикеров', '00-1')
    await vi.advanceTimersByTimeAsync(250)
    await flushPromises()
    const firstQuery = { page: '1', pageSize: '50', sortBy: 'id', sortOrder: 'asc', parcelFilterId: '9', stickerPrefix: '00-1' }
    expect(api.replace).toHaveBeenCalledExactlyOnceWith({ query: firstQuery })
    expect(api.load).toHaveBeenLastCalledWith(8, firstQuery)
    expect(alertError).toHaveBeenCalledExactlyOnceWith(error, { fallback: message })
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.get('[role="alert"]').isVisible()).toBe(true)
    expect(wrapper.get('[role="alert"]').text()).toContain(message)
    expect(wrapper.text()).not.toContain(error.message)

    api.replace.mockImplementationOnce(async ({ query }) => {
      api.currentRoute.value = { ...api.currentRoute.value, fullPath: `/scanjobs/8/monitor/lookup?${new URLSearchParams(query)}` }
    })
    await setLookupFilter('Любой из стикеров', '00-2')
    await vi.advanceTimersByTimeAsync(250)
    await flushPromises()
    const nextQuery = { ...firstQuery, stickerPrefix: '00-2' }
    expect(api.replace).toHaveBeenLastCalledWith({ query: nextQuery })
    expect(api.load).toHaveBeenLastCalledWith(8, nextQuery)
    expect(alertError).toHaveBeenCalledOnce()

    await wrapper.findAll('.v-data-table-row')[0].trigger('click')
    await flushPromises()
    expect(api.push).toHaveBeenCalledExactlyOnceWith({
      name: 'Редактирование посылки',
      params: { id: 312, registerId: 42 },
      query: { mode: 'modeWarehouse', returnUrl: `/scanjobs/8/monitor/lookup?${new URLSearchParams(nextQuery)}` }
    })
  })

  it.each([
    ['filters', 'Не удалось загрузить фильтры посылок'],
    ['loadFollowUsers', 'Не удалось загрузить список сканеров']
  ])('shows a failed %s request once on the login page', async (request, message) => {
    const error = new Error('Invalid initialization response')
    expectDiagnostics(['Page load or connection failure', error])
    api[request].mockRejectedValueOnce(error)
    const destination = api.currentRoute.value.fullPath
    const navigation = await openRoutedMonitor()
    await flushPromises()

    expect(navigation.currentRoute.value.path).toBe('/login')
    expect(api.returnUrl).toBe(destination)
    expect(api.clearSession).toHaveBeenCalledOnce()
    expect(api.replace).toHaveBeenCalledExactlyOnceWith('/login')
    expect(wrapper.get('.primary-heading').text()).toBe('Вход')
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.get('hr.hr + .page-alert-region [role="alert"]').text()).toContain(message)
    expect(wrapper.text()).not.toContain(error.message)
  })

  it.each([
    ['loadRegister', 'Не удалось загрузить данные партии'],
    ['filters', 'Не удалось загрузить фильтры посылок'],
    ['loadFollowUsers', 'Не удалось загрузить список сканеров']
  ])('keeps a late %s failure out of the next page alert', async (request, message) => {
    const error = new Error('Invalid late response')
    expectDiagnostics([message, error])
    let rejectRequest
    api[request].mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectRequest = reject }))
    const navigation = await openRoutedMonitor()
    await flushPromises()
    await navigation.push('/login')
    await flushPromises()
    rejectRequest(error)
    await flushPromises()

    expect(wrapper.get('.primary-heading').text()).toBe('Вход')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(api.clearSession).not.toHaveBeenCalled()
  })

  it('keeps the saved scanner preference when an obsolete scanner list returns empty', async () => {
    api.followUserId = 21
    let resolveUsers
    api.loadFollowUsers.mockImplementationOnce(() => new Promise(resolve => { resolveUsers = resolve }))
    const navigation = await openRoutedMonitor()
    await flushPromises()
    await navigation.push('/login')
    await flushPromises()
    resolveUsers([])
    await flushPromises()

    expect(api.setFollowUser).not.toHaveBeenCalled()
    expect(api.followUser).not.toHaveBeenCalled()
  })

  it.each([false])('handles an unavailable Lookup job locally (previous snapshot: %s)', async previouslyAvailable => {
    const error = { status: 404, data: { msg: "Не удалось найти задачу сканирования '8'" } }
    if (!previouslyAvailable) api.load.mockRejectedValueOnce(error)
    const navigation = await openRoutedMonitor()
    await flushPromises()
    if (previouslyAvailable) {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      expect(wrapper.findAll('.v-data-table-row')).toHaveLength(2)
      let rejectPage
      api.load.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectPage = reject }))
      await navigation.push({ query: { page: '1' } })
      await flushPromises()
      handlers.onSnapshot({ scanJobId: 8, area: scanjobMonitorArea.Lookup })
      rejectPage(error)
      await flushPromises()
      await vi.advanceTimersByTimeAsync(150)
      await flushPromises()
      expect(api.load).toHaveBeenCalledTimes(2)
      expect(api.stop).toHaveBeenCalledOnce()
    } else {
      expect(api.start).not.toHaveBeenCalled()
    }

    expect(navigation.currentRoute.value.name).toBe('scanjob-monitor-lookup')
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.get('[role="alert"]').text()).toContain('Монитор поиска недоступен для задания «8»')
    expect(wrapper.find('.v-data-table-row').exists()).toBe(false)
    expect(api.clearSession).not.toHaveBeenCalled()
    expect(api.replace).not.toHaveBeenCalled()
  })

  it('uses the saved filter and ignores obsolete check, zone and status filters from older URLs', async () => {
    Object.assign(api.route.query, { statusId: '10', checkStatusProjectionKind: '20', zone: '2' })
    openMonitor()
    await flushPromises()
    const filterBar = wrapper.getComponent(ParcelWhFilterSelectors)
    expect(filterBar.findAllComponents({ name: 'v-select' }).map(select => select.props('label'))).toEqual(['Пользовательский фильтр'])
    expect(api.load.mock.lastCall[1]).toEqual({ page: '2', pageSize: '50', sortBy: 'id', sortOrder: 'asc',
      stickerPrefix: '00', parcelFilterId: '9' })
    api.load.mockResolvedValue(lookupSnapshot({ lookupPage: { page: 1, totalCount: 0, items: [] } }))
    const saved = wrapper.getComponent(ParcelSavedFilterSelector).getComponent({ name: 'v-select' })
    saved.vm.$emit('update:modelValue', null)
    wrapper.getComponent({ name: 'v-data-table-server' }).vm.$emit('update:sortBy', [{ key: 'postingNumber', order: 'desc' }])
    wrapper.getComponent(PaginationFooter).vm.$emit('update:itemsPerPage', -1)
    await flushPromises()
    const query = { page: '1', pageSize: '-1', sortBy: 'postingNumber', sortOrder: 'desc', stickerPrefix: '00' }
    expect(api.load).toHaveBeenLastCalledWith(8, query)
    expect(api.replace).toHaveBeenLastCalledWith({ query })
    expect(wrapper.getComponent(PaginationFooter).props('maxPage')).toBe(1)
  })

  it('shows the page error once when reconciliation also fails, retaining the saved page', async () => {
    const loadError = new Error('Invalid snapshot')
    const connectionError = new Error('Invalid connection')
    expectDiagnostics(
      ['Подключение обновлений монитора сканирования', connectionError],
      ['Page load or connection failure', loadError]
    )
    openMonitor()
    await flushPromises()
    api.load.mockRejectedValueOnce(loadError)
    onConnectionError(connectionError)
    await flushPromises()
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось загрузить посылки для поиска')
    expect(wrapper.findAll('.v-data-table-row')).toHaveLength(2)
  })

  it('does not let an abandoned view report a late connection failure or failed disconnect', async () => {
    const connectionError = new Error('Invalid late connection')
    const disconnectError = new Error('Invalid disconnect')
    expectDiagnostics(
      ['Подключение закрытого монитора сканирования', connectionError],
      ['Отключение монитора поиска посылок', disconnectError]
    )
    openMonitor()
    await flushPromises()
    api.stop.mockRejectedValueOnce(disconnectError)
    wrapper.unmount()
    wrapper = null
    onConnectionError(connectionError)
    await flushPromises()
    expect(api.load).toHaveBeenCalledOnce()
  })

  it('keeps a final saved page if the job finishes before live observation starts', async () => {
    const error = new Error('Invalid status')
    expectDiagnostics(['Подписка на остановленное задание', error])
    api.start.mockRejectedValueOnce(error)
    api.load.mockResolvedValueOnce(lookupSnapshot()).mockResolvedValueOnce(lookupSnapshot({ status: 20 }))
    openMonitor()
    await flushPromises()
    expect(api.start).toHaveBeenCalledOnce()
    expect(api.load).toHaveBeenCalledTimes(2)
    expect(api.stop).toHaveBeenCalledOnce()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.findAll('.v-data-table-row')).toHaveLength(2)
  })

  it('opens login after confirming a terminal connection failure for an active job', async () => {
    const error = new Error('Invalid connection')
    expectDiagnostics(['Page load or connection failure', error])
    openMonitor()
    await flushPromises()
    onConnectionError(error)
    await flushPromises()
    expect(api.load).toHaveBeenCalledTimes(2)
    expect(api.start).toHaveBeenCalledOnce()
    expect(api.stop).toHaveBeenCalledOnce()
    expect(api.replace).toHaveBeenCalledExactlyOnceWith('/login')
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось подключить обновления монитора сканирования')
    expect(wrapper.text()).not.toContain('Повторить загрузку')
  })

})
