/* @vitest-environment jsdom */
// Copyright (C) 2026

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { expectParcelReadOnlyNotice } from './helpers/parcelReadOnlyNotice.js'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { fetchWrapper } from '@/helpers/fetch.wrapper.js'
import { createPinia } from 'pinia'
import GtcParcels_List from '@/lists/GtcParcels_List.vue'
import ParcelNumberExt from '@/components/ParcelNumberExt.vue'
import ActionButton from '@/components/ActionButton.vue'
import { vuetifyStubs, resolveAll } from './helpers/test-utils.js'

vi.mock('@/helpers/fetch.wrapper.js', () => ({ fetchWrapper: { get: vi.fn() } }))

const confirmMock = vi.hoisted(() => vi.fn())
const scopedMocks = vi.hoisted(() => ({
  loadParcels: vi.fn().mockResolvedValue(),
  routerPush: vi.fn()
}))

vi.mock('vuetify-use-dialog', () => ({
  useConfirm: () => confirmMock
}))

const mockItems = ref([
  {
    id: 1,
    postingNumber: 'P-1',
    lastName: 'Ivanov',
    firstName: 'Ivan',
    patronymic: 'Ivanovich',
    inn: '770123456789',
    passportSeries: 'AA',
    passportNumber: '123456',
    passportIssuedBy: 'ОВД',
    passportIssueDate: '2020-01-01'
  }
])
const mockLoading = ref(false)
const mockError = ref(null)
const mockTotalCount = ref(1)
const bulkAssignTnved = vi.fn().mockResolvedValue()
const alertSuccess = vi.fn()
const alertError = vi.fn()

const parcelsPerPage = ref(10)
const parcelsSortBy = ref([])
const parcelsPage = ref(1)

const registerItem = ref({ dealNumber: 'D-1' })

const getById = vi.fn().mockResolvedValue()

