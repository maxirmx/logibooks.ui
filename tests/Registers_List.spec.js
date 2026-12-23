/* @vitest-environment jsdom */
// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import RegistersList from '@/lists/Registers_List.vue'
import ResponsiveFilterBar from '@/components/ResponsiveFilterBar.vue'
import {
  OZON_COMPANY_ID,
  WBR_COMPANY_ID,
  WBRN_REGISTER_ID
} from '@/helpers/company.constants.js'
import { OP_MODE_PAPERWORK } from '@/helpers/op.mode.js'
import { getErrorMessage } from '@/helpers/error.helpers.js'
import {
  REGISTER_STATUS_FILTER_ALL,
  REGISTER_STATUS_FILTER_ALL_ICON,
  REGISTER_STATUS_FILTER_IN_PROGRESS,
  REGISTER_STATUS_FILTER_IN_PROGRESS_ICON
} from '@/helpers/register.status.filter.helpers.js'
import { vuetifyStubs } from './helpers/test-utils.js'
import ActionButton from '@/components/ActionButton.vue'
import RegisterStatusInlineEditor from '@/components/RegisterStatusInlineEditor.vue'
import RegisterStatusSelect from '@/components/RegisterStatusSelect.vue'
import router from '@/router'
import { CheckStatusCode } from '@/helpers/check.status.code.js'
import {
  createAirportsById,
  createTransportationTypesById,
  getAirportIata,
  getCountryDisplayName,
  isAviaTransportation
} from '@/helpers/warehouse.registers.table.helpers.js'

let lastRegisterActions = null

vi.mock('@/helpers/register.actions.js', async () => {
  const actual = await vi.importActual('@/helpers/register.actions.js')
  return {
    ...actual,
    createRegisterActionHandlers: vi.fn((...args) => {
      const result = actual.createRegisterActionHandlers(...args)
      result.stopPolling = vi.fn(result.stopPolling)
      lastRegisterActions = result
      return result
    })
  }
})

const mockItems = ref([])
const mockCompanies = ref([])
const mockOrderStatuses = ref([])
const mockCountries = ref([])
const mockOps = ref({
  customsProcedures: [],
  transportationTypes: []
})
const mockAirports = ref([])
const getAll = vi.fn()
const getAirportsAll = vi.fn()
const uploadFn = vi.fn()
const setOrderStatusesFn = vi.fn()
const setRegisterStatusFn = vi.fn()
const getCompaniesAll = vi.fn()
const getOrderStatusesAll = vi.fn()
const ensureOrderStatusesLoadedFn = vi.fn().mockResolvedValue()
const ensureRegisterStatusesLoadedFn = vi.fn().mockResolvedValue()
const mockRegisterStatuses = ref([
  { id: 2, title: 'Register Status 2' },
  { id: 5, title: 'Register Status 5' }
])
const getRegisterStatusByIdFn = vi.fn((id) =>
  id
    ? {
        id,
        title: `Register Status ${id}`,
        icon: 'svg:very-delivered',
        bkColor: '#00AA00',
        fgColor: '#FFFFFF'
      }
    : null
)
const getCountriesAll = vi.fn()
const countriesEnsureLoadedFn = vi.fn().mockResolvedValue(mockCountries.value)
const ensureOpsLoadedFn = vi.fn().mockResolvedValue()
const generateFn = vi.fn()
const alertSuccessFn = vi.fn()
const alertErrorFn = vi.fn()
const alertDismissFn = vi.fn()
const mockAlert = ref(null)
const validateFn = vi.fn()
const getValidationProgressFn = vi.fn()
const cancelValidationFn = vi.fn()
const calculateCustomsChargesFn = vi.fn()
const removeFn = vi.fn()
const confirmMock = vi.fn()
const mockIsShiftLeadPlus = ref(false)
const mockIsSrLogistPlus = ref(false)
const mockHasWhRole = ref(false)
const mockPaperworkRegistersProcedure = ref('all')
const mockPaperworkRegistersStatus = ref(REGISTER_STATUS_FILTER_IN_PROGRESS)
const mockUser = ref({ id: 1 })

beforeEach(() => {
  vi.clearAllMocks()
  lastRegisterActions = null
})

vi.mock('pinia', async () => {
  const actual = await vi.importActual('pinia')
  return {
    ...actual,
    storeToRefs: (store) => {
      if (store.getAll && store.upload && store.setParcelStatuses) {
        // registers store
        return {
          items: mockItems,
          loading: ref(false),
          error: ref(null),
          totalCount: ref(0),
          ops: mockOps
        }
      } else if (store.getAll && !store.upload && store.companies) {
        // companies store
        return { companies: mockCompanies }
      } else if (store.getAll && store.parcelStatuses) {
        // parcel statuses store
        return { parcelStatuses: mockOrderStatuses }
      } else if (store.getAll && store.countries) {
        // countries store
        return { countries: mockCountries }
      } else if (store.airports !== undefined && store.getAll === getAirportsAll) {
        // airports store
        return { airports: mockAirports }
      } else if (store.alert !== undefined) {
        return { alert: store.alert }
      } else {
        // auth store or other stores - return safe defaults
        return {
          registers_per_page: ref(10),
          registers_search: ref(''),
          registers_procedure: mockPaperworkRegistersProcedure,
          registers_status: mockPaperworkRegistersStatus,
          registers_sort_by: ref([{ key: 'id', order: 'asc' }]),
          registers_page: ref(1),
          registers_wh_per_page: ref(25),
          registers_wh_search: ref('warehouse search'),
          registers_wh_sort_by: ref([{ key: 'warehouseArrivalDate', order: 'asc' }]),
          registers_wh_page: ref(3),
          alert: ref(null),
          isShiftLeadPlus: mockIsShiftLeadPlus,
          isSrLogistPlus: mockIsSrLogistPlus,
          isWhManagerPlus: ref(false),
          hasWhRole: ref(false)
        }
      }
    }
  }
})

const mockItem = ref({})
const uploadFile = ref(null)
const registersStore = {
  getAll,
  upload: uploadFn,
  setParcelStatuses: setOrderStatusesFn,
  setRegisterStatus: setRegisterStatusFn,
  validate: validateFn,
  getValidationProgress: getValidationProgressFn,
  cancelValidation: cancelValidationFn,
  calculateCustomsCharges: calculateCustomsChargesFn,
  refreshCustomsChargeDetails: vi.fn().mockResolvedValue(undefined),
  remove: removeFn,
  getDeletionProgress: vi.fn(),
  cancelDeletion: vi.fn(),
  generate: generateFn,
  items: mockItems,
  item: mockItem,
  uploadFile,
  loading: ref(false),
  error: ref(null),
  totalCount: ref(0),
  ops: mockOps,
  ensureOpsLoaded: ensureOpsLoadedFn,
  getOpsLabel: vi.fn((list, value) => {
    const num = Number(value)
    const match = list?.find((item) => Number(item.value) === num)
    return match ? match.name : String(value)
  }),
  getTransportationDocument: vi.fn((id) => `Doc ${id}`)
}

