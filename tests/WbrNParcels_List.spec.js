import { setActivePinia, createPinia } from 'pinia'
/* @vitest-environment jsdom */
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks UI application

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { expectParcelReadOnlyNotice } from './helpers/parcelReadOnlyNotice.js'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { vuetifyStubs, resolveAll } from './helpers/test-utils.js'
import { CheckStatusCode, FCCheckStatus, SWCheckStatus } from '@/helpers/check.status.code.js'
import {
  CUSTOMS_PROCEDURE_EXPORT,
  CUSTOMS_PROCEDURE_IMPORT,
  CUSTOMS_PROCEDURE_REIMPORT
} from '@/helpers/customs.procedure.helpers.js'
import { OP_MODE_PAPERWORK } from '@/helpers/op.mode.js'

vi.mock('@/composables/useAppConfirm.js', () => ({ useAppConfirm: () => vi.fn().mockResolvedValue(false) }))

let WbrNParcelsList
let WbrParcelsList

const loadParcels = vi.fn().mockResolvedValue()
const navigateToEditParcel = vi.fn()
const handleFellowsClick = vi.fn()
const triggerLoad = vi.fn()
const stopFilterSync = vi.fn()
const restoreSelectedParcelIdSnapshot = vi.fn()
const stopRegisterHeaderActions = vi.fn()
const stopMultiSelect = vi.fn()
const updateSelectedParcelIds = vi.fn()
const scrollToSelectedItem = vi.fn()
const handleRowClick = vi.fn()
const handleRowContextMenu = vi.fn()
let parcelMultiSelectOptions = null

const mockItems = ref([])
const mockLoading = ref(false)
const mockTotalCount = ref(1)
const mockParcelError = ref(null)
const mockAlert = ref(null)

const parcelsPerPage = ref(10)
const parcelsSortBy = ref([])
const parcelsPage = ref(1)
const parcelsStatus = ref(null)
const parcelsCheckStatusSw = ref(null)
const parcelsCheckStatusFc = ref(null)
const parcelsPassportCheckStatus = ref(null)
const parcelsHideLegacyRestrictions = ref(false)
const parcelsTnved = ref('')
const parcelsNumber = ref('')
const parcelsProductName = ref('')
const selectedParcelId = ref(null)
const selectedParcelIds = ref(new Set([10, 11]))
const lastClickedId = ref(null)
const authIsAdmin = ref(false)
const fetchCompanyList = vi.fn()
vi.mock('@/stores/companies.store.js', () => ({ useCompaniesStore: () => ({ fetchList: fetchCompanyList }) }))
const authIsSrLogistPlus = ref(true)

const registerItem = {
  id: 7,
  fileName: 'wbrn.xlsx',
  dealNumber: 'D-7',
  customsProcedureCode: 1,
  registerType: 2097154,
  customsFee: 689,
  customsDuty: 750
}
const registerOps = {
  customsProcedures: [
    { value: 1, isRe: false },
    { value: CUSTOMS_PROCEDURE_REIMPORT, isRe: true },
    { value: CUSTOMS_PROCEDURE_IMPORT, isRe: false },
    { value: CUSTOMS_PROCEDURE_EXPORT, isRe: false }
  ],
  transportationTypes: [],
  passportCheckStatuses: [
    { value: 0, name: 'Не проверен' },
    { value: 5, name: 'Ошибка проверки' },
    { value: 20, name: 'Проверен' }
  ]
}
const startWbSync = vi.fn().mockResolvedValue({ simulation: true, finished: true, result: { simulation: true, total: 0, processed: 0, simulated: 0, skipped: 0, rejected: 0, conflicts: 0 } })
const getWbSync = vi.fn()
const startReconciliation = vi.fn().mockResolvedValue({ id: 'op' })
const getReconciliation = vi.fn()
const updateWeightsFromFile = vi.fn()
const refreshDerived = vi.fn().mockResolvedValue(undefined)
const getRegisterById = vi.fn().mockResolvedValue()
const ensureOpsLoaded = vi.fn().mockResolvedValue()

const parcelStatuses = [
  { id: 5, title: 'На проверке' },
  { id: 8, title: 'Выпущена' }
]
const ensureParcelStatusesLoaded = vi.fn().mockResolvedValue()
const ensureStopWordsLoaded = vi.fn().mockResolvedValue()
const ensureKeyWordsLoaded = vi.fn().mockResolvedValue()
const ensureFeacnOrdersLoaded = vi.fn().mockResolvedValue()
const bulkAssignTnved = vi.fn().mockResolvedValue()
const alertError = vi.fn()
const alertSuccess = vi.fn()
const alertDismiss = vi.fn()

const headerActions = {
  validateRegisterSw: vi.fn(),
  validateRegisterSwEx: vi.fn(),
  validateRegisterFc: vi.fn(),
  lookupFeacnCodes: vi.fn(),
  lookupFeacnCodesEx: vi.fn(),
  exportAllXmlOrdinary: vi.fn(),
  exportAllXmlExcise: vi.fn(),
  exportAllXmlNotifications: vi.fn(),
  downloadRegister: vi.fn(),
  downloadAdditionalRestrictions: vi.fn(),
  downloadPackingList: vi.fn(),
  downloadTajikistanManifest: vi.fn(),
  downloadTechdoc: vi.fn(),
  freezeCheckStatus: vi.fn().mockResolvedValue(true),
  freezeTnVedOrder: vi.fn().mockResolvedValue(),
  refreshCustomsChargeDetails: vi.fn().mockResolvedValue(undefined),
  calculateCustomsCharges: vi.fn().mockResolvedValue(),
  checkPassports: vi.fn().mockResolvedValue(),
  finishPassportCheck: vi.fn().mockResolvedValue(),
  cancelValidation: vi.fn()
}

let routeQuery = {}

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

vi.mock('vue-router', async () => {
  const actual = await vi.importActual('vue-router')
  return {
    ...actual,
    useRoute: () => ({ query: routeQuery })
  }
})

vi.mock('@/router', () => ({
  default: {
    push: vi.fn(),
    replace: vi.fn()
  }
}))

