/* @vitest-environment jsdom */
// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { inject } from 'vue'

import { createPinia, getActivePinia, setActivePinia } from 'pinia'
import ParcelsView from '@/views/Parcels_View.vue'
import PageAlertRegion from '@/components/PageAlertRegion.vue'
import { buildParcelsFilterParams, useParcelsStore } from '@/stores/parcels.store.js'
import { reportError } from '@/helpers/error.helpers.js'
import { LOGIN_REQUIRED_MESSAGE, recoverPageLoad } from '@/helpers/login.navigation.js'
import {
  OZON_COMPANY_ID,
  WBR_COMPANY_ID,
  GTC_COMPANY_ID,
  WBRN_REGISTER_ID
} from '@/helpers/company.constants.js'
import { OP_MODE_PAPERWORK, OP_MODE_WAREHOUSE } from '@/helpers/op.mode.js'

const pushMock = vi.hoisted(() => vi.fn())
const replaceMock = vi.hoisted(() => vi.fn())
const backMock = vi.hoisted(() => vi.fn())
const mockGet = vi.hoisted(() => vi.fn())
const getSavedFilters = vi.hoisted(() => vi.fn())
vi.mock('@/l2/WbSyncRecovery.vue', () => ({ default: { props: ['registerId'], template: '<div data-testid="wb-recovery" :data-register-id="registerId" />' } }))

vi.mock('@/helpers/error.helpers.js', async importOriginal => ({
  ...await importOriginal(),
  reportError: vi.fn()
}))
vi.mock('@/stores/parcel.filters.store.js', () => ({ useParcelFiltersStore: () => ({ getAll: getSavedFilters }) }))
const subscriptionOptions = vi.hoisted(() => [])
const currentRouteMock = vi.hoisted(() => ({
  value: {
    path: '/registers/1/parcels',
    fullPath: '/registers/1/parcels',
    query: {}
  }
}))

vi.mock('@/composables/useParcelCheckStatusSubscription.js', () => ({
  useParcelCheckStatusSubscription: (options) => subscriptionOptions.push(options)
}))

vi.mock('@/l2/RegisterSplitRecovery.vue', () => ({ default: {
  props: ['registerId'], template: '<div data-testid="split-recovery">{{ registerId }}</div>'
} }))

vi.mock('@/lists/WbrParcels_List.vue', async () => ({
  default: {
    name: 'WbrParcels_List',
    props: ['register-id'],
    components: { PageAlertRegion: (await import('@/components/PageAlertRegion.vue')).default },
    setup() {
      return { filter: inject('savedParcelFilter') }
    },
    template: `<div data-test="wbr-list">WBR: {{ registerId }}<hr class="hr"><PageAlertRegion />
      <select data-test="saved-filter" :value="filter.id.value" @change="filter.select($event.target.value)">
        <option v-for="option in filter.options.value" :key="option.value" :value="option.value">{{ option.title }}</option>
      </select></div>`
  }
}))

vi.mock('@/lists/OzonParcels_List.vue', () => ({
  default: {
    name: 'OzonParcels_List',
    props: ['register-id'],
    template: '<div data-test="ozon-list">OZON: {{ registerId }}</div>'
  }
}))

vi.mock('@/lists/OzonParcels_WhList.vue', () => ({
  default: {
    name: 'OzonParcels_WhList',
    props: ['registerId', 'mode', 'boxId', 'boxCode'],
    template: '<div data-test="ozon-wh-list">OZON WH: {{ registerId }}</div>'
  }
}))

vi.mock('@/lists/WbrNParcels_List.vue', () => ({
  default: {
    name: 'WbrNParcels_List',
    props: ['register-id'],
    template: '<div data-test="wbrn-list">WBRN: {{ registerId }}</div>'
  }
}))

vi.mock('@/lists/WbrNParcels_WhList.vue', () => ({
  default: {
    name: 'WbrNParcels_WhList',
    props: ['register-id'],
    template: '<div data-test="wbrn-wh-list">WBRN WH: {{ registerId }}</div>'
  }
}))

