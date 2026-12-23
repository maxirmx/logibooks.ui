vi.mock('@/composables/useAppConfirm.js', () => ({ useAppConfirm: () => vi.fn().mockResolvedValue(false) }))
import { setActivePinia, createPinia } from 'pinia'
/* @vitest-environment jsdom */
// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref, reactive } from 'vue'
import OzonParcelsList from '@/lists/OzonParcels_List.vue'
import WbrParcelsList from '@/lists/WbrParcels_List.vue'
import WbrNParcelsList from '@/lists/WbrNParcels_List.vue'
import GtcParcelsList from '@/lists/GtcParcels_List.vue'
import { CUSTOMS_PROCEDURE_IMPORT, CUSTOMS_PROCEDURE_REEXPORT, CUSTOMS_PROCEDURE_REIMPORT } from '@/helpers/customs.procedure.helpers.js'
import { getRowPropsForParcel } from '@/helpers/parcels.list.helpers.js'
import { vuetifyStubs, resolveAll } from './helpers/test-utils.js'

vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: vi.fn(),
    back: vi.fn()
  }),
  useRoute: () => ({
    query: {}
  })
}))

const stores = {}
let registerHeaderActionsMock
const loadParcelsMock = vi.fn()
const useParcelMultiSelectMock = vi.fn(() => ({
  selectedParcelIds: ref(new Set()),
  lastClickedId: ref(null),
  selectedItems: ref([]),
  handleRowClick: vi.fn(),
  handleRowContextMenu: vi.fn(),
  updateSelectedParcelIds: vi.fn(),
  scrollToSelectedItem: vi.fn(),
  getRowProps: vi.fn(() => ({ class: '' })),
  stop: vi.fn()
}))

function createRegisterHeaderActionsMock() {
  return {
    validationState: reactive({ show: false, operation: null, total: 0, processed: 0 }),
    progressPercent: ref(0),
    actionDialog: reactive({ show: false, title: '' }),
    xmlDialog: reactive({ cancellable: false }),
    generalActionsDisabled: ref(false),
    validateRegisterSw: vi.fn(),
    validateRegisterSwEx: vi.fn(),
    validateRegisterFc: vi.fn(),
    lookupFeacnCodes: vi.fn(),
    lookupFeacnCodesEx: vi.fn(),
    exportAllXmlOrdinary: vi.fn(),
    exportAllXmlExcise: vi.fn(),
    exportAllXmlNotifications: vi.fn(),
    freezeCheckStatus: vi.fn().mockResolvedValue(true),
    freezeTnVedOrder: vi.fn().mockResolvedValue(),
    checkPassports: vi.fn().mockResolvedValue(),
    finishPassportCheck: vi.fn().mockResolvedValue(),
    refreshCustomsChargeDetails: vi.fn().mockResolvedValue(undefined),
    calculateCustomsCharges: vi.fn().mockResolvedValue(),
    downloadRegister: vi.fn(),
    downloadAdditionalRestrictions: vi.fn(),
    downloadPackingList: vi.fn(),
    downloadTechdoc: vi.fn(),
    cancelValidation: vi.fn(),
    stop: vi.fn()
  }
}