vi.mock('@/stores/registers.store.js', () => ({
  useRegistersStore: () => registersStore
}))

vi.mock('@/stores/parcel.statuses.store.js', () => ({
  useParcelStatusesStore: () => ({
    getAll: getOrderStatusesAll,
    ensureLoaded: ensureOrderStatusesLoadedFn,
    parcelStatuses: mockOrderStatuses
  })
}))

vi.mock('@/stores/companies.store.js', () => ({
  useCompaniesStore: () => ({
    getAll: getCompaniesAll,
    companies: mockCompanies
  })
}))

vi.mock('@/stores/countries.store.js', () => ({
  useCountriesStore: () => ({
    countries: mockCountries,
    getAll: getCountriesAll,
    ensureLoaded: countriesEnsureLoadedFn,
    getCountryShortName: vi.fn((code) => `Country ${code}`)
  })
}))

vi.mock('@/stores/airports.store.js', () => ({
  useAirportsStore: () => ({
    airports: mockAirports,
    getAll: getAirportsAll
  })
}))

vi.mock('@/stores/warehouses.store.js', () => ({
  useWarehousesStore: () => ({
    ensureLoaded: vi.fn().mockResolvedValue(),
    getWarehouseName: vi.fn((id) => (id ? `Warehouse ${id}` : 'Не указан'))
  })
}))

vi.mock('@/stores/register.statuses.store.js', () => ({
  useRegisterStatusesStore: () => ({
    ensureLoaded: ensureRegisterStatusesLoadedFn,
    registerStatuses: mockRegisterStatuses,
    getStatusById: getRegisterStatusByIdFn,
    getStatusTitle: vi.fn((id) => (id ? `Status ${id}` : 'Не указан'))
  })
}))

vi.mock('@/stores/alert.store.js', () => ({
  useAlertStore: () => ({
    get alert() {
      return mockAlert.value
    },
    dismiss: alertDismissFn,
    success: alertSuccessFn,
    error: alertErrorFn
  })
}))

vi.mock('@/stores/auth.store.js', () => ({
  useAuthStore: () => ({
    get user() { return mockUser.value },
    registers_per_page: ref(10),
    registers_search: ref(''),
    registers_procedure: mockPaperworkRegistersProcedure,
    registers_status: mockPaperworkRegistersStatus,
    registers_sort_by: ref([{ key: 'id', order: 'asc' }]),
    registers_page: ref(1),
    registers_wh_per_page: ref(25),
    registers_wh_search: ref('warehouse search'),
    registers_wh_sort_by: ref([{ key: 'warehouseArrivalDate', order: 'asc' }]),
    registers_wh_page: ref(3),
    isShiftLeadPlus: mockIsShiftLeadPlus,
    isSrLogistPlus: mockIsSrLogistPlus,
    isWhManagerPlus: ref(false),
    hasWhRole: mockHasWhRole
  })
}))

vi.mock('@/helpers/items.per.page.js', () => ({
  itemsPerPageOptions: [{ value: 10, title: '10' }]
}))

vi.mock('@/router', () => ({
  default: { push: vi.fn() }
}))

vi.mock('vuetify-use-dialog', () => ({
  useConfirm: () => confirmMock
}))

vi.mock('@/l2/ParcelStatusBulkChangeDialog.vue', () => ({
  default: {
    name: 'ParcelStatusBulkChangeDialog',
    props: ['show', 'registerId', 'register', 'statusOptions', 'disabled'],
    emits: ['update:show', 'updated'],
    template:
      '<div data-testid="parcel-status-bulk-dialog" :data-show="String(show)" :data-register-id="registerId" :data-register-type="register?.registerType"><button type="button" data-testid="parcel-status-bulk-dialog-updated" @click="$emit(\'updated\')"></button></div>'
  }
}))