vi.mock('@/helpers/parcels.list.helpers.js', async () => {
  const actual = await vi.importActual('@/helpers/parcels.list.helpers.js')
  return {
    ...actual,
    loadParcels,
    navigateToEditParcel,
    filterGenericTemplateHeadersForParcel: (headers) =>
      headers.filter(
        (header) =>
          ![
            'frozenOrder',
            'checkStatus',
            'tnVed',
            'feacnLookup',
            'productLink',
            'weightKg',
            'quantity',
            'unitPrice',
            'shk',
            'statusId',
            'dTag',
            'customsFee',
            'customsDuty',
            'passportNumber',
            'previousDo1Number'
          ].includes(header.key)
      ),
    getFrozenOrderSortDir: (sortBy) =>
      sortBy?.find((item) => item.key === 'frozenOrder')?.order ?? null
  }
})

vi.mock('@/helpers/parcel.number.ext.helpers.js', () => ({
  handleFellowsClick
}))

vi.mock('@/helpers/register.actions.js', async (importOriginal) => ({
  ...(await importOriginal()),
  useRegisterHeaderActions: () => ({
    validationState: ref(null),
    progressPercent: ref(0),
    actionDialog: ref({ open: false }),
    xmlDialog: { cancellable: false },
    generalActionsDisabled: ref(false),
    ...headerActions,
    stop: stopRegisterHeaderActions
  })
}))

vi.mock('@/composables/useDebouncedFilterSync.js', () => ({
  useDebouncedFilterSync: () => ({
    triggerLoad,
    stop: stopFilterSync
  })
}))

vi.mock('@/composables/useParcelSelectionRestore.js', () => ({
  useParcelSelectionRestore: () => ({
    restoreSelectedParcelIdSnapshot
  })
}))

vi.mock('@/composables/useParcelMultiSelect.js', () => ({
  useParcelMultiSelect: (options) => {
    parcelMultiSelectOptions = options
    return {
      selectedParcelIds,
      lastClickedId,
      handleRowClick,
      handleRowContextMenu,
      updateSelectedParcelIds,
      scrollToSelectedItem,
      getRowProps: (data) => ({
        class: data?.item?.id === selectedParcelId.value ? 'selected-parcel-row' : ''
      }),
      stop: stopMultiSelect
    }
  }
}))

vi.mock('@/stores/parcels.store.js', () => ({
  useParcelsStore: () => ({
    items: mockItems,
    loading: mockLoading,
    totalCount: mockTotalCount,
    error: mockParcelError,
    bulkAssignTnved
  })
}))

vi.mock('@/stores/registers.store.js', () => ({
  useRegistersStore: () => ({
    item: registerItem,
    ops: registerOps,
    getById: getRegisterById,
    refreshDerived,
    updateWeightsFromFile,
    getWeightUpdateProgress: async () => ({ handleId: 'op', finished: true, phase: 'completed', result: { success: true } }),
    startReconciliation,
    startWbSync,
    getWbSync,
    getReconciliation,
    ensureOpsLoaded,
    getTransportationDocument: vi.fn(() => 'CMR')
  })
}))

vi.mock('@/stores/parcel.statuses.store.js', () => ({
  useParcelStatusesStore: () => ({
    parcelStatuses,
    ensureLoaded: ensureParcelStatusesLoaded,
    getStatusTitle: vi.fn((id) => `Status ${id}`)
  })
}))

vi.mock('@/stores/stop.words.store.js', () => ({
  useStopWordsStore: () => ({
    ensureLoaded: ensureStopWordsLoaded
  })
}))

vi.mock('@/stores/key.words.store.js', () => ({
  useKeyWordsStore: () => ({
    ensureLoaded: ensureKeyWordsLoaded
  })
}))

vi.mock('@/stores/feacn.orders.store.js', () => ({
  useFeacnOrdersStore: () => ({
    ensureLoaded: ensureFeacnOrdersLoaded
  })
}))

vi.mock('@/stores/countries.store.js', () => ({
  useCountriesStore: () => ({
    ensureLoaded: vi.fn().mockResolvedValue(),
    getCountryAlpha2: vi.fn((code) => code)
  })
}))

vi.mock('@/stores/auth.store.js', () => ({
  useAuthStore: () => ({
    user: { id: 42 },
    parcels_per_page: parcelsPerPage,
    parcels_sort_by: parcelsSortBy,
    parcels_page: parcelsPage,
    parcels_status: parcelsStatus,
    parcels_check_status_sw: parcelsCheckStatusSw,
    parcels_check_status_fc: parcelsCheckStatusFc,
    parcels_passport_check_status: parcelsPassportCheckStatus,
    parcels_hide_legacy_restrictions: parcelsHideLegacyRestrictions,
    parcels_tnved: parcelsTnved,
    parcels_number: parcelsNumber,
    parcels_product_name: parcelsProductName,
    selectedParcelId,
    isShiftLeadPlus: true,
    get isAdmin() { return authIsAdmin.value },
    get isSrLogistPlus() {
      return authIsSrLogistPlus.value
    }
  })
}))

vi.mock('@/stores/alert.store.js', () => ({
  useAlertStore: () => ({
    get alert() {
      return mockAlert.value
    },
    success: alertSuccess,
    info: alertSuccess,
    error: alertError,
    dismiss: alertDismiss
  })
}))

const sampleParcel = {
  id: 10,
  registerId: 7,
  shk: 'SHK-N-1',
  article: '29817781',
  checkStatus: new CheckStatusCode({ fc: FCCheckStatus.NoIssues, sw: SWCheckStatus.NoIssues })
    .value,
  tnVed: '6403999300',
  feacnLookupSuggestions: [{ code: '6403999300', fromKeywords: true, fromHistory: false }],
  productName: 'Wildberries new product',
  productLink: 'www.wildberries.ru/catalog/29817781/detail.aspx',
  productCountryName: 'Китай',
  weightKg: 1.25,
  quantity: 2,
  unitPrice: 19.5,
  currency: 'CNY',
  lastName: 'Ivanov',
  firstName: 'Ivan',
  patronymic: 'Ivanovich',
  recipientCountryName: 'Узбекистан',
  recipientCity: 'Ташкент',
  recipientAddress: 'ул. Навои, 1',
  passportNumber: 'AA1234567',
  passportCheckStatus: 20,
  statusId: 5,
  dTag: 'DT-1',
  customsFee: 689,
  customsDuty: 750,
  previousDTagComment: 'previous comment'
}