function setupStores() {
  stores.parcels = {
    items: ref([]),
    loading: ref(false),
    error: ref(null),
    totalCount: ref(0),
    paperworkListKey: (registerId, boxId, page = stores.auth.parcels_page.value) =>
      JSON.stringify([registerId, boxId, page]),
    updateTnVedFromList: vi.fn()
  }

  stores.registers = {
    item: {
      id: 1,
      fileName: 'register.xlsx',
      invoiceNumber: 'INV-1',
      dealNumber: 'D-1',
      customsProcedureCode: CUSTOMS_PROCEDURE_IMPORT
    },
    ops: {
      customsProcedures: [
        {
          value: CUSTOMS_PROCEDURE_IMPORT,
          charCode: 'ИМ40',
          name: 'Импорт',
          isRe: false,
          isExport: false
        }
      ],
      transportationTypes: [],
      passportCheckStatuses: [
        { value: 0, name: 'Не проверен' },
        { value: 6, name: 'Нет паспортных данных' },
        { value: 20, name: 'Проверен' },
        { value: 21, name: 'Есть паспортные данные' }
      ]
    },
    getById: vi.fn().mockResolvedValue(),
    generate: vi.fn(),
    download: vi.fn(),
    validate: vi.fn(),
    getValidationProgress: vi.fn(),
    cancelValidation: vi.fn(),
    lookupFeacnCodes: vi.fn(),
    getLookupFeacnCodesProgress: vi.fn(),
    cancelLookupFeacnCodes: vi.fn(),
    getAll: vi.fn(),
    ensureOpsLoaded: vi.fn().mockResolvedValue(),
    getTransportationDocument: vi.fn(() => 'Документ')
  }

  stores.parcelStatuses = {
    ensureLoaded: vi.fn().mockResolvedValue(),
    parcelStatuses: [],
    getStatusTitle: vi.fn((id) => `Status ${id}`)
  }

  stores.customsProcedures = {
    procedures: ref([{ id: 1, code: 10 }]),
    ensureLoaded: vi.fn().mockResolvedValue()
  }

  stores.parcelCheckStatuses = {
    ensureLoaded: vi.fn().mockResolvedValue(),
    statuses: [],
    getStatusTitle: vi.fn(() => 'Status')
  }

  stores.keyWords = {
    ensureLoaded: vi.fn().mockResolvedValue(),
    keyWords: []
  }

  stores.stopWords = {
    ensureLoaded: vi.fn().mockResolvedValue(),
    stopWords: []
  }

  stores.feacnOrders = {
    ensureLoaded: vi.fn().mockResolvedValue(),
    orders: []
  }

  stores.countries = {
    ensureLoaded: vi.fn().mockResolvedValue(),
    countries: [],
    getCountryAlpha2: vi.fn(() => 'RU')
  }

  stores.auth = {
    parcels_per_page: ref(100),
    parcels_sort_by: ref([]),
    parcels_page: ref(1),
    parcels_status: ref(null),
    parcels_check_status_sw: ref(null),
    parcels_check_status_fc: ref(null),
    parcels_passport_check_status: ref(null),
    parcels_hide_legacy_restrictions: ref(false),
    parcels_tnved: ref(''),
    parcels_number: ref(''),
    parcels_product_name: ref(''),
    selectedParcelId: ref(null),
    isSrLogistPlus: ref(true),
    isShiftLeadPlus: ref(true)
  }

  stores.alert = {
    alert: ref(null),
    clear: vi.fn(),
    error: vi.fn(),
    success: vi.fn()
  }
}

vi.mock('pinia', async () => {
  const actual = await vi.importActual('pinia')
  const actualStoreToRefs = actual.storeToRefs
  return {
    ...actual,
    storeToRefs: (store) => {
      switch (store) {
        case stores.parcels:
          return {
            items: stores.parcels.items,
            loading: stores.parcels.loading,
            error: stores.parcels.error,
            totalCount: stores.parcels.totalCount
          }
        case stores.auth:
          return {
            parcels_per_page: stores.auth.parcels_per_page,
            parcels_sort_by: stores.auth.parcels_sort_by,
            parcels_page: stores.auth.parcels_page,
            parcels_status: stores.auth.parcels_status,
            parcels_check_status_sw: stores.auth.parcels_check_status_sw,
            parcels_check_status_fc: stores.auth.parcels_check_status_fc,
            parcels_passport_check_status: stores.auth.parcels_passport_check_status,
            parcels_hide_legacy_restrictions: stores.auth.parcels_hide_legacy_restrictions,
            parcels_tnved: stores.auth.parcels_tnved,
            parcels_number: stores.auth.parcels_number,
            parcels_product_name: stores.auth.parcels_product_name,
            selectedParcelId: stores.auth.selectedParcelId,
            isSrLogistPlus: stores.auth.isSrLogistPlus,
            isShiftLeadPlus: stores.auth.isShiftLeadPlus
          }
        case stores.alert:
          return { alert: stores.alert.alert }
        default:
          return actualStoreToRefs(store)
      }
    }
  }
})

vi.mock('@/stores/parcels.store.js', () => ({
  useParcelsStore: () => stores.parcels
}))

vi.mock('@/stores/registers.store.js', () => ({
  useRegistersStore: () => stores.registers
}))

vi.mock('@/stores/parcel.statuses.store.js', () => ({
  useParcelStatusesStore: () => stores.parcelStatuses
}))

vi.mock('@/stores/key.words.store.js', () => ({
  useKeyWordsStore: () => stores.keyWords
}))

vi.mock('@/stores/stop.words.store.js', () => ({
  useStopWordsStore: () => stores.stopWords
}))

vi.mock('@/stores/feacn.orders.store.js', () => ({
  useFeacnOrdersStore: () => stores.feacnOrders
}))

vi.mock('@/stores/countries.store.js', () => ({
  useCountriesStore: () => stores.countries
}))

vi.mock('@/stores/auth.store.js', () => ({
  useAuthStore: () => stores.auth
}))