describe('Registers_List.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockItems.value = []
    mockCompanies.value = []
    mockOrderStatuses.value = []
    mockRegisterStatuses.value = [
      { id: 2, title: 'Register Status 2' },
      { id: 5, title: 'Register Status 5' }
    ]
    mockCountries.value = []
    mockAirports.value = []
    mockOps.value = { customsProcedures: [], transportationTypes: [] }
    registersStore.error = ref(null)
    mockAlert.value = null
    mockIsShiftLeadPlus.value = false
    mockIsSrLogistPlus.value = false
    mockHasWhRole.value = false
    mockPaperworkRegistersProcedure.value = 'all'
    mockPaperworkRegistersStatus.value = REGISTER_STATUS_FILTER_IN_PROGRESS
    getAirportsAll.mockClear()
    ensureOrderStatusesLoadedFn.mockClear()
    ensureRegisterStatusesLoadedFn.mockClear()
    setRegisterStatusFn.mockReset()
    getRegisterStatusByIdFn.mockClear()
    ensureOpsLoadedFn.mockClear()
  })

  describe('getRegisterTypeName function', () => {
    let wrapper

    beforeEach(() => {
      // Set up mock companies data
      mockCompanies.value = [
        { id: 1, name: 'ООО "РВБ"', shortName: 'РВБ' },
        { id: 2, name: 'ООО "Интернет решения"', shortName: null },
        { id: 3, name: 'ООО "Длинное название компании"', shortName: '' }
      ]

      wrapper = mount(RegistersList, {
        global: {
          stubs: vuetifyStubs
        }
      })
    })

    it('returns "Неизвестно" for undefined customer ID', () => {
      const registerTypeName = wrapper.vm.getRegisterTypeName(undefined)
      expect(registerTypeName).toBe('Неизвестно')
    })

  })

  describe('getCountryDisplayName', () => {
    it('appends airport code for aviation transportation', () => {
      mockCountries.value = [
        { isoNumeric: 643, nameRuShort: 'Россия' },
        { isoNumeric: 840, nameRuShort: 'США' }
      ]
      mockOps.value = {
        customsProcedures: [],
        transportationTypes: [{ value: 0, name: 'Авиа', document: 'AWB', isAvia: true }]
      }
      mockAirports.value = [
        { id: 10, codeIata: 'SVO' },
        { id: 20, codeIata: 'JFK' }
      ]

      const item = {
        transportationTypeCode: 0,
        origCountryCode: '643',
        destCountryCode: '840',
        departureAirportId: 10,
        arrivalAirportId: 20
      }
      const transportationTypesById = createTransportationTypesById(mockOps.value)
      const airportsById = createAirportsById(mockAirports.value)

      expect(
        getCountryDisplayName(
          item,
          item.origCountryCode,
          item.departureAirportId,
          mockCountries.value,
          transportationTypesById,
          airportsById
        )
      ).toBe('Россия (SVO)')
      expect(
        getCountryDisplayName(
          item,
          item.destCountryCode,
          item.arrivalAirportId,
          mockCountries.value,
          transportationTypesById,
          airportsById
        )
      ).toBe('США (JFK)')
    })

    it('covers country and airport fallbacks', () => {
      mockCountries.value = [{ isoNumeric: 36, nameRuOfficial: 'Австралийский Союз' }]
      mockOps.value = {
        customsProcedures: [],
        transportationTypes: [{ value: 2, name: 'Авиа', document: 'AWB', isAvia: true }]
      }
      mockAirports.value = []

      let transportationTypesById = createTransportationTypesById(mockOps.value)
      let airportsById = createAirportsById(mockAirports.value)

      expect(
        getCountryDisplayName(
          {},
          null,
          null,
          mockCountries.value,
          transportationTypesById,
          airportsById
        )
      ).toBe('Неизвестно')
      expect(
        getCountryDisplayName(
          { transportationTypeCode: 1 },
          643,
          null,
          mockCountries.value,
          transportationTypesById,
          airportsById
        )
      ).toBe('Россия')
      expect(
        getCountryDisplayName(
          { transportationTypeCode: 1 },
          999,
          null,
          mockCountries.value,
          transportationTypesById,
          airportsById
        )
      ).toBe(999)
      expect(
        getCountryDisplayName(
          { transportationTypeCode: 1 },
          36,
          null,
          mockCountries.value,
          transportationTypesById,
          airportsById
        )
      ).toBe('Австралийский Союз')

      mockCountries.value = [{ isoNumeric: 156 }]
      expect(
        getCountryDisplayName(
          { transportationTypeCode: 1 },
          156,
          null,
          mockCountries.value,
          transportationTypesById,
          airportsById
        )
      ).toBe(156)

      mockCountries.value = [{ isoNumeric: 36, nameRuOfficial: 'Австралийский Союз' }]
      expect(
        getCountryDisplayName(
          { transportationTypeCode: 2 },
          36,
          null,
          mockCountries.value,
          transportationTypesById,
          airportsById
        )
      ).toBe('Австралийский Союз')

      mockOps.value = { customsProcedures: [], transportationTypes: null }
      mockAirports.value = null
      transportationTypesById = createTransportationTypesById(mockOps.value)
      airportsById = createAirportsById(mockAirports.value)
      expect(isAviaTransportation({ transportationTypeCode: 2 }, transportationTypesById)).toBe(
        false
      )
      expect(getAirportIata(0, airportsById)).toBeNull()
      expect(getAirportIata(10, airportsById)).toBeNull()
    })
  })

  describe('component integration', () => {
    it('reports fallback initialization error text for non-error failures', async () => {
      countriesEnsureLoadedFn.mockRejectedValueOnce('countries failed')

      mount(RegistersList, {
        global: {
          stubs: vuetifyStubs
        }
      })

      await flushPromises()

      expect(alertErrorFn).toHaveBeenCalledWith(
        'countries failed',
        expect.objectContaining({
          fallback: 'Ошибка при загрузке данных'
        })
      )
    })

  })

  describe('table cell interactions', () => {
    it('opens parcels when dealNumber cell is clicked', async () => {
      mockItems.value = [
        {
          id: 1,
          dealNumber: 'D-1',
          invoiceNumber: 'INV-1'
        }
      ]

      const wrapper = mount(RegistersList, {
        global: {
          stubs: vuetifyStubs
        }
      })

      const router = (await import('@/router')).default
      await wrapper.vm.$nextTick()
      const cell = wrapper.find('.open-parcels-link')
      await cell.trigger('click')
      expect(router.push).toHaveBeenCalledWith('/registers/1/parcels?mode=modePaperwork')
    })

    const releaseDestinations = [
      {
        label: 'Решения о выпуске',
        routeName: 'Решения реестра',
        fallback: 'Не удалось открыть решения о выпуске реестра'
      },
      {
        label: 'ДТЭГ/ПДТЭГ',
        routeName: 'ДТЭГ/ПТДЭГ реестра',
        fallback: 'Не удалось открыть ДТЭГ/ПТДЭГ реестра'
      }
    ]

    it.each(releaseDestinations)('shows one localized navigation error and retries $label', async ({ label, routeName, fallback }) => {
      mockIsSrLogistPlus.value = true
      mockItems.value = [{ id: 1, dealNumber: 'D-1' }]
      const error = new Error('private navigation failure')
      router.push.mockRejectedValueOnce(error).mockResolvedValueOnce(undefined)
      alertErrorFn.mockImplementationOnce((value, options) => {
        mockAlert.value = { severity: 'error', message: getErrorMessage(value, options.fallback) }
      })
      const errorHandler = vi.fn()
      const wrapper = mount(RegistersList, { global: { stubs: vuetifyStubs, config: { errorHandler } } })
      await flushPromises()
      try {
        const button = wrapper.get('button[aria-label="Информация о выпуске"]')
        await button.trigger('click')
        await wrapper.findAll('[role="menuitem"]').find(option => option.text() === label).trigger('click')
        await flushPromises()

        await expect(router.push.mock.results[0].value).rejects.toBe(error)
        expect(alertErrorFn).toHaveBeenCalledExactlyOnceWith(error, { fallback, title: '' })
        expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
        expect(wrapper.get('[role="alert"]').text()).toBe(`${fallback} ×`)
        expect(wrapper.text()).not.toContain(error.message)
        expect(errorHandler).not.toHaveBeenCalled()

        await button.trigger('click')
        await wrapper.findAll('[role="menuitem"]').find(option => option.text() === label).trigger('click')
        await flushPromises()

        expect(router.push.mock.calls).toEqual([
          [{ name: routeName, params: { registerId: 1 } }],
          [{ name: routeName, params: { registerId: 1 } }]
        ])
        expect(alertErrorFn).toHaveBeenCalledOnce()
        expect(errorHandler).not.toHaveBeenCalled()
      } finally {
        wrapper.unmount()
      }
    })

    it('allows only shift leads and administrators to edit a locked status in paperwork mode', async () => {
      mockIsSrLogistPlus.value = true
      mockItems.value = [{ id: 7, statusId: 2, readOnly: true }]
      const wrapper = mount(RegistersList, { global: { stubs: vuetifyStubs } })
      await flushPromises()
      expect(wrapper.find('button.register-status-action-button').exists()).toBe(false)

      mockIsShiftLeadPlus.value = true
      await wrapper.vm.$nextTick()
      await wrapper.get('button.register-status-action-button').trigger('click')
      expect(wrapper.find('.register-status-inline-editor').exists()).toBe(true)
    })

    it('applies inline register status changes in paperwork mode', async () => {
      mockIsSrLogistPlus.value = true
      setRegisterStatusFn.mockResolvedValue()
      getAll.mockResolvedValue()
      mockItems.value = [
        {
          id: 7,
          statusId: 2
        }
      ]

      const wrapper = mount(RegistersList, {
        global: {
          stubs: vuetifyStubs
        }
      })

      await flushPromises()
      await wrapper.vm.$nextTick()
      await wrapper.find('.register-status-action-button').trigger('click')
      await wrapper.vm.$nextTick()

      wrapper.vm.setSelectedRegisterStatusId(7, 5)
      await wrapper.vm.$nextTick()

      const inlineEditor = wrapper.findComponent(RegisterStatusInlineEditor)
      await inlineEditor.vm.$emit('apply', 5)
      await flushPromises()

      expect(setRegisterStatusFn).toHaveBeenCalledWith(7, 5)
      expect(getAll).toHaveBeenCalledWith({ mode: OP_MODE_PAPERWORK })
      expect(alertSuccessFn).toHaveBeenCalledWith('Статус партии успешно изменен')
    })

    it('renders bookmark marker for lookup-by-article registers', async () => {
      mockItems.value = [
        {
          id: 1,
          dealNumber: 'D-1',
          lookupByArticle: true
        }
      ]

      const wrapper = mount(RegistersList, {
        global: {
          stubs: {
            ...vuetifyStubs,
            'font-awesome-icon': {
              template: '<i v-bind="$attrs" data-testid="fa-icon"></i>',
              props: ['icon'],
              inheritAttrs: false
            }
          }
        }
      })

      await wrapper.vm.$nextTick()

      expect(wrapper.find('.bookmark-icon').exists()).toBe(true)
    })

    it('edits register when sender cell is clicked', async () => {
      mockItems.value = [
        {
          id: 2,
          senderId: 10
        }
      ]
      mockCompanies.value = [{ id: 10, name: 'Sender' }]

      const wrapper = mount(RegistersList, {
        global: {
          stubs: vuetifyStubs
        }
      })

      const router = (await import('@/router')).default
      await wrapper.vm.$nextTick()
      const cell = wrapper.find('.edit-register-link')
      await cell.trigger('click')
      expect(router.push).toHaveBeenCalledWith('/register/edit/2?mode=modePaperwork')
    })

  })

  describe('file upload functionality', () => {
    let wrapper

    beforeEach(() => {
      wrapper = mount(RegistersList, {
        global: {
          stubs: vuetifyStubs
        }
      })
    })

    describe('Upload functionality', () => {
      beforeEach(() => {
        // Set up mock companies data for upload customers
        mockCompanies.value = [
          { id: OZON_COMPANY_ID, name: 'ООО "Интернет решения"', shortName: 'Озон' },
          { id: WBR_COMPANY_ID, name: 'ООО "РВБ"', shortName: 'РВБ' },
          { id: 3, name: 'Other Company', shortName: 'Other' }
        ]
      })

      it('shows error when trying to start upload without customer', async () => {
        await wrapper.vm.startRegisterUpload(null)

        expect(alertErrorFn).toHaveBeenCalledWith('Не выбран тип реестра для загрузки')
      })

      it('handles empty file selection', async () => {
        wrapper.vm.selectedRegisterType = WBR_COMPANY_ID

        await wrapper.vm.fileSelected(null)
        expect(router.push).not.toHaveBeenCalled()

        await wrapper.vm.fileSelected([])
        expect(router.push).not.toHaveBeenCalled()
      })

      it('shows error when trying to upload without selected customer', async () => {
        const file = new File(['data'], 'test.xlsx')
        wrapper.vm.selectedRegisterType = null

        await wrapper.vm.fileSelected(file)

        expect(alertErrorFn).toHaveBeenCalledWith('Не выбран тип реестра для загрузки')
        expect(router.push).not.toHaveBeenCalled()
      })

      it('clears file input after selection', async () => {
        const file = new File(['data'], 'test.xlsx')
        const mockFileInput = { value: null }
        wrapper.vm.fileInput = mockFileInput
        wrapper.vm.selectedRegisterType = OZON_COMPANY_ID

        await wrapper.vm.fileSelected(file)

        expect(mockFileInput.value).toBeNull()
      })
    })

    describe('uploadMenuOptions computed property', () => {
      it('returns empty array when companies is null', () => {
        mockCompanies.value = null
        const options = wrapper.vm.uploadMenuOptions
        expect(options).toEqual([])
      })

      it('provides menu options that trigger upload', async () => {
        const mockClick = vi.fn()
        wrapper.vm.fileInput = { click: mockClick }

        mockCompanies.value = [
          { id: OZON_COMPANY_ID, name: 'ООО "Интернет решения"', shortName: 'Озон' },
          { id: WBR_COMPANY_ID, name: 'ООО "РВБ"', shortName: 'РВБ' },
          { id: 3, name: 'Other Company', shortName: 'Other' }
        ]

        await wrapper.vm.$nextTick()

        const options = wrapper.vm.uploadMenuOptions
        expect(options).toHaveLength(2)

        const [firstOption] = options
        expect(firstOption.label).toBe('Озон')

        await firstOption.action()

        expect(wrapper.vm.selectedRegisterType).toBe(OZON_COMPANY_ID)
        expect(mockClick).toHaveBeenCalled()
      })

      it('offers a single WBR-N upload when Core allows import and reexport', async () => {
        mockCompanies.value = [{ id: WBR_COMPANY_ID, shortName: 'РВБ' }]
        mockOps.value = { customsProcedures: [
          { value: 40, allowedRegisterTypes: [WBRN_REGISTER_ID] },
          { value: 31, allowedRegisterTypes: [WBRN_REGISTER_ID] }
        ] }

        const options = wrapper.vm.uploadMenuOptions
        expect(options.map(({ label }) => label)).toEqual(['РВБ'])
        options[0].action()
        const file = new File(['data'], 'customs.xlsx')
        await wrapper.vm.fileSelected([file])
        expect(registersStore.item.registerType).toBe(WBRN_REGISTER_ID)
        expect(registersStore.uploadFile).toBe(file)
      })

    })
  })

  describe('delete functionality', () => {
    const item = { id: 3, fileName: 'register.xlsx' }
    let wrapper
    let consoleError

    beforeEach(async () => {
      consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
      mockUser.value = { id: 1 }
      mockItems.value = [item]
      mockIsShiftLeadPlus.value = true
      confirmMock.mockReset()
      removeFn.mockReset()
      registersStore.getDeletionProgress.mockReset()
      registersStore.cancelDeletion.mockReset()
      wrapper = mount(RegistersList, {
        global: {
          stubs: vuetifyStubs
        }
      })
      await flushPromises()
      getAll.mockClear()
    })

    afterEach(() => {
      wrapper?.unmount()
      vi.restoreAllMocks()
    })

    const working = { handleId: 'key', phase: 'deleting', processed: 4, total: 10, finished: false }
    const done = { ...working, phase: 'completed', finished: true, processed: 10 }
    const cancelled = { ...working, phase: 'cancelled', finished: true }

    async function begin(progress = working) {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
      confirmMock.mockResolvedValueOnce(true)
      removeFn.mockResolvedValueOnce({ id: 'key' })
      registersStore.getDeletionProgress.mockResolvedValueOnce(progress)
      const action = wrapper.vm.deleteRegister(item)
      await flushPromises()
      return { action }
    }

    afterEach(() => vi.useRealTimers())

    it('shows real progress and never overlaps polling or reloads before a confirmed commit', async () => {
      const { action } = await begin()
      expect(wrapper.get('[data-testid="v-progress-circular"]').text()).toBe('40%')
      const pending = Promise.withResolvers()
      registersStore.getDeletionProgress.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(done)
      await vi.advanceTimersByTimeAsync(3000)
      expect(registersStore.getDeletionProgress).toHaveBeenCalledTimes(2)
      pending.resolve({ ...working, phase: 'committing', processed: 10 })
      await flushPromises()
      expect(wrapper.vm.deleteDialog.percent).toBe(99)
      expect(wrapper.vm.deleteDialog.cancellable).toBe(false)
      expect(getAll).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1000)
      await action
      expect(getAll).toHaveBeenCalledExactlyOnceWith({ mode: OP_MODE_PAPERWORK })
      expect(wrapper.vm.deleteDialog.show).toBe(false)
    })

    it('keeps polling after cancel, ignores stale success and leaves the register on rollback', async () => {
      const { action } = await begin()
      const stale = Promise.withResolvers()
      registersStore.getDeletionProgress.mockReturnValueOnce(stale.promise).mockResolvedValueOnce(cancelled)
      await vi.advanceTimersByTimeAsync(1000)
      registersStore.cancelDeletion.mockResolvedValueOnce({ ...working, phase: 'cancelling' })
      await wrapper.get('.v-dialog-stub button').trigger('click')
      await wrapper.vm.cancelDeletion()
      expect(registersStore.cancelDeletion).toHaveBeenCalledExactlyOnceWith(item.id, 'key')
      stale.resolve(done)
      await flushPromises()
      expect(wrapper.vm.deleteDialog.cancelling).toBe(true)
      await vi.advanceTimersByTimeAsync(1000)
      await expect(action).resolves.toBe(false)
      expect(getAll).not.toHaveBeenCalled()
      expect(alertErrorFn).not.toHaveBeenCalled()
    })

    it('shows a cancel error in the dialog and enables retry only after fresh progress', async () => {
      const { action } = await begin()
      alertErrorFn.mockImplementationOnce((error, { fallback }) => {
        mockAlert.value = { severity: 'error', message: getErrorMessage(error, fallback) }
        return 81
      })
      const error = new Error('offline')
      registersStore.cancelDeletion.mockRejectedValueOnce(error).mockResolvedValueOnce(cancelled)
      await wrapper.vm.cancelDeletion()
      expect(consoleError).toHaveBeenCalledExactlyOnceWith('[register deletion cancellation]', error)
      expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
      expect(wrapper.get('.v-dialog-stub [role="alert"]').text()).toContain('Не удалось отменить удаление')
      expect(alertErrorFn).toHaveBeenCalledOnce()
      expect(wrapper.vm.deleteDialog.cancellable).toBe(false)
      registersStore.getDeletionProgress.mockResolvedValueOnce(working)
      await vi.advanceTimersByTimeAsync(1000)
      await wrapper.vm.cancelDeletion()
      await action
      expect(registersStore.cancelDeletion).toHaveBeenCalledTimes(2)
      expect(alertDismissFn).toHaveBeenCalledWith(81)
      expect(getAll).not.toHaveBeenCalled()
    })

    it.each(['resolve', 'reject'])('ignores a delayed Cancel %s after successful deletion', async outcome => {
      const { action } = await begin()
      const pending = Promise.withResolvers()
      registersStore.cancelDeletion.mockReturnValueOnce(pending.promise)
      const cancel = wrapper.vm.cancelDeletion()
      registersStore.getDeletionProgress.mockResolvedValueOnce(done)
      await vi.advanceTimersByTimeAsync(1000)
      await action
      pending[outcome](outcome === 'reject' ? new Error('offline') : cancelled)
      await cancel
      expect(alertErrorFn).not.toHaveBeenCalled()
      expect(getAll).toHaveBeenCalledOnce()
      if (outcome === 'reject') expect(consoleError).toHaveBeenCalledOnce()
    })

    it.each([{ ...done, phase: 'failed', error: 'Ошибка удаления' }, { ...done, total: -1 }, null])(
      'does not treat failed or missing progress as deletion success %j', async progress => {
        const { action } = await begin(progress)
        await expect(action).resolves.toBe(false)
        expect(getAll).not.toHaveBeenCalled()
        expect(alertErrorFn).toHaveBeenCalledOnce()
      }
    )

    it.each([
      { ...working, total: undefined },
      { ...working, processed: undefined },
      { ...working, total: 'bad' },
      { ...working, processed: '4' },
      { ...working, total: null },
      { ...working, processed: -1 },
      { ...done, total: 10.5 },
      { ...done, processed: 9.5 }
    ])('rejects invalid deletion counters in %o', async progress => {
      alertErrorFn.mockImplementationOnce((error, { fallback }) => {
        mockAlert.value = { severity: 'error', message: getErrorMessage(error, fallback) }
      })
      const { action } = await begin(progress)
      expect(wrapper.vm.deleteDialog.show).toBe(false)
      await expect(action).resolves.toBe(false)
      expect(wrapper.vm.runningAction).toBe(false)
      expect(getAll).not.toHaveBeenCalled()
      expect(alertErrorFn).toHaveBeenCalledOnce()
      expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
      expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось определить результат удаления')
    })

    it('accepts zero counters for an empty register and reloads only after completion', async () => {
      const { action } = await begin({ ...working, total: 0, processed: 0 })
      expect(wrapper.get('[data-testid="v-progress-circular"]').text()).toBe('0%')
      expect(getAll).not.toHaveBeenCalled()
      registersStore.getDeletionProgress.mockResolvedValueOnce({ ...done, total: 0, processed: 0 })
      await vi.advanceTimersByTimeAsync(1000)
      await expect(action).resolves.toBe(true)
      expect(getAll).toHaveBeenCalledOnce()
      expect(alertErrorFn).not.toHaveBeenCalled()
    })

    it('reports the original polling failure and displays one localized alert', async () => {
      const { action } = await begin()
      const error = new Error('offline', { cause: new TypeError('network failure') })
      registersStore.getDeletionProgress.mockRejectedValueOnce(error)
      alertErrorFn.mockImplementationOnce((value, { fallback }) => {
        mockAlert.value = { severity: 'error', message: getErrorMessage(value, fallback) }
      })

      await vi.advanceTimersByTimeAsync(1000)
      await expect(action).resolves.toBe(false)
      expect(consoleError).toHaveBeenCalledExactlyOnceWith('[register deletion progress]', error)
      expect(alertErrorFn).toHaveBeenCalledOnce()
      expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось получить результат удаления')
      expect(getAll).not.toHaveBeenCalled()
    })

    it.each(['resolve', 'reject'])('holds the action lock until the list reload settles with %s', async outcome => {
      const reload = Promise.withResolvers()
      getAll.mockReturnValueOnce(reload.promise)
      const { action } = await begin(done)
      expect(getAll).toHaveBeenCalledOnce()
      expect(wrapper.vm.deleteDialog.show).toBe(false)
      expect(wrapper.vm.runningAction).toBe(true)
      await expect(wrapper.vm.deleteRegister(item)).resolves.toBe(false)
      expect(confirmMock).toHaveBeenCalledOnce()

      const error = new Error('offline')
      reload[outcome](outcome === 'reject' ? error : undefined)
      await expect(action).resolves.toBe(outcome === 'resolve')
      expect(wrapper.vm.runningAction).toBe(false)
      if (outcome === 'reject') {
        expect(consoleError).toHaveBeenCalledExactlyOnceWith('[register list load]', error)
        expect(alertErrorFn).toHaveBeenCalledExactlyOnceWith(error, { fallback: 'Не удалось загрузить реестры' })
      }
    })

    it('releases the lock on account change without letting a late reload unlock a newer deletion', async () => {
      const reload = Promise.withResolvers()
      getAll.mockReturnValueOnce(reload.promise)
      const { action } = await begin(done)
      mockUser.value = { id: 2 }
      expect(wrapper.vm.runningAction).toBe(false)
      const next = await begin()
      reload.resolve()
      await expect(action).resolves.toBe(false)
      expect(wrapper.vm.runningAction).toBe(true)
      registersStore.cancelDeletion.mockResolvedValueOnce(cancelled)
      await wrapper.vm.cancelDeletion()
      await expect(next.action).resolves.toBe(false)
      expect(wrapper.vm.runningAction).toBe(false)
    })

    it.each(['unmount', 'account change'])('skips a completed deletion reload after %s', async reason => {
      const { action } = await begin()
      const pending = Promise.withResolvers()
      registersStore.getDeletionProgress.mockReturnValueOnce(pending.promise)
      await vi.advanceTimersByTimeAsync(1000)

      // Resume after the poll closes the dialog but before deleteRegister resumes.
      pending.resolve(done)
      await pending.promise
      expect(wrapper.vm.deleteDialog.show).toBe(false)
      if (reason === 'unmount') {
        wrapper.unmount()
        wrapper = null
      } else {
        mockUser.value = { id: 2 }
      }

      await expect(action).resolves.toBe(false)
      expect(getAll).not.toHaveBeenCalled()
      expect(alertErrorFn).not.toHaveBeenCalled()
    })

    it('keeps Cancel unavailable until admission and rejects a missing operation ID', async () => {
      const start = Promise.withResolvers()
      confirmMock.mockResolvedValueOnce(true)
      removeFn.mockReturnValueOnce(start.promise)
      const action = wrapper.vm.deleteRegister(item)
      await flushPromises()
      expect(wrapper.vm.deleteDialog.cancellable).toBe(false)
      start.resolve(undefined)
      await expect(action).resolves.toBe(false)
      expect(alertErrorFn).toHaveBeenCalledOnce()
      expect(getAll).not.toHaveBeenCalled()
    })

    it.each(['admission', 'first read'])('detaches during %s without hiding the next operation', async stage => {
      const stalled = Promise.withResolvers()
      confirmMock.mockResolvedValueOnce(true)
      if (stage === 'admission') removeFn.mockReturnValueOnce(stalled.promise)
      else {
        removeFn.mockResolvedValueOnce({ id: 'key' })
        registersStore.getDeletionProgress.mockReturnValueOnce(stalled.promise)
      }
      const first = wrapper.vm.deleteRegister(item)
      await flushPromises()
      mockUser.value = { id: 2 }
      await expect(first).resolves.toBe(false)
      expect(wrapper.vm.deleteDialog.show).toBe(false)
      expect(wrapper.vm.runningAction).toBe(false)
      const { action } = await begin()
      stalled.resolve(stage === 'admission' ? { id: 'old' } : done)
      await flushPromises()
      expect(wrapper.vm.deleteDialog.show).toBe(true)
      expect(wrapper.vm.deleteDialog.percent).toBe(40)
      expect(getAll).not.toHaveBeenCalled()
      wrapper.unmount()
      wrapper = null
      await action
    })

    it('stops polling when the account changes and ignores delayed reads', async () => {
      const { action } = await begin()
      const pending = Promise.withResolvers()
      registersStore.getDeletionProgress.mockReturnValueOnce(pending.promise)
      await vi.advanceTimersByTimeAsync(1000)
      mockUser.value = { id: 2 }
      pending.reject(new Error('offline'))
      await action
      await vi.advanceTimersByTimeAsync(2000)
      expect(getAll).not.toHaveBeenCalled()
      expect(registersStore.getDeletionProgress).toHaveBeenCalledTimes(2)
      expect(alertErrorFn).not.toHaveBeenCalled()
    })

    it('does not call remove when deletion is cancelled', async () => {
      confirmMock.mockResolvedValue(false)

      await wrapper.vm.deleteRegister(item)
      await wrapper.vm.$nextTick()

      expect(removeFn).not.toHaveBeenCalled()
      expect(getAll).not.toHaveBeenCalled()
      expect(wrapper.getComponent(vuetifyStubs['v-dialog']).props('modelValue')).toBe(false)
    })

    it('does not open confirmation while another action is running', async () => {
      wrapper.vm.runningAction = true

      await wrapper.vm.deleteRegister({ id: 5, fileName: 'busy.xlsx' })

      expect(confirmMock).not.toHaveBeenCalled()
      expect(removeFn).not.toHaveBeenCalled()
    })

    it('closes the dialog after a rejected delete, shows one localized alert and allows retry', async () => {
      const deletion = Promise.withResolvers()
      const error = new Error('Delete failed')
      confirmMock.mockResolvedValue(true)
      removeFn.mockReturnValueOnce(deletion.promise).mockResolvedValueOnce({ id: 'key' })
      registersStore.getDeletionProgress.mockResolvedValueOnce(done)
      alertErrorFn.mockImplementationOnce((value, { fallback }) => {
        mockAlert.value = { severity: 'error', message: getErrorMessage(value, fallback) }
      })
      const dialog = wrapper.getComponent(vuetifyStubs['v-dialog'])
      const deleteButton = wrapper.findAllComponents(ActionButton)
        .find(button => button.props('tooltipText') === 'Удалить реестр')

      await deleteButton.get('button').trigger('click')
      await flushPromises()
      expect(dialog.props('modelValue')).toBe(true)

      deletion.reject(error)
      await flushPromises()
      expect(dialog.props('modelValue')).toBe(false)
      expect(wrapper.get('[role="alert"]').text()).toBe('Ошибка при удалении реестра ×')
      expect(consoleError).toHaveBeenCalledExactlyOnceWith('[register deletion start]', error)
      expect(alertErrorFn).toHaveBeenCalledExactlyOnceWith(error, { fallback: 'Ошибка при удалении реестра' })
      expect(getAll).not.toHaveBeenCalled()
      expect(router.push).not.toHaveBeenCalled()

      await deleteButton.get('button').trigger('click')
      await flushPromises()
      expect(removeFn.mock.calls).toEqual([[item.id], [item.id]])
      expect(getAll).toHaveBeenCalledExactlyOnceWith({ mode: OP_MODE_PAPERWORK })
      expect(alertErrorFn).toHaveBeenCalledOnce()
    })

    it.each(['resolve', 'reject'])('handles a pending delete that finishes with %s after leaving the page', async (outcome) => {
      const deletion = Promise.withResolvers()
      const error = new Error('Delete failed')
      confirmMock.mockResolvedValueOnce(true)
      removeFn.mockReturnValueOnce(deletion.promise)
      const action = wrapper.vm.deleteRegister(item)
      await flushPromises()

      wrapper.unmount()
      wrapper = null
      deletion[outcome](outcome === 'reject' ? error : undefined)
      await expect(action).resolves.toBe(false)

      expect(getAll).not.toHaveBeenCalled()
      expect(alertErrorFn).not.toHaveBeenCalled()
      if (outcome === 'reject') {
        expect(consoleError).toHaveBeenCalledExactlyOnceWith('[register deletion after its scope changed]', error)
      }
    })
  })

  describe('sortable headers', () => {
    it('keeps check-status tooltip for paperwork parcels totals', () => {
      mockItems.value = [
        {
          id: 1,
          parcelsTotal: 3,
          placesTotal: 1,
          parcelsByCheckStatus: {
            [CheckStatusCode.NoIssues.value]: 3
          },
          parcelsByCheckStatusProjection: {
            30: 3
          }
        }
      ]

      const wrapper = mount(RegistersList, {
        global: {
          stubs: vuetifyStubs
        }
      })

      expect(wrapper.text()).toContain('Ок стоп слова, Ок ТН ВЭД: 3')
      expect(wrapper.text()).not.toContain('Проверено: 3')
    })

    it('updates search and table controls through rendered v-model bindings', async () => {
      const wrapper = mount(RegistersList, {
        global: {
          stubs: vuetifyStubs
        }
      })

      await flushPromises()
      await wrapper.find('[data-testid="v-text-field"] input').setValue('new paperwork search')
      expect(wrapper.vm.localSearch).toBe('new paperwork search')

      const table = wrapper.findComponent({ name: 'v-data-table-server' })
      table.vm.$emit('update:itemsPerPage', 75)
      table.vm.$emit('update:page', 5)
      table.vm.$emit('update:sortBy', [{ key: 'price', order: 'desc' }])
      await wrapper.vm.$nextTick()

      expect(wrapper.vm.registers_per_page).toBe(75)
      expect(wrapper.vm.registers_page).toBe(5)
      expect(wrapper.vm.registers_sort_by).toEqual([{ key: 'price', order: 'desc' }])
    })

    it('renders procedure and status selectors to the left of search field', async () => {
      mockOps.value = {
        customsProcedures: [
          { value: 1, charCode: '01', name: 'Возврат' },
          { value: 10, charCode: 'ЭК10', name: 'Экспорт' },
          { value: 31, charCode: 'ЭК31', name: 'Реэкспорт' },
          { value: 40, charCode: 'ИМ40', name: 'Импорт' }
        ],
        transportationTypes: []
      }

      const wrapper = mount(RegistersList, {
        global: {
          stubs: vuetifyStubs
        }
      })

      await flushPromises()

      const filters = wrapper.find('.registers-filter-row')
      expect(wrapper.findComponent(ResponsiveFilterBar).exists()).toBe(true)
      expect(filters.attributes('aria-label')).toBe('Фильтры реестров')
      const selectors = filters.findAll('[data-testid="v-select"]')
      expect(selectors).toHaveLength(2)
      expect(filters.find('[data-testid="v-text-field"]').exists()).toBe(true)
      expect(filters.element.children[0]).toBe(selectors[0].element)
      expect(filters.element.children[1]).toBe(selectors[1].element)
      expect(wrapper.vm.procedureFilterItems).toEqual([
        { title: 'Все', value: 'all' },
        { title: 'ЭК10 Экспорт', value: 10 },
        { title: 'ЭК31 Реэкспорт', value: 31 },
        { title: 'ИМ40 Импорт', value: 40 }
      ])
      expect(wrapper.vm.statusFilterItems).toEqual([
        {
          id: REGISTER_STATUS_FILTER_ALL,
          title: 'Все',
          icon: REGISTER_STATUS_FILTER_ALL_ICON,
          bkColor: '#EEF2F6',
          fgColor: '#495057'
        },
        {
          id: REGISTER_STATUS_FILTER_IN_PROGRESS,
          title: 'В работе',
          icon: REGISTER_STATUS_FILTER_IN_PROGRESS_ICON,
          bkColor: '#E7F1FF',
          fgColor: '#0D6EFD'
        },
        {
          id: 2,
          title: 'Register Status 2',
          icon: null,
          bkColor: null,
          fgColor: null
        },
        {
          id: 5,
          title: 'Register Status 5',
          icon: null,
          bkColor: null,
          fgColor: null
        }
      ])
      expect(filters.findComponent(RegisterStatusSelect).props('items')).toEqual(
        wrapper.vm.statusFilterItems
      )
      expect(wrapper.vm.localStatus).toBe(REGISTER_STATUS_FILTER_IN_PROGRESS)
    })

    it('syncs selected procedure and reloads paperwork registers', async () => {
      vi.useFakeTimers()
      getAll.mockResolvedValue()
      let wrapper
      try {
        wrapper = mount(RegistersList, {
          global: {
            stubs: {
              ...vuetifyStubs,
              'v-select': {
                name: 'v-select',
                props: ['modelValue', 'items'],
                emits: ['update:modelValue'],
                template: '<select data-testid="v-select" :value="modelValue"></select>'
              }
            }
          }
        })

        await flushPromises()
        getAll.mockClear()

        const procedureSelect = wrapper.findComponent({ name: 'v-select' })
        procedureSelect.vm.$emit('update:modelValue', 10)
        await wrapper.vm.$nextTick()

        expect(mockPaperworkRegistersProcedure.value).toBe(10)
        expect(getAll).not.toHaveBeenCalled()

        vi.advanceTimersByTime(300)
        await flushPromises()

        expect(getAll).toHaveBeenCalledWith({ mode: OP_MODE_PAPERWORK })
      } finally {
        wrapper?.unmount()
        vi.useRealTimers()
      }
    })

    it('syncs selected status and reloads paperwork registers', async () => {
      vi.useFakeTimers()
      getAll.mockResolvedValue()
      let wrapper
      try {
        wrapper = mount(RegistersList, {
          global: {
            stubs: {
              ...vuetifyStubs,
              'v-select': {
                name: 'v-select',
                props: ['modelValue', 'items'],
                emits: ['update:modelValue'],
                template: '<select data-testid="v-select" :value="modelValue"></select>'
              }
            }
          }
        })

        await flushPromises()
        getAll.mockClear()

        const statusSelect = wrapper.findAllComponents({ name: 'v-select' })[1]
        statusSelect.vm.$emit('update:modelValue', 5)
        await wrapper.vm.$nextTick()

        expect(mockPaperworkRegistersStatus.value).toBe(5)
        expect(getAll).not.toHaveBeenCalled()

        vi.advanceTimersByTime(300)
        await flushPromises()

        expect(getAll).toHaveBeenCalledWith({ mode: OP_MODE_PAPERWORK })
      } finally {
        wrapper?.unmount()
        vi.useRealTimers()
      }
    })

    it('passes parcel status dialog close events back into local state', async () => {
      mockItems.value = [{ id: 1, registerType: OZON_COMPANY_ID }]
      const wrapper = mount(RegistersList, {
        global: {
          stubs: vuetifyStubs
        }
      })

      await flushPromises()
      wrapper.vm.openParcelStatusBulkDialog(1)
      await wrapper.vm.$nextTick()

      const dialog = wrapper.findComponent({ name: 'ParcelStatusBulkChangeDialog' })
      dialog.vm.$emit('update:show', false)
      await wrapper.vm.$nextTick()

      expect(wrapper.vm.showParcelStatusBulkDialog).toBe(false)
    })

    it('runs customs charge calculation and resets running state', async () => {
      calculateCustomsChargesFn.mockResolvedValue()
      const wrapper = mount(RegistersList, {
        global: {
          stubs: vuetifyStubs
        }
      })

      await flushPromises()
      const item = { id: 10 }

      await wrapper.vm.runCalculateCustomsCharges(item)

      expect(calculateCustomsChargesFn).toHaveBeenCalledWith(10)
      expect(wrapper.vm.runningAction).toBe(false)
    })

    it('opens parcel status bulk dialog and refreshes after dialog updates', async () => {
      mockItems.value = [{ id: 1, registerType: OZON_COMPANY_ID }]
      mockIsSrLogistPlus.value = true
      getAll.mockResolvedValue()

      const wrapper = mount(RegistersList, {
        global: {
          stubs: vuetifyStubs
        }
      })

      await flushPromises()
      const actionButtons = wrapper.findAllComponents(ActionButton)
      expect(wrapper.findComponent({ name: 'PageAlertRegion' }).exists()).toBe(true)
      const bulkButton = actionButtons.find(
        (button) => button.props('tooltipText') === 'Выбрать посылки и изменить статус'
      )

      await bulkButton.find('button').trigger('click')
      await wrapper.vm.$nextTick()

      const dialog = wrapper.find('[data-testid="parcel-status-bulk-dialog"]')
      expect(dialog.attributes('data-show')).toBe('true')
      expect(dialog.attributes('data-register-id')).toBe('1')
      expect(dialog.attributes('data-register-type')).toBe(String(OZON_COMPANY_ID))
      expect(wrapper.findComponent({ name: 'PageAlertRegion' }).exists()).toBe(false)

      await wrapper.find('[data-testid="parcel-status-bulk-dialog-updated"]').trigger('click')
      await flushPromises()

      expect(getAll).toHaveBeenCalledWith({ mode: OP_MODE_PAPERWORK })
    })

  })

  describe('component lifecycle', () => {
    it('cleans up polling on unmount', () => {
      const wrapper = mount(RegistersList, {
        global: {
          stubs: vuetifyStubs
        }
      })

      expect(lastRegisterActions).toBeTruthy()
      const stopSpy = lastRegisterActions.stopPolling

      // Unmount component
      wrapper.unmount()

      expect(stopSpy).toHaveBeenCalled()
    })
  })
})
