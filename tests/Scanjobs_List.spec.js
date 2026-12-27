/* @vitest-environment jsdom */
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import ScanjobsList from '@/lists/Scanjobs_List.vue'
import { defaultGlobalStubs } from './helpers/test-utils'

const additionalStubs = {
  'v-alert': {
    template: '<div class="v-alert-stub" data-testid="v-alert"><slot></slot></div>',
    props: ['type', 'text', 'dismissible']
  },
  'v-spacer': {
    template: '<div class="v-spacer-stub" data-testid="v-spacer"></div>'
  },
  'font-awesome-icon': {
    template: '<i class="fa-icon-stub" data-testid="fa-icon"></i>',
    props: ['size', 'icon', 'class']
  }
}

const testStubs = {
  ...defaultGlobalStubs,
  ...additionalStubs
}

const mockScanjobs = ref([
  {
    id: 1,
    name: 'Сканирование приемки',
    type: 0,
    operation: 1,
    mode: 2,
    status: 3,
    registerStatusIdAfter: 31,
    parcelFoundStatusIdAfter: 41,
    parcelNotFoundStatusIdAfter: 42,
    registerId: 22,
    warehouseId: 10,
    dealNumber: 'DEAL-001',
    invoiceNumber: 'INV-001',
    invoiceDate: '2026-06-03',
    transportationTypeCode: 0,
    senderId: 101,
    recipientId: 102
  }
])

const mockOps = ref({
  types: [{ value: 0, name: 'Тип 1' }],
  operations: [{ value: 1, name: 'Операция 1' }],
  modes: [{ value: 2, name: 'Режим 1' }],
  statuses: [{ value: 3, name: 'Статус 1' }]
})

const mockRegisterOps = ref({
  customsProcedures: [],
  transportationTypes: [{ value: 0, name: 'Авиа', document: 'AWB' }]
})

const mockRegisterStatuses = ref([{ id: 31, title: 'Реестр готов' }])
const mockParcelStatuses = ref([
  { id: 41, title: 'Посылка найдена' },
  { id: 42, title: 'Посылка не найдена' }
])

const mockWarehouses = ref([{ id: 10, name: 'Основной склад' }])
const mockCompanies = ref([
  { id: 101, shortName: 'Отправитель ООО', name: 'Отправитель полное' },
  { id: 102, shortName: '', name: 'Получатель полное' }
])

const mockScanjobsPerPage = ref(10)
const preferredMonitorMode = ref('boxes')
const mockScanjobsSearch = ref('')
const mockScanjobsSortBy = ref([{ key: 'id', order: 'desc' }])
const mockScanjobsPage = ref(1)
const mockTotalCount = ref(1)

const mockAlert = ref(null)
const mockIsAdmin = ref(true)
const getAllScanjobs = vi.hoisted(() => vi.fn())
const ensureOpsLoaded = vi.hoisted(() => vi.fn())
const ensureRegisterOpsLoaded = vi.hoisted(() => vi.fn())
const getAllWarehouses = vi.hoisted(() => vi.fn())
const getAllCompanies = vi.hoisted(() => vi.fn())
const ensureRegisterStatusesLoaded = vi.hoisted(() => vi.fn())
const ensureParcelStatusesLoaded = vi.hoisted(() => vi.fn())
const deleteScanjobFn = vi.hoisted(() => vi.fn())
const startScanjobFn = vi.hoisted(() => vi.fn())
const pauseScanjobFn = vi.hoisted(() => vi.fn())
const finishScanjobFn = vi.hoisted(() => vi.fn())
const getFinishOptions = vi.hoisted(() => vi.fn())
const startScanJobsListMonitorFn = vi.hoisted(() => vi.fn())
const stopScanJobsListMonitorFn = vi.hoisted(() => vi.fn())
const errorFn = vi.hoisted(() => vi.fn())
const warningFn = vi.hoisted(() => vi.fn())
const confirmMock = vi.hoisted(() => vi.fn().mockResolvedValue(true))
const mockPush = vi.hoisted(() => vi.fn())
const dismissAlertFn = vi.hoisted(() => vi.fn())
const triggerLoadMock = vi.hoisted(() => vi.fn())
const stopFilterSyncMock = vi.hoisted(() => vi.fn())