vi.mock('@/stores/alert.store.js', () => ({
  useAlertStore: () => stores.alert
}))

vi.mock('@/helpers/register.actions.js', async (importOriginal) => ({
  ...(await importOriginal()),
  useRegisterHeaderActions: vi.fn(() => registerHeaderActionsMock)
}))

vi.mock('@/composables/useParcelMultiSelect.js', () => ({
  useParcelMultiSelect: (...args) => useParcelMultiSelectMock(...args)
}))

vi.mock('@/helpers/parcels.list.helpers.js', async (importOriginal) => ({
  ...(await importOriginal()),
  navigateToEditParcel: vi.fn(),
  validateParcelData: vi.fn(),
  getRowPropsForParcel: vi.fn(() => ({ class: '' })),
  generateRegisterName: vi.fn(() => 'Реестр'),
  getFrozenOrderSortDir: vi.fn((sortBy) => {
    const entry = sortBy?.[0]
    return entry?.key === 'frozenOrder' ? entry.order : null
  }),
  getFeacnCodesForKeywords: vi.fn(() => []),
  formatPassport: vi.fn((item) =>
    [
      item.passportSeries,
      item.passportNumber,
      item.passportIssuedBy ? `выдан ${item.passportIssuedBy}` : null,
      item.passportIssueDate ? '01.01.2020' : null
    ]
      .filter(Boolean)
      .join(' ')
  ),
  formatCustomsCharge: vi.fn(() => ''),
  loadParcels: vi.fn((...args) => {
    loadParcelsMock(...args)
    return Promise.resolve()
  })
}))

vi.mock('@/helpers/url.helpers.js', () => ({
  ensureHttps: (url) => url
}))

vi.mock('@/router', () => ({
  default: { push: vi.fn(), replace: vi.fn() }
}))

vi.mock('@/components/ActionButton.vue', () => ({
  default: {
    name: 'ActionButton',
    props: ['item', 'icon', 'tooltipText', 'disabled'],
    emits: ['click'],
    template:
      '<button class="action-button-stub" :data-icon="icon" :disabled="disabled" @click="$emit(\'click\', item)"></button>'
  }
}))

vi.mock('@/components/ClickableCell.vue', () => ({
  default: {
    name: 'ClickableCell',
    props: ['item', 'displayValue', 'cellClass'],
    template: '<div class="clickable-cell-stub"><slot>{{ displayValue }}</slot></div>'
  }
}))

vi.mock('@/components/FeacnCodeSelector.vue', () => ({
  default: {
    name: 'FeacnCodeSelector',
    inject: ['selectTnVed'],
    props: ['item'],
    template: '<button class="feacn-selector-stub" @click="selectTnVed(item, \'2222222222\')"></button>'
  }
}))

vi.mock('@/components/FeacnCodeCurrent.vue', () => ({
  default: { name: 'FeacnCodeCurrent', template: '<div class="feacn-current-stub"></div>' }
}))

vi.mock('@/components/ParcelNumberExt.vue', () => ({
  default: {
    name: 'ParcelNumberExt',
    props: ['item', 'fieldName'],
    emits: ['click', 'fellows'],
    template: '<button class="parcel-number-ext-stub" @click="$emit(\'click\', item)"></button>'
  }
}))

vi.mock('@/l2/AssignTnvedDialog.vue', () => ({
  default: { name: 'AssignTnvedDialog', template: '<div class="assign-tnved-dialog-stub"></div>' }
}))

vi.mock('@/l2/ParcelStatusBulkChangeDialog.vue', () => ({
  default: {
    name: 'ParcelStatusBulkChangeDialog',
    props: ['show', 'registerId', 'register', 'statusOptions', 'disabled'],
    template:
      '<div class="parcel-status-bulk-dialog-stub" :data-show="String(show)" :data-register-id="registerId" :data-register-type="register?.registerType"></div>'
  }
}))

beforeEach(() => {
  setActivePinia(createPinia())
  vi.clearAllMocks()
  setupStores()
  loadParcelsMock.mockClear()
  registerHeaderActionsMock = createRegisterHeaderActionsMock()
})