const globalStubs = {
  ...vuetifyStubs,
  'v-data-table-server': {
    name: 'v-data-table-server',
    props: [
      'items',
      'headers',
      'loading',
      'itemsLength',
      'itemsPerPage',
      'page',
      'sortBy',
      'itemsPerPageOptions',
      'rowProps'
    ],
    emits: ['update:itemsPerPage', 'update:page', 'update:sortBy', 'click:row', 'contextmenu:row'],
    template: `
      <div class="v-data-table-stub" data-testid="v-data-table">
        <button data-testid="table-update-items-per-page" @click="$emit('update:itemsPerPage', 100)"></button>
        <button data-testid="table-update-page" @click="$emit('update:page', 4)"></button>
        <button data-testid="table-update-sort" @click="$emit('update:sortBy', [{ key: 'shk', order: 'asc' }])"></button>
        <button data-testid="table-click-row" @click="$emit('click:row', {}, { item: items[0] })"></button>
        <button data-testid="table-context-row" @click="$emit('contextmenu:row', {}, { item: items[0] })"></button>
        <div v-for="header in headers" :key="header.key" class="v-data-table-header-cell">
          <slot :name="'header.' + header.key" :column="header">{{ header.title }}</slot>
        </div>
        <div v-for="(item, i) in items" :key="i" class="v-data-table-row">
          <div v-for="header in headers" :key="header.key" class="v-data-table-cell">
            <slot :name="'item.' + header.key" :item="item">{{ item[header.key] }}</slot>
          </div>
        </div>
      </div>
    `
  },
  RegisterHeadingWithStats: {
    props: ['heading'],
    template: '<div data-testid="register-heading">{{ heading }}</div>'
  },
  RegisterHeaderActionsBar: {
    props: ['showPassportCheck', 'showWeightUpdate', 'progressDialogVisible'],
    emits: [
      'update-weights-from-file',
      'validate-sw',
      'validate-sw-ex',
      'validate-fc',
      'lookup',
      'lookup-ex',
      'check-passports',
      'finish-passport-check',
      'export-ordinary',
      'export-excise',
      'export-notifications',
      'download',
      'download-packing-list',
      'download-tajikistan-manifest',
      'download-additional-restrictions',
      'download-techdoc',
      'calculate-customs-charges',
      'bulk-change-parcel-status',
      'freeze-check-status',
      'freeze-tnved-order',
      'close'
    ],
    template: `
      <div data-testid="register-header-actions" :data-show-passport-check="String(showPassportCheck)">
        <button v-if="showWeightUpdate" data-testid="upload-weights" @click="$emit('update-weights-from-file')"></button>
        <slot name="before-reconciliation" />
        <button data-testid="validate-sw" @click="$emit('validate-sw')"></button>
        <button data-testid="validate-sw-ex" @click="$emit('validate-sw-ex')"></button>
        <button data-testid="validate-fc" @click="$emit('validate-fc')"></button>
        <button v-if="showPassportCheck" data-testid="check-passports" @click="$emit('check-passports')"></button>
        <button v-if="showPassportCheck" data-testid="finish-passport-check" @click="$emit('finish-passport-check')"></button>
        <button data-testid="lookup" @click="$emit('lookup')"></button>
        <button data-testid="lookup-ex" @click="$emit('lookup-ex')"></button>
        <button data-testid="export-ordinary" @click="$emit('export-ordinary')"></button>
        <button data-testid="export-excise" @click="$emit('export-excise')"></button>
        <button data-testid="export-notifications" @click="$emit('export-notifications')"></button>
        <button data-testid="download" @click="$emit('download')"></button>
        <button data-testid="download-packing-list" @click="$emit('download-packing-list')"></button>
        <button data-testid="download-tajikistan-manifest" @click="$emit('download-tajikistan-manifest')"></button>
        <button data-testid="download-additional-restrictions" @click="$emit('download-additional-restrictions')"></button>
        <button data-testid="download-techdoc" @click="$emit('download-techdoc')"></button>
        <button data-testid="calculate-customs-charges" @click="$emit('calculate-customs-charges')"></button>
        <button data-testid="bulk-status" @click="$emit('bulk-change-parcel-status')"></button>
        <button data-testid="freeze-check-status" @click="$emit('freeze-check-status')"></button>
        <button data-testid="freeze-tnved-order" @click="$emit('freeze-tnved-order')"></button>
        <button data-testid="close-list" @click="$emit('close')"></button>
      </div>
    `
  },
  ParcelFilterSelectors: {
    props: [
      'statusOptions',
      'checkStatusOptionsSw',
      'checkStatusOptionsFc',
      'passportCheckStatusOptions',
      'showPassportCheckStatus'
    ],
    emits: [
      'update:parcelsStatus',
      'update:parcelsCheckStatusSw',
      'update:parcelsCheckStatusFc',
      'update:parcelsPassportCheckStatus',
      'update:parcelsHideLegacyRestrictions',
      'update:localTnvedSearch',
      'update:localParcelNumberSearch',
      'update:localProductNameSearch'
    ],
    template: `
      <div data-testid="parcel-filter-selectors" :data-show-passport-check-status="String(showPassportCheckStatus)" :data-passport-options="String(passportCheckStatusOptions?.length || 0)">
        {{ statusOptions.length }} {{ checkStatusOptionsSw.length }} {{ checkStatusOptionsFc.length }}
        <button data-testid="update-parcels-status" @click="$emit('update:parcelsStatus', 5)"></button>
        <button data-testid="update-parcels-check-status-sw" @click="$emit('update:parcelsCheckStatusSw', 16)"></button>
        <button data-testid="update-parcels-check-status-fc" @click="$emit('update:parcelsCheckStatusFc', 16)"></button>
        <button data-testid="update-passport-check-status" @click="$emit('update:parcelsPassportCheckStatus', 20)"></button>
        <button data-testid="update-hide-legacy" @click="$emit('update:parcelsHideLegacyRestrictions', true)"></button>
        <button data-testid="update-tnved-search" @click="$emit('update:localTnvedSearch', '6403')"></button>
        <button data-testid="update-number-search" @click="$emit('update:localParcelNumberSearch', 'SHK')"></button>
        <button data-testid="update-product-search" @click="$emit('update:localProductNameSearch', 'boots')"></button>
      </div>
    `
  },
  ClickableCell: {
    props: ['item', 'displayValue', 'cellClass'],
    emits: ['click'],
    template:
      '<button type="button" :class="cellClass" :title="displayValue" @click="$emit(\'click\', item)"><slot>{{ displayValue }}</slot></button>'
  },
  FeacnCodeCurrent: {
    props: ['item'],
    emits: ['click'],
    template:
      '<button type="button" data-testid="feacn-current" @click="$emit(\'click\', item)">{{ item.tnVed }}</button>'
  },
  FeacnCodeSelector: {
    props: ['item'],
    template: '<span data-testid="feacn-selector">lookup {{ item.id }}</span>'
  },
  ParcelNumberExt: {
    props: ['item', 'fieldName'],
    emits: ['click', 'fellows'],
    template:
      '<button type="button" data-testid="parcel-number-ext" @click="$emit(\'click\', item)"><span>{{ item[fieldName] }}</span><span data-testid="fellows" @click.stop="$emit(\'fellows\', item)">fellows</span></button>'
  },
  CorrectedWeightDisplay: {
    props: ['weight'],
    template: '<span data-testid="corrected-weight">{{ Number(weight).toFixed(3) }}</span>'
  },
  ActionButton: {
    props: ['item', 'disabled'],
    emits: ['click'],
    template:
      '<button type="button" data-testid="row-action" :disabled="disabled" @click="$emit(\'click\', item)"><slot /></button>'
  },
  'font-awesome-icon': {
    props: ['icon'],
    template: '<i data-testid="fa-icon" :data-icon="icon?.iconName ?? icon" v-bind="$attrs"></i>'
  },
  PaginationFooter: {
    emits: ['update:itemsPerPage', 'update:page'],
    template:
      '<div data-testid="pagination-footer"><button data-testid="update-items-per-page" @click="$emit(\'update:itemsPerPage\', 25)"></button><button data-testid="update-page" @click="$emit(\'update:page\', 2)"></button></div>'
  },
  RegisterActionsDialogs: {
    props: ['validationState', 'progressPercent', 'actionDialog'],
    template: '<div data-testid="register-actions-dialogs"></div>'
  },
  AssignTnvedDialog: {
    props: ['show', 'selectedIds'],
    emits: ['confirm', 'update:show'],
    template:
      '<div data-testid="assign-tnved-dialog" :data-show="String(show)" :data-selected="selectedIds.join(\',\')"><button type="button" data-testid="assign-confirm" @click="$emit(\'confirm\', selectedIds, \'6403999300\')"></button><button type="button" data-testid="assign-close" @click="$emit(\'update:show\', false)"></button></div>'
  },
  ParcelStatusBulkChangeDialog: {
    props: ['show', 'registerId', 'register', 'disabled'],
    emits: ['updated', 'update:show'],
    template:
      '<div data-testid="parcel-status-bulk-dialog" :data-show="String(show)" :data-register-id="registerId" :data-register-type="register?.registerType"><button type="button" data-testid="bulk-updated" @click="$emit(\'updated\')"></button><button type="button" data-testid="bulk-close" @click="$emit(\'update:show\', false)"></button></div>'
  }
}