vi.mock('@/lists/WbrParcels_WhList.vue', () => ({
  default: {
    name: 'WbrParcels_WhList',
    props: ['registerId', 'mode', 'boxId', 'boxCode'],
    template: '<div data-test="wbr-wh-list">WBR WH: {{ registerId }}</div>'
  }
}))

vi.mock('@/lists/GtcParcels_List.vue', () => ({
  default: {
    name: 'GtcParcels_List',
    props: ['register-id'],
    template: '<div data-test="gtc-list">GTC: {{ registerId }}</div>'
  }
}))

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    useRouter: () => ({
      back: backMock,
      push: pushMock,
      replace: replaceMock,
      currentRoute: currentRouteMock
    })
  }
})

// Mock the fetchWrapper
vi.mock('@/helpers/fetch.wrapper.js', () => ({
  fetchWrapper: {
    get: vi.fn()
  }
}))

describe('Parcels_View', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.clearAllMocks()
    getSavedFilters.mockReset().mockResolvedValue([])
    subscriptionOptions.length = 0
    currentRouteMock.value = {
      path: '/registers/1/parcels',
      fullPath: '/registers/1/parcels',
      query: {}
    }
    const { fetchWrapper } = await import('@/helpers/fetch.wrapper.js')
    fetchWrapper.get.mockImplementation(url => url.endsWith('/registers/ops')
      ? Promise.resolve({ customsProcedures: [], transportationTypes: [], incoterms: [{}] })
      : mockGet(url))
  })

  it('does not reload protected data during WB login recovery and still reloads for a signed-in account switch', async () => {
    const { useAuthStore } = await import('@/stores/auth.store.js')
    const { useAlertStore } = await import('@/stores/alert.store.js')
    const auth = useAuthStore(), alerts = useAlertStore()
    auth.user = { id: 1 }
    mockGet.mockResolvedValue({ registerType: WBR_COMPANY_ID })
    const wrapper = mount(ParcelsView, { props: { id: 1 } })
    await flushPromises()
    const reads = mockGet.mock.calls.length, filterReads = getSavedFilters.mock.calls.length
    let finishNavigation
    replaceMock.mockImplementationOnce(() => new Promise(resolve => { finishNavigation = resolve }))
    const notify = vi.spyOn(alerts, 'error')
    const error = Object.assign(Error('expired WB session'), { status: 401 })
    const recovery = recoverPageLoad({ currentRoute: currentRouteMock, replace: replaceMock }, error, LOGIN_REQUIRED_MESSAGE, {
      diagnosticContext: 'WB register synchronization session recovery', message: LOGIN_REQUIRED_MESSAGE
    })
    await flushPromises()
    expect(auth.user).toBeNull(); expect(auth.returnUrl).toBe('/registers/1/parcels')
    expect(mockGet).toHaveBeenCalledTimes(reads); expect(getSavedFilters).toHaveBeenCalledTimes(filterReads)
    expect(notify).not.toHaveBeenCalled()
    expect(wrapper.find('[data-test="wbr-list"]').exists()).toBe(false)
    expect(wrapper.findComponent(PageAlertRegion).exists()).toBe(true)
    expect(wrapper.text()).not.toContain('WBR: 1')
    currentRouteMock.value = { path: '/login', fullPath: '/login', query: {} }
    finishNavigation(); await recovery; await flushPromises()
    expect(notify).toHaveBeenCalledOnce(); expect(wrapper.get('[role="alert"]').text()).toContain(LOGIN_REQUIRED_MESSAGE)
    expect(reportError).toHaveBeenCalledExactlyOnceWith(error, { context: 'WB register synchronization session recovery' })
    auth.user = { id: 2 }; await flushPromises()
    expect(mockGet).toHaveBeenCalledTimes(reads + 1); expect(getSavedFilters).toHaveBeenCalledTimes(filterReads + 1)
    wrapper.unmount()
  })

  it('keeps the comment sort aligned with the visible previous document across registers', async () => {
    const { useAuthStore } = await import('@/stores/auth.store.js')
    const auth = useAuthStore()
    auth.parcels_sort_by = [{ key: 'previousDTagComment', order: 'desc' }]
    const expectSort = (key, order) => {
      expect(auth.parcels_sort_by).toEqual([{ key, order }])
      const params = buildParcelsFilterParams(auth)
      expect(params.get('sortBy')).toBe(key)
      expect(params.get('sortOrder')).toBe(order)
    }
    mockGet.mockResolvedValue({ registerType: WBR_COMPANY_ID, customsProcedureCode: 31 })
    const wrapper = mount(ParcelsView, { props: { id: 1 } })
    await flushPromises()
    expectSort('previousDo1Number', 'desc')

    mockGet.mockResolvedValue({ registerType: WBR_COMPANY_ID, customsProcedureCode: 60 })
    await wrapper.setProps({ id: 2, mode: OP_MODE_WAREHOUSE })
    await flushPromises()
    expectSort('previousDo1Number', 'desc')
    await wrapper.setProps({ mode: OP_MODE_PAPERWORK })
    await flushPromises()
    expectSort('previousDTagComment', 'desc')

    mockGet.mockResolvedValue({ registerType: WBR_COMPANY_ID, customsProcedureCode: 40 })
    await wrapper.setProps({ id: 3 })
    await flushPromises()
    expectSort('id', 'asc')
    wrapper.unmount()
  })

  it('uses the shared comment sort for GTC even in warehouse mode', async () => {
    const { useAuthStore } = await import('@/stores/auth.store.js')
    const auth = useAuthStore()
    auth.parcels_sort_by = [{ key: 'previousDTagComment', order: 'asc' }]
    mockGet.mockResolvedValue({ registerType: GTC_COMPANY_ID, customsProcedureCode: 31 })
    const wrapper = mount(ParcelsView, { props: { id: 1, mode: OP_MODE_WAREHOUSE } })
    await flushPromises()
    expect(wrapper.find('[data-test="gtc-list"]').exists()).toBe(true)
    expect(auth.parcels_sort_by).toEqual([{ key: 'previousDo1Number', order: 'asc' }])
    expect(buildParcelsFilterParams(auth).get('sortBy')).toBe('previousDo1Number')
    wrapper.unmount()
  })

  it('offers owned filters and retains the chosen filter across registers and modes', async () => {
    const { useAuthStore } = await import('@/stores/auth.store.js')
    const auth = useAuthStore()
    auth.user = { id: 1 }
    getSavedFilters.mockResolvedValue([{ id: 23, name: 'Exclude issues' }])
    mockGet.mockResolvedValue({ registerType: WBR_COMPANY_ID })
    const wrapper = mount(ParcelsView, { props: { id: 1 } })
    await flushPromises()
    expect(wrapper.get('[data-test="saved-filter"]').text()).toContain('Exclude issues')
    await wrapper.get('[data-test="saved-filter"]').setValue('23')
    expect(auth.parcels_filter_id).toBe(23)
    await wrapper.setProps({ id: 2, mode: OP_MODE_WAREHOUSE })
    await flushPromises()
    expect(auth.parcels_filter_id).toBe(23)
    expect(getSavedFilters).toHaveBeenCalledTimes(2)
    expect(mockGet.mock.calls[1][0]).toContain('/registers/2')
    wrapper.unmount()
  })

  it('ignores stale live-refresh results after the saved filter changes', async () => {
    const { useAuthStore } = await import('@/stores/auth.store.js')
    const auth = useAuthStore()
    auth.user = { id: 1 }
    auth.setParcelFilterId(23)
    mockGet.mockResolvedValue({ registerType: WBR_COMPANY_ID })

    const staleResponse = {
      items: [{ id: 101 }],
      pagination: { totalCount: 1, hasNextPage: false, hasPreviousPage: false }
    }
    let resolveRefresh
    const updateItems = vi.spyOn(useParcelsStore(), 'updateItems')
    const getAll = vi.spyOn(useParcelsStore(), 'getAll').mockImplementationOnce(() => new Promise((resolve) => {
      resolveRefresh = resolve
    }))

    const wrapper = mount(ParcelsView, { props: { id: 1 } })
    await flushPromises()
    expect(subscriptionOptions).toHaveLength(1)

    void subscriptionOptions[0].refresh()
    await flushPromises()
    auth.setParcelFilterId(31)
    resolveRefresh(staleResponse)
    await flushPromises()

    expect(getAll).toHaveBeenCalledOnce()
    expect(auth.parcels_filter_id).toBe(31)
    expect(updateItems).not.toHaveBeenCalledWith(staleResponse)
    expect(wrapper.find('[data-test="wbr-list"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it.each([false, true])('ignores initialization completed after unmount (rejected=%s)', async rejected => {
    const { useAlertStore } = await import('@/stores/alert.store.js')
    let finish
    getSavedFilters.mockImplementationOnce(() => new Promise((resolve, reject) => {
      finish = rejected ? reject : resolve
    }))
    mockGet.mockResolvedValue({ registerType: WBR_COMPANY_ID })
    const wrapper = mount(ParcelsView, { props: { id: 1 } })
    wrapper.unmount()
    finish(rejected ? new Error('late load') : [])
    await flushPromises()
    expect(useAlertStore().alert).toBeNull()
  })

  it.each([
    ['non-import procedure', OP_MODE_PAPERWORK, 10, ['sr-logist']]
  ])(
    'does not enable passport subscriptions for %s',
    async (_name, mode, customsProcedureCode, roles) => {
      const { useAuthStore } = await import('@/stores/auth.store.js')
      useAuthStore().user = { roles }
      mockGet.mockResolvedValue({ registerType: WBR_COMPANY_ID, customsProcedureCode })

      mount(ParcelsView, { props: { id: 16, mode } })
      await flushPromises()
      await flushPromises()

      expect(subscriptionOptions[0].enabled.value).toBe(false)
  }
  )

  it('coalesces filtered passport updates into one authoritative refresh', async () => {
    let wrapper
    vi.useFakeTimers()
    try {
      const { useAuthStore } = await import('@/stores/auth.store.js')
      const authStore = useAuthStore()
      authStore.user = { roles: ['sr-logist'] }
      authStore.parcels_passport_check_status = 30
      mockGet
        .mockResolvedValueOnce({ registerType: WBR_COMPANY_ID, customsProcedureCode: 40 })
        .mockResolvedValue({ items: [], pagination: { totalCount: 0 } })

      wrapper = mount(ParcelsView, { props: { id: 17, mode: OP_MODE_PAPERWORK } })
      await flushPromises()
      subscriptionOptions[0].onUpdates({}, [{ checkCode: 'passport' }])
      subscriptionOptions[0].onUpdates({}, [{ checkCode: 'passport' }])
      await vi.runOnlyPendingTimersAsync()

      expect(mockGet).toHaveBeenCalledTimes(2)
    } finally {
      wrapper?.unmount()
      vi.clearAllTimers()
      vi.useRealTimers()
    }
  })

  it.each([
    false
  ])('recomputes saved-filter results after a passport eligibility change (excluded=%s)', async excluded => {
    vi.useFakeTimers()
    const { useAuthStore } = await import('@/stores/auth.store.js')
    const { useParcelsStore } = await import('@/stores/parcels.store.js')
    const auth = useAuthStore()
    auth.user = { id: 1, roles: ['sr-logist'] }
    auth.setParcelFilterId(23)
    auth.parcels_passport_check_status = null
    getSavedFilters.mockResolvedValue([{ id: 23, name: 'Hide invalid passports' }])
    const parcels = useParcelsStore()
    parcels.updateItems({ items: excluded ? [{ id: 101 }] : [], pagination: { totalCount: excluded ? 1 : 0 } })
    const response = { items: excluded ? [] : [{ id: 101 }], pagination: { totalCount: excluded ? 0 : 1 } }
    mockGet.mockResolvedValueOnce({ registerType: WBR_COMPANY_ID, customsProcedureCode: 40 })
      .mockResolvedValueOnce(response)
    const wrapper = mount(ParcelsView, { props: { id: 17 } })
    try {
      await flushPromises()
      subscriptionOptions[0].onUpdates({}, [{ checkCode: 'passport', parcelId: 101, status: excluded ? 40 : 0 }])
      await vi.runOnlyPendingTimersAsync()
      expect(new URL(mockGet.mock.calls[1][0]).searchParams.get('parcelFilterId')).toBe('23')
      expect(parcels.items.map(item => item.id)).toEqual(excluded ? [] : [101])
      expect(parcels.totalCount).toBe(excluded ? 0 : 1)
    } finally {
      wrapper.unmount()
      vi.clearAllTimers()
      vi.useRealTimers()
    }
  })



  it('shows a failed live filtered refresh once without alert callbacks', async () => {
    vi.useFakeTimers()
    const { useAuthStore } = await import('@/stores/auth.store.js')
    const { useParcelsStore } = await import('@/stores/parcels.store.js')
    const { useAlertStore } = await import('@/stores/alert.store.js')
    const auth = useAuthStore()
    auth.user = { id: 1, roles: ['sr-logist'] }
    auth.parcels_passport_check_status = 30
    mockGet.mockResolvedValue({ registerType: WBR_COMPANY_ID, customsProcedureCode: 40 })
    const wrapper = mount(ParcelsView, { props: { id: 17 } })
    try {
      await flushPromises()
      const parcels = useParcelsStore()
      const getParcels = vi.spyOn(parcels, 'getAll').mockRejectedValueOnce(new Error('Обновление недоступно'))
      subscriptionOptions[0].onUpdates({}, [{ checkCode: 'passport' }])
      await vi.runOnlyPendingTimersAsync()
      await flushPromises()
      expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)

      expect(wrapper.get('[role="alert"]').text()).toContain('Обновление недоступно')
      expect(useAlertStore().alert).not.toHaveProperty('action')
      expect(getParcels).toHaveBeenCalledOnce()
    } finally {
      wrapper.unmount()
      vi.clearAllTimers()
      vi.useRealTimers()
    }
  })

  it.each([
    ['register', true],
    ['mode', false],
    ['account', true],
    ['unmount', false]
  ])('ignores a live refresh after %s changes (rejected=%s)', async (context, rejected) => {
    vi.useFakeTimers()
    const { useAuthStore } = await import('@/stores/auth.store.js')
    const { useParcelsStore } = await import('@/stores/parcels.store.js')
    const { useAlertStore } = await import('@/stores/alert.store.js')
    const auth = useAuthStore()
    auth.user = { id: 1, roles: ['sr-logist'] }
    auth.parcels_passport_check_status = 30
    mockGet.mockResolvedValue({ registerType: WBR_COMPANY_ID, customsProcedureCode: 40 })
    const parcels = useParcelsStore()
    let finish
    const getParcels = vi.spyOn(parcels, 'getAll').mockImplementationOnce(() => new Promise((resolve, reject) => {
      finish = rejected ? reject : resolve
    }))
    const wrapper = mount(ParcelsView, { props: { id: 17 } })
    let destination
    try {
      await flushPromises()
      subscriptionOptions[0].onUpdates({}, [{ checkCode: 'passport' }])
      vi.runOnlyPendingTimers()
      await flushPromises()
      expect(getParcels).toHaveBeenCalledTimes(1)

      if (context === 'register') await wrapper.setProps({ id: 18 })
      else if (context === 'mode') await wrapper.setProps({ mode: OP_MODE_WAREHOUSE })
      else if (context === 'account') auth.user = { id: 2, roles: ['sr-logist'] }
      else wrapper.unmount()
      await flushPromises()

      parcels.updateItems({ items: [{ id: 202 }], pagination: { totalCount: 7 } })
      useAlertStore().error('Сообщение текущей страницы')
      destination = mount(PageAlertRegion, { global: { plugins: [getActivePinia()] } })
      const failure = new Error('Old refresh failed')
      finish(rejected ? failure : {
        items: [{ id: 101 }], pagination: { totalCount: 1 }, parcelFilterRemoved: true
      })
      await flushPromises()

      expect(parcels.items.map(item => item.id)).toEqual([202])
      expect(parcels.totalCount).toBe(7)
      expect(destination.get('[role="alert"]').text()).toContain('Сообщение текущей страницы')
      expect(destination.text()).not.toContain('Old refresh failed')
      expect(destination.text()).not.toContain('Фильтр сброшен')
      if (rejected) expect(reportError).toHaveBeenCalledExactlyOnceWith(failure, {
        context: 'parcel list refresh after disposal or replacement'
      })
      else expect(reportError).not.toHaveBeenCalled()
    } finally {
      if (context !== 'unmount') wrapper.unmount()
      destination?.unmount()
      vi.clearAllTimers()
      vi.useRealTimers()
    }
  })

  it('cancels a queued live refresh when the register changes', async () => {
    vi.useFakeTimers()
    const { useAuthStore } = await import('@/stores/auth.store.js')
    const { useParcelsStore } = await import('@/stores/parcels.store.js')
    useAuthStore().parcels_passport_check_status = 30
    mockGet.mockResolvedValue({ registerType: WBR_COMPANY_ID })
    const getParcels = vi.spyOn(useParcelsStore(), 'getAll')
    const wrapper = mount(ParcelsView, { props: { id: 17 } })
    try {
      await flushPromises()
      subscriptionOptions[0].onUpdates({}, [{ checkCode: 'passport' }])
      await wrapper.setProps({ id: 18 })
      await flushPromises()
      await vi.runOnlyPendingTimersAsync()
      expect(getParcels).not.toHaveBeenCalled()
    } finally {
      wrapper.unmount()
      vi.clearAllTimers()
      vi.useRealTimers()
    }
  })

  it.each([
    'current',
    'register'
  ])('handles a resync failure in the %s context', async context => {
    const { useParcelsStore } = await import('@/stores/parcels.store.js')
    const { useRegistersStore } = await import('@/stores/registers.store.js')
    const { useAlertStore } = await import('@/stores/alert.store.js')
    vi.spyOn(useParcelsStore(), 'getAll').mockResolvedValue({ items: [], pagination: { totalCount: 0 } })
    mockGet.mockResolvedValue({ registerType: WBR_COMPANY_ID })
    const wrapper = mount(ParcelsView, { props: { id: 17 } })
    await flushPromises()
    let rejectRegister
    vi.spyOn(useRegistersStore(), 'getById').mockImplementationOnce(() => new Promise((_resolve, reject) => {
      rejectRegister = reject
    }))
    const refresh = subscriptionOptions[0].refresh()
    const failure = new Error('Register resync failed')
    const result = context === 'current'
      ? expect(refresh).rejects.toBe(failure)
      : expect(refresh).resolves.toBeUndefined()
    if (context === 'register') await wrapper.setProps({ id: 18 })
    else if (context === 'unmount') wrapper.unmount()
    await flushPromises()
    useAlertStore().error('Сообщение текущей страницы')
    const destination = mount(PageAlertRegion, { global: { plugins: [getActivePinia()] } })
    rejectRegister(failure)
    await result
    await flushPromises()
    expect(destination.get('[role="alert"]').text()).toContain('Сообщение текущей страницы')
    if (context === 'current') expect(reportError).not.toHaveBeenCalled()
    else expect(reportError).toHaveBeenCalledExactlyOnceWith(failure, {
      context: 'parcel passport refresh after disposal or replacement'
    })
    if (context !== 'unmount') wrapper.unmount()
    destination.unmount()
  })

  it('refreshes only the selected box in warehouse mode', async () => {
    const { useParcelsStore } = await import('@/stores/parcels.store.js')
    const parcelsStore = useParcelsStore()
    const response = { items: [{ id: 102 }], pagination: { totalCount: 1 } }
    const getParcels = vi.spyOn(parcelsStore, 'getAll').mockResolvedValue(response)
    const updateItems = vi.spyOn(parcelsStore, 'updateItems')
    mockGet.mockResolvedValue({ registerType: WBR_COMPANY_ID, customsProcedureCode: 40 })

    const wrapper = mount(ParcelsView, {
      props: { id: 19, mode: OP_MODE_WAREHOUSE, boxId: 17, boxCode: 'BOX-17' }
    })
    await flushPromises()
    await subscriptionOptions[0].refresh()

    expect(getParcels).toHaveBeenCalledWith(19, {
      updateStore: false,
      showMarkedByPartner: true,
      boxId: 17
    })
    expect(updateItems).toHaveBeenCalledWith(response)

    wrapper.unmount()
  })

  it.each([
    ['a string rejection', 'Ошибка загрузки реестра', 'Ошибка загрузки реестра']
  ])('renders a safe register load error for %s', async (_case, rejection, expectedMessage) => {
    mockGet.mockRejectedValueOnce(rejection)

    const wrapper = mount(ParcelsView, { props: { id: 20 } })
    await flushPromises()

    expect(wrapper.get('[data-testid="page-alert-region"]').text()).toContain(expectedMessage)
    expect(wrapper.get('[data-testid="split-recovery"]').text()).toBe('20')
    expect(wrapper.get('[data-testid="wb-recovery"]').attributes('data-register-id')).toBe('20')
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    wrapper.unmount()
  })

  it('reports a box-scope clearing failure and keeps the current route intact', async () => {
    const { useAlertStore } = await import('@/stores/alert.store.js')
    mockGet.mockResolvedValue({ registerType: WBR_COMPANY_ID })
    const query = { mode: OP_MODE_WAREHOUSE, boxId: '17', boxCode: 'BOX-17' }
    currentRouteMock.value = {
      path: '/registers/10/parcels',
      fullPath: '/registers/10/parcels?mode=modeWarehouse&boxId=17&boxCode=BOX-17',
      query
    }
    replaceMock.mockRejectedValueOnce(new Error('Ошибка смены страницы'))
    const wrapper = mount(ParcelsView, {
      props: { id: 10, mode: OP_MODE_WAREHOUSE, boxId: 17, boxCode: 'BOX-17' }
    })
    await flushPromises()

    wrapper.findComponent({ name: 'WbrParcels_WhList' }).vm.$emit('clear-box-scope')
    await flushPromises()

    expect(currentRouteMock.value.query).toBe(query)
    expect(useAlertStore().alert.message).toBe('Ошибка смены страницы')
  })

  it('ignores a clear-scope event when the parcel list is not scoped', async () => {
    mockGet.mockResolvedValue({ registerType: WBR_COMPANY_ID })
    const wrapper = mount(ParcelsView, {
      props: { id: 10, mode: OP_MODE_WAREHOUSE }
    })
    await flushPromises()

    wrapper.findComponent({ name: 'WbrParcels_WhList' }).vm.$emit('clear-box-scope')
    await flushPromises()

    expect(replaceMock).not.toHaveBeenCalled()
  })

  it('renders OzonParcels_List when register has OZON registerType', async () => {
    mockGet.mockResolvedValue({ registerType: OZON_COMPANY_ID })

    const wrapper = mount(ParcelsView, {
      props: {
        id: 2
      }
    })

    // Wait for async data to load
    await flushPromises()
    await flushPromises()

    expect(wrapper.find('[data-test="ozon-list"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="wbr-list"]').exists()).toBe(false)
  })

  it('renders WbrNParcels_List when register has WBRN registerType', async () => {
    mockGet.mockResolvedValue({ registerType: WBRN_REGISTER_ID })

    const wrapper = mount(ParcelsView, {
      props: {
        id: 7
      }
    })

    await flushPromises()
    await flushPromises()

    expect(wrapper.find('[data-test="wbrn-list"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="wbr-list"]').exists()).toBe(false)
  })

  it('renders WbrNParcels_WhList when register has WBRN registerType in warehouse mode', async () => {
    mockGet.mockResolvedValue({ registerType: WBRN_REGISTER_ID })

    const wrapper = mount(ParcelsView, {
      props: {
        id: 8,
        mode: OP_MODE_WAREHOUSE
      }
    })

    await flushPromises()
    await flushPromises()

    expect(wrapper.find('[data-test="wbrn-wh-list"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="wbrn-list"]').exists()).toBe(false)
  })

  it('renders GtcParcels_List when register has GTC registerType', async () => {
    mockGet.mockResolvedValue({ registerType: GTC_COMPANY_ID })

    const wrapper = mount(ParcelsView, {
      props: {
        id: 5
      }
    })

    await flushPromises()
    await flushPromises()

    expect(wrapper.find('[data-test="gtc-list"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="wbr-list"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="ozon-list"]').exists()).toBe(false)
  })

  it('renders nothing when registerType is unknown', async () => {
    mockGet.mockResolvedValue({ registerType: 999 }) // Unknown register type

    const wrapper = mount(ParcelsView, {
      props: {
        id: 3
      }
    })

    // Wait for async data to load
    await flushPromises()
    await flushPromises()

    expect(wrapper.find('[data-test="wbr-list"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="ozon-list"]').exists()).toBe(false)
  })

  it('routes to paperwork registers when selected paperwork list emits close', async () => {
    mockGet.mockResolvedValue({ registerType: WBR_COMPANY_ID })

    const wrapper = mount(ParcelsView, {
      props: {
        id: 123
      }
    })

    await flushPromises()
    await flushPromises()

    wrapper.findComponent({ name: 'WbrParcels_List' }).vm.$emit('close')

    expect(pushMock).toHaveBeenCalledWith({
      path: '/registers',
      query: { mode: OP_MODE_PAPERWORK }
    })
    expect(backMock).not.toHaveBeenCalled()
  })

  it('reports a scoped close failure and keeps the current scope', async () => {
    const { useAlertStore } = await import('@/stores/alert.store.js')
    mockGet.mockResolvedValue({ registerType: OZON_COMPANY_ID })
    const query = {
      mode: OP_MODE_WAREHOUSE,
      boxId: '17',
      boxCode: 'BOX-17',
      returnUrl: '/registers/321/boxes'
    }
    currentRouteMock.value = {
      path: '/registers/321/parcels',
      fullPath:
        '/registers/321/parcels?mode=modeWarehouse&boxId=17&boxCode=BOX-17&returnUrl=/registers/321/boxes',
      query
    }
    pushMock.mockRejectedValueOnce(new Error('Ошибка закрытия'))
    const wrapper = mount(ParcelsView, {
      props: {
        id: 321,
        mode: OP_MODE_WAREHOUSE,
        boxId: 17,
        boxCode: 'BOX-17',
        returnUrl: '/registers/321/boxes'
      }
    })
    await flushPromises()

    wrapper.findComponent({ name: 'OzonParcels_WhList' }).vm.$emit('close')
    await flushPromises()

    expect(currentRouteMock.value.query).toBe(query)
    expect(useAlertStore().alert.message).toBe('Ошибка закрытия')
  })
})