describe.each([
  ['OzonParcels_List', OzonParcelsList],
  ['WbrParcels_List', WbrParcelsList],
  ['WbrNParcels_List', WbrNParcelsList],
  ['GtcParcels_List', GtcParcelsList]
])('%s header actions', (name, Component) => {
  it.each([
    [CUSTOMS_PROCEDURE_REIMPORT, 'previousDTagComment', 'Предшествующий ДТЭГ'],
    [CUSTOMS_PROCEDURE_REEXPORT, 'previousDo1Number', 'Номер ДО1 10002010/301026/0000011']
  ])('shows the previous document for procedure %s', async (procedure, key, text) => {
    stores.parcels.items.value = [
      { id: 1, checkStatus: 0, previousDTagComment: 'Предшествующий ДТЭГ', previousDo1Number: '10002010/301026/0000011' },
      { id: 2, checkStatus: 0, previousDo1Number: null }
    ]
    stores.registers.item.customsProcedureCode = procedure
    stores.registers.ops.customsProcedures = [{ value: procedure, isRe: true }]
    const wrapper = mount(Component, {
      props: { registerId: 4 },
      global: { stubs: vuetifyStubs }
    })
    await resolveAll()

    const headerKeys = wrapper.vm.headers.map((header) => header.key)
    expect(headerKeys.filter(name => name.startsWith('previous'))).toEqual([key])
    const rows = wrapper.findAll('.v-data-table-row')
    expect(rows[0].findAll('.v-data-table-cell').at(-1).text()).toBe(text)
    expect(rows[1].findAll('.v-data-table-cell').at(-1).text()).toBe('')
    expect(headerKeys).not.toContain('feacnLookup')
    wrapper.unmount()
  })

  it('wires a suggested code to the inline update and uses its returned page', async () => {
    const registerId = 12
    const boxId = Component === GtcParcelsList ? 5 : null
    stores.parcels.items.value = [{ id: 31, registerId, tnVed: '1111111111', checkStatus: 0 }]
    stores.parcels.totalCount.value = 300
    stores.auth.parcels_page.value = 3
    stores.parcels.updateTnVedFromList.mockImplementationOnce(async (_id, _code, { applyPage }) => {
      applyPage(2)
      return 'applied'
    }).mockResolvedValueOnce('refresh')

    const wrapper = mount(Component, {
      props: { registerId, ...(boxId ? { boxId } : {}) },
      global: { stubs: vuetifyStubs }
    })
    await resolveAll()
    loadParcelsMock.mockClear()
    await wrapper.get('.feacn-selector-stub').trigger('click')
    await resolveAll()

    expect(stores.parcels.updateTnVedFromList).toHaveBeenCalledExactlyOnceWith(31, '2222222222',
      expect.objectContaining({ registerId }))
    expect(stores.parcels.updateTnVedFromList.mock.lastCall[2].getBoxId()).toBe(boxId)
    expect(stores.auth.parcels_page.value).toBe(2)
    expect(loadParcelsMock).not.toHaveBeenCalled()

    await wrapper.get('.feacn-selector-stub').trigger('click')
    await resolveAll()
    expect(loadParcelsMock).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('refreshes explicitly when the restriction filter is already enabled', async () => {
    stores.auth.parcels_hide_legacy_restrictions.value = true
    const wrapper = mount(Component, {
      props: { registerId: 14 },
      global: { stubs: vuetifyStubs }
    })

    await resolveAll()
    loadParcelsMock.mockClear()
    stores.registers.getById.mockClear()

    await wrapper.vm.freezeCheckStatusAndRefetch()

    expect(stores.registers.getById).toHaveBeenCalledWith(14)
    expect(loadParcelsMock).toHaveBeenCalledTimes(1)
  })

  it('shows passport verification controls and indicator for import SrLogistPlus users', async () => {
    stores.parcels.items.value = [
      {
        id: 21,
        postingNumber: 'POST-21',
        shk: 'SHK-21',
        passportSeries: 'AA',
        passportNumber: '123456',
        passportIssuedBy: 'ОВД',
        passportIssueDate: '2020-01-01',
        passportCheckStatus: 21,
        checkStatus: 0
      }
    ]

    const wrapper = mount(Component, {
      props: { registerId: 21 },
      global: { stubs: vuetifyStubs }
    })

    await resolveAll()

    const passportAction = wrapper
      .findAll('.header-actions .action-button-stub')
      .find((button) => button.attributes('data-icon') === 'fa-solid fa-passport')
    expect(passportAction).toBeTruthy()

    await passportAction.trigger('click')
    const presenceCheck = wrapper.findAll('.action-button-2l__menu-item')[0]
    expect(presenceCheck.text()).toBe('Проверить наличие паспортных данных')
    expect(presenceCheck.get('.action-button-2l__menu-icon--yellow').exists()).toBe(true)
    await presenceCheck.trigger('click')
    await resolveAll()
    expect(registerHeaderActionsMock.checkPassports).toHaveBeenNthCalledWith(1, false)

    await passportAction.trigger('click')
    const startPassportCheck = wrapper
      .findAll('.action-button-2l__menu-item')
      .find((button) => button.text() === 'Проверить паспорта')
    expect(startPassportCheck).toBeTruthy()
    await startPassportCheck.trigger('click')
    expect(registerHeaderActionsMock.checkPassports).toHaveBeenNthCalledWith(2)

    const filterSelectors = wrapper.findComponent({ name: 'ParcelFilterSelectors' })
    expect(filterSelectors.props('showPassportCheckStatus')).toBe(true)
    expect(filterSelectors.props('passportCheckStatusOptions')).toEqual([
      { value: null, title: 'Все' },
      { value: 'problems', title: 'С проблемами' },
      { value: 0, title: 'Не проверен' },
      { value: 6, title: 'Нет паспортных данных' },
      { value: 20, title: 'Проверен' },
      { value: 21, title: 'Есть паспортные данные' }
    ])
    const icon = wrapper.get('[data-testid="passport-check-status-icon"]')
    expect(icon.attributes('data-icon')).toBe('fa-solid fa-circle-check')
    expect(icon.classes()).toContain('passport-check-status__icon--color-presence-only')
    expect(icon.attributes('aria-label')).toBe('Есть паспортные данные')
    expect(wrapper.text()).toContain('123456')

    const issueItem = {
      ...stores.parcels.items.value[0],
      passportCheckStatus: 6
    }
    const visibleMultiSelectOptions = useParcelMultiSelectMock.mock.calls.at(-1)[0]
    getRowPropsForParcel.mockClear()

    expect(visibleMultiSelectOptions.getBaseRowClass({ item: issueItem })).toBe('')
    expect(getRowPropsForParcel).toHaveBeenCalledWith({ item: issueItem }, true)

    wrapper.unmount()
    stores.registers.item.customsProcedureCode = null

    const hiddenWrapper = mount(Component, {
      props: { registerId: 22 },
      global: { stubs: vuetifyStubs }
    })

    await resolveAll()

    const hiddenMultiSelectOptions = useParcelMultiSelectMock.mock.calls.at(-1)[0]
    getRowPropsForParcel.mockClear()

    expect(hiddenMultiSelectOptions.getBaseRowClass({ item: issueItem })).toBe('')
    expect(getRowPropsForParcel).toHaveBeenCalledWith({ item: issueItem }, false)

    hiddenWrapper.unmount()
  })
})

describe.each([
  ['OzonParcels_List', OzonParcelsList],
  ['WbrParcels_List', WbrParcelsList],
  ['GtcParcels_List', GtcParcelsList]
])('%s header actions', (name, Component) => {
  it('refetches parcels after freeze only when frozenOrder sorting is active', async () => {
    const wrapper = mount(Component, {
      props: { registerId: 13 },
      global: { stubs: vuetifyStubs }
    })

    await resolveAll()
    loadParcelsMock.mockClear()
    registerHeaderActionsMock.freezeTnVedOrder.mockClear()

    stores.auth.parcels_sort_by.value = []
    await resolveAll()
    const callsBeforeWithoutSort = loadParcelsMock.mock.calls.length
    await wrapper.vm.freezeTnVedOrderAndRefetch()
    expect(registerHeaderActionsMock.freezeTnVedOrder).toHaveBeenCalledTimes(1)
    expect(loadParcelsMock.mock.calls.length).toBe(callsBeforeWithoutSort)

    stores.auth.parcels_sort_by.value = [{ key: 'frozenOrder', order: 'asc' }]
    await resolveAll()
    const callsBeforeWithSort = loadParcelsMock.mock.calls.length
    await wrapper.vm.freezeTnVedOrderAndRefetch()
    expect(registerHeaderActionsMock.freezeTnVedOrder).toHaveBeenCalledTimes(2)
    expect(loadParcelsMock.mock.calls.length).toBe(callsBeforeWithSort + 1)
  })
})

describe.each([
  ['OzonParcels_List', OzonParcelsList]
])('%s header actions', (name, Component) => {
  it('does not change filters or refresh after a failed check status freeze', async () => {
    registerHeaderActionsMock.freezeCheckStatus.mockResolvedValueOnce(false)
    const wrapper = mount(Component, {
      props: { registerId: 14 },
      global: { stubs: vuetifyStubs }
    })

    await resolveAll()
    loadParcelsMock.mockClear()
    stores.registers.getById.mockClear()

    await wrapper.vm.freezeCheckStatusAndRefetch()
    await resolveAll()

    expect(stores.auth.parcels_hide_legacy_restrictions.value).toBe(false)
    expect(stores.registers.getById).not.toHaveBeenCalled()
    expect(loadParcelsMock).not.toHaveBeenCalled()
  })
})