function resetState() {
  vi.clearAllMocks()
  mockItems.value = [{ ...sampleParcel }]
  mockLoading.value = false
  mockTotalCount.value = 1
  mockParcelError.value = null
  mockAlert.value = null
  parcelsPerPage.value = 10
  parcelsSortBy.value = []
  parcelsPage.value = 1
  parcelsStatus.value = null
  parcelsCheckStatusSw.value = null
  parcelsCheckStatusFc.value = null
  parcelsPassportCheckStatus.value = null
  parcelsHideLegacyRestrictions.value = false
  parcelsTnved.value = ''
  parcelsNumber.value = ''
  parcelsProductName.value = ''
  selectedParcelId.value = null
  selectedParcelIds.value = new Set([10, 11])
  lastClickedId.value = null
  authIsSrLogistPlus.value = true
  authIsAdmin.value = false
  fetchCompanyList.mockResolvedValue([{id:42,wbSync:true}])
  delete registerItem.companyId
  delete registerItem.theOtherCompanyId
  parcelMultiSelectOptions = null
  registerItem.customsProcedureCode = 1
  registerItem.fileName = 'wbrn.xlsx'
  registerItem.dealNumber = 'D-7'
  registerItem.customsFee = 689
  registerItem.customsDuty = 750
  delete registerItem.readOnly
  delete registerItem.realWeightKg
  routeQuery = {}
  restoreSelectedParcelIdSnapshot.mockReturnValue(null)
  ensureOpsLoaded.mockResolvedValue()
  ensureParcelStatusesLoaded.mockResolvedValue()
  ensureStopWordsLoaded.mockResolvedValue()
  ensureKeyWordsLoaded.mockResolvedValue()
  ensureFeacnOrdersLoaded.mockResolvedValue()
  headerActions.freezeCheckStatus.mockResolvedValue(true)
  headerActions.freezeTnVedOrder.mockResolvedValue()
  headerActions.checkPassports.mockResolvedValue()
  loadParcels.mockResolvedValue(true)
  bulkAssignTnved.mockResolvedValue()
}

