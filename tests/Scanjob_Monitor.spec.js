/* @vitest-environment jsdom */
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks UI application

import { beforeEach, describe, it, expect, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import ScanjobMonitor from '@/dialogs/Scanjob_Monitor.vue'
import { defaultGlobalStubs } from './helpers/test-utils'
import { getErrorMessage } from '@/helpers/error.helpers.js'
import { OP_MODE_WAREHOUSE } from '@/helpers/op.mode.js'
import { useLabelPrintingStore } from '@/stores/label.printing.store.js'

const lifecycle = vi.hoisted(() => ({ start: vi.fn(), stop: vi.fn() }))
const restart = vi.hoisted(() => vi.fn())
const manualConfirm = vi.hoisted(() => vi.fn().mockResolvedValue(true))
vi.mock('@/composables/useAppConfirm.js', () => ({ useAppConfirm: () => manualConfirm }))
vi.mock('@/services/qz.printing.js', async (original) => {
  const actual = await original()
  const { reactive } = await import('vue')
  return { ...actual, createQzPrinting: () => ({
    state: reactive({ connected: true, printer: 'TSC TE200', printers: ['TSC TE200'] }),
    restoreSelection: vi.fn(), onDisconnect: vi.fn(), connect: vi.fn().mockResolvedValue(['TSC TE200']),
    ready: vi.fn().mockResolvedValue(), submit: vi.fn().mockResolvedValue(), disconnect: vi.fn().mockResolvedValue()
  }) }
})

const mockBack = vi.hoisted(() => vi.fn())
const mockPush = vi.hoisted(() => vi.fn())
const mockReplace = vi.hoisted(() => vi.fn())
const clearSession = vi.hoisted(() => vi.fn())
const setReturnUrl = vi.hoisted(() => vi.fn())
const mockResolve = vi.hoisted(() => vi.fn())
const mockCurrentRoute = vi.hoisted(() => ({
  value: { fullPath: '/scanjobs/42/monitor' }
}))
const dismissAlert = vi.hoisted(() => vi.fn())
const alertError = vi.hoisted(() => vi.fn(() => 71))
const alertSuccess = vi.hoisted(() => vi.fn())
const alertInfo = vi.hoisted(() => vi.fn())
const mockAlert = await vi.hoisted(async () => {
  const { ref } = await import('vue')
  return ref(null)
})
const mockScanjob = vi.hoisted(() => ({
  __v_isRef: true,
  value: { id: 42, name: 'Scanjob A', type: 30, operation: 30, status: 15, registerId: 101 }
}))
const getById = vi.hoisted(() =>
  vi.fn().mockResolvedValue({ id: 42, name: 'Scanjob A', type: 30, operation: 30, status: 15, registerId: 101 })
)
const manualScanParcel = vi.hoisted(() => vi.fn())
const manualScanParcels = vi.hoisted(() => vi.fn())
const manualScanBox = vi.hoisted(() => vi.fn())
const exportStickers = vi.hoisted(() => vi.fn())
const exportRegisterStickers = vi.hoisted(() => vi.fn())
vi.mock('@/stores/boxes.store.js', () => ({ useBoxesStore: () => ({
  downloadStickers: exportStickers,
  downloadRegisterStickers: exportRegisterStickers
}) }))
const mockRegisterItem = vi.hoisted(() => ({
  id: 101,
  dealNumber: 'DEAL-101',
  invoiceNumber: 'INV-101',
  transportationTypeCode: 1
}))
const registerGetById = vi.hoisted(() => vi.fn().mockResolvedValue(true))
const getTransportationDocument = vi.hoisted(() => vi.fn(() => 'Авианакладная'))
const monitorLoading = await vi.hoisted(async () => {
  const { ref } = await import('vue')
  return ref(false)
})
const monitorError = vi.hoisted(() => ({
  __v_isRef: true,
  value: null
}))
const monitorClosed = vi.hoisted(() => ({
  __v_isRef: true,
  value: null
}))
const loadMonitorSnapshot = vi.hoisted(() => vi.fn())
const resolveMonitorTarget = vi.hoisted(() => vi.fn())
const loadMonitorFollowUsers = vi.hoisted(() => vi.fn())
const startMonitor = vi.hoisted(() => vi.fn())
const clearMonitor = vi.hoisted(() => vi.fn())
const stopMonitor = vi.hoisted(() => vi.fn())
const startMonitorFollowUser = vi.hoisted(() => vi.fn())
const clearMonitorFollowUser = vi.hoisted(() => vi.fn())
const setScanjobMonitorFollowUserId = vi.hoisted(() => vi.fn())
const setScanjobMonitorMode = vi.hoisted(() => vi.fn())
const persistedFollowUserId = vi.hoisted(() => ({
  __v_isRef: true,
  value: null
}))
const setDefect = vi.hoisted(() => vi.fn().mockResolvedValue(true))
const clearDefect = vi.hoisted(() => vi.fn().mockResolvedValue(true))
const monitorBoxesPerPage = vi.hoisted(() => ({
  __v_isRef: true,
  value: 25
}))
const monitorBoxesSortBy = vi.hoisted(() => ({
  __v_isRef: true,
  value: [{ key: 'boxCode', order: 'desc' }]
}))
const monitorBoxesPage = vi.hoisted(() => ({
  __v_isRef: true,
  value: 2
}))
const monitorParcelsPerPage = vi.hoisted(() => ({
  __v_isRef: true,
  value: 50
}))
const monitorParcelsSortBy = vi.hoisted(() => ({
  __v_isRef: true,
  value: [{ key: 'parcelNumber', order: 'desc' }]
}))
const monitorParcelsPage = vi.hoisted(() => ({
  __v_isRef: true,
  value: 3
}))
const hasLogistRole = vi.hoisted(() => ({
  __v_isRef: true,
  value: true
}))
const isAdmin = vi.hoisted(() => ({
  __v_isRef: true,
  value: false
}))
const isWhManager = vi.hoisted(() => ({
  __v_isRef: true,
  value: false
}))
const isShiftLead = vi.hoisted(() => ({
  __v_isRef: true,
  value: false
}))
const WBRN_REGISTER_TYPE = 2 * 1024 * 1024 + 2
const registerMonitorScope = { area: 0, boxId: null, bucketIndex: null }
const box7MonitorScope = { area: 1, boxId: 7, bucketIndex: null }
const unassignedBucket1MonitorScope = { area: 2, boxId: null, bucketIndex: 1 }

const registerSnapshot = {
  scanJobId: 42,
  registerType: WBRN_REGISTER_TYPE,
  area: 0,
  totalBoxes: 2,
  boxesWithStickerScanned: 1,
  boxesWithStickerNotScanned: 1,
  totalParcels: 5,
  parcelsWithStickerScanned: 3,
  parcelsWithStickerNotScanned: 2,
  restrictedParcels: 2,
  scannedItemsNotInRegister: 1,
  boxes: [
    {
      boxId: 7,
      boxCode: 'BOX-7',
      lengthCm: 10.5,
      widthCm: 20,
      heightCm: 30.25,
      weightKg: 4.125,
      boxStickerScanned: true,
      boxSticker: 'BOX-7-ACTUAL',
      boxScannedUserName: 'Иванов Иван',
      boxScannedTime: '2026-01-02T09:30:00',
      totalParcels: 3,
      parcelsWithStickerScanned: 2,
      parcelsWithStickerNotScanned: 1,
      restrictedParcels: 1
    },
    {
      boxId: 8,
      boxCode: 'BOX-8',
      boxStickerScanned: false,
      boxSticker: null,
      boxScannedUserName: '',
      boxScannedTime: null,
      totalParcels: 2,
      parcelsWithStickerScanned: 1,
      parcelsWithStickerNotScanned: 1,
      restrictedParcels: 1
    }
  ],
  box: null
}

const boxSnapshot = {
  scanJobId: 42,
  registerType: WBRN_REGISTER_TYPE,
  area: 1,
  totalBoxes: 2,
  boxesWithStickerScanned: 1,
  boxesWithStickerNotScanned: 1,
  totalParcels: 5,
  parcelsWithStickerScanned: 3,
  parcelsWithStickerNotScanned: 2,
  restrictedParcels: 2,
  scannedItemsNotInRegister: 1,
  boxes: [],
  box: {
    area: 1,
    boxId: 7,
    boxCode: 'BOX-7',
    lengthCm: 10.5,
    widthCm: 20,
    heightCm: 30.25,
    weightKg: 4.125,
    boxStickerScanned: true,
    boxSticker: 'BOX-7-ACTUAL',
    boxScannedUserName: 'Иванов Иван',
    boxScannedTime: '2026-01-02T09:30:00',
    totalParcels: 3,
    parcelsWithStickerScanned: 2,
    parcelsWithStickerNotScanned: 1,
    restrictedParcels: 1,
    parcels: [
      {
        id: 70,
        parcelId: 70,
        parcelNumber: 'P-70',
        shk: 'P-70',
        stickerCode: 'CODE-70',
        wbSticker: 'WB-70',
        sellerSticker: 'SELLER-70',
        productName: 'Product 70',
        weightKg: 1.2,
        quantity: 1,
        stickerScanned: true,
        scannedSticker: 'P-70-SCAN',
        scannedUserName: 'Петров Петр',
        scannedTime: '2026-01-02T10:10:00',
        zoneName: 'Green',
        statusTitle: 'На складе',
        checkStatusProjection: { kind: 10, title: 'Не проверено', restrictionReason: null }
      },
      {
        id: 71,
        parcelId: 71,
        parcelNumber: 'P-71',
        shk: 'P-71',
        stickerCode: 'CODE-71',
        wbSticker: 'WB-71',
        sellerSticker: 'SELLER-71',
        productName: 'Product 71',
        weightKg: 2.3,
        quantity: 2,
        stickerScanned: false,
        scannedSticker: null,
        scannedUserName: '',
        scannedTime: null,
        zoneName: 'Red',
        statusTitle: 'Ожидается',
        checkStatusProjection: { kind: 30, title: 'Проверено', restrictionReason: null }
      }
    ]
  }
}

const unassignedBucketRow = {
  area: 2,
  boxId: null,
  bucketIndex: 1,
  boxCode: 'Без коробки 2',
  boxStickerScanned: false,
  boxSticker: null,
  boxScannedUserName: '',
  boxScannedTime: null,
  totalParcels: 2,
  parcelsWithStickerScanned: 1,
  parcelsWithStickerNotScanned: 1,
  restrictedParcels: 1
}

const registerSnapshotWithUnassignedBucket = {
  ...registerSnapshot,
  boxes: [...registerSnapshot.boxes, unassignedBucketRow]
}

const unassignedBucketSnapshot = {
  ...boxSnapshot,
  area: 2,
  box: {
    ...unassignedBucketRow,
    parcels: [
      {
        id: 90,
        parcelId: 90,
        parcelNumber: 'PU-90',
        shk: 'PU-90',
        stickerCode: 'CODE-90',
        wbSticker: 'WB-90',
        sellerSticker: 'SELLER-90',
        productName: 'Product U90',
        weightKg: 4.5,
        quantity: 1,
        stickerScanned: true,
        scannedSticker: 'PU-90-SCAN',
        scannedUserName: 'Николаев Николай',
        scannedTime: '2026-01-02T12:00:00',
        zoneName: 'Yellow',
        statusTitle: 'Без коробки',
        checkStatusProjection: { kind: 10, title: 'Не проверено', restrictionReason: null }
      },
      {
        id: 91,
        parcelId: 91,
        parcelNumber: 'PU-91',
        shk: 'PU-91',
        stickerCode: 'CODE-91',
        wbSticker: 'WB-91',
        sellerSticker: 'SELLER-91',
        productName: 'Product U91',
        weightKg: 5.6,
        quantity: 3,
        stickerScanned: false,
        scannedSticker: null,
        scannedUserName: '',
        scannedTime: null,
        zoneName: 'Yellow',
        statusTitle: 'Без коробки',
        checkStatusProjection: { kind: 30, title: 'Проверено', restrictionReason: null }
      }
    ]
  }
}

vi.mock(
  '@/router',
  () => ({
    default: {
      back: mockBack,
      push: mockPush,
      replace: mockReplace,
      resolve: mockResolve,
      currentRoute: mockCurrentRoute
    }
  }),
  { virtual: true }
)

vi.mock('@/stores/scanjobs.store.js', () => ({
  useScanjobsStore: () => ({
    ops: { constants: { inProgressStatus: 15, parcelOnlyType: 10, boxOnlyType: 20, parcelScanSource: 10, lookupOperation: 30 } },
    ensureOpsLoaded: vi.fn().mockResolvedValue(true),
    getScanJobLabel: job => `#${job.id}`,
    scanjob: mockScanjob,
    monitorLoading,
    monitorError,
    monitorClosed,
    scanjobMonitorArea: {
      Boxes: 0,
      Box: 1,
      Unassigned: 2,
      NotInRegister: 3
    },
    getById,
    restart,
    createScanJobsListChannel: () => lifecycle,
    scanParcel: manualScanParcel,
    scanParcels: manualScanParcels,
    scanBox: manualScanBox,
    loadMonitorSnapshot,
    resolveMonitorTarget,
    loadMonitorFollowUsers,
    startMonitor,
    clearMonitor,
    stopMonitor,
    startMonitorFollowUser,
    clearMonitorFollowUser
  })
}))

vi.mock('@/stores/alert.store.js', () => ({
  useAlertStore: () => ({
    get alert() { return mockAlert.value },
    error: alertError,
    success: alertSuccess,
    info: alertInfo,
    dismiss: dismissAlert
  })
}))

vi.mock('@/stores/parcels.store.js', () => ({
  useParcelsStore: () => ({
    setDefect,
    clearDefect
  })
}))

vi.mock('@/stores/registers.store.js', () => ({
  useRegistersStore: () => ({
    item: mockRegisterItem,
    getById: registerGetById,
    getTransportationDocument
  })
}))

vi.mock('@/stores/auth.store.js', () => ({
  useAuthStore: () => ({
    scanjobmonitor_boxes_per_page: monitorBoxesPerPage,
    scanjobmonitor_boxes_sort_by: monitorBoxesSortBy,
    scanjobmonitor_boxes_page: monitorBoxesPage,
    scanjobmonitor_parcels_per_page: monitorParcelsPerPage,
    scanjobmonitor_parcels_sort_by: monitorParcelsSortBy,
    scanjobmonitor_parcels_page: monitorParcelsPage,
    get scanjobmonitor_follow_user_id() {
      return persistedFollowUserId.value
    },
    setScanjobMonitorFollowUserId,
    clearSession,
    set returnUrl(value) { setReturnUrl(value) },
    setScanjobMonitorMode,
    hasLogistRole,
    isAdmin,
    isWhManager,
    get isWhManagerPlus() { return isAdmin.value || isWhManager.value || isShiftLead.value },
    isShiftLead
  })
}))

vi.mock('pinia', async () => {
  const actual = await vi.importActual('pinia')
  return {
    ...actual,
    storeToRefs: (store) => {
      if (store.$id) return actual.storeToRefs(store)
      const refs = {}
      Object.keys(store).forEach((key) => {
        const value = store[key]
        if (value && typeof value === 'object' && 'value' in value) {
          refs[key] = value
        }
      })
      return refs
    }
  }
})

const monitorGlobalStubs = {
  ...defaultGlobalStubs,
  'v-menu': true,
  'font-awesome-icon': {
    props: ['icon'],
    template: '<i :data-icon="icon" class="fa-stub"></i>'
  },
  'v-select': {
    name: 'v-select',
    template: '<div class="v-select-stub" data-testid="v-select" tabindex="0" v-bind="$attrs"></div>',
    methods: { focus() { this.$el.focus() } },
    props: [
      'modelValue',
      'items',
      'itemTitle',
      'itemValue',
      'density',
      'variant',
      'label',
      'hint',
      'persistentHint',
      'hideDetails',
      'loading',
      'disabled'
    ],
    emits: ['update:modelValue'],
    inheritAttrs: false
  },
  'v-data-table': {
    name: 'v-data-table',
    template: `
      <div class="v-data-table-stub" data-testid="v-data-table" v-bind="$attrs">
        <div
          v-for="(item, i) in items"
          :key="i"
          :class="['v-data-table-row', rowProps ? rowProps({ item })?.class : '']"
        >
          <div v-for="header in headers" :key="header.key" class="v-data-table-cell">
            <slot :name="'item.' + header.key" :item="item">
              {{ item[header.key] }}
            </slot>
          </div>
        </div>
        <slot></slot>
      </div>
    `,
    props: [
      'items',
      'headers',
      'loading',
      'itemsPerPage',
      'page',
      'sortBy',
      'itemsPerPageOptions',
      'itemsPerPageText',
      'pageText',
      'density',
      'class',
      'rowProps'
    ],
    inheritAttrs: false
  }
}

async function getFollowUserSelect(wrapper) {
  if (!wrapper.find('[data-testid="scanjob-monitor-follow-user-select"]').exists()) {
    await wrapper.get('[data-testid="scanjob-monitor-follow-user-open"]').trigger('click')
  }
  return wrapper.getComponent('[data-testid="scanjob-monitor-follow-user-select"]')
}
async function openJump(wrapper) {
  if (!wrapper.find('[data-testid="scanjob-monitor-jump-input"]').exists()) {
    await wrapper.get('[data-testid="scanjob-monitor-jump-open"]').trigger('click')
  }
}

function getFollowEventHandler() {
  const call = startMonitorFollowUser.mock.calls[startMonitorFollowUser.mock.calls.length - 1]
  return call?.[2]?.onFollowEvent
}

describe('Scanjob_Monitor.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.useRealTimers()
    vi.clearAllMocks()
    manualConfirm.mockReset().mockResolvedValue(true)
    lifecycle.start.mockResolvedValue(true)
    lifecycle.stop.mockResolvedValue(true)
    mockCurrentRoute.value = { fullPath: '/scanjobs/42/monitor' }
    mockResolve.mockReturnValue({ path: '/scanjobs/42/monitor/lookup' })
    mockAlert.value = null
    alertError.mockImplementation((error) => {
      mockAlert.value = { id: 71, severity: 'error', message: error?.message || String(error) }
      return 71
    })
    monitorLoading.value = false
    monitorError.value = null
    monitorClosed.value = null
    monitorBoxesPerPage.value = 25
    monitorBoxesSortBy.value = [{ key: 'boxCode', order: 'desc' }]
    monitorBoxesPage.value = 2
    monitorParcelsPerPage.value = 50
    monitorParcelsSortBy.value = [{ key: 'parcelNumber', order: 'desc' }]
    monitorParcelsPage.value = 3
    persistedFollowUserId.value = null
    hasLogistRole.value = true
    isAdmin.value = false
    isWhManager.value = false
    isShiftLead.value = false
    mockScanjob.value = { id: 42, name: 'Scanjob A', type: 30, operation: 30, status: 15, registerId: 101 }
    getById.mockResolvedValue({ id: 42, name: 'Scanjob A', type: 30, operation: 30, status: 15, registerId: 101 })
    mockRegisterItem.invoiceNumber = 'INV-101'
    delete mockRegisterItem.readOnly
    registerGetById.mockResolvedValue(true)
    getTransportationDocument.mockReturnValue('Авианакладная')
    loadMonitorSnapshot.mockResolvedValue(registerSnapshot)
    resolveMonitorTarget.mockResolvedValue({ kind: 0, number: 'MISSING' })
    loadMonitorFollowUsers.mockResolvedValue([
      { id: 17, displayName: 'Operator A', email: 'operator-a@example.com' },
      { id: 18, displayName: 'Operator B', email: 'operator-b@example.com' }
    ])
    startMonitor.mockResolvedValue(true)
    clearMonitor.mockResolvedValue(true)
    stopMonitor.mockResolvedValue(true)
    startMonitorFollowUser.mockResolvedValue(true)
    clearMonitorFollowUser.mockResolvedValue(true)
    setScanjobMonitorFollowUserId.mockImplementation((userId) => {
      const parsed = Number(userId)
      persistedFollowUserId.value = Number.isInteger(parsed) && parsed > 0 ? parsed : null
    })
  })

  it('restarts a paused lookup once from the button before Close and opens the new register monitor', async () => {
    isWhManager.value = true
    loadMonitorSnapshot.mockResolvedValue({ ...registerSnapshot, operation: 30, status: 15, type: 30, lookupRemainingCount: 3 })
    const wrapper = mount(ScanjobMonitor, { props: { scanjobId: 42 }, global: { stubs: monitorGlobalStubs } })
    await flushPromises()
    loadMonitorSnapshot.mockResolvedValue({ ...registerSnapshot, operation: 30, status: 18, type: 30, lookupRemainingCount: 2 })
    startMonitor.mock.lastCall[1].onClosed(42, 18)
    await flushPromises()
    const restartButton = wrapper.get('button[aria-label="Перезапуск"]')
    expect(wrapper.findAll('.header-actions-bar button').slice(-2).map(b => b.attributes('aria-label')))
      .toEqual(['Перезапуск', 'Закрыть'])
    let finish
    restart.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
    await restartButton.trigger('click')
    await flushPromises()
    expect(restartButton.element.disabled).toBe(true)
    await restartButton.trigger('click')
    expect(restart).toHaveBeenCalledExactlyOnceWith(42)
    finish(43)
    await flushPromises()
    expect(mockReplace).toHaveBeenCalledExactlyOnceWith({ name: 'scanjob-monitor-register', params: { id: 43 } })
    wrapper.unmount()
  })

  it('refreshes after a last-moment confirmation and follows changes while paused', async () => {
    isWhManager.value = true
    const job = { ...registerSnapshot, operation: 30, status: 15, type: 30, lookupRemainingCount: 1 }
    loadMonitorSnapshot.mockResolvedValue(job)
    const wrapper = mount(ScanjobMonitor, { props: { scanjobId: 42 }, global: { stubs: monitorGlobalStubs } })
    await flushPromises()
    const action = wrapper.get('button[aria-label="Перезапуск"]')
    const { onSnapshot, onClosed } = startMonitor.mock.lastCall[1]
    onSnapshot({ ...job, lookupRemainingCount: 0 })
    loadMonitorSnapshot.mockResolvedValue({ ...job, status: 18, lookupRemainingCount: 0 })
    onClosed(42, 18)
    await flushPromises()
    expect(action.element.disabled).toBe(true)
    const { onChanged } = lifecycle.start.mock.lastCall[0]
    loadMonitorSnapshot.mockResolvedValue({ ...job, status: 18 })
    await onChanged()
    await flushPromises()
    expect(action.element.disabled).toBe(false)
    loadMonitorSnapshot.mockResolvedValue({ ...job, status: 20 })
    await onChanged()
    await flushPromises()
    expect(action.element.disabled).toBe(true)
    expect(lifecycle.stop).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('keeps the original closed if navigation fails after restarting a paused lookup', async () => {
    isWhManager.value = true
    loadMonitorSnapshot.mockResolvedValue({ ...registerSnapshot, status: 18, type: 10, operation: 30, lookupRemainingCount: 2 })
    const wrapper = mount(ScanjobMonitor, { props: { scanjobId: 42 }, global: { stubs: monitorGlobalStubs } })
    await flushPromises()
    const action = wrapper.get('button[aria-label="Перезапуск"]')
    const error = new Error('Navigation failed')
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    mockReplace.mockResolvedValueOnce(error)
    restart.mockResolvedValueOnce(47)
    await action.trigger('click')
    await flushPromises()
    expect(log).toHaveBeenCalledExactlyOnceWith('[Opening replacement scan job]', error)
    log.mockRestore()
    expect(wrapper.get('[role="alert"]').text()).toContain('Задание №47 запущено')
    expect(action.element.disabled).toBe(true)
    wrapper.unmount()
  })

  it('resumes live observation when the paused lookup starts again', async () => {
    isWhManager.value = true
    const job = { ...registerSnapshot, status: 18, type: 10, operation: 30, lookupRemainingCount: 2 }
    mockScanjob.value = { ...mockScanjob.value, status: 18 }
    getById.mockResolvedValueOnce(mockScanjob.value)
    loadMonitorSnapshot.mockResolvedValue(job)
    const wrapper = mount(ScanjobMonitor, { props: { scanjobId: 42 }, global: { stubs: monitorGlobalStubs } })
    await flushPromises()
    expect(wrapper.get('button[aria-label="Перезапуск"]').element.disabled).toBe(false)
    loadMonitorSnapshot.mockResolvedValue({ ...job, status: 15, lookupRemainingCount: 2 })
    await lifecycle.start.mock.lastCall[0].onChanged()
    await flushPromises()
    expect(startMonitor).toHaveBeenCalledOnce()
    expect(lifecycle.stop).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('ignores failures of superseded and abandoned paused monitor requests', async () => {
    isWhManager.value = true
    let rejectFirst, rejectLast
    loadMonitorSnapshot.mockResolvedValueOnce({ ...registerSnapshot, operation: 30, status: 18, type: 30, lookupRemainingCount: 1 })
      .mockReturnValueOnce(new Promise((_, reject) => { rejectFirst = reject }))
      .mockReturnValueOnce(new Promise((_, reject) => { rejectLast = reject }))
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      const wrapper = mount(ScanjobMonitor, { props: { scanjobId: 42 }, global: { stubs: monitorGlobalStubs } })
      await flushPromises()
      const last = lifecycle.start.mock.lastCall[0].onChanged()
      const error = new Error('Поздняя ошибка')
      rejectFirst(error)
      await flushPromises()
      wrapper.unmount()
      rejectLast(error)
      await last
      expect(alertError).not.toHaveBeenCalled()
      expect(log.mock.calls).toEqual([
        ['[Obsolete paused scan job refresh]', error], ['[Obsolete paused scan job observation]', error]
      ])
    } finally {
      log.mockRestore()
    }
  })

  it('hides restart for operators on lookup jobs', async () => {
    loadMonitorSnapshot.mockResolvedValue({ ...registerSnapshot, operation: 30, status: 15, type: 30, lookupRemainingCount: 3 })
    const wrapper = mount(ScanjobMonitor, { props: { scanjobId: 42 }, global: { stubs: monitorGlobalStubs } })
    await flushPromises()
    expect(wrapper.find('[data-testid="scanjob-restart-action"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('switches a Lookup job from the header and saves the mode after navigation succeeds', async () => {
    mockScanjob.value = { ...mockScanjob.value, registerType: 1 }
    getById.mockResolvedValue(mockScanjob.value)
    let finishNavigation
    mockReplace.mockImplementationOnce(location => new Promise(resolve => {
      finishNavigation = () => {
        mockCurrentRoute.value = { ...location, fullPath: '/scanjobs/42/monitor/lookup' }
        resolve()
      }
    }))
    const wrapper = mount(ScanjobMonitor, { props: { scanjobId: 42 }, global: { stubs: monitorGlobalStubs } })
    await flushPromises()

    const button = wrapper.get('.header-actions-bar [data-testid="scanjob-monitor-mode-toggle"]')
    expect(button.attributes('aria-label')).toBe('Монитор поиска')
    expect(button.get('.fa-stub').attributes('data-icon')).toBe('fa-solid fa-filter')
    expect(button.classes()).not.toContain('anti-btn-green')
    expect(wrapper.find('nav[aria-label="Режим монитора сканирования"]').exists()).toBe(false)
    const follow = wrapper.get('[data-testid="scanjob-monitor-follow-user-open"]')
    expect(follow.isVisible()).toBe(true)
    expect(button.element.closest('.header-actions-group')).toBe(follow.element.closest('.header-actions-group'))
    await button.trigger('click')
    expect(button.element.disabled).toBe(true)
    expect(mockReplace).toHaveBeenCalledExactlyOnceWith({ name: 'scanjob-monitor-lookup', params: { id: 42 } })
    expect(setScanjobMonitorMode).not.toHaveBeenCalled()
    finishNavigation()
    await flushPromises()
    expect(setScanjobMonitorMode).toHaveBeenCalledExactlyOnceWith('lookup')
    wrapper.unmount()
  })

  it('preserves jump input on a resolved navigation failure and allows retry', async () => {
    const navigationRouter = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: {} }, { path: '/blocked', component: {} }] })
    await navigationRouter.push('/')
    navigationRouter.beforeEach(() => false)
    const failure = await navigationRouter.push('/blocked')
    mockPush.mockResolvedValueOnce(failure)
    resolveMonitorTarget.mockResolvedValue({ kind: 1, boxId: 7 })
    const wrapper = mount(ScanjobMonitor, { props: { scanjobId: 42 }, global: { stubs: monitorGlobalStubs } })
    await flushPromises()
    await openJump(wrapper)
    await wrapper.get('[data-testid="scanjob-monitor-jump-input"]').setValue('BOX-7')
    await wrapper.get('[data-testid="scanjob-monitor-jump-action"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="scanjob-monitor-jump-input"]').element.value).toBe('BOX-7')
    expect(wrapper.get('[role="alert"]').text()).toContain('Операция отменена.')
    expect(alertError).toHaveBeenCalledOnce()
    await wrapper.get('[data-testid="scanjob-monitor-jump-action"]').trigger('click')
    await flushPromises()
    expect(resolveMonitorTarget).toHaveBeenNthCalledWith(2, 42, 'BOX-7')
    expect(wrapper.find('[data-testid="scanjob-monitor-jump-input"]').exists()).toBe(false)
  })

  it('shows scanner stop and persistence failures in the page region and preserves retry input', async () => {
    const wrapper = mount(ScanjobMonitor, { props: { scanjobId: 42 }, global: { stubs: monitorGlobalStubs } })
    await flushPromises()
    const selection = await getFollowUserSelect(wrapper)
    selection.vm.$emit('update:modelValue', 17)
    clearMonitorFollowUser.mockRejectedValueOnce(new Error('Ошибка остановки'))
    await wrapper.get('[data-testid="scanjob-monitor-follow-user-apply"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Ошибка остановки')
    expect(startMonitorFollowUser).not.toHaveBeenCalled()
    setScanjobMonitorFollowUserId.mockImplementationOnce(() => { throw new Error('Ошибка сохранения') })
    await wrapper.get('[data-testid="scanjob-monitor-follow-user-apply"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Ошибка сохранения')
    expect((await getFollowUserSelect(wrapper)).props('modelValue')).toBe(17)
    await wrapper.get('[data-testid="scanjob-monitor-follow-user-apply"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="scanjob-monitor-follow-user-select"]').exists()).toBe(false)
  })

  it.each(['snapshot', 'connection', 'paused-start', 'paused-close', 'paused-refresh'])('returns to login on a terminal %s error', async source => {
    const error = new Error('Invalid monitor response')
    if (source === 'job') getById.mockRejectedValueOnce(error)
    if (source === 'scanner users') loadMonitorFollowUsers.mockRejectedValueOnce(error)
    if (source === 'snapshot') loadMonitorSnapshot.mockRejectedValueOnce(error)
    let finishRefresh
    if (source.startsWith('paused-')) {
      isWhManager.value = true
      const job = { ...registerSnapshot, operation: 30, type: 30, status: 18, lookupRemainingCount: 2 }
      loadMonitorSnapshot.mockResolvedValueOnce(job)
      if (source === 'paused-start') lifecycle.start.mockRejectedValueOnce(error)
      else if (source === 'paused-refresh') loadMonitorSnapshot.mockRejectedValueOnce(error)
      else loadMonitorSnapshot.mockReturnValueOnce(new Promise(resolve => {
        finishRefresh = () => resolve({ ...job, lookupRemainingCount: 1 })
      }))
    }
    mockReplace.mockImplementationOnce(async () => {
      mockCurrentRoute.value = { path: '/login', fullPath: '/login' }
    })
    alertError.mockImplementationOnce((failure, { fallback }) => {
      mockAlert.value = { id: 71, severity: 'error', message: getErrorMessage(failure, fallback) }
      return 71
    })
    const diagnostics = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      const wrapper = mount(ScanjobMonitor, {
        props: { scanjobId: 42 },
        global: { stubs: monitorGlobalStubs }
      })
      await flushPromises()
      if (source === 'connection') {
        const { onConnectionError } = startMonitor.mock.lastCall[1]
        onConnectionError(error)
        onConnectionError(error)
        await flushPromises()
      }
      if (source === 'paused-close') {
        lifecycle.start.mock.lastCall[0].onClosed(error)
        finishRefresh()
        await flushPromises()
      }
      if (source.startsWith('paused-')) expect(wrapper.get('button[aria-label="Перезапуск"]').element.disabled).toBe(true)
      if (source === 'paused-refresh') {
        expect(setReturnUrl).toHaveBeenCalledExactlyOnceWith('/scanjobs/42/monitor')
        expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось обновить приостановленное задание')
        await lifecycle.start.mock.lastCall[0].onChanged()
        expect(loadMonitorSnapshot).toHaveBeenCalledTimes(2)
        expect(alertError).toHaveBeenCalledOnce()
      }
      if (source === 'job') expect(wrapper.get('.primary-heading').text()).toBe('Коробки')
      expect(mockReplace).toHaveBeenCalledExactlyOnceWith('/login')
      expect(clearSession).toHaveBeenCalledOnce()
      expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
      expect(wrapper.get('[role="alert"]').text()).toMatch(/Не удалось|Ошибка при загрузке/)
      if (source === 'scanner users') {
        expect(wrapper.get('[role="alert"] .page-alert-region__content').text()).toBe('Не удалось загрузить список сканеров')
        expect(loadMonitorSnapshot).not.toHaveBeenCalled()
        expect(diagnostics).toHaveBeenCalledExactlyOnceWith('[Page load or connection failure]', error)
      }
      expect(wrapper.text()).not.toContain(error.message)
      wrapper.unmount()
    } finally {
      diagnostics.mockRestore()
    }
  })

  it.each([
    [{ lookupRemainingCount: 3 }, '— / —', '3']
  ])('adds Lookup progress to the existing parcel statistics for %j', async (counts, expectedProgress, expectedRemaining) => {
    loadMonitorSnapshot.mockResolvedValue({ ...registerSnapshot, ...counts })
    const wrapper = mount(ScanjobMonitor, { props: { scanjobId: 42 }, global: { stubs: monitorGlobalStubs } })
    await flushPromises()
    const cards = wrapper.findAll('.monitor-summary-item')
    const valueFor = label => cards.find(card => card.get('.monitor-summary-label').text() === label)
      ?.get('.monitor-summary-value').text() ?? null
    expect(valueFor('Посылки всего / сканировано / не сканировано / запретов')).toBe('5 / 3 / 2 / 2')
    expect(valueFor('Найдено / Не найдено')).toBe(expectedProgress)
    expect(valueFor('Осталось найти')).toBe(expectedRemaining)
    wrapper.unmount()
  })

  it('places Lookup counts to the right of the parcel totals only for boxes with Lookup items', async () => {
    loadMonitorSnapshot.mockResolvedValue({
      ...registerSnapshot,
      lookupFoundCount: 0,
      lookupNotFoundCount: 1,
      boxes: [{ ...registerSnapshot.boxes[0], lookupFoundCount: 0, lookupNotFoundCount: 1 }, registerSnapshot.boxes[1]]
    })
    const wrapper = mount(ScanjobMonitor, { props: { scanjobId: 42 }, global: { stubs: monitorGlobalStubs } })
    await flushPromises()
    const rows = wrapper.get('[data-testid="scanjob-monitor-boxes-table"]').findAll('.v-data-table-row')
    const parcelStats = row => Object.fromEntries(row.findAll('.scanjob-monitor-parcel-progress-item').map(item => [
      item.get('.scanjob-monitor-parcel-progress-label').text(),
      item.get('.scanjob-monitor-parcel-progress-value').text()
    ]))
    const progress = rows[0].get('.scanjob-monitor-parcel-progress')
    const panel = progress.get('.scanjob-monitor-parcel-progress-panel')
    const lookup = progress.get('.scanjob-monitor-parcel-progress-lookup')
    expect(panel.element.nextElementSibling).toBe(lookup.element)
    expect(parcelStats(panel)).toEqual({ 'Всего': '3', 'Сканировано': '2', 'Запретов': '1', 'Не сканировано': '1' })
    expect(Object.entries(parcelStats(lookup))).toEqual([['Найдено', '0'], ['Не найдено', '1']])
    expect(rows[1].find('.scanjob-monitor-parcel-progress-lookup').exists()).toBe(false)
    expect(parcelStats(rows[1])).toEqual({ 'Всего': '2', 'Сканировано': '1', 'Запретов': '1', 'Не сканировано': '1' })
    wrapper.unmount()
  })

  it('shows the saved name when the scanjob has no register', async () => {
    mockScanjob.value = { ...mockScanjob.value, registerId: null }
    getById.mockResolvedValue(mockScanjob.value)
    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42 },
      global: { stubs: monitorGlobalStubs }
    })
    await flushPromises()

    expect(wrapper.get('.primary-heading').text()).toBe('Scanjob A | Коробки')
    wrapper.unmount()
    await flushPromises()
  })

  it('alerts when jump input is empty', async () => {
    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42 },
      global: { stubs: monitorGlobalStubs }
    })

    await flushPromises()
    // Input is empty; button is disabled, so trigger via keydown.enter on the input field
    await openJump(wrapper)
    const form = wrapper.get('[data-testid="scanjob-monitor-jump"]')
    await form.trigger('submit')
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toContain('Введите номер посылки или коробки')
    expect(wrapper.get('[role="alert"]').element.previousElementSibling.className).toBe('scanjob-monitor-editor-row')
    expect(alertError).not.toHaveBeenCalled()
    expect(resolveMonitorTarget).not.toHaveBeenCalled()
  })

  it('shows jump loading spinner while resolving', async () => {
    let resolveTarget
    resolveMonitorTarget.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveTarget = resolve
      })
    )

    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42 },
      global: { stubs: monitorGlobalStubs }
    })

    await flushPromises()
    await openJump(wrapper)
    await wrapper.get('[data-testid="scanjob-monitor-jump-input"]').setValue('BOX-7')
    await wrapper.get('[data-testid="scanjob-monitor-jump-action"]').trigger('click')

    expect(wrapper.find('[data-testid="scanjob-monitor-operation-loading"]').exists()).toBe(true)

    resolveTarget({ kind: 0 })
    await flushPromises()

    expect(wrapper.find('[data-testid="scanjob-monitor-operation-loading"]').exists()).toBe(false)
  })

  it('alerts when resolved parcel target has null parcelId', async () => {
    resolveMonitorTarget.mockResolvedValueOnce({
      kind: 2,
      area: 1,
      boxId: 7,
      bucketIndex: null,
      parcelId: null,
      number: 'BADPARCEL'
    })
    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42 },
      global: { stubs: monitorGlobalStubs }
    })

    await flushPromises()
    await openJump(wrapper)
    await wrapper.get('[data-testid="scanjob-monitor-jump-input"]').setValue('BADPARCEL')
    await wrapper.get('[data-testid="scanjob-monitor-jump-action"]').trigger('click')
    await flushPromises()

    expect(alertError).toHaveBeenCalledWith('Посылка или коробка не найдена')
    expect(mockPush).not.toHaveBeenCalled()
  })

  it('clears selectedParcelId when navigating back to register monitor', async () => {
    loadMonitorSnapshot.mockResolvedValue(boxSnapshot)
    resolveMonitorTarget.mockResolvedValueOnce({
      kind: 2,
      area: 1,
      boxId: 7,
      bucketIndex: null,
      parcelId: 71,
      number: 'P-71'
    })

    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42, monitorScope: box7MonitorScope },
      global: { stubs: monitorGlobalStubs }
    })

    await flushPromises()
    await openJump(wrapper)
    await wrapper.get('[data-testid="scanjob-monitor-jump-input"]').setValue('P-71')
    await wrapper.get('[data-testid="scanjob-monitor-jump-action"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('.monitor-followed-parcel-row').exists()).toBe(true)

    loadMonitorSnapshot.mockResolvedValue(registerSnapshot)
    clearMonitor.mockResolvedValue(true)
    await wrapper.vm.openRegisterMonitor()
    await flushPromises()

    expect(wrapper.find('.monitor-followed-parcel-row').exists()).toBe(false)
  })

  it('stays on same scope without navigation when scope is unchanged and reloadIfSame is false', async () => {
    resolveMonitorTarget.mockResolvedValueOnce({
      kind: 1,
      area: 0,
      boxId: null,
      bucketIndex: null,
      parcelId: null,
      number: 'BOX-SAME'
    })
    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42 },
      global: { stubs: monitorGlobalStubs }
    })

    await flushPromises()
    const pushCallsBefore = mockPush.mock.calls.length
    const replaceCallsBefore = mockReplace.mock.calls.length

    await openJump(wrapper)

    await wrapper.get('[data-testid="scanjob-monitor-jump-input"]').setValue('BOX-SAME')
    await wrapper.get('[data-testid="scanjob-monitor-jump-action"]').trigger('click')
    await flushPromises()

    expect(mockPush.mock.calls.length).toBe(pushCallsBefore)
    expect(mockReplace.mock.calls.length).toBe(replaceCallsBefore)
  })

  it('clears follow user selection on Escape', async () => {
    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42 },
      global: { stubs: monitorGlobalStubs }
    })

    await flushPromises()

    const selection = await getFollowUserSelect(wrapper)
    selection.vm.$emit('update:modelValue', 17)
    await wrapper.get('[data-testid="scanjob-monitor-follow-user-apply"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('button[data-testid="scanjob-monitor-follow-user-open"]').classes()).toContain('anti-btn-green')
    const clearCallsBeforeEscape = clearMonitorFollowUser.mock.calls.length
    await (await getFollowUserSelect(wrapper)).trigger('keydown', { key: 'Escape' })
    await flushPromises()

    expect(wrapper.get('button[data-testid="scanjob-monitor-follow-user-open"]').classes()).not.toContain('anti-btn-green')
    expect((await getFollowUserSelect(wrapper)).props('modelValue')).toBeNull()
    expect(setScanjobMonitorFollowUserId).toHaveBeenLastCalledWith(null)
    expect(clearMonitorFollowUser.mock.calls.length).toBeGreaterThan(clearCallsBeforeEscape)
  })

  it('opens parcel edit with the unassigned monitor return context', async () => {
    mockCurrentRoute.value = { fullPath: '/scanjobs/42/monitor/unassigned/1' }
    loadMonitorSnapshot
      .mockResolvedValueOnce(registerSnapshotWithUnassignedBucket)
      .mockResolvedValueOnce(unassignedBucketSnapshot)

    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42 },
      global: { stubs: monitorGlobalStubs }
    })

    await flushPromises()
    await wrapper.setProps({ monitorScope: unassignedBucket1MonitorScope })
    await flushPromises()

    wrapper.findComponent({ name: 'Scanjob_Parcels_Monitor' }).vm.$emit('edit-parcel', { id: 90 })
    await flushPromises()

    expect(mockPush).toHaveBeenCalledWith({
      name: 'Редактирование посылки',
      params: { id: 90, registerId: 101 },
      query: {
        mode: OP_MODE_WAREHOUSE,
        returnUrl: '/scanjobs/42/monitor/unassigned/1'
      }
    })
  })

  it.each([
    'register'
  ])('allows parcel printing with a read-only %s while blocking parcel changes and scanning', async (source) => {
    isAdmin.value = true
    const parcel = { ...boxSnapshot.box.parcels[0], extId: '77', printableTemplates: ['WBRN', 'TJ_EXPORT'] }
    const snapshot = { ...boxSnapshot, readOnly: source === 'snapshot', box: { ...boxSnapshot.box, parcels: [parcel] } }
    if (source === 'scanjob') mockScanjob.value = { ...mockScanjob.value, readOnly: true }
    if (source === 'register') mockRegisterItem.readOnly = true
    loadMonitorSnapshot.mockResolvedValueOnce(snapshot)
    const printing = useLabelPrintingStore()
    const print = vi.spyOn(printing, 'printParcel').mockResolvedValue(true)
    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42, monitorScope: box7MonitorScope }, global: { stubs: monitorGlobalStubs }
    })
    await flushPromises()
    expect(wrapper.get('.read-only-notice').isVisible()).toBe(true)
    const scanButton = wrapper.get('button[data-testid="manual-parcel-scan"]')
    expect(scanButton.element.disabled).toBe(true)
    await scanButton.trigger('click')
    const table = wrapper.getComponent({ name: 'v-data-table' })
    table.vm.$emit('contextmenu:row', { preventDefault: vi.fn() }, { item: parcel })
    await flushPromises()
    expect(manualConfirm).not.toHaveBeenCalled()
    expect(manualScanParcel).not.toHaveBeenCalled()
    expect(manualScanParcels).not.toHaveBeenCalled()
    for (const id of ['scanjob-set-defect-action', 'scanjob-clear-defect-action']) {
      const action = wrapper.get(`button[data-testid="${id}"]`)
      expect(action.element.disabled).toBe(true)
      await action.trigger('click')
    }
    const panel = wrapper.getComponent({ name: 'Scanjob_Parcels_Monitor' })
    for (const event of ['set-defect', 'clear-defect']) panel.vm.$emit(event, parcel)
    await flushPromises()
    expect(setDefect).not.toHaveBeenCalled()
    expect(clearDefect).not.toHaveBeenCalled()
    for (const id of ['monitor-print-label', 'monitor-print-invoice']) {
      const action = wrapper.get(`button[data-testid="${id}"]`)
      expect(action.element.disabled).toBe(false)
      await action.trigger('click'); await flushPromises()
    }
    expect(print.mock.calls).toEqual([[{ parcelId: 70, template: 'WBRN' }], [{ parcelId: 70, template: 'TJ_EXPORT' }]])
    print.mockRestore()
    wrapper.unmount()
  })

  it('discards an old parcel refresh that resolves after completion', async () => {
    isWhManager.value = true
    let finish
    const job = { ...boxSnapshot, status: 15, type: 30, operation: 30, lookupRemainingCount: 2 }
    loadMonitorSnapshot.mockResolvedValueOnce(job).mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42, monitorScope: box7MonitorScope },
      global: { stubs: monitorGlobalStubs }
    })
    await flushPromises()
    await wrapper.get('[data-testid="scanjob-set-defect-action"]').trigger('click')
    await flushPromises()
    expect(loadMonitorSnapshot).toHaveBeenCalledTimes(2)
    startMonitor.mock.lastCall[1].onClosed(42, 20)
    finish(job)
    await flushPromises()
    expect(wrapper.get('button[aria-label="Перезапуск"]').element.disabled).toBe(true)
    wrapper.unmount()
  })

  it('shows reload error message when snapshot refresh fails after defect update', async () => {
    isWhManager.value = true
    loadMonitorSnapshot
      .mockResolvedValueOnce(registerSnapshot)
      .mockResolvedValueOnce(boxSnapshot)
      .mockRejectedValueOnce(new Error('refresh failed'))

    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42 },
      global: { stubs: monitorGlobalStubs }
    })

    await flushPromises()
    await wrapper.setProps({ monitorScope: box7MonitorScope })
    await flushPromises()

    loadMonitorSnapshot.mockClear()
    await wrapper.get('[data-testid="scanjob-set-defect-action"]').trigger('click')
    await flushPromises()

    expect(setDefect).toHaveBeenCalledWith(70)
    expect(alertError).toHaveBeenCalledWith('Ошибка при обновлении данных')
  })

  it('makes every boxes table cell clickable and routes to the box monitor', async () => {
    loadMonitorSnapshot.mockResolvedValueOnce(registerSnapshot)

    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42 },
      global: { stubs: monitorGlobalStubs }
    })

    await flushPromises()

    const registerSection = wrapper.get('[data-testid="scanjob-monitor-register"]')
    const listActions = registerSection.findAll('button[data-testid="box-parcels-action"]')
    expect(listActions).toHaveLength(registerSnapshot.boxes.length)
    expect(listActions[0].element.closest('.actions-container').querySelector('button')).toBe(listActions[0].element)
    expect(listActions[0].attributes('aria-label')).toBe('Список посылок')
    await listActions[0].trigger('click'); await flushPromises()
    expect(mockPush).toHaveBeenCalledExactlyOnceWith({
      name: 'scanjob-monitor-box', params: { id: 42, boxId: 7 }
    })
    mockPush.mockClear()
    monitorLoading.value = true; await flushPromises()
    expect(listActions[0].element.disabled).toBe(true)
    await listActions[0].trigger('click')
    expect(mockPush).not.toHaveBeenCalled()
    monitorLoading.value = false; await flushPromises()
    expect(registerSection.findAll('.clickable-cell')).toHaveLength(
      registerSnapshot.boxes.length * 8
    )

    await registerSection.find('.monitor-status').trigger('click')
    await flushPromises()

    expect(mockPush).toHaveBeenCalledWith({
      name: 'scanjob-monitor-box',
      params: { id: 42, boxId: 7 }
    })
    expect(wrapper.find('[data-testid="scanjob-monitor-register"]').exists()).toBe(true)
  })

  it('routes unassigned bucket rows to the unassigned monitor', async () => {
    loadMonitorSnapshot.mockResolvedValueOnce(registerSnapshotWithUnassignedBucket)

    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42 },
      global: { stubs: monitorGlobalStubs }
    })

    await flushPromises()

    await wrapper.findAll('[data-testid="scanjob-monitor-box-row"]').at(2).trigger('click')
    await flushPromises()

    expect(mockPush).toHaveBeenCalledWith({
      name: 'scanjob-monitor-unassigned',
      params: { id: 42, bucketIndex: 1 }
    })
  })

  it('ignores route scope updates until scanjob data is loaded', async () => {
    let resolveScanjob
    getById.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveScanjob = resolve
      })
    )

    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42 },
      global: { stubs: monitorGlobalStubs }
    })

    await wrapper.setProps({ monitorScope: box7MonitorScope })
    await flushPromises()

    expect(loadMonitorSnapshot).not.toHaveBeenCalled()
    expect(wrapper.get('.primary-heading').text()).toBe('Коробки')

    resolveScanjob({ id: 42, name: 'Scanjob A', type: 30, operation: 30, status: 15, registerId: 101 })
    await flushPromises()

    expect(loadMonitorSnapshot).toHaveBeenCalledWith(42, { area: 1, boxId: 7 })
  })

  it.each(['failure'])('waits for scanner users before opening a changed scope (%s)', async (outcome) => {
    const error = new Error('Invalid scanner response')
    const navigationError = new Error('Invalid navigation')
    const diagnostics = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    let settleUsers
    loadMonitorFollowUsers.mockImplementationOnce(() => new Promise((resolve, reject) => {
      settleUsers = outcome === 'success' ? () => resolve([]) : () => reject(error)
    }))
    if (outcome === 'failure') mockReplace.mockRejectedValueOnce(navigationError)
    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42 },
      global: { stubs: monitorGlobalStubs }
    })
    try {
      await flushPromises()
      await wrapper.setProps({ monitorScope: box7MonitorScope })
      await flushPromises()
      expect(loadMonitorSnapshot).not.toHaveBeenCalled()
      expect(wrapper.get('button[data-testid="scanjob-monitor-follow-user-open"]').element.disabled).toBe(true)
      settleUsers()
      await flushPromises()

      if (outcome === 'success') {
        expect(loadMonitorSnapshot).toHaveBeenCalledExactlyOnceWith(42, { area: 1, boxId: 7 })
        expect(startMonitor).toHaveBeenCalledOnce()
        expect(mockReplace).not.toHaveBeenCalled()
        expect(diagnostics).not.toHaveBeenCalled()
      } else {
        await wrapper.setProps({ monitorScope: registerMonitorScope })
        await flushPromises()
        expect(loadMonitorSnapshot).not.toHaveBeenCalled()
        expect(startMonitor).not.toHaveBeenCalled()
        expect(mockReplace).toHaveBeenCalledExactlyOnceWith('/login')
        expect(wrapper.get('button[data-testid="scanjob-monitor-follow-user-open"]').element.disabled).toBe(true)
        expect(diagnostics.mock.calls).toEqual([
          ['[Page load or connection failure]', error],
          ['[Sign-in navigation after a page load failure]', navigationError]
        ])
      }
    } finally {
      wrapper.unmount()
      diagnostics.mockRestore()
    }
  })

  it('reloads monitor when scanjob id changes', async () => {
    loadMonitorSnapshot.mockResolvedValueOnce(registerSnapshot)

    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42 },
      global: { stubs: monitorGlobalStubs }
    })

    await flushPromises()
    const selection = await getFollowUserSelect(wrapper)
    selection.vm.$emit('update:modelValue', 17)
    await flushPromises()

    const scanjob43 = { id: 43, name: 'Scanjob B', type: 30, status: 15, registerId: 101 }
    const registerSnapshot43 = { ...registerSnapshot, scanJobId: 43 }
    getById.mockResolvedValueOnce(scanjob43)
    loadMonitorSnapshot.mockResolvedValueOnce(registerSnapshot43)

    await wrapper.setProps({ scanjobId: 43, monitorScope: registerMonitorScope })
    await flushPromises()

    expect(getById).toHaveBeenLastCalledWith(43)
    expect(wrapper.find('[data-testid="scanjob-monitor-follow-user-select"]').exists()).toBe(false)
    expect(startMonitorFollowUser).not.toHaveBeenCalled()
    expect(stopMonitor).toHaveBeenCalled()
    expect(loadMonitorSnapshot).toHaveBeenLastCalledWith(43, { area: 0, boxId: null })
    expect(startMonitor).toHaveBeenLastCalledWith(
      43,
      expect.objectContaining({ area: 0, boxId: null })
    )
  })

  it('shows status-only panel when scanjob id changes and ignores closed state from the previous scanjob', async ({ onTestFinished }) => {
    const diagnostics = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    onTestFinished(() => diagnostics.mockRestore())
    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42 },
      global: { stubs: monitorGlobalStubs }
    })
    onTestFinished(() => wrapper.unmount())

    await flushPromises()

    loadMonitorSnapshot.mockClear()
    getById.mockResolvedValueOnce(null)
    monitorClosed.value = { scanJobId: 42, status: 2 }

    await wrapper.setProps({ scanjobId: 43, monitorScope: registerMonitorScope })
    await flushPromises()

    expect(stopMonitor).toHaveBeenCalled()
    expect(loadMonitorSnapshot).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="scanjob-monitor-closed"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="scanjob-monitor-status-only"]').exists()).toBe(true)
    expect(diagnostics).toHaveBeenCalledExactlyOnceWith(
      '[Page load or connection failure]',
      expect.objectContaining({ message: 'Не удалось загрузить задание на сканирование' })
    )
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось загрузить задание на сканирование')
  })

  it('throttles live snapshots and commits only the latest', async () => {
    vi.useFakeTimers()

    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42 },
      global: { stubs: monitorGlobalStubs }
    })

    await flushPromises()

    const onSnapshot = startMonitor.mock.calls[0][1].onSnapshot
    onSnapshot({
      ...registerSnapshot,
      boxes: [{ ...registerSnapshot.boxes[0], boxCode: 'BOX-OLD' }]
    })
    onSnapshot({
      ...registerSnapshot,
      boxes: [{ ...registerSnapshot.boxes[0], boxCode: 'BOX-LATEST' }]
    })

    expect(wrapper.text()).not.toContain('BOX-LATEST')

    vi.advanceTimersByTime(150)
    await flushPromises()

    expect(wrapper.text()).toContain('BOX-LATEST')
    expect(wrapper.text()).not.toContain('BOX-OLD')
  })

  it('refreshes and highlights same-scope follow event', async () => {
    persistedFollowUserId.value = 17
    loadMonitorSnapshot.mockResolvedValueOnce(boxSnapshot).mockResolvedValueOnce({
      ...boxSnapshot,
      box: {
        ...boxSnapshot.box,
        parcels: boxSnapshot.box.parcels
      }
    })

    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42, monitorScope: box7MonitorScope },
      global: { stubs: monitorGlobalStubs }
    })

    await flushPromises()

    await getFollowEventHandler()({
      scanJobId: 42,
      userId: 17,
      followTarget: {
        area: 1,
        boxId: 7,
        parcelId: 71
      }
    })
    await flushPromises()

    expect(loadMonitorSnapshot).toHaveBeenLastCalledWith(42, { area: 1, boxId: 7 })
    expect(mockReplace).not.toHaveBeenCalled()
    expect(wrapper.find('.monitor-followed-parcel-row').exists()).toBe(true)
  })

  it('follows selected user event back to register for not-in-register target', async () => {
    persistedFollowUserId.value = 17
    loadMonitorSnapshot.mockResolvedValueOnce(boxSnapshot)

    mount(ScanjobMonitor, {
      props: { scanjobId: 42, monitorScope: box7MonitorScope },
      global: { stubs: monitorGlobalStubs }
    })

    await flushPromises()

    await getFollowEventHandler()({
      scanJobId: 42,
      userId: 17,
      followTarget: {
        area: 3
      }
    })
    await flushPromises()

    expect(mockReplace).toHaveBeenCalledWith({
      name: 'scanjob-monitor-register',
      params: { id: 42 }
    })
  })

  it('restores the exact Lookup URL when the box closes and retries if navigation fails', async () => {
    const returnUrl = '/scanjobs/42/monitor/lookup?page=3&pageSize=10&sortBy=shk&sortOrder=desc&parcelFilterId=9&stickerPrefix=00'
    const error = new Error('Failed to return to Lookup')
    mockCurrentRoute.value = { query: { returnUrl } }
    loadMonitorSnapshot.mockResolvedValueOnce(boxSnapshot)
    mockReplace.mockRejectedValueOnce(error)
    alertError.mockImplementationOnce((failure, { fallback }) => {
      mockAlert.value = { id: 71, severity: 'error', message: getErrorMessage(failure, fallback) }
      return 71
    })
    const diagnostics = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    try {
      const wrapper = mount(ScanjobMonitor, {
        props: { scanjobId: 42, monitorScope: box7MonitorScope },
        global: { stubs: monitorGlobalStubs }
      })
      await flushPromises()
      expect(wrapper.find('button[aria-label="Выгрузить"]').exists()).toBe(false)
      const close = wrapper.get('[data-testid="scanjob-monitor-close-action"]')
      await close.trigger('click')
      await flushPromises()
      expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
      expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось закрыть монитор коробки')
      expect(wrapper.text()).not.toContain(error.message)
      expect(wrapper.get('[data-testid="scanjob-monitor-box"]').exists()).toBe(true)
      await close.trigger('click')
      await flushPromises()
      expect(mockReplace.mock.calls).toEqual([[returnUrl], [returnUrl]])
      expect(mockBack).not.toHaveBeenCalled()
      wrapper.unmount()
    } finally {
      diagnostics.mockRestore()
    }
  })

  it.each(['/scanjobs/97/monitor/lookup?page=3'])('ignores unrelated box return URL %s', async returnUrl => {
    mockCurrentRoute.value = { query: { returnUrl } }
    loadMonitorSnapshot.mockResolvedValueOnce(boxSnapshot)
    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42, monitorScope: box7MonitorScope },
      global: { stubs: monitorGlobalStubs }
    })
    await flushPromises()
    await wrapper.get('[data-testid="scanjob-monitor-close-action"]').trigger('click')
    await flushPromises()
    expect(mockReplace).toHaveBeenCalledExactlyOnceWith({ name: 'scanjob-monitor-register', params: { id: 42 } })
    wrapper.unmount()
  })

  it('refreshes register for selected user not-in-register event already on register', async () => {
    persistedFollowUserId.value = 17

    mount(ScanjobMonitor, {
      props: { scanjobId: 42 },
      global: { stubs: monitorGlobalStubs }
    })

    await flushPromises()
    loadMonitorSnapshot.mockClear()
    mockReplace.mockClear()

    await getFollowEventHandler()({
      scanJobId: 42,
      userId: 17,
      followTarget: {
        area: 3
      }
    })
    await flushPromises()

    expect(loadMonitorSnapshot).toHaveBeenCalledWith(42, { area: 0, boxId: null })
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('ignores follow events for unrelated users', async () => {
    persistedFollowUserId.value = 17

    mount(ScanjobMonitor, {
      props: { scanjobId: 42 },
      global: { stubs: monitorGlobalStubs }
    })

    await flushPromises()

    await getFollowEventHandler()({
      scanJobId: 42,
      userId: 18,
      followTarget: {
        area: 1,
        boxId: 8
      }
    })
    await flushPromises()

    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('loads monitor snapshot without subscription when scanjob is not active', async () => {
    const inactiveScanjob = { id: 42, name: 'Scanjob A', type: 30, status: 20, registerId: 101 }
    mockScanjob.value = inactiveScanjob
    getById.mockResolvedValueOnce(inactiveScanjob)

    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42 },
      global: { stubs: monitorGlobalStubs }
    })

    await flushPromises()

    expect(loadMonitorSnapshot).toHaveBeenCalledWith(42, { area: 0, boxId: null })
    expect(startMonitor).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="scanjob-monitor-status-only"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('BOX-7')
  })

  it('displays correct status text for each scanjob status in status-only mode', async ({ onTestFinished }) => {
    const diagnostics = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    onTestFinished(() => diagnostics.mockRestore())
    const statusCases = [
      { status: 10, text: 'Создано' },
      { status: 15, text: 'Выполняется' },
      { status: 18, text: 'Приостановлено' },
      { status: 20, text: 'Завершено' },
      { status: null, text: 'Неизвестно' },
      { status: 99, text: '99' }
    ]

    for (const { status, text } of statusCases) {
      vi.clearAllMocks()
      mockAlert.value = null
      getById.mockResolvedValueOnce(null)
      mockScanjob.value = { id: 42, name: 'Scanjob A', type: 30, status }
      loadMonitorSnapshot.mockResolvedValue(registerSnapshot)
      startMonitor.mockResolvedValue(true)
      clearMonitor.mockResolvedValue(true)
      stopMonitor.mockResolvedValue(true)

      const wrapper = mount(ScanjobMonitor, {
        props: { scanjobId: 42 },
        global: { stubs: monitorGlobalStubs }
      })

      try {
        await flushPromises()

        expect(wrapper.get('[data-testid="scanjob-monitor-status-only"]').text()).toContain(text)
        expect(diagnostics).toHaveBeenCalledExactlyOnceWith(
          '[Page load or connection failure]',
          expect.objectContaining({ message: 'Не удалось загрузить задание на сканирование' })
        )
        expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось загрузить задание на сканирование')
      } finally {
        wrapper.unmount()
      }
    }
  })

  it('shows specific message for status-400 monitor error', async () => {
    loadMonitorSnapshot.mockImplementationOnce(() => {
      monitorError.value = { status: 400 }
      return Promise.reject({ status: 400, message: '' })
    })

    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42 },
      global: { stubs: monitorGlobalStubs }
    })

    await flushPromises()

    const panel = wrapper.find('[data-testid="scanjob-monitor-unavailable"]')
    expect(panel.exists()).toBe(true)
    expect(wrapper.get('[role="alert"]').text()).toContain(
      'Монитор доступен только для активного задания сканирования коробок и посылок'
    )
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('ignores applySnapshot with wrong scanJobId', async () => {
    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42 },
      global: { stubs: monitorGlobalStubs }
    })

    await flushPromises()

    const wrongJobSnapshot = {
      ...registerSnapshot,
      scanJobId: 999,
      boxes: [{ ...registerSnapshot.boxes[0], boxCode: 'WRONG-BOX' }]
    }
    wrapper.vm.applySnapshot(wrongJobSnapshot, { immediate: true })
    await flushPromises()

    expect(wrapper.text()).not.toContain('WRONG-BOX')
  })

  it('ignores handleMonitorClosed when scanJobId does not match', async () => {
    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42 },
      global: { stubs: monitorGlobalStubs }
    })

    await flushPromises()

    const onClosed = startMonitor.mock.calls[0][1].onClosed
    onClosed(999, 2)
    await flushPromises()

    expect(wrapper.find('[data-testid="scanjob-monitor-closed"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="scanjob-monitor-register"]').exists()).toBe(true)
  })

  it('clears pending throttled snapshot when switching scope', async () => {
    vi.useFakeTimers()

    const wrapper = mount(ScanjobMonitor, {
      props: { scanjobId: 42 },
      global: { stubs: monitorGlobalStubs }
    })

    await flushPromises()

    const onSnapshot = startMonitor.mock.calls[0][1].onSnapshot

    // Dispatch a non-immediate snapshot (starts a throttle timer)
    onSnapshot({
      ...registerSnapshot,
      boxes: [{ ...registerSnapshot.boxes[0], boxCode: 'PENDING-BOX' }]
    })

    // Snapshot is pending (not yet applied)
    expect(wrapper.text()).not.toContain('PENDING-BOX')

    // Switch scope via openRegisterMonitor (calls clearPendingSnapshot while timer is active)
    loadMonitorSnapshot.mockResolvedValue({
      ...registerSnapshot,
      boxes: [{ ...registerSnapshot.boxes[0], boxCode: 'FRESH-BOX' }]
    })
    clearMonitor.mockResolvedValue(true)
    startMonitor.mockResolvedValue(true)

    const switchPromise = wrapper.vm.openRegisterMonitor()
    vi.runAllTimers()
    await switchPromise
    await flushPromises()

    // Pending snapshot was cleared; fresh snapshot from new scope is shown
    expect(wrapper.text()).not.toContain('PENDING-BOX')
  })

  it('keeps the follow indicator off if a pending subscription finishes after the monitor closes', async () => {
    persistedFollowUserId.value = 17
    let finishSubscription
    startMonitorFollowUser.mockReturnValueOnce(new Promise((resolve) => { finishSubscription = resolve }))
    const wrapper = mount(ScanjobMonitor, { props: { scanjobId: 42 }, global: { stubs: monitorGlobalStubs } })
    await flushPromises()
    expect(wrapper.get('button[data-testid="scanjob-monitor-follow-user-open"]').classes()).not.toContain('anti-btn-green')
    startMonitor.mock.calls[0][1].onClosed(42, 20)
    finishSubscription(true)
    await flushPromises()
    expect(wrapper.find('[data-testid="scanjob-monitor-closed"]').exists()).toBe(true)
    expect(wrapper.get('button[data-testid="scanjob-monitor-follow-user-open"]').classes()).not.toContain('anti-btn-green')
  })
  it.each([
    ['box', registerMonitorScope, registerSnapshot, registerSnapshot.boxes, manualScanBox,
      { area: 1, boxId: 7 }, { count: 1, boxCount: 1 }],
    ['parcel', box7MonitorScope, boxSnapshot, boxSnapshot.box.parcels, manualScanParcel,
      { area: 1, boxId: 7, parcelId: 70 }, { count: 1 }]
  ])('keeps the selected %s in place when its row scan sends a follow event', async (
    kind, monitorScope, snapshot, rows, scan, followTarget, result
  ) => {
    persistedFollowUserId.value = 17
    isAdmin.value = true
    monitorBoxesPage.value = 1
    monitorParcelsPage.value = 1
    mockScanjob.value = { ...mockScanjob.value, operation: 10 }
    getById.mockResolvedValue(mockScanjob.value)
    loadMonitorSnapshot.mockResolvedValue(snapshot)
    let finish
    scan.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    const wrapper = mount(ScanjobMonitor, { props: { scanjobId: 42, monitorScope }, global: { stubs: monitorGlobalStubs } })
    await flushPromises()
    loadMonitorSnapshot.mockClear()
    const table = wrapper.getComponent({ name: 'v-data-table' })
    table.vm.$emit('update:current-items', rows)
    table.vm.$emit('click:row', {}, { item: rows[0] })
    await wrapper.vm.$nextTick()
    const selectedRow = wrapper.get('.selected-parcel-row')
    await selectedRow.get(`[data-testid="manual-${kind}-scan"]`).trigger('click')
    expect(scan).toHaveBeenCalledExactlyOnceWith(42, rows[0].parcelId ?? rows[0].boxId)
    const event = { scanJobId: 42, userId: 17, scanCodeId: 603, followTarget }
    await getFollowEventHandler()(event)
    finish({ ...result, scanCodeId: 603 })
    await flushPromises()
    await getFollowEventHandler()(event)
    expect(mockReplace).not.toHaveBeenCalled()
    expect(loadMonitorSnapshot).toHaveBeenCalledOnce()
    expect(wrapper.get('.selected-parcel-row').element).toBe(selectedRow.element)
    wrapper.unmount()
  })

  for (const navigationFails of [true]) {
    it('defers followed-scanner navigation during manual scanning' + (navigationFails ? ' and presents a replay failure' : ''), async () => {
      persistedFollowUserId.value = 17
      isAdmin.value = true
      const job = { id: 42, name: 'Scanjob A', type: 30, operation: 10, status: 15, registerId: 101 }
      mockScanjob.value = job
      getById.mockResolvedValue(job)
      loadMonitorSnapshot.mockResolvedValue(boxSnapshot)
      let finishScan
      manualScanParcel.mockImplementationOnce(() => new Promise(resolve => { finishScan = resolve }))
      const wrapper = mount(ScanjobMonitor, { props: { scanjobId: 42, monitorScope: box7MonitorScope }, global: { stubs: monitorGlobalStubs } })
      await flushPromises()
      const rowAction = wrapper.findAll('button[data-testid="manual-parcel-scan"]').find(button => button.attributes('disabled') === undefined)
      await rowAction.trigger('click')
      await flushPromises()
      expect(manualScanParcel).toHaveBeenCalledOnce()
      await getFollowEventHandler()({ scanJobId: 42, userId: 17, followTarget: { area: 2, bucketIndex: 1, parcelId: 90 } })
      expect(mockReplace).not.toHaveBeenCalled()
      if (navigationFails) mockReplace.mockRejectedValueOnce(new Error('Follow navigation failed'))
      finishScan({ parcelCount: 1, scanSource: 10 })
      await flushPromises()
      expect(mockReplace).toHaveBeenCalledWith({ name: 'scanjob-monitor-unassigned', params: { id: 42, bucketIndex: 1 } })
      if (navigationFails) {
        expect(alertError).toHaveBeenCalledWith(expect.objectContaining({ message: 'Follow navigation failed' }))
        expect(wrapper.text()).toContain('Follow navigation failed')
      }
      wrapper.unmount()
    })
  }

})