vi.mock('pinia', async () => {
  const actual = await vi.importActual('pinia')
  return {
    ...actual,
    storeToRefs: (store) => {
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

vi.mock('@/helpers/parcels.list.helpers.js', async () => {
  const actual = await vi.importActual('@/helpers/parcels.list.helpers.js')
  return {
    ...actual,
    loadParcels: scopedMocks.loadParcels
  }
})

vi.mock('@/stores/parcels.store.js', () => ({
  useParcelsStore: () => ({
    items: mockItems,
    loading: mockLoading,
    error: mockError,
    totalCount: mockTotalCount,
    bulkAssignTnved
  })
}))

vi.mock('@/stores/parcel.statuses.store.js', () => ({
  useParcelStatusesStore: () => ({
    ensureLoaded: vi.fn().mockResolvedValue(),
    getStatusTitle: vi.fn((id) => `Status ${id}`),
    parcelStatuses: []
  })
}))

vi.mock('@/stores/registers.store.js', () => ({
  useRegistersStore: () => ({
    get item() {
      return registerItem.value
    },
    ops: { customsProcedures: [], transportationTypes: [] },
    getById,
    ensureOpsLoaded: vi.fn().mockResolvedValue(),
    getTransportationDocument: vi.fn(() => 'Документ')
  })
}))

vi.mock('@/stores/auth.store.js', () => ({
  useAuthStore: () => ({
    parcels_per_page: parcelsPerPage,
    parcels_sort_by: parcelsSortBy,
    parcels_page: parcelsPage,
    parcels_status: ref(null),
    parcels_check_status_sw: ref(null),
    parcels_check_status_fc: ref(null),
    parcels_passport_check_status: ref(null),
    parcels_hide_legacy_restrictions: ref(false),
    parcels_tnved: ref(''),
    parcels_number: ref(''),
    parcels_product_name: ref(''),
    selectedParcelId: ref(null)
  })
}))

vi.mock('vue-router', async () => {
  const actual = await vi.importActual('vue-router')
  return {
    ...actual,
    useRoute: () => ({ query: {} }),
    useRouter: () => ({
      push: scopedMocks.routerPush,
      replace: vi.fn(),
      currentRoute: {
        value: {
          fullPath:
            '/registers/1/parcels?mode=modeWarehouse&boxId=17&boxCode=BOX-17&returnUrl=/registers/1/boxes'
        }
      }
    })
  }
})

vi.mock('@/router', () => ({
  default: {
    push: scopedMocks.routerPush,
    replace: vi.fn(),
    currentRoute: {
      value: {
        fullPath:
          '/registers/1/parcels?mode=modeWarehouse&boxId=17&boxCode=BOX-17&returnUrl=/registers/1/boxes'
      }
    }
  }
}))

vi.mock('@/stores/alert.store.js', () => ({
  useAlertStore: () => ({
    alert: ref(null),
    success: alertSuccess,
    error: alertError,
    clear: vi.fn()
  })
}))

const globalStubs = {
  ...vuetifyStubs,
  RegisterHeadingWithStats: { template: '<div data-testid="register-heading"></div>' },
  PaginationFooter: { template: '<div data-testid="pagination-footer"></div>' },
  ParcelStatusBulkChangeDialog: { template: '<div></div>' }
}

function createMockItem(overrides = {}) {
  return {
    id: 1,
    postingNumber: 'P-1',
    lastName: 'Ivanov',
    firstName: 'Ivan',
    patronymic: 'Ivanovich',
    inn: '770123456789',
    passportSeries: 'AA',
    passportNumber: '123456',
    passportIssuedBy: 'ОВД',
    passportIssueDate: '2020-01-01',
    fellowItems: [],
    blockedByFellowItem: false,
    excsiseByFellowItem: false,
    markedByFellowItem: false,
    ...overrides
  }
}

describe('GtcParcels_List.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fetchWrapper.get.mockReset().mockResolvedValue([])
    mockItems.value = [createMockItem()]
    registerItem.value = { dealNumber: 'D-1' }
    parcelsPage.value = 1
    bulkAssignTnved.mockResolvedValue()
    getById.mockResolvedValue()
  })

  it('renders posting-number sibling indicators with the same flags as Ozon parcels', async () => {
    mockItems.value = [
      createMockItem({
        fellowItems: [2, 3, 4],
        blockedByFellowItem: true,
        excsiseByFellowItem: true,
        markedByFellowItem: true,
        matchesExportFeeCategory: true
      })
    ]

    let wrapper
    try {
      wrapper = mount(GtcParcels_List, {
        props: { registerId: 1 },
        global: { plugins: [createPinia()], stubs: globalStubs }
      })

      await resolveAll()

      const parcelNumberCell = wrapper.findComponent(ParcelNumberExt)
      expect(parcelNumberCell.exists()).toBe(true)
      expect(parcelNumberCell.props('fieldName')).toBe('postingNumber')
      expect(parcelNumberCell.props('item')).toMatchObject({
        postingNumber: 'P-1',
        fellowItems: [2, 3, 4],
        blockedByFellowItem: true,
        excsiseByFellowItem: true,
        markedByFellowItem: true,
        matchesExportFeeCategory: true
      })

      expect(parcelNumberCell.get('.export-fee-category-marker').text()).toBe('C')

      const fellowButtons = parcelNumberCell.findAllComponents(ActionButton)

      expect(fellowButtons).toHaveLength(3)
      expect(fellowButtons.map((button) => button.props('icon'))).toEqual([
        'fa-solid fa-comment-slash',
        'fa-solid fa-comment-dollar',
        'fa-solid fa-comment-nodes'
      ])
      expect(fellowButtons.map((button) => button.props('variant'))).toEqual([
        'red',
        'orange',
        'blue'
      ])
    } finally {
      wrapper?.unmount()
    }
  })

  it('loads and edits parcels inside the exact box scope', async () => {
    const failure = new Error('Order lookup failed')
    fetchWrapper.get.mockRejectedValueOnce(failure)
    const wrapper = mount(GtcParcels_List, {
      props: {
        registerId: 1,
        mode: 'modeWarehouse',
        boxId: 17,
        boxCode: 'BOX-17'
      },
      global: { plugins: [createPinia()], stubs: globalStubs }
    })
    await resolveAll()

    expect(alertError).toHaveBeenCalledExactlyOnceWith(failure, { fallback: 'Ошибка при загрузке данных' })
    wrapper.vm.editParcel(mockItems.value[0])

    expect(scopedMocks.loadParcels).toHaveBeenCalledWith(
      1,
      expect.any(Object),
      expect.objectContaining({ value: true }),
      expect.any(Object),
      { boxId: 17 }
    )
    expect(scopedMocks.routerPush).toHaveBeenCalledWith({
      name: 'Редактирование посылки',
      params: { id: 1, registerId: 1 },
      query: {
        mode: 'modeWarehouse',
        returnUrl:
          '/registers/1/parcels?mode=modeWarehouse&boxId=17&boxCode=BOX-17&returnUrl=/registers/1/boxes',
        boxId: '17'
      }
    })
  })

  it('resets pagination, reloads, and forwards clearing when box scope changes', async () => {
    const orders = Promise.withResolvers()
    fetchWrapper.get.mockReturnValueOnce(orders.promise)
    parcelsPage.value = 3
    const wrapper = mount(GtcParcels_List, {
      props: { registerId: 1, mode: 'modeWarehouse' },
      global: { plugins: [createPinia()], stubs: globalStubs }
    })
    await resolveAll()

    wrapper.vm.editParcel(mockItems.value[0])
    expect(scopedMocks.routerPush).toHaveBeenCalledWith({
      name: 'Редактирование посылки',
      params: { id: 1, registerId: 1 },
      query: { mode: 'modeWarehouse' }
    })

    await wrapper.setProps({ boxId: 17, boxCode: 'BOX-17' })
    expect(parcelsPage.value).toBe(1)

    scopedMocks.loadParcels.mockClear()
    await wrapper.setProps({ boxId: 18, boxCode: 'BOX-18' })
    await resolveAll()

    expect(scopedMocks.loadParcels).toHaveBeenCalledWith(
      1,
      expect.any(Object),
      expect.objectContaining({ value: true }),
      expect.any(Object),
      { boxId: 18 }
    )

    wrapper.findComponent({ name: 'ParcelBoxScopeChip' }).vm.$emit('clear')
    await wrapper.vm.$nextTick()
    expect(wrapper.emitted('clear-box-scope')).toHaveLength(1)

    wrapper.unmount()
    orders.reject(new Error('Order lookup failed after teardown'))
    await resolveAll()
    expect(alertError).not.toHaveBeenCalled()
  })

  it('handles read-only, partial, and conflicting bulk assignments', async () => {
    const wrapper = mount(GtcParcels_List, {
      props: { registerId: 1 },
      global: { plugins: [createPinia()], stubs: globalStubs }
    })
    await resolveAll()

    bulkAssignTnved.mockResolvedValue({
      updatedCount: 1,
      skippedReadOnlyCount: 2
    })
    await wrapper.vm.handleAssignTnvedConfirm([1, 2, 3], '6403999300')
    expect(alertSuccess).toHaveBeenCalledWith(
      'ТН ВЭД обновлен для 1 посылок. Пропущено из-за запрета изменений: 2'
    )

    registerItem.value = { dealNumber: 'D-1', readOnly: true }
    wrapper.vm.showAssignTnvedDialog = false
    wrapper.vm.handleRowContextMenu({ preventDefault: vi.fn() }, { item: mockItems.value[0] })
    bulkAssignTnved.mockClear()
    await wrapper.vm.handleAssignTnvedConfirm([1], '6403999300')
    expectParcelReadOnlyNotice(wrapper, 'list')
    expect(wrapper.vm.showAssignTnvedDialog).toBe(false)
    expect(bulkAssignTnved).not.toHaveBeenCalled()

    registerItem.value = { dealNumber: 'D-1' }
    const conflict = Object.assign(new Error('Изменения запрещены'), { status: 409 })
    bulkAssignTnved.mockRejectedValue(conflict)
    await wrapper.vm.handleAssignTnvedConfirm([1], '6403999300')
    expect(getById).toHaveBeenCalledWith(1)
    expect(alertError).toHaveBeenCalledWith(conflict, { fallback: 'Не удалось назначить код ТН ВЭД' })
    expect(wrapper.vm.runningAction).toBe(false)
    wrapper.unmount()
  })

  it('closes the old assignment dialog and reloads the current box after a pending write', async () => {
    const wrapper = mount(GtcParcels_List, {
      props: { registerId: 1, boxId: 18 },
      global: { plugins: [createPinia()], stubs: globalStubs }
    })
    await resolveAll()
    getById.mockClear()
    let finish
    bulkAssignTnved.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
    wrapper.vm.showAssignTnvedDialog = true
    await wrapper.vm.$nextTick()
    const pending = wrapper.vm.handleAssignTnvedConfirm([1], '6403999300')
    await wrapper.setProps({ boxId: 19 })
    expect(wrapper.vm.showAssignTnvedDialog).toBe(false)

    finish({})
    await pending
    expect(bulkAssignTnved).toHaveBeenCalledExactlyOnceWith([1], '6403999300')
    expect(getById).toHaveBeenCalledExactlyOnceWith(1)
    expect(scopedMocks.loadParcels.mock.lastCall[4]).toEqual({ boxId: 19 })
    expect(alertError).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})