describe('WbrNParcels_List.vue', () => {
  beforeAll(async () => {
    WbrNParcelsList = (await import('@/lists/WbrNParcels_List.vue')).default
    WbrParcelsList = (await import('@/lists/WbrParcels_List.vue')).default
  }, 60_000)

  beforeEach(() => { setActivePinia(createPinia()); resetState() })

  it('keeps the weight action out of the legacy WBR list', async () => {
    const wrapper = mount(WbrParcelsList, { props: { registerId: 7 }, global: { stubs: globalStubs } })
    await resolveAll()
    expect(wrapper.find('[data-testid="upload-weights"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="register-weight-update-file-input"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('opens the WBR-N picker, shows a single file error and refreshes the current view on retry', async () => {
    const wrapper = mount(WbrNParcelsList, { props: { registerId: 7 }, global: { stubs: { ...globalStubs,
      'v-btn': { template: '<button><slot /></button>' }
    } } })
    await resolveAll()
    const input = wrapper.get('[data-testid="register-weight-update-file-input"]')
    const click = vi.spyOn(input.element, 'click').mockImplementation(() => {})
    await wrapper.get('[data-testid="upload-weights"]').trigger('click')
    expect(click).toHaveBeenCalledOnce()
    const file = new File(['data'], 'wb.xlsx')
    Object.defineProperty(input.element, 'files', { value: [file] })
    const msg = 'Не найдены столбцы реестра'
    updateWeightsFromFile.mockRejectedValueOnce({ data: { msg, details: { missingColumns: ['ШК'] } } })
    await input.trigger('change')
    await resolveAll()
    expect(wrapper.findAll('[data-testid="error-dialog-message"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="error-dialog-message"]').text()).toBe(msg)
    expect(wrapper.get('[data-testid="error-dialog-missing-columns"] li').text()).toBe('ШК')
    expect(alertError).not.toHaveBeenCalled()
    expect(refreshDerived).not.toHaveBeenCalled()
    await wrapper.get('[data-testid="error-dialog-close"]').trigger('click')
    expect(wrapper.find('[data-testid="error-dialog-message"]').exists()).toBe(false)

    const upload = Promise.withResolvers()
    updateWeightsFromFile.mockReturnValueOnce(upload.promise)
    await input.trigger('change')
    expect(wrapper.vm.runningAction).toBe(true)
    await input.trigger('change')
    expect(updateWeightsFromFile).toHaveBeenCalledTimes(2)
    expect(updateWeightsFromFile).toHaveBeenLastCalledWith(7, file)
    upload.resolve({ id: 'op' })
    await resolveAll()
    expect(wrapper.vm.runningAction).toBe(false)
    expect(refreshDerived).toHaveBeenCalledExactlyOnceWith(7, { afterMutation: true })
    wrapper.unmount()
  })

  it.each([{ realWeightKg: 3 }, { readOnly: true }])('guards picker and selection for locked WBR-N weights %o', async lock => {
    Object.assign(registerItem, lock)
    const wrapper = mount(WbrNParcelsList, { props: { registerId: 7 }, global: { stubs: globalStubs } })
    await resolveAll()
    const input = wrapper.get('[data-testid="register-weight-update-file-input"]')
    const click = vi.spyOn(input.element, 'click').mockImplementation(() => {})
    await wrapper.get('[data-testid="upload-weights"]').trigger('click')
    Object.defineProperty(input.element, 'files', { value: [new File(['data'], 'wb.xlsx')] })
    await input.trigger('change')
    expect(click).not.toHaveBeenCalled()
    expect(updateWeightsFromFile).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('shows a refresh failure once without asking to resubmit a successful WBR-N upload', async () => {
    const wrapper = mount(WbrNParcelsList, { props: { registerId: 7 }, global: { stubs: globalStubs } })
    await resolveAll()
    const input = wrapper.get('[data-testid="register-weight-update-file-input"]')
    Object.defineProperty(input.element, 'files', { value: [new File(['data'], 'wb.xlsx')] })
    updateWeightsFromFile.mockResolvedValueOnce({ id: 'op' })
    refreshDerived.mockRejectedValueOnce(new Error('offline'))
    alertError.mockImplementationOnce((error, { fallback }) => {
      mockAlert.value = { id: 1, severity: 'error', message: fallback }
    })
    await input.trigger('change')
    await resolveAll()
    expect(wrapper.get('[data-testid="page-alert-region"]').text()).toContain('Веса обновлены')
    expect(alertError).toHaveBeenCalledOnce()
    expect(wrapper.find('[data-testid="error-dialog-message"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('sends an eligible register through the WB action for an eligible non-Tajik administrator', async () => {
    authIsAdmin.value=true
    Object.assign(registerItem,{companyId:2,theOtherCompanyId:42,customsProcedureCode:10,theOtherCountryCode:860})
    const wrapper=mount(WbrNParcelsList,{props:{registerId:7},global:{stubs:globalStubs}})
    await resolveAll()
    const button=wrapper.get('[data-testid="register-wb-status-action"]')
    expect(button.attributes('disabled')).toBeUndefined()
    expect(button.attributes('variant')).toBe('magenta')
    expect(button.attributes('icon')).toBe('fa-solid fa-w')
    expect(button.attributes('aria-label')).toBe('Синхронизировать статус')
    const lookups=fetchCompanyList.mock.calls.length
    await button.trigger('click'); await resolveAll()
    expect(fetchCompanyList).toHaveBeenCalledTimes(lookups)
    expect(headerActions.exportAllXmlOrdinary).not.toHaveBeenCalled()
    expect(startReconciliation).not.toHaveBeenCalled()
    expect(startWbSync).toHaveBeenCalledWith(7, expect.any(String))
    wrapper.unmount()
    delete registerItem.theOtherCountryCode
  })

  it.each([
    ['WBR', 762]
  ])('prefixes only dangerous parcel statuses in %s for country %s', async (kind, country) => {
    registerItem.theOtherCountryCode = country
    mockItems.value = [
      { ...sampleParcel, dangerousGoods: true },
      { ...sampleParcel, id: 11, dangerousGoods: false }
    ]
    const wrapper = mount(kind === 'WBR' ? WbrParcelsList : WbrNParcelsList, {
      props: { registerId: 7 },
      global: { stubs: { ...globalStubs, ClickableCell: false } }
    })
    try {
      await resolveAll()
      const labels = wrapper.findAll('.parcel-status-label')
      expect(labels).toHaveLength(2)
      expect(labels[0].text()).toBe('Status 5')
      expect(labels[1].text()).toBe('Status 5')
      expect(labels[0].find('[role="img"]').exists()).toBe(country === 762)
      expect(labels[1].find('[role="img"]').exists()).toBe(false)
      if (country === 762) {
        navigateToEditParcel.mockClear()
        await labels[0].get('[role="img"]').trigger('click')
        expect(navigateToEditParcel).toHaveBeenCalledTimes(1)
        expect(navigateToEditParcel.mock.calls[0][1].id).toBe(sampleParcel.id)
      }
    } finally {
      wrapper.unmount()
      delete registerItem.theOtherCountryCode
    }
  })

  it('prefixes reconciled WBR-N statuses with the assigned split register badge', async () => {
    registerItem.theOtherCountryCode = 762
    parcelStatuses.push({ id: 99, title: 'Исключена', useAtCustomsProcessing: false })
    mockItems.value = [
      { ...sampleParcel, splitTargetPosition: 1 },
      { ...sampleParcel, id: 11, splitTargetPosition: 9 },
      { ...sampleParcel, id: 12, splitTargetPosition: 12 },
      { ...sampleParcel, id: 13, statusId: 99, splitTargetPosition: 2, dangerousGoods: true },
      { ...sampleParcel, id: 14 },
      { ...sampleParcel, id: 15, statusId: 99, splitTargetPosition: 3 },
      { ...sampleParcel, id: 16, splitTargetPosition: 4,
        checkStatus: CheckStatusCode.compose(FCCheckStatus.IssueFeacnCode, SWCheckStatus.NoIssues) }
    ]
    const wrapper = mount(WbrNParcelsList, {
      props: { registerId: 7 },
      global: { stubs: { ...globalStubs, ClickableCell: false } }
    })
    try {
      await resolveAll()
      const labels = wrapper.findAll('.parcel-status-label')
      expect(labels.map(label => label.text())).toEqual([
        'Status 5', 'Status 5', 'Status 5', 'Status 99', 'Status 5', 'Status 99', 'Status 5'
      ])
      const badges = wrapper.findAll('.parcel-status-label__badge')
      expect(badges.map(badge => badge.get('[data-testid="fa-icon"]').attributes('data-icon'))).toEqual([
        '1', '9', '0', 'skull-crossbones'
      ])
      expect(badges[2].attributes('aria-label')).toBe('Реестр после разделения № 12')
      expect(badges[3].attributes('aria-label')).toBe('Опасный груз')
      for (const label of labels.slice(4)) expect(label.find('[role="img"]').exists()).toBe(false)
      expect(labels[0].element.firstElementChild.contains(badges[0].element)).toBe(true)
    } finally {
      wrapper.unmount()
      parcelStatuses.pop()
      delete registerItem.theOtherCountryCode
    }
  })

  it('loads supporting stores and restores selected parcel state on mount', async () => {
    routeQuery = { selectedParcelId: '10' }
    restoreSelectedParcelIdSnapshot.mockReturnValue(10)

    mount(WbrNParcelsList, {
      props: { registerId: 7 },
      global: { stubs: globalStubs }
    })

    await resolveAll()

    expect(selectedParcelId.value).toBe(10)
    expect(ensureOpsLoaded).toHaveBeenCalled()
    expect(ensureParcelStatusesLoaded).toHaveBeenCalled()
    expect(ensureFeacnOrdersLoaded).toHaveBeenCalled()
    expect(ensureStopWordsLoaded).toHaveBeenCalled()
    expect(ensureKeyWordsLoaded).not.toHaveBeenCalled()
    expect(getRegisterById).not.toHaveBeenCalled()
    expect(updateSelectedParcelIds).toHaveBeenCalled()
    expect(scrollToSelectedItem).toHaveBeenCalled()
  })

  it('supports WbrN header actions, bulk status refresh, close, and assignment flow', async () => {
    const wrapper = mount(WbrNParcelsList, {
      props: { registerId: 7 },
      global: { stubs: globalStubs }
    })
    await resolveAll()

    await wrapper.get('[data-testid="validate-sw"]').trigger('click')
    await wrapper.get('[data-testid="validate-sw-ex"]').trigger('click')
    await wrapper.get('[data-testid="validate-fc"]').trigger('click')
    await wrapper.get('[data-testid="lookup"]').trigger('click')
    await wrapper.get('[data-testid="lookup-ex"]').trigger('click')
    await wrapper.get('[data-testid="export-ordinary"]').trigger('click')
    await wrapper.get('[data-testid="export-excise"]').trigger('click')
    await wrapper.get('[data-testid="export-notifications"]').trigger('click')
    await wrapper.get('[data-testid="download"]').trigger('click')
    await wrapper.get('[data-testid="download-packing-list"]').trigger('click')
    await wrapper.get('[data-testid="download-tajikistan-manifest"]').trigger('click')
    await wrapper.get('[data-testid="download-additional-restrictions"]').trigger('click')
    await wrapper.get('[data-testid="download-techdoc"]').trigger('click')
    await wrapper.get('[data-testid="calculate-customs-charges"]').trigger('click')
    await wrapper.get('[data-testid="freeze-check-status"]').trigger('click')
    await wrapper.get('[data-testid="freeze-tnved-order"]').trigger('click')

    expect(headerActions.validateRegisterSw).toHaveBeenCalled()
    expect(headerActions.validateRegisterSwEx).toHaveBeenCalled()
    expect(headerActions.validateRegisterFc).toHaveBeenCalled()
    expect(headerActions.lookupFeacnCodes).toHaveBeenCalled()
    expect(headerActions.lookupFeacnCodesEx).toHaveBeenCalled()
    expect(headerActions.exportAllXmlOrdinary).toHaveBeenCalled()
    expect(headerActions.exportAllXmlExcise).toHaveBeenCalled()
    expect(headerActions.exportAllXmlNotifications).toHaveBeenCalled()
    expect(headerActions.downloadRegister).toHaveBeenCalled()
    expect(headerActions.downloadPackingList).toHaveBeenCalled()
    expect(headerActions.downloadTajikistanManifest).toHaveBeenCalled()
    expect(headerActions.downloadAdditionalRestrictions).toHaveBeenCalled()
    expect(headerActions.downloadTechdoc).toHaveBeenCalled()
    expect(headerActions.calculateCustomsCharges).toHaveBeenCalled()
    expect(headerActions.freezeCheckStatus).toHaveBeenCalled()
    expect(headerActions.freezeTnVedOrder).toHaveBeenCalled()
    expect(getRegisterById).toHaveBeenCalledWith(7)

    await wrapper.get('[data-testid="bulk-status"]').trigger('click')
    expect(wrapper.get('[data-testid="parcel-status-bulk-dialog"]').attributes('data-show')).toBe(
      'true'
    )
    loadParcels.mockClear()
    await wrapper.get('[data-testid="bulk-updated"]').trigger('click')
    await resolveAll()
    expect(loadParcels).toHaveBeenCalledWith(
      7,
      expect.any(Object),
      expect.any(Object),
      expect.any(Object),
      {}
    )

    await wrapper.get('[data-testid="assign-confirm"]').trigger('click')
    await resolveAll()
    expect(bulkAssignTnved).toHaveBeenCalledWith([10, 11], '6403999300')
    expect(selectedParcelIds.value.size).toBe(0)
    expect(selectedParcelId.value).toBeNull()

    await wrapper.get('[data-testid="close-list"]').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it.each([
    ['Wbr', () => WbrParcelsList],
    ['WbrN', () => WbrNParcelsList]
  ])('enforces %s list mutation locks and refreshes conflicts', async (_name, getComponent) => {
    const wrapper = mount(getComponent(), {
      props: { registerId: 7 },
      global: { stubs: globalStubs }
    })
    await resolveAll()

    bulkAssignTnved.mockResolvedValue({
      updatedCount: 1,
      skippedReadOnlyCount: 2
    })
    await wrapper.vm.handleAssignTnvedConfirm([10, 11, 12], '6403999300')
    expect(alertSuccess).toHaveBeenCalledWith(
      'ТН ВЭД обновлен для 1 посылок. Пропущено из-за запрета изменений: 2'
    )

    registerItem.readOnly = true
    wrapper.vm.showAssignTnvedDialog = false
    parcelMultiSelectOptions.onContextMenu()
    bulkAssignTnved.mockClear()
    await wrapper.vm.handleAssignTnvedConfirm([10], '6403999300')
    wrapper.vm.$forceUpdate()
    await resolveAll()
    expectParcelReadOnlyNotice(wrapper, 'list')
    expect(wrapper.vm.showAssignTnvedDialog).toBe(false)
    expect(bulkAssignTnved).not.toHaveBeenCalled()

    delete registerItem.readOnly
    const conflict = Object.assign(new Error('Изменения запрещены'), { status: 409 })
    bulkAssignTnved.mockRejectedValue(conflict)
    await wrapper.vm.handleAssignTnvedConfirm([10], '6403999300')
    expect(getRegisterById).toHaveBeenCalledWith(7)
    expect(alertError).toHaveBeenCalledWith(conflict, { fallback: 'Не удалось назначить код ТН ВЭД' })
    expect(wrapper.vm.runningAction).toBe(false)
  })

  it('shows passport verification controls and indicator only for Import SrLogistPlus users', async () => {
    registerItem.customsProcedureCode = CUSTOMS_PROCEDURE_IMPORT
    let wrapper = mount(WbrNParcelsList, {
      props: { registerId: 7 },
      global: { stubs: globalStubs }
    })
    await resolveAll()

    expect(
      wrapper.get('[data-testid="register-header-actions"]').attributes('data-show-passport-check')
    ).toBe('true')
    expect(
      wrapper
        .get('[data-testid="parcel-filter-selectors"]')
        .attributes('data-show-passport-check-status')
    ).toBe('true')
    expect(
      wrapper.get('[data-testid="parcel-filter-selectors"]').attributes('data-passport-options')
    ).toBe('5')
    expect(
      parcelMultiSelectOptions.getBaseRowClass({
        item: { ...sampleParcel, passportCheckStatus: 5 }
      })
    ).toBe('parcel-has-issues')
    const icon = wrapper.get('[data-testid="passport-check-status-icon"]')
    expect(icon.attributes('data-icon')).toBe('fa-solid fa-circle-check')
    expect(icon.classes()).toEqual(
      expect.arrayContaining(['passport-check-status__icon--color-no-issues'])
    )

    await wrapper.get('[data-testid="check-passports"]').trigger('click')
    expect(headerActions.checkPassports).toHaveBeenCalled()
    await wrapper.get('[data-testid="finish-passport-check"]').trigger('click')
    expect(headerActions.finishPassportCheck).toHaveBeenCalled()

    await wrapper.get('[data-testid="update-passport-check-status"]').trigger('click')
    expect(parcelsPassportCheckStatus.value).toBe(20)
    wrapper.unmount()

    registerItem.customsProcedureCode = CUSTOMS_PROCEDURE_EXPORT
    wrapper = mount(WbrNParcelsList, {
      props: { registerId: 7 },
      global: { stubs: globalStubs }
    })
    expect(
      wrapper.get('[data-testid="register-header-actions"]').attributes('data-show-passport-check')
    ).toBe('false')
    expect(
      wrapper
        .get('[data-testid="parcel-filter-selectors"]')
        .attributes('data-show-passport-check-status')
    ).toBe('false')
    expect(wrapper.find('[data-testid="check-passports"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="finish-passport-check"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="passport-check-status-icon"]').exists()).toBe(false)
    expect(
      parcelMultiSelectOptions.getBaseRowClass({
        item: { ...sampleParcel, passportCheckStatus: 5 }
      })
    ).toBe('')
    wrapper.unmount()

    registerItem.customsProcedureCode = CUSTOMS_PROCEDURE_IMPORT
    authIsSrLogistPlus.value = false
    wrapper = mount(WbrNParcelsList, {
      props: { registerId: 7 },
      global: { stubs: globalStubs }
    })
    expect(
      wrapper.get('[data-testid="register-header-actions"]').attributes('data-show-passport-check')
    ).toBe('false')
    expect(
      wrapper
        .get('[data-testid="parcel-filter-selectors"]')
        .attributes('data-show-passport-check-status')
    ).toBe('false')
    expect(wrapper.find('[data-testid="check-passports"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="passport-check-status-icon"]').exists()).toBe(false)
  })

  it('edits parcels and opens fellow lookup by SHK', async () => {
    const wrapper = mount(WbrNParcelsList, {
      props: { registerId: 7 },
      global: { stubs: globalStubs }
    })
    await resolveAll()

    await wrapper.get('[data-testid="row-action"]').trigger('click')
    expect(selectedParcelId.value).toBe(10)
    expect(navigateToEditParcel).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({ id: 10, shk: 'SHK-N-1' }),
      'Редактирование посылки',
      { registerId: 7, mode: OP_MODE_PAPERWORK }
    )

    await wrapper.get('[data-testid="fellows"]').trigger('click')
    expect(handleFellowsClick).toHaveBeenCalledWith(7, 'SHK-N-1')
  })

  it('renders empty product links, alert clearing, and frozen-order sort icons', async () => {
    mockItems.value = [{ ...sampleParcel, productLink: '' }]
    mockAlert.value = { id: 23, severity: 'error', message: 'WbrN list alert' }
    parcelsSortBy.value = [{ key: 'frozenOrder', order: 'asc' }]

    const wrapper = mount(WbrNParcelsList, {
      props: { registerId: 7 },
      global: { stubs: globalStubs }
    })

    expect(wrapper.text()).toContain('WbrN list alert')
    expect(wrapper.text()).toContain('-')
    expect(wrapper.get('[data-icon="fa-solid fa-arrow-down-1-9"]').exists()).toBe(true)
    loadParcels.mockClear()
    await wrapper.get('[data-testid="freeze-tnved-order"]').trigger('click')
    await resolveAll()
    expect(loadParcels).toHaveBeenCalledWith(
      7,
      expect.any(Object),
      expect.any(Object),
      expect.any(Object),
      {}
    )

    parcelsSortBy.value = [{ key: 'frozenOrder', order: 'desc' }]
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-icon="fa-solid fa-arrow-up-9-1"]').exists()).toBe(true)

    parcelsSortBy.value = []
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-icon="fa-solid fa-arrows-to-eye"]').exists()).toBe(true)

    await wrapper.get('.alert .close').trigger('click')
    expect(alertDismiss).toHaveBeenCalledWith(23)
  })

  it('wires filter, pagination, dialog visibility, and multi-select callbacks', async () => {
    registerItem.customsProcedureCode = null
    const wrapper = mount(WbrNParcelsList, {
      props: { registerId: 7 },
      global: { stubs: globalStubs }
    })

    expect(wrapper.vm.headers.map((header) => header.key)).not.toContain('previousDTagComment')
    expect(parcelMultiSelectOptions.getBaseRowClass({ item: sampleParcel })).toBe('')

    parcelMultiSelectOptions.onContextMenu()
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="assign-tnved-dialog"]').attributes('data-show')).toBe('true')
    await wrapper.get('[data-testid="assign-close"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="assign-tnved-dialog"]').attributes('data-show')).toBe('false')

    wrapper.vm.runningAction = true
    await wrapper.get('[data-testid="assign-confirm"]').trigger('click')
    await resolveAll()
    expect(bulkAssignTnved).not.toHaveBeenCalled()
    wrapper.vm.runningAction = false

    await wrapper.get('[data-testid="update-parcels-status"]').trigger('click')
    await wrapper.get('[data-testid="update-parcels-check-status-sw"]').trigger('click')
    await wrapper.get('[data-testid="update-parcels-check-status-fc"]').trigger('click')
    await wrapper.get('[data-testid="update-hide-legacy"]').trigger('click')
    await wrapper.get('[data-testid="update-tnved-search"]').trigger('click')
    await wrapper.get('[data-testid="update-number-search"]').trigger('click')
    await wrapper.get('[data-testid="update-product-search"]').trigger('click')
    await wrapper.get('[data-testid="table-update-items-per-page"]').trigger('click')
    await wrapper.get('[data-testid="table-update-page"]').trigger('click')
    await wrapper.get('[data-testid="table-update-sort"]').trigger('click')
    await wrapper.get('[data-testid="table-click-row"]').trigger('click')
    await wrapper.get('[data-testid="table-context-row"]').trigger('click')
    await wrapper.get('[data-testid="update-items-per-page"]').trigger('click')
    await wrapper.get('[data-testid="update-page"]').trigger('click')

    expect(parcelsStatus.value).toBe(5)
    expect(parcelsCheckStatusSw.value).toBe(16)
    expect(parcelsCheckStatusFc.value).toBe(16)
    expect(parcelsHideLegacyRestrictions.value).toBe(true)
    expect(wrapper.vm.localTnvedSearch).toBe('6403')
    expect(wrapper.vm.localParcelNumberSearch).toBe('SHK')
    expect(wrapper.vm.localProductNameSearch).toBe('boots')
    expect(parcelsPerPage.value).toBe(25)
    expect(parcelsPage.value).toBe(2)
    expect(parcelsSortBy.value).toEqual([{ key: 'shk', order: 'asc' }])
    expect(handleRowClick).toHaveBeenCalledWith({}, { item: sampleParcel })
    expect(handleRowContextMenu).toHaveBeenCalledWith({}, { item: sampleParcel })

    await wrapper.get('[data-testid="bulk-status"]').trigger('click')
    expect(wrapper.get('[data-testid="parcel-status-bulk-dialog"]').attributes('data-show')).toBe(
      'true'
    )
    await wrapper.get('[data-testid="bulk-close"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="parcel-status-bulk-dialog"]').attributes('data-show')).toBe(
      'false'
    )
  })

  it('reports initialization errors without leaving the component loading forever', async () => {
    ensureStopWordsLoaded.mockRejectedValueOnce(new Error('stop words failed'))

    const wrapper = mount(WbrNParcelsList, {
      props: { registerId: 7 },
      global: { stubs: globalStubs }
    })
    await resolveAll()

    expect(alertError).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'stop words failed' }),
      expect.objectContaining({
        fallback: 'Ошибка при инициализации компонента'
      })
    )
    expect(wrapper.vm.isInitializing).toBe(false)
  })

  it('wires real page recovery controls without blocking them behind the mutation lock', async () => {
    registerItem.theOtherCountryCode = 762
    startReconciliation.mockReset().mockResolvedValue({ id: 'op' }).mockRejectedValueOnce(new Error('Ошибка отправки'))
    getReconciliation.mockReset().mockRejectedValueOnce(new Error('Ошибка получения результата')).mockResolvedValue({
      finished: true, percent: 100, result: { registerId: 7, dangerousGoodsCount: 104, markedCount: 42, newlyMarkedCount: 13, excludedCount: 2, registerOnlyCount: 0, manifestOnlyCount: 0 }
    })
    const wrapper = mount(WbrNParcelsList, { props: { registerId: 7 }, global: { stubs: {
      ...globalStubs, 'v-btn': { props: ['disabled', 'variant', 'color'], template: '<button :disabled="disabled"><slot /></button>' }
    } } })
    try {
      await resolveAll()
      const input = wrapper.get('[data-testid="reconciliation-file-input"]')
      expect(input.element.multiple).toBe(true)
      const file = new File(['manifest'], 'sample.xlsx')
      Object.defineProperty(input.element, 'files', { value: [file] })
      await input.trigger('change')
      await resolveAll()
      expect(wrapper.get('[data-testid="reconciliation-retry-start"]').attributes('disabled')).toBeUndefined()
      await wrapper.get('[data-testid="reconciliation-retry-start"]').trigger('click')
      await resolveAll()
      expect(wrapper.get('[data-testid="reconciliation-retry-status"]').attributes('disabled')).toBeUndefined()
      await wrapper.get('[data-testid="reconciliation-retry-status"]').trigger('click')
      await resolveAll()
      expect(startReconciliation).toHaveBeenCalledOnce()
      expect(getReconciliation).toHaveBeenCalledTimes(2)
      expect(wrapper.vm.reconciliationState.result.dangerousGoodsCount).toBe(104)
      const dialogs = wrapper.findComponent({ name: 'RegisterReconciliationDialogs' })
      dialogs.vm.$emit('summary-visible', false)
      dialogs.vm.$emit('close-error')
      await wrapper.vm.$nextTick()
      expect(wrapper.vm.reconciliationState.summaryVisible).toBe(false)
      expect(wrapper.vm.reconciliationState.error.show).toBe(false)
      getReconciliation.mockRejectedValueOnce(Object.assign(new Error('Результат неизвестен'), {
        status: 409, data: { code: 'ReconciliationOutcomeUnknown' }
      }))
      await wrapper.vm.reconciliation.selectFiles({ target: { files: [file], value: 'selected' } })
      await wrapper.vm.$nextTick()
      await wrapper.get('[data-testid="reconciliation-new-run"]').trigger('click')
      await resolveAll()
      expect(wrapper.vm.reconciliationState.phase).toBe('unknown')
      expect(wrapper.find('[data-testid="reconciliation-refresh"]').exists()).toBe(false)
    } finally { wrapper.unmount(); delete registerItem.theOtherCountryCode }
  })

})