const router = vi.hoisted(() => ({
  push: mockPush
}))

function mockGetOpsLabel(list, value) {
  const num = Number(value)
  const match = list?.find((item) => Number(item.value) === num)
  return match ? match.name : String(value)
}

function mockGetWarehouseName(warehouseId) {
  const num = Number(warehouseId)
  const match = mockWarehouses.value?.find((warehouse) => warehouse.id === num)
  return match ? match.name : String(warehouseId)
}

function mockGetTransportationDocument(value) {
  const num = Number(value)
  const match = mockRegisterOps.value.transportationTypes.find((item) => Number(item.value) === num)
  return match ? match.document : `[Тип ${value}]`
}

vi.mock('pinia', async () => {
  const actual = await vi.importActual('pinia')
  return {
    ...actual,
    storeToRefs: (store) => {
      if (store.items !== undefined) {
        return {
          items: mockScanjobs,
          loading: ref(false),
          ops: mockOps,
          totalCount: mockTotalCount
        }
      }
      if (store.companies !== undefined) {
        return {
          companies: mockCompanies
        }
      }
      if (store.warehouses !== undefined) {
        return {
          warehouses: mockWarehouses
        }
      }
      if (store.alert !== undefined) {
        return {
          alert: mockAlert
        }
      }
      if (store.scanjobs_per_page !== undefined) {
        return {
          scanjobs_per_page: mockScanjobsPerPage,
          scanjobs_search: mockScanjobsSearch,
          scanjobs_sort_by: mockScanjobsSortBy,
          scanjobs_page: mockScanjobsPage
        }
      }
      return {}
    }
  }
})

vi.mock('@/stores/scanjobs.store.js', () => ({
  useScanjobsStore: () => ({
    items: mockScanjobs,
    loading: false,
    ops: mockOps,
    totalCount: mockTotalCount,
    getAll: getAllScanjobs,
    remove: deleteScanjobFn,
    start: startScanjobFn,
    pause: pauseScanjobFn,
    finish: finishScanjobFn,
    getFinishOptions,
    ensureOpsLoaded,
    getOpsLabel: mockGetOpsLabel,
    startScanJobsListMonitor: startScanJobsListMonitorFn,
    stopScanJobsListMonitor: stopScanJobsListMonitorFn
  })
}))

vi.mock('@/stores/warehouses.store.js', () => ({
  useWarehousesStore: () => ({
    warehouses: mockWarehouses,
    getAll: getAllWarehouses,
    ensureLoaded: getAllWarehouses,
    getWarehouseName: mockGetWarehouseName
  })
}))

vi.mock('@/stores/registers.store.js', () => ({
  useRegistersStore: () => ({
    ops: mockRegisterOps,
    ensureOpsLoaded: ensureRegisterOpsLoaded,
    getTransportationDocument: mockGetTransportationDocument
  })
}))

vi.mock('@/stores/companies.store.js', () => ({
  useCompaniesStore: () => ({
    companies: mockCompanies,
    getAll: getAllCompanies
  })
}))

vi.mock('@/stores/register.statuses.store.js', () => ({
  useRegisterStatusesStore: () => ({
    ensureLoaded: ensureRegisterStatusesLoaded,
    getStatusTitle: (id) => {
      const match = mockRegisterStatuses.value.find((status) => status.id === id)
      return match ? match.title : `Статус ${id}`
    }
  })
}))

vi.mock('@/stores/parcel.statuses.store.js', () => ({
  useParcelStatusesStore: () => ({
    ensureLoaded: ensureParcelStatusesLoaded,
    getStatusTitle: (id) => {
      const match = mockParcelStatuses.value.find((status) => status.id === id)
      return match ? match.title : `Статус ${id}`
    }
  })
}))

vi.mock('@/stores/alert.store.js', () => ({
  useAlertStore: () => ({
    get alert() {
      return mockAlert.value
    },
    error: errorFn,
    warning: warningFn,
    dismiss: dismissAlertFn
  })
}))

vi.mock('@/stores/auth.store.js', () => ({
  useAuthStore: () => ({
    isAdmin: mockIsAdmin.value,
    isShiftLeadPlus: false,
    isWhManagerPlus: true,
    hasWhRole: true,
    isSrLogistPlus: true,
    get scanjobmonitor_mode() { return preferredMonitorMode.value },
    scanjobs_per_page: mockScanjobsPerPage,
    scanjobs_search: mockScanjobsSearch,
    scanjobs_sort_by: mockScanjobsSortBy,
    scanjobs_page: mockScanjobsPage
  })
}))

vi.mock('@/composables/useDebouncedFilterSync.js', () => ({
  useDebouncedFilterSync: () => ({
    triggerLoad: triggerLoadMock,
    stop: stopFilterSyncMock
  })
}))

vi.mock('vuetify-use-dialog', () => ({
  useConfirm: () => confirmMock
}))

vi.mock(
  '@/router',
  () => ({
    default: router
  }),
  { virtual: true }
)

vi.mock('@/helpers/items.per.page.js', () => ({
  itemsPerPageOptions: [10, 25, 50, 100]
}))

vi.mock('@mdi/js', () => ({
  mdiMagnify: 'mdi-magnify'
}))

describe('Scanjobs_List.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockScanjobsPerPage.value = 10
    preferredMonitorMode.value = 'boxes'
    mockScanjobsSearch.value = ''
    mockScanjobsSortBy.value = [{ key: 'id', order: 'desc' }]
    mockScanjobsPage.value = 1
    mockTotalCount.value = 1
    confirmMock.mockResolvedValue(true)
    finishScanjobFn.mockResolvedValue(true)
    getFinishOptions.mockResolvedValue({ canMarkUnscannedAsNotFound: true, targetRegisterStatus: { id: 2, title: 'Готов' } })
    errorFn.mockImplementation((value) => { mockAlert.value = { severity: 'error', message: typeof value === 'string' ? value : value.message } })
    startScanJobsListMonitorFn.mockResolvedValue(true)
    stopScanJobsListMonitorFn.mockResolvedValue(true)
  })

  afterEach(() => {
    vi.useRealTimers()
    mockAlert.value = null
  })

  it('continues initialization when live list monitor cannot be started', async () => {
    startScanJobsListMonitorFn.mockRejectedValueOnce(new Error('SignalR unavailable'))

    const wrapper = mount(ScanjobsList, {
      global: {
        stubs: testStubs
      }
    })

    await wrapper.vm.$nextTick()
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(ensureOpsLoaded).toHaveBeenCalled()
    expect(getAllWarehouses).toHaveBeenCalled()
    expect(ensureRegisterOpsLoaded).toHaveBeenCalled()
    expect(getAllCompanies).toHaveBeenCalled()
    expect(startScanJobsListMonitorFn).toHaveBeenCalled()
    expect(errorFn).not.toHaveBeenCalled()
    expect(warningFn).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'SignalR unavailable' }),
      expect.objectContaining({
        fallback: 'Автоматическое обновление недоступно; используйте обновление списка'
      })
    )
    expect(wrapper.exists()).toBe(true)
  })

  it('shows initialization error when preload fails', async () => {
    ensureRegisterOpsLoaded.mockRejectedValueOnce(new Error('Register ops failed'))

    const wrapper = mount(ScanjobsList, {
      global: {
        stubs: testStubs
      }
    })

    await wrapper.vm.$nextTick()
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(errorFn).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Register ops failed' }),
      expect.objectContaining({
        fallback: 'Ошибка при загрузке данных'
      })
    )
    expect(wrapper.exists()).toBe(true)
  })

  it('handles search input', async () => {
    const wrapper = mount(ScanjobsList, {
      global: {
        stubs: testStubs
      }
    })

    await wrapper.vm.$nextTick()
    await new Promise((resolve) => setTimeout(resolve, 0))

    const searchInput = wrapper.find('input')
    await searchInput.setValue('Сканирование')

    expect(searchInput.element.value).toBe('Сканирование')
    expect(wrapper.vm.localSearch).toBe('Сканирование')
  })

  it('updates table pagination and sort model bindings', async () => {
    const wrapper = mount(ScanjobsList, {
      global: {
        stubs: testStubs
      }
    })

    const table = wrapper.findComponent({ name: 'v-data-table-server' })
    await table.vm.$emit('update:itemsPerPage', 25)
    await table.vm.$emit('update:page', 3)
    await table.vm.$emit('update:sortBy', [{ key: 'senderRecipient', order: 'asc' }])

    expect(mockScanjobsPerPage.value).toBe(25)
    expect(mockScanjobsPage.value).toBe(3)
    expect(mockScanjobsSortBy.value).toEqual([{ key: 'senderRecipient', order: 'asc' }])
  })

  it.each([
    ['lookup', 30, 4, 'scanjob-monitor-register']
  ])('opens the preferred %s monitor only for supported Lookup jobs (operation %s, register %s)', async (mode, operation, registerType, name) => {
    preferredMonitorMode.value = mode
    const wrapper = mount(ScanjobsList, { global: { stubs: testStubs } })
    await wrapper.vm.openScanjobMonitor({ id: 7, registerId: 22, operation, registerType })
    expect(mockPush).toHaveBeenCalledExactlyOnceWith({ name, params: { id: 7 } })
    expect(preferredMonitorMode.value).toBe(mode)
    wrapper.unmount()
  })

  it('shows a monitor navigation failure once and opens the preferred view on retry', async () => {
    const report = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    preferredMonitorMode.value = 'lookup'
    const navigationRouter = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: {} }, { path: '/blocked', component: {} }] })
    await navigationRouter.push('/')
    mockPush.mockResolvedValueOnce(await navigationRouter.push('/'))
    navigationRouter.beforeEach(() => false)
    mockPush.mockResolvedValueOnce(await navigationRouter.push('/blocked'))
    const wrapper = mount(ScanjobsList, { global: { stubs: testStubs } })
    const job = { id: 7, operation: 30, registerType: 1 }

    try {
      await wrapper.vm.openScanjobMonitor(job)
      expect(errorFn).not.toHaveBeenCalled()
      await wrapper.vm.openScanjobMonitor(job)
      await flushPromises()
      expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось открыть монитор сканирования')
      expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
      expect(errorFn).toHaveBeenCalledOnce()

      mockPush.mockResolvedValueOnce(undefined)
      await wrapper.vm.openScanjobMonitor(job)
      expect(mockPush).toHaveBeenLastCalledWith({ name: 'scanjob-monitor-lookup', params: { id: 7 } })
      expect(errorFn).toHaveBeenCalledOnce()
    } finally {
      report.mockRestore()
      wrapper.unmount()
    }
  })

  it('routes to scanjob edit with scanjob id', async () => {
    const wrapper = mount(ScanjobsList, {
      global: {
        stubs: testStubs
      }
    })

    wrapper.vm.openEditDialog({ id: 7 })

    expect(mockPush).toHaveBeenCalledWith('/scanjob/edit/7')
  })
  it('does not delete while another action is running', async () => {
    const wrapper = mount(ScanjobsList, {
      global: {
        stubs: testStubs
      }
    })

    wrapper.vm.runningAction = true
    await wrapper.vm.deleteScanjob({ id: 1, name: 'Сканирование приемки' })

    expect(confirmMock).not.toHaveBeenCalled()
    expect(deleteScanjobFn).not.toHaveBeenCalled()
  })

  describe('deleting a job from a read-only register', () => {
    const deleteButton = 'button[aria-label="Удалить задание на сканирование"]'
    let originalJobs
    let wrapper

    function mountList() {
      wrapper = mount(ScanjobsList, {
        global: {
          stubs: {
            ...testStubs,
            'v-tooltip': { template: '<div><slot name="activator" :props="{}" /><slot /></div>' }
          }
        }
      })
      return wrapper
    }

    beforeEach(() => {
      originalJobs = mockScanjobs.value
      mockScanjobs.value = [{ ...originalJobs[0], readOnly: true }]
      deleteScanjobFn.mockResolvedValue(true)
    })

    afterEach(() => {
      wrapper?.unmount()
      wrapper = null
      mockScanjobs.value = originalJobs
      mockIsAdmin.value = true
    })

    it.each([
      Object.assign(new Error('Unexpected exception'), { status: 500 })
    ])('uses a Russian fallback for a technical failure and records the exception', async (error) => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
      try {
        deleteScanjobFn.mockRejectedValueOnce(error)
        const list = mountList()
        await list.get(deleteButton).trigger('click')
        await flushPromises()

        expect(list.get('[data-testid="page-alert-region"]').text())
          .toContain('Ошибка при удалении задания на сканирование')
        expect(consoleError).toHaveBeenCalledExactlyOnceWith('[scan job deletion]', error)
      } finally {
        consoleError.mockRestore()
      }
    })

    it('suppresses a late deletion alert after leaving the list', async () => {
      let rejectDeletion
      deleteScanjobFn.mockImplementationOnce(() => new Promise((_, reject) => { rejectDeletion = reject }))
      const list = mountList()
      await list.get(deleteButton).trigger('click')
      await flushPromises()

      list.unmount()
      wrapper = null
      rejectDeletion(Object.assign(new Error('Доступ запрещён'), {
        status: 403,
        data: { msg: 'Доступ запрещён' }
      }))
      await flushPromises()

      expect(errorFn).not.toHaveBeenCalled()
    })

    it('skips deletion if confirmation resolves after leaving the list', async () => {
      let resolveConfirmation
      confirmMock.mockImplementationOnce(() => new Promise((resolve) => { resolveConfirmation = resolve }))
      const list = mountList()
      await list.get(deleteButton).trigger('click')

      list.unmount()
      wrapper = null
      resolveConfirmation(true)
      await flushPromises()

      expect(deleteScanjobFn).not.toHaveBeenCalled()
    })
  })

  it('stops live monitor on unmount and swallows stop errors', async () => {
    const stopError = new Error('Stop failed')
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    stopScanJobsListMonitorFn.mockRejectedValueOnce(stopError)

    const wrapper = mount(ScanjobsList, {
      global: {
        stubs: testStubs
      }
    })

    await wrapper.vm.$nextTick()
    expect(() => wrapper.unmount()).not.toThrow()
    await Promise.resolve()

    expect(stopScanJobsListMonitorFn).toHaveBeenCalledTimes(1)
    expect(consoleError).toHaveBeenCalledTimes(1)
    expect(consoleError).toHaveBeenCalledWith('[scan jobs list monitor cleanup]', stopError)
    consoleError.mockRestore()
  })

  it('distinguishes Lookup sources in the operation column and handles older responses', async () => {
    const originalJobs = mockScanjobs.value
    const originalOperations = mockOps.value.operations
    mockScanjobs.value = [
      { ...originalJobs[0], id: 7, operation: 30, lookupTargetSource: 'status' },
      { ...originalJobs[0], id: 8, operation: 30, lookupTargetSource: 'list' },
      { ...originalJobs[0], id: 9, operation: 30 }
    ]
    mockOps.value.operations = [{ value: 30, name: 'Поиск' }]
    const wrapper = mount(ScanjobsList, { global: { stubs: testStubs } })
    try {
      await wrapper.vm.$nextTick()
      const cells = wrapper.findAll('.v-data-table-cell').map(cell => cell.text())
      expect(cells).toEqual(expect.arrayContaining(['Поиск по статусу', 'Поиск по списку', 'Поиск', 'Тип 1']))
    } finally {
      wrapper.unmount()
      mockScanjobs.value = originalJobs
      mockOps.value.operations = originalOperations
    }
  })

  describe('startScanjob', () => {
    it('calls start function and reloads list on success', async () => {
      startScanjobFn.mockResolvedValue(true)
      getAllScanjobs.mockResolvedValue()

      const wrapper = mount(ScanjobsList, {
        global: {
          stubs: testStubs
        }
      })

      const scanjob = { id: 1, name: 'Сканирование приемки' }
      await wrapper.vm.startScanjob(scanjob)

      expect(startScanjobFn).toHaveBeenCalledWith(1)
      expect(getAllScanjobs).toHaveBeenCalled()
    })

    it('shows error message on 403 Forbidden', async () => {
      startScanjobFn.mockRejectedValue(new Error('403 Forbidden'))

      const wrapper = mount(ScanjobsList, {
        global: {
          stubs: testStubs
        }
      })

      const scanjob = { id: 1, name: 'Сканирование приемки' }
      await wrapper.vm.startScanjob(scanjob)

      expect(startScanjobFn).toHaveBeenCalledWith(1)
      expect(errorFn).toHaveBeenCalledWith('Нет прав для запуска сканирования')
    })

    it('shows error message on 404 Not Found', async () => {
      startScanjobFn.mockRejectedValue(new Error('404 Not Found'))

      const wrapper = mount(ScanjobsList, {
        global: {
          stubs: testStubs
        }
      })

      const scanjob = { id: 1, name: 'Сканирование приемки' }
      await wrapper.vm.startScanjob(scanjob)

      expect(startScanjobFn).toHaveBeenCalledWith(1)
      expect(errorFn).toHaveBeenCalledWith('Задание на сканирование не найдено')
    })

    it('shows generic error message on other errors', async () => {
      startScanjobFn.mockRejectedValue(new Error('Server error'))

      const wrapper = mount(ScanjobsList, {
        global: {
          stubs: testStubs
        }
      })

      const scanjob = { id: 1, name: 'Сканирование приемки' }
      await wrapper.vm.startScanjob(scanjob)

      expect(startScanjobFn).toHaveBeenCalledWith(1)
      expect(errorFn).toHaveBeenCalledWith('Ошибка при запуске сканирования')
    })

    it('does not start if runningAction is true', async () => {
      const wrapper = mount(ScanjobsList, {
        global: {
          stubs: testStubs
        }
      })

      // Set runningAction to true
      wrapper.vm.runningAction = true

      const scanjob = { id: 1, name: 'Сканирование приемки' }
      await wrapper.vm.startScanjob(scanjob)

      expect(startScanjobFn).not.toHaveBeenCalled()
    })
  })


  describe('independent completion workflow', () => {
    it('opens Lookup by default for an eligible Sort even with the boxes preference', async () => {
      const wrapper = mount(ScanjobsList, { global: { stubs: testStubs } })
      await flushPromises()
      getAllScanjobs.mockClear()
      getFinishOptions.mockResolvedValueOnce({ canMarkUnscannedAsNotFound: false, targetRegisterStatus: null, canVerifyRedZone: true })
      confirmMock.mockResolvedValueOnce(true)
      finishScanjobFn.mockResolvedValueOnce({ outcome: 'started', lookupJobId: 71 })
      const job = { id: 1, name: 'Сортировка', operation: 15 }
      await wrapper.vm.finishScanjob(job)
      expect(finishScanjobFn).toHaveBeenCalledWith(1, {
        markUnscannedAsNotFound: false, updateRegisterStatus: false, verifyRedZone: true
      })
      expect(job.allowFinish).toBe(false)
      expect(mockPush).toHaveBeenCalledExactlyOnceWith({ name: 'scanjob-monitor-lookup', params: { id: 71 } })
      expect(getAllScanjobs).not.toHaveBeenCalled()
      wrapper.unmount()
    })

    it.each([
      false
    ])('uses simple confirmation from the list, accepted: %s', async (accepted) => {
      getAllScanjobs.mockResolvedValue()
      getFinishOptions.mockResolvedValue({ canMarkUnscannedAsNotFound: false, targetRegisterStatus: null })
      confirmMock.mockResolvedValueOnce(accepted)
      const wrapper = mount(ScanjobsList, { global: { stubs: testStubs } })
      await wrapper.vm.finishScanjob({ id: 1, name: 'Поиск', operation: 30 })
      expect(confirmMock).toHaveBeenCalledWith(expect.objectContaining({ title: 'Поиск', content: 'Завершить задание?' }))
      expect(confirmMock.mock.calls[0][0]).not.toHaveProperty('contentComponent')
      if (accepted) expect(finishScanjobFn).toHaveBeenCalledWith(1, { markUnscannedAsNotFound: false, updateRegisterStatus: false })
      else expect(finishScanjobFn).not.toHaveBeenCalled()
    })

    it('preserves «Не проверять» when retrying a failed Sort completion', async () => {
      const wrapper = mount(ScanjobsList, { global: { stubs: testStubs } })
      const job = { id: 1, name: 'Сортировка', operation: 15 }
      getFinishOptions.mockResolvedValue({ canMarkUnscannedAsNotFound: false, targetRegisterStatus: null, canVerifyRedZone: true })
      confirmMock.mockImplementationOnce(async ({ contentComponentProps }) => {
        contentComponentProps.onChange('verifyRedZone', false)
        return true
      }).mockResolvedValueOnce(true)
      finishScanjobFn.mockRejectedValueOnce(Object.assign(new Error('Нет доступа'), { status: 403 })).mockResolvedValueOnce(true)
      await wrapper.vm.finishScanjob(job)
      expect(wrapper.get('[data-testid="page-alert-region"]').text()).toContain('Нет прав для завершения')
      await wrapper.vm.finishScanjob(job)
      const choices = { markUnscannedAsNotFound: false, updateRegisterStatus: false, verifyRedZone: false }
      expect(finishScanjobFn.mock.calls).toEqual([[1, choices], [1, choices]])
      expect(mockPush).not.toHaveBeenCalled()
      wrapper.unmount()
    })

    it('retains both disabled choices when a failed completion is retried', async () => {
      getAllScanjobs.mockResolvedValue()
      finishScanjobFn.mockRejectedValueOnce(Object.assign(new Error('Нет доступа'), { status: 403 })).mockResolvedValue(true)
      confirmMock.mockImplementationOnce(async ({ contentComponentProps: props }) => {
        props.onChange('markUnscannedAsNotFound', false)
        props.onChange('updateRegisterStatus', false)
        return true
      }).mockResolvedValue(true)
      const wrapper = mount(ScanjobsList, { global: { stubs: testStubs } })
      const job = { id: 1, name: 'Приёмка' }
      await wrapper.vm.finishScanjob(job)
      expect(wrapper.get('[data-testid="page-alert-region"]').text()).toContain('Нет прав для завершения')
      await wrapper.vm.finishScanjob(job)
      expect(finishScanjobFn.mock.calls).toEqual([
        [1, { markUnscannedAsNotFound: false, updateRegisterStatus: false }],
        [1, { markUnscannedAsNotFound: false, updateRegisterStatus: false }]
      ])
      expect(errorFn).toHaveBeenCalledTimes(1)
    })

    it('reports a post-completion reload failure without repeating completion', async () => {
      getAllScanjobs.mockResolvedValue()
      const wrapper = mount(ScanjobsList, { global: { stubs: testStubs } })
      await new Promise((resolve) => setTimeout(resolve, 0))
      getAllScanjobs.mockRejectedValueOnce(new Error('Reload failed'))
      const job = { id: 1, name: 'Приёмка' }
      await wrapper.vm.finishScanjob(job)
      expect(finishScanjobFn).toHaveBeenCalledTimes(1)
      expect(job.allowFinish).toBe(false)
      expect(wrapper.get('[data-testid="page-alert-region"]').text()).toContain('Задание завершено, но не удалось обновить данные')
      expect(errorFn).toHaveBeenCalledTimes(1)
    })

    it('blocks a second click while the preview request is pending', async () => {
      let release
      getFinishOptions.mockImplementationOnce(() => new Promise((resolve) => { release = resolve }))
      const wrapper = mount(ScanjobsList, { global: { stubs: testStubs } })
      const job = { id: 1, name: 'Приёмка' }
      const first = wrapper.vm.finishScanjob(job)
      await wrapper.vm.finishScanjob(job)
      expect(getFinishOptions).toHaveBeenCalledTimes(1)
      release({ canMarkUnscannedAsNotFound: false, targetRegisterStatus: null })
      await first
      expect(finishScanjobFn).toHaveBeenCalledTimes(1)
    })
  })

  describe('finishScanjob', () => {
    it('shows error message on 404 Not Found', async () => {
      finishScanjobFn.mockRejectedValue(new Error('404 Not Found'))

      const wrapper = mount(ScanjobsList, {
        global: {
          stubs: testStubs
        }
      })

      const scanjob = { id: 1, name: 'Сканирование приемки' }
      await wrapper.vm.finishScanjob(scanjob)

      expect(confirmMock).toHaveBeenCalled()
      expect(finishScanjobFn).toHaveBeenCalledWith(1, { markUnscannedAsNotFound: true, updateRegisterStatus: true })
      expect(errorFn).toHaveBeenCalledWith('Задание на сканирование не найдено')
    })

    it('shows generic error message on other errors', async () => {
      finishScanjobFn.mockRejectedValue(new Error('Server error'))

      const wrapper = mount(ScanjobsList, {
        global: {
          stubs: testStubs
        }
      })

      const scanjob = { id: 1, name: 'Сканирование приемки' }
      await wrapper.vm.finishScanjob(scanjob)

      expect(confirmMock).toHaveBeenCalled()
      expect(finishScanjobFn).toHaveBeenCalledWith(1, { markUnscannedAsNotFound: true, updateRegisterStatus: true })
      expect(errorFn).toHaveBeenCalledWith(expect.any(Error), { fallback: 'Ошибка при завершении сканирования' })
      expect(wrapper.get('[data-testid="page-alert-region"]').text()).toContain('Server error')
    })

  })

  describe('pauseScanjob', () => {
    it('calls pause function and reloads list on success', async () => {
      pauseScanjobFn.mockResolvedValue(true)
      getAllScanjobs.mockResolvedValue()

      const wrapper = mount(ScanjobsList, {
        global: {
          stubs: testStubs
        }
      })

      const scanjob = { id: 1, name: 'Сканирование приемки' }
      await wrapper.vm.pauseScanjob(scanjob)

      expect(pauseScanjobFn).toHaveBeenCalledWith(1)
      expect(getAllScanjobs).toHaveBeenCalled()
    })

    it('shows error message on 403 Forbidden', async () => {
      pauseScanjobFn.mockRejectedValue(new Error('403 Forbidden'))

      const wrapper = mount(ScanjobsList, {
        global: {
          stubs: testStubs
        }
      })

      const scanjob = { id: 1, name: 'Сканирование приемки' }
      await wrapper.vm.pauseScanjob(scanjob)

      expect(pauseScanjobFn).toHaveBeenCalledWith(1)
      expect(errorFn).toHaveBeenCalledWith('Нет прав для приостановки сканирования')
    })

    it('shows error message on 404 Not Found', async () => {
      pauseScanjobFn.mockRejectedValue(new Error('404 Not Found'))

      const wrapper = mount(ScanjobsList, {
        global: {
          stubs: testStubs
        }
      })

      const scanjob = { id: 1, name: 'Сканирование приемки' }
      await wrapper.vm.pauseScanjob(scanjob)

      expect(pauseScanjobFn).toHaveBeenCalledWith(1)
      expect(errorFn).toHaveBeenCalledWith('Задание на сканирование не найдено')
    })

    it('shows generic error message on other errors', async () => {
      pauseScanjobFn.mockRejectedValue(new Error('Server error'))

      const wrapper = mount(ScanjobsList, {
        global: {
          stubs: testStubs
        }
      })

      const scanjob = { id: 1, name: 'Сканирование приемки' }
      await wrapper.vm.pauseScanjob(scanjob)

      expect(pauseScanjobFn).toHaveBeenCalledWith(1)
      expect(errorFn).toHaveBeenCalledWith('Ошибка при приостановке сканирования')
    })

    it('does not pause if runningAction is true', async () => {
      const wrapper = mount(ScanjobsList, {
        global: {
          stubs: testStubs
        }
      })

      // Set runningAction to true
      wrapper.vm.runningAction = true

      const scanjob = { id: 1, name: 'Сканирование приемки' }
      await wrapper.vm.pauseScanjob(scanjob)

      expect(pauseScanjobFn).not.toHaveBeenCalled()
    })
  })
})
