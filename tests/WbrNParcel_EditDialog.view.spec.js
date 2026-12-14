/* @vitest-environment jsdom */
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks UI application

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { resolveAll } from './helpers/test-utils.js'
import { reportError } from '@/helpers/error.helpers.js'
import { recoverPageLoad } from '@/helpers/login.navigation.js'

vi.mock('@/helpers/error.helpers.js', async original => ({ ...await original(), reportError: vi.fn() }))
vi.mock('@/helpers/login.navigation.js', async original => ({ ...await original(), recoverPageLoad: vi.fn() }))
import { DEC_REPORT_UPLOADED_EVENT } from '@/helpers/dec.report.events.js'
import { CheckStatusCode } from '@/helpers/check.status.code.js'
import {
  CUSTOMS_PROCEDURE_EXPORT,
  CUSTOMS_PROCEDURE_IMPORT
} from '@/helpers/customs.procedure.helpers.js'
import { OP_MODE_PAPERWORK, OP_MODE_WAREHOUSE } from '@/helpers/op.mode.js'

let WbrNParcelEditDialog
let confirmMock = null
let formValues = {}

const routerPush = vi.fn()
const routerReplace = vi.fn()
const handleFellowsClick = vi.fn()
const validateParcelData = vi.fn().mockResolvedValue()
const approveParcel = vi.fn().mockResolvedValue()
const approveParcelWithExcise = vi.fn().mockResolvedValue({ tnVed: '6403999300' })
const approveParcelWithNotification = vi.fn().mockResolvedValue()
const generateXml = vi.fn().mockResolvedValue()
const deleteProductImage = vi.fn().mockResolvedValue()
const runCheckStatusAction = vi.fn().mockResolvedValue()
const refreshParcelAfterMutation = vi.fn(async (parcelsStore, parcelId) => {
  await parcelsStore.getById(parcelId)
  return true
})
const openImageOverlay = vi.fn().mockResolvedValue()
const closeImageOverlay = vi.fn()
const imageOverlayOpen = ref(false)
const imageUrl = ref(null)
const imageLoading = ref(false)

const parcelItem = ref({})
const parcelLoading = ref(false)
const registerItem = ref({ id: 12, registerType: 2097154, dealNumber: 'WBRN-12' })
const stopWords = ref([])
const feacnOrders = ref([])
const feacnPrefixes = ref([])
const alertRef = ref(null)

const statusEnsureLoaded = vi.fn().mockResolvedValue()
const stopWordsEnsureLoaded = vi.fn().mockResolvedValue()
const keyWordsEnsureLoaded = vi.fn().mockResolvedValue()
const feacnOrdersEnsureLoaded = vi.fn().mockResolvedValue()
const feacnPrefixesEnsureLoaded = vi.fn().mockResolvedValue()
const registerGetById = vi.fn().mockResolvedValue()
const parcelGetById = vi.fn().mockResolvedValue()
const parcelUpdate = vi.fn().mockResolvedValue()
const parcelLookupFeacnCode = vi.fn().mockResolvedValue()
const parcelClearCheckStatus = vi.fn().mockResolvedValue()
const parcelCheckForDuplicate = vi.fn().mockResolvedValue()
const parcelCheckPassport = vi.fn().mockResolvedValue()
const parcelClearPassportCheck = vi.fn().mockResolvedValue()
const parcelViewsAdd = vi.fn().mockResolvedValue()
const parcelViewsBack = vi.fn().mockResolvedValue(null)
const nextParcels = vi.fn().mockResolvedValue({ withoutIssues: null, withIssues: null })
const alertInfo = vi.fn().mockReturnValue(200)
const syncWbStatus = vi.fn().mockResolvedValue({ simulation: true, total: 1, processed: 1, simulated: 1, reported: 0, duplicates: 0, skipped: 0, rejected: 0, conflicts: 0, issues: [] })
const alertError = vi.fn()
const alertDismiss = vi.fn()
const setFieldValue = vi.fn((name, value) => {
  formValues[name] = value
})

const authIsAdmin = ref(false)
const fetchCompanyList = vi.fn()
vi.mock('@/stores/companies.store.js', () => ({ useCompaniesStore: () => ({ fetchList: fetchCompanyList }) }))

const authIsSrLogistPlus = ref(true)
const authStore = {
  selectedParcelId: null,
  get isAdmin() { return authIsAdmin.value },
  get isSrLogistPlus() {
    return authIsSrLogistPlus.value
  }
}
const registerOps = {
  passportCheckStatuses: [
    { value: 0, name: 'Не проверен' },
    { value: 10, name: 'В процессе' },
    { value: 20, name: 'Проверен' }
  ]
}

vi.mock('vuetify-use-dialog', () => ({
  useConfirm: () => confirmMock
}))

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

vi.mock('@/router', () => ({
  default: {
    push: routerPush,
    replace: routerReplace
  }
}))

vi.mock('@/helpers/parcel.number.ext.helpers.js', () => ({
  handleFellowsClick
}))

vi.mock('@/helpers/parcel.actions.helpers.js', () => ({
  validateParcelData,
  approveParcel,
  approveParcelWithExcise,
  approveParcelWithNotification,
  generateXml,
  deleteProductImage,
  runCheckStatusAction,
  refreshParcelAfterMutation
}))

vi.mock('@/helpers/parcel.image.overlay.js', () => ({
  useParcelImageOverlay: () => ({
    imageOverlayOpen,
    imageUrl,
    imageLoading,
    openImageOverlay,
    closeImageOverlay
  })
}))

vi.mock('@/stores/parcels.store.js', () => ({
  useParcelsStore: () => ({
    item: parcelItem,
    loading: parcelLoading,
    getById: parcelGetById,
    syncWbStatus,
    update: parcelUpdate,
    lookupFeacnCode: parcelLookupFeacnCode,
    clearCheckStatus: parcelClearCheckStatus,
    checkForDuplicate: parcelCheckForDuplicate,
    checkPassport: parcelCheckPassport,
    clearPassportCheck: parcelClearPassportCheck
  })
}))

vi.mock('@/stores/parcel.statuses.store.js', () => ({
  useParcelStatusesStore: () => ({
    ensureLoaded: statusEnsureLoaded,
    parcelStatuses: [
      { id: 5, title: 'В работе', useAtCustomsProcessing: true },
      { id: 6, title: 'Не выгружать', useAtCustomsProcessing: false }
    ]
  })
}))

vi.mock('@/stores/stop.words.store.js', () => ({
  useStopWordsStore: () => ({
    ensureLoaded: stopWordsEnsureLoaded,
    stopWords
  })
}))

vi.mock('@/stores/key.words.store.js', () => ({
  useKeyWordsStore: () => ({
    ensureLoaded: keyWordsEnsureLoaded
  })
}))

vi.mock('@/stores/feacn.orders.store.js', () => ({
  useFeacnOrdersStore: () => ({
    ensureLoaded: feacnOrdersEnsureLoaded,
    orders: feacnOrders
  })
}))

vi.mock('@/stores/feacn.prefixes.store.js', () => ({
  useFeacnPrefixesStore: () => ({
    ensureLoaded: feacnPrefixesEnsureLoaded,
    prefixes: feacnPrefixes
  })
}))

vi.mock('@/stores/parcel.views.store.js', () => ({
  useParcelViewsStore: () => ({
    add: parcelViewsAdd,
    back: parcelViewsBack
  })
}))

vi.mock('@/stores/registers.store.js', () => ({
  useRegistersStore: () => ({
    item: registerItem,
    ops: registerOps,
    getById: registerGetById,
    nextParcels
  })
}))

vi.mock('@/stores/auth.store.js', () => ({
  useAuthStore: () => authStore
}))

vi.mock('@/stores/alert.store.js', () => ({
  useAlertStore: () => ({
    get alert() {
      return alertRef.value
    },
    error: alertError,
    info: alertInfo,
    dismiss: alertDismiss
  })
}))

const baseParcel = {
  id: 3,
  registerId: 12,
  shk: 'SHK-N-EDIT',
  article: '29817781',
  notificationId: 44,
  productLink: 'https://www.wildberries.ru/catalog/29817781/detail.aspx',
  productName: 'WbrN edit product',
  description: 'Long description',
  productCountryName: 'Китай',
  weightKg: 1.25,
  quantity: 2,
  unitPrice: 19.5,
  currency: 'CNY',
  tnVed: '6403999300',
  statusId: 5,
  checkStatus: 0,
  lastName: 'Ivanov',
  firstName: 'Ivan',
  patronymic: 'Ivanovich',
  recipientCountryName: 'Узбекистан',
  recipientCity: 'Ташкент',
  recipientAddress: 'ул. Навои, 1',
  passportNumber: 'AA1234567',
  passportCheckStatus: 20,
  hasImage: true
}

const stubs = {
  WbSyncDialogs: { props: ['state'], template: '<div v-if="state.detailsVisible" data-testid="wb-details">{{state.issues}}</div>' },
  Form: {
    props: ['initialValues', 'validationSchema'],
    template:
      '<form data-testid="form"><slot :errors="{}" :values="values" :isSubmitting="false" :setFieldValue="setFieldValue"></slot></form>',
    data() {
      return { values: formValues }
    },
    methods: {
      resetForm() {},
      setFieldValue
    }
  },
  Field: {
    props: ['name', 'id', 'as', 'rows', 'class'],
    computed: {
      classes() {
        return this.class
      }
    },
    template:
      '<textarea v-if="as === \'textarea\'" :name="name" :id="id" :class="classes"></textarea><input v-else :name="name" :id="id" :class="classes" />'
  },
  ParcelHeaderActionsBar: {
    name: 'ParcelHeaderActionsBar',
    props: [
      'downloadDisabled',
      'lookupDisabled',
      'disabled',
      'actionsDisabled',
      'mutationDisabled'
    ],
    emits: ['next-parcel', 'next-issue', 'back', 'save', 'lookup', 'cancel', 'download'],
    template: `
      <div data-testid="parcel-header-actions" :data-download-disabled="String(downloadDisabled)" :data-lookup-disabled="String(lookupDisabled)" :data-actions-disabled="String(actionsDisabled)" :data-mutation-disabled="String(mutationDisabled)">
        <button data-testid="next-parcel" :disabled="disabled || actionsDisabled" @click="$emit('next-parcel')"></button>
        <button data-testid="next-issue" :disabled="disabled || actionsDisabled" @click="$emit('next-issue')"></button>
        <button data-testid="back" :disabled="disabled || actionsDisabled" @click="$emit('back')"></button>
        <button data-testid="save" :disabled="disabled || actionsDisabled" @click="$emit('save')"></button>
        <button data-testid="lookup" :disabled="disabled || actionsDisabled" @click="$emit('lookup')"></button>
        <button data-testid="cancel" :disabled="disabled" @click="$emit('cancel')"></button>
        <button data-testid="download" :disabled="disabled || actionsDisabled || downloadDisabled" @click="$emit('download')"></button>
        <slot name="after-download" />
      </div>
    `
  },
  ParcelStatusSection: {
    name: 'ParcelStatusSection',
    props: { item: Object, values: Object, disabled: Boolean, clearCheckStatusDisabled: Boolean, showSplitBadge: Boolean },
    emits: [
      'validate-sw',
      'validate-sw-ex',
      'validate-fc',
      'approve',
      'approve-excise',
      'clear-check-status',
      'check-for-duplicate'
    ],
    template: `
      <div data-testid="parcel-status-section" :data-disabled="String(disabled)" :data-clear-disabled="String(clearCheckStatusDisabled)">
        <button data-testid="validate-sw" :disabled="disabled" @click="$emit('validate-sw', values)"></button>
        <button data-testid="validate-sw-ex" :disabled="disabled" @click="$emit('validate-sw-ex', values)"></button>
        <button data-testid="validate-fc" :disabled="disabled" @click="$emit('validate-fc', values)"></button>
        <button data-testid="approve" :disabled="disabled" @click="$emit('approve', values)"></button>
        <button data-testid="approve-excise" :disabled="disabled" @click="$emit('approve-excise', values)"></button>
        <button data-testid="clear-check-status" :disabled="clearCheckStatusDisabled" @click="$emit('clear-check-status', values)"></button>
        <button data-testid="check-for-duplicate" :disabled="disabled" @click="$emit('check-for-duplicate', values)"></button>
      </div>
    `
  },
  FeacnCodeEditor: {
    props: ['columnTitles', 'columnTooltips', 'disabled'],
    emits: ['update:item', 'overlay-state-changed', 'set-running-action'],
    template:
      '<div data-testid="feacn-code-editor" :data-tnved-title="columnTitles.tnVed" :data-weight-tooltip="columnTooltips.weightKg" :data-disabled="String(disabled)"><button data-testid="update-item" @click="$emit(\'update:item\', { id: 99, shk: \'SHK-UPDATED\' })"></button><button data-testid="overlay-on" @click="$emit(\'overlay-state-changed\', true)"></button><button data-testid="overlay-off" @click="$emit(\'overlay-state-changed\', false)"></button><button data-testid="running-on" @click="$emit(\'set-running-action\', true)"></button><button data-testid="running-off" @click="$emit(\'set-running-action\', false)"></button></div>'
  },
  WbrNFormField: {
    props: ['name', 'fullWidth', 'type', 'step', 'disabled'],
    template:
      '<div data-testid="wbrn-form-field" :data-name="name" :data-full-width="String(fullWidth)" :data-type="type" :data-step="step" :data-disabled="String(disabled)">{{ name }}</div>'
  },
  ParcelWeightAutoField: {
    props: ['fieldComponent', 'label'],
    template:
      '<div data-testid="parcel-weight-auto-field" :data-label="label"><component :is="fieldComponent" name="weightKg" :errors="{}" :full-width="false" /></div>'
  },
  ActionButton: {
    props: ['item', 'disabled', 'tooltipText'],
    emits: ['click'],
    template:
      '<button type="button" data-testid="action-button" :data-tooltip="tooltipText" :disabled="disabled" @click="$emit(\'click\', item)"><slot /></button>'
  },
  ParcelNumberExt: {
    props: ['item', 'fieldName', 'disabled', 'liveCategory', 'tnVed', 'customsProcedureCode'],
    emits: ['fellows', 'click'],
    template:
      '<button type="button" data-testid="parcel-number-ext" :disabled="disabled" @click="$emit(\'click\', item)"><span>{{ item[fieldName] }}</span><span data-testid="fellows" @click.stop="$emit(\'fellows\')">fellows</span></button>'
  },
  ArticleWithH: {
    name: 'ArticleWithH',
    props: {
      item: { type: Object, required: true },
      disabled: { type: Boolean, default: false },
      columnTitles: { type: Object, required: true },
      inputReadonly: { type: Boolean, default: false },
      fullWidth: { type: Boolean, default: false }
    },
    emits: ['approve-notification'],
    template:
      '<div data-testid="article-with-h" :data-title="columnTitles.article" :data-readonly="String(inputReadonly)" :data-full-width="String(fullWidth)" :data-disabled="String(disabled)">{{ item.article }}<button type="button" data-testid="approve-notification" :disabled="disabled" @click="$emit(\'approve-notification\')"></button></div>'
  },
  ProductLinkWithActions: {
    props: ['label', 'item', 'disabled'],
    emits: ['view-image', 'delete-image'],
    template:
      '<div data-testid="product-link-with-actions" :data-label="label" :data-disabled="String(disabled)">{{ item.productLink }}<button type="button" data-testid="view-image" :disabled="disabled" @click="$emit(\'view-image\')"></button><button type="button" data-testid="delete-image" :disabled="disabled" @click="$emit(\'delete-image\')"></button></div>'
  },
  DTagSection: {
    props: ['item'],
    template: '<div data-testid="dtag-section">{{ item.dTag }}</div>'
  },
  ParcelImageOverlay: {
    props: ['open', 'imageUrl', 'loading'],
    emits: ['close'],
    template:
      '<div v-if="open" data-testid="parcel-image-overlay"><button type="button" data-testid="close-overlay" @click="$emit(\'close\')"></button></div>'
  },
  'font-awesome-icon': {
    props: ['icon'],
    template: '<i data-testid="fa-icon" :data-icon="icon" v-bind="$attrs"></i>'
  },
  'v-tooltip': {
    props: ['text', 'disabled'],
    template:
      '<span data-testid="v-tooltip" :data-text="text" :data-disabled="String(disabled)"><slot name="activator" :props="{ title: text }"></slot><slot></slot></span>'
  }
}

function resetState() {
  vi.clearAllMocks()
  syncWbStatus.mockResolvedValue({ simulation: true, total: 1, processed: 1, simulated: 1, reported: 0, duplicates: 0, skipped: 0, rejected: 0, conflicts: 0, issues: [] })
  confirmMock = vi.fn()
  formValues = { ...baseParcel }
  parcelItem.value = { ...baseParcel }
  parcelLoading.value = false
  registerItem.value = {
    id: 12,
    registerType: 2097154,
    dealNumber: 'WBRN-12',
    customsProcedureCode: CUSTOMS_PROCEDURE_IMPORT
  }
  stopWords.value = []
  feacnOrders.value = []
  feacnPrefixes.value = []
  alertRef.value = null
  authStore.selectedParcelId = null
  authIsSrLogistPlus.value = true
  authIsAdmin.value = false
  fetchCompanyList.mockResolvedValue([{ id:42, wbSync:true }])
  imageOverlayOpen.value = false
  imageUrl.value = null
  imageLoading.value = false
  nextParcels.mockResolvedValue({ withoutIssues: null, withIssues: null })
  parcelViewsBack.mockResolvedValue(null)
  parcelUpdate.mockResolvedValue()
  parcelGetById.mockResolvedValue({ ...baseParcel })
  parcelClearPassportCheck.mockResolvedValue()
  registerGetById.mockResolvedValue({ id: 12 })
  validateParcelData.mockResolvedValue()
  approveParcel.mockResolvedValue()
  approveParcelWithExcise.mockImplementation(async (values, item, store, update, options) => {
    const result = { tnVed: '6403999300' }
    await options.onRefreshed(result)
    return result
  })
  approveParcelWithNotification.mockResolvedValue()
  generateXml.mockResolvedValue()
  deleteProductImage.mockResolvedValue()
  parcelCheckPassport.mockResolvedValue()
  runCheckStatusAction.mockResolvedValue()
}

async function mountDialog({ mode = OP_MODE_PAPERWORK, returnUrl = null, boxId = null } = {}) {
  const TestWrapper = {
    components: { WbrNParcelEditDialog },
    props: ['mode', 'returnUrl', 'boxId'],
    template:
      '<Suspense><WbrNParcelEditDialog :registerId="12" :id="3" :mode="mode" :return-url="returnUrl" :box-id="boxId" /></Suspense>'
  }
  const wrapper = mount(TestWrapper, {
    props: { mode, returnUrl, boxId },
    global: {
      stubs
    }
  })
  await resolveAll()
  await nextTick()
  return wrapper
}

describe('WbrNParcel_EditDialog.vue', () => {
  beforeAll(async () => {
    WbrNParcelEditDialog = (await import('@/dialogs/WbrNParcel_EditDialog.vue')).default
  })

  beforeEach(resetState)

  it.each([OP_MODE_PAPERWORK, OP_MODE_WAREHOUSE])('shows read-only tracking below DTag independently of W eligibility in %s', async mode => {
    registerItem.value = { ...registerItem.value, companyId: 99, theOtherCompanyId: 42, customsProcedureCode: 31, readOnly: true }
    parcelItem.value = { ...baseParcel, trackingNumber: '00000-AbC', readOnly: true }
    parcelGetById.mockResolvedValue(parcelItem.value)
    const wrapper = await mountDialog({ mode })
    const section = wrapper.get('[data-testid="tracking-number-section"]')
    expect(section.text()).toContain('Трек-номер:')
    expect(section.get('#trackingNumber').text()).toBe('00000-AbC')
    expect(section.element.previousElementSibling).toBe(wrapper.get('[data-testid="dtag-section"]').element)
    expect(section.find('input').exists()).toBe(false)
    expect(wrapper.find('[data-testid="parcel-wb-status-action"]').exists()).toBe(false)
    expect(fetchCompanyList).toHaveBeenCalledOnce()
    expect(parcelUpdate).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it.each([[{ id: 42, wbSync: false }], [{ id: 42 }], [{ id: 42, wbSync: 'true' }], [{ id: 99, wbSync: true }], []])('hides tracking without the recipient flag: %j', async (...companies) => {
    registerItem.value = { ...registerItem.value, theOtherCompanyId: 42 }
    fetchCompanyList.mockResolvedValue(companies.flat())
    const wrapper = await mountDialog()
    expect(wrapper.find('[data-testid="tracking-number-section"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it.each([undefined, null, ''])('shows the normal placeholder for %j and shares the company read with the W action', async trackingNumber => {
    authIsAdmin.value = true
    registerItem.value = { ...registerItem.value, companyId: 2, theOtherCompanyId: 42, customsProcedureCode: 10 }
    parcelItem.value = { ...baseParcel, trackingNumber }
    parcelGetById.mockResolvedValue(parcelItem.value)
    const wrapper = await mountDialog()
    expect(wrapper.get('#trackingNumber').text()).toBe('-')
    expect(wrapper.find('[data-testid="parcel-wb-status-action"]').exists()).toBe(true)
    expect(fetchCompanyList).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it.each([
    { name: 'long tracking', trackingNumber: '0000  AbC\n' + 'Long'.repeat(100) },
    { name: 'empty tracking', trackingNumber: '' },
    { name: 'null tracking', trackingNumber: null }
  ])('displays $name and omits it from editable parcel update requests', async ({ trackingNumber }) => {
    registerItem.value = { ...registerItem.value, theOtherCompanyId: 42 }
    parcelItem.value = { ...baseParcel, trackingNumber }
    parcelGetById.mockResolvedValue(parcelItem.value)
    const wrapper = await mountDialog()
    expect(wrapper.get('#trackingNumber').classes()).toEqual(expect.arrayContaining(['text-pre-wrap', 'text-break', 'h-auto']))
    expect(wrapper.get('#trackingNumber').element.textContent).toContain(trackingNumber || '-')
    formValues.trackingNumber = trackingNumber
    await wrapper.get('[data-testid="save"]').trigger('click')
    await resolveAll()
    expect(parcelUpdate).toHaveBeenCalledOnce()
    expect(parcelUpdate.mock.calls[0][1]).not.toHaveProperty('trackingNumber')
    wrapper.unmount()
  })

  it('uses shared recovery for company-read failures on a non-admin parcel card', async () => {
    registerItem.value = { ...registerItem.value, theOtherCompanyId: 42 }
    const failure = new Error('Company read failed')
    fetchCompanyList.mockRejectedValueOnce(failure)
    const wrapper = await mountDialog()
    try {
      expect(wrapper.find('[data-testid="tracking-number-section"]').exists()).toBe(false)
      expect(recoverPageLoad).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ replace: routerReplace }), failure,
        'Не удалось загрузить настройки синхронизации с ООО "РВБ"', {
          diagnosticContext: 'WB synchronization company lookup recovery', message: 'Не удалось загрузить настройки синхронизации с ООО "РВБ"'
        })
      expect(alertError).not.toHaveBeenCalled()
      expect(reportError).not.toHaveBeenCalled()
      expect(fetchCompanyList).toHaveBeenCalledOnce()
    } finally {
      wrapper.unmount()
    }
  })

  it('opens admin history without saving, even when WB synchronization is unavailable', async () => {
    authIsAdmin.value = true
    fetchCompanyList.mockResolvedValue([])
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    const wrapper = await mountDialog({ mode: OP_MODE_WAREHOUSE, returnUrl: '/scanjobs/5', boxId: 8 })
    const button = wrapper.get('[data-testid="parcel-history-action"]')
    expect(button.attributes('icon')).toBe('fa-solid fa-clock-rotate-left')
    await button.trigger('click')
    expect(routerPush).toHaveBeenCalledExactlyOnceWith({
      name: 'История посылки', params: { registerId: 12, id: 3 },
      query: { mode: OP_MODE_WAREHOUSE, returnUrl: '/scanjobs/5', boxId: '8', parcelNumber: baseParcel.shk }
    })
    expect(open).not.toHaveBeenCalled()
    expect(parcelUpdate).not.toHaveBeenCalled()
    authIsAdmin.value = false
    await nextTick()
    expect(wrapper.find('[data-testid="parcel-history-action"]').exists()).toBe(false)
    wrapper.unmount()
    open.mockRestore()
  })

  it('shows a rejected history transition once and lets the user retry', async () => {
    authIsAdmin.value = true
    const { createPinia, setActivePinia } = await import('pinia')
    const { useAlertStore } = await vi.importActual('@/stores/alert.store.js')
    setActivePinia(createPinia())
    const alerts = useAlertStore()
    alertError.mockImplementationOnce((error, options) => {
      alerts.error(error, options)
      alertRef.value = alerts.alert
    })
    const wrapper = await mountDialog()
    const button = wrapper.get('[data-testid="parcel-history-action"]')
    routerPush.mockRejectedValueOnce(new Error('opaque navigation failure'))
    await button.trigger('click')
    await resolveAll()
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось открыть историю посылки')
    expect(alertError).toHaveBeenCalledOnce()
    await button.trigger('click')
    await resolveAll()
    expect(routerPush).toHaveBeenCalledTimes(2)
    expect(routerPush.mock.calls[1]).toEqual(routerPush.mock.calls[0])
    wrapper.unmount()
  })

  it('reports a late history rejection without alerting the next page', async () => {
    authIsAdmin.value = true
    const wrapper = await mountDialog()
    const navigation = Promise.withResolvers()
    routerPush.mockReturnValueOnce(navigation.promise)
    await wrapper.get('[data-testid="parcel-history-action"]').trigger('click')
    wrapper.unmount()
    const failure = new Error('navigation failed')
    navigation.reject(failure)
    await resolveAll()
    expect(alertError).not.toHaveBeenCalled()
    expect(reportError).toHaveBeenCalledExactlyOnceWith(failure, { context: 'Parcel history navigation after leaving the editor' })
  })

  it('keeps the WB action hidden when the loaded parcel belongs to another register', async () => {
    authIsAdmin.value=true
    registerItem.value={...registerItem.value,companyId:2,theOtherCompanyId:42,customsProcedureCode:10}
    parcelItem.value={...baseParcel,registerId:99}
    parcelGetById.mockResolvedValue({...baseParcel,registerId:99})
    const wrapper=await mountDialog()
    expect(wrapper.find('[data-testid="parcel-wb-status-action"]').exists()).toBe(false)
    expect(fetchCompanyList).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('does not send from a submitting form even when its handler is invoked directly', async () => {
    authIsAdmin.value = true
    registerItem.value = { ...registerItem.value, companyId: 2, theOtherCompanyId: 42, customsProcedureCode: 10 }
    const wrapper = await mountDialog()
    await wrapper.findComponent(WbrNParcelEditDialog).vm.$.setupState.sendWbStatus(true)
    expect(syncWbStatus).not.toHaveBeenCalled(); wrapper.unmount()
  })
  it('clears completed details and its own summary when administrator scope changes', async () => {
    authIsAdmin.value = true
    registerItem.value = { ...registerItem.value, companyId: 2, theOtherCompanyId: 42, customsProcedureCode: 10 }
    syncWbStatus.mockResolvedValueOnce({ simulation: true, total: 1, processed: 1, simulated: 1, skipped: 0, rejected: 0, conflicts: 0, issues: [{ parcelId: 3, kind: 'Rejected' }] })
    const wrapper = await mountDialog()
    await wrapper.get('[data-testid="parcel-wb-status-action"]').trigger('click'); await resolveAll()
    expect(wrapper.find('[data-testid="wb-details"]').exists()).toBe(true)
    authIsAdmin.value = false; await nextTick()
    expect(wrapper.find('[data-testid="wb-details"]').exists()).toBe(false)
    expect(alertDismiss).toHaveBeenCalledWith(200); wrapper.unmount()
  })
  it('sends a single parcel without saving or replacing unsaved form values and rejects double clicks', async () => {
    authIsAdmin.value = true
    registerItem.value = { ...registerItem.value, companyId: 2, theOtherCompanyId: 42, customsProcedureCode: 10 }
    let finish
    syncWbStatus.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
    const wrapper = await mountDialog()
    formValues.productName = 'Unsaved name'
    const reads = parcelGetById.mock.calls.length
    await wrapper.get('[data-testid="parcel-wb-status-action"]').trigger('click')
    expect(wrapper.get('[data-testid="parcel-wb-status-action"]').attributes('disabled')).toBeDefined()
    await wrapper.get('[data-testid="parcel-wb-status-action"]').trigger('click')
    expect(syncWbStatus).toHaveBeenCalledExactlyOnceWith(3)
    finish({ simulation: true, total: 1, processed: 1, simulated: 1, skipped: 0, rejected: 0, conflicts: 0, issues: [{ parcelId: 3, kind: 'Rejected' }] })
    await resolveAll()
    expect(formValues.productName).toBe('Unsaved name')
    expect(parcelUpdate).not.toHaveBeenCalled(); expect(parcelGetById).toHaveBeenCalledTimes(reads)
    expect(alertInfo).toHaveBeenCalledWith(expect.stringContaining('Имитация'), { timeout: null })
    expect(wrapper.get('[data-testid="wb-details"]').text()).toContain('Rejected')
    wrapper.unmount()
  })

  it.each([undefined, { msg: 'История не сохранена', errors: {}, code: 'WbSyncHistoryPersistence', details: { result: { simulation: false, total: 1, processed: 0, reported: 0, duplicates: 0, simulated: 0, skipped: 0, rejected: 0, conflicts: 0, issues: [{ parcelId: 3, kind: 'HistoryNotSaved' }] } } }])('reports unknown responses or authoritative partial failure %j', async data => {
    authIsAdmin.value = true
    registerItem.value = { ...registerItem.value, companyId: 2, theOtherCompanyId: 42, customsProcedureCode: 10 }
    const error = Object.assign(new Error('Сервер не ответил вовремя. Повторите операцию.'), { data, cause: new Error('original transport cause') })
    syncWbStatus.mockRejectedValueOnce(error)
    const wrapper = await mountDialog()
    await wrapper.get('[data-testid="parcel-wb-status-action"]').trigger('click'); await resolveAll()
    expect(reportError).toHaveBeenCalledExactlyOnceWith(error, { context: 'WB parcel synchronization' })
    expect(alertError).toHaveBeenCalledOnce()
    if (data) {
      expect(alertError).toHaveBeenCalledWith(expect.stringContaining(data.msg))
      expect(alertError.mock.calls[0][0]).toContain('Обработано: 0 из 1')
      expect(wrapper.get('[data-testid="wb-details"]').text()).toContain('HistoryNotSaved')
    } else expect(alertError).toHaveBeenCalledWith(expect.stringContaining('Проверьте историю посылки'))
    expect(wrapper.get('[data-testid="parcel-wb-status-action"]').attributes('disabled')).toBeUndefined()
    expect(syncWbStatus).toHaveBeenCalledOnce(); expect(parcelUpdate).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it.each([401, 403])('routes a parcel WB Core 401 to login recovery but keeps 403 on the form: %s', async status => {
    authIsAdmin.value = true
    registerItem.value = { ...registerItem.value, companyId: 2, theOtherCompanyId: 42, customsProcedureCode: 10 }
    const error = Object.assign(Error('session diagnostic'), { status, data: { msg: 'Недостаточно прав', errors: {} } })
    syncWbStatus.mockRejectedValueOnce(error)
    const wrapper = await mountDialog(), reads = parcelGetById.mock.calls.length
    formValues.tnVed = 'unsaved value'
    await wrapper.get('[data-testid="parcel-wb-status-action"]').trigger('click'); await resolveAll()
    if (status === 401) {
      expect(recoverPageLoad).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ replace: routerReplace }), error, 'Необходимо войти в систему', {
        diagnosticContext: 'WB parcel synchronization session recovery', message: 'Необходимо войти в систему'
      })
      expect(alertError).not.toHaveBeenCalled(); expect(reportError).not.toHaveBeenCalled()
    } else {
      expect(recoverPageLoad).not.toHaveBeenCalled(); expect(alertError).toHaveBeenCalledOnce()
      expect(reportError).toHaveBeenCalledExactlyOnceWith(error, { context: 'WB parcel synchronization' })
    }
    expect(formValues.tnVed).toBe('unsaved value')
    expect(parcelUpdate).not.toHaveBeenCalled(); expect(parcelGetById).toHaveBeenCalledTimes(reads)
    expect(syncWbStatus).toHaveBeenCalledOnce(); expect(alertInfo).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('does not trust partial result metadata in an untyped response', async () => {
    authIsAdmin.value = true
    registerItem.value = { ...registerItem.value, companyId: 2, theOtherCompanyId: 42, customsProcedureCode: 10 }
    const error = Object.assign(new Error('gateway failure'), { status: 502, data: { details: { result: { simulation: true, simulated: 99, issues: [{ parcelId: 3, kind: 'Rejected' }] } } } })
    syncWbStatus.mockRejectedValueOnce(error)
    const wrapper = await mountDialog()
    await wrapper.get('[data-testid="parcel-wb-status-action"]').trigger('click'); await resolveAll()
    expect(alertError).toHaveBeenCalledExactlyOnceWith('Результат передачи статуса РВБ неизвестен. Проверьте историю посылки перед повторной передачей')
    expect(wrapper.find('[data-testid="wb-details"]').exists()).toBe(false)
    expect(reportError).toHaveBeenCalledExactlyOnceWith(error, { context: 'WB parcel synchronization' })
    wrapper.unmount()
  })

  it.each([['shk', false], ['trackingNumber', false], ['shk', true]])('renders WB validation below %s once with optional general failure %s', async (field, general) => {
    authIsAdmin.value = true
    registerItem.value = { ...registerItem.value, companyId: 2, theOtherCompanyId: 42, customsProcedureCode: 10 }
    const message = field === 'shk' ? 'Не указан номер посылки' : 'Не указан трек-номер посылки'
    const data = { msg: message, code: 'WbSyncMissingTrackingNumber', errors: { [field]: [message], ...(general ? { '': ['Не удалось выполнить синхронизацию'] } : {}) } }
    syncWbStatus.mockRejectedValueOnce(Object.assign(new Error(message), { status: 400, data }))
    const wrapper = await mountDialog()
    await wrapper.get('[data-testid="parcel-wb-status-action"]').trigger('click'); await resolveAll()
    const feedback = wrapper.findAll('[role="alert"]').filter(item => item.text() === message)
    expect(feedback).toHaveLength(1)
    if (field === 'trackingNumber') expect(feedback[0].element.previousElementSibling.id).toBe('trackingNumber')
    expect(alertError).toHaveBeenCalledTimes(general ? 1 : 0)
    if (general) expect(alertError.mock.calls[0][0]).toBe('Не удалось выполнить синхронизацию')
    await wrapper.get('[data-testid="parcel-wb-status-action"]').trigger('click'); await resolveAll()
    expect(wrapper.findAll('[role="alert"]').some(item => item.text() === message)).toBe(false)
    wrapper.unmount()
  })

  it.each([false, true])('shows the returned partial failure summary and issue details for simulation %s', async simulation => {
    authIsAdmin.value = true
    registerItem.value = { ...registerItem.value, companyId: 2, theOtherCompanyId: 42, customsProcedureCode: 10 }
    const { createPinia, setActivePinia } = await import('pinia')
    const { useAlertStore } = await vi.importActual('@/stores/alert.store.js')
    setActivePinia(createPinia()); const alerts = useAlertStore()
    alertError.mockImplementationOnce((error, options) => { const id = alerts.error(error, options); alertRef.value = alerts.alert; return id })
    const kind = simulation ? 'SimulationHistoryNotSaved' : 'HistoryNotSaved'
    const result = { simulation, total: 1, processed: 0, reported: 0, duplicates: 0, simulated: 0, skipped: 0, rejected: 0, conflicts: 0, issues: [{ parcelId: 3, kind }] }
    syncWbStatus.mockRejectedValueOnce(Object.assign(Error('technical failure'), { status: 500, data: { msg: 'История не сохранена', errors: {}, code: 'WbSyncHistoryPersistence', details: { result } } }))
    const wrapper = await mountDialog()
    await wrapper.get('[data-testid="parcel-wb-status-action"]').trigger('click'); await resolveAll()
    const alert = wrapper.get('[role="alert"]').text()
    expect(alert).toContain('История не сохранена'); expect(alert).toContain('Обработано: 0 из 1')
    expect(alert).toContain(simulation ? 'имитаций сохранено в истории: 0' : 'передано: 0')
    expect(wrapper.get('[data-testid="wb-details"]').text()).toContain(kind)
    expect(alertError).toHaveBeenCalledOnce(); expect(wrapper.text()).not.toContain('technical failure')
    wrapper.unmount()
  })

  it('dismisses its own WB result on unmount without dismissing a later parent alert', async () => {
    authIsAdmin.value = true
    registerItem.value = { ...registerItem.value, companyId: 2, theOtherCompanyId: 42, customsProcedureCode: 10 }
    const { createPinia, setActivePinia } = await import('pinia')
    const { useAlertStore } = await vi.importActual('@/stores/alert.store.js')
    setActivePinia(createPinia()); const alerts = useAlertStore()
    alertInfo.mockImplementationOnce((message, options) => { const id = alerts.info(message, options); alertRef.value = alerts.alert; return id })
    const wrapper = await mountDialog()
    await wrapper.get('[data-testid="parcel-wb-status-action"]').trigger('click'); await resolveAll()
    const owned = alerts.alert.id
    alerts.error('Сообщение родительской страницы')
    alertDismiss.mockImplementationOnce(id => alerts.dismiss(id))
    wrapper.unmount()
    expect(alertDismiss).toHaveBeenLastCalledWith(owned)
    expect(alerts.alert.message).toBe('Сообщение родительской страницы')
  })

  it('releases its own busy flag if administrator permission is lost during sending', async () => {
    authIsAdmin.value = true
    registerItem.value = { ...registerItem.value, companyId: 2, theOtherCompanyId: 42, customsProcedureCode: 10 }
    let finish
    syncWbStatus.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
    const wrapper = await mountDialog()
    await wrapper.get('[data-testid="parcel-wb-status-action"]').trigger('click')
    authIsAdmin.value = false; finish({ issues: [] }); await resolveAll()
    expect(wrapper.get('[data-testid="parcel-header-actions"]').attributes('data-actions-disabled')).toBe('false')
    expect(alertInfo).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('disables the magenta action on read-only registers and retains administrator history', async () => {
    authIsAdmin.value=true
    registerItem.value={...registerItem.value,companyId:2,theOtherCompanyId:42,customsProcedureCode:10,readOnly:true}
    const wrapper=await mountDialog()
    const button=wrapper.get('[data-testid="parcel-wb-status-action"]')
    expect(button.attributes('disabled')).toBeDefined()
    expect(button.attributes('variant')).toBe('magenta')
    expect(button.attributes('icon')).toBe('fa-solid fa-w')
    expect(button.attributes('aria-label')).toBe('Синхронизировать статус')
    const group = button.element.parentElement
    expect(group.classList.contains('header-actions-group')).toBe(true)
    expect(group).toBe(wrapper.get('[data-testid="parcel-history-action"]').element.parentElement)
    expect(wrapper.get('[data-testid="parcel-header-actions"]').element.contains(group)).toBe(true)
    const lookups=fetchCompanyList.mock.calls.length
    await button.trigger('click'); await resolveAll()
    expect(parcelUpdate).not.toHaveBeenCalled(); expect(generateXml).not.toHaveBeenCalled()
    expect(routerPush).not.toHaveBeenCalled(); expect(fetchCompanyList).toHaveBeenCalledTimes(lookups)
    authIsAdmin.value=false; await nextTick()
    expect(wrapper.find('[data-testid="parcel-wb-status-action"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="parcel-history-action"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="parcel-header-actions"]').element.contains(group)).toBe(false)
    wrapper.unmount()
  })


  it('shows passport verification action and indicator only for Import SrLogistPlus users', async () => {
    let wrapper = await mountDialog()

    expect(wrapper.find('[data-tooltip="Проверить паспорт"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="passport-check-actions"]').exists()).toBe(true)
    const icon = wrapper.get('[data-testid="passport-check-status-icon"]')
    expect(icon.attributes('data-icon')).toBe('fa-solid fa-circle-check')
    expect(icon.classes()).toEqual(
      expect.arrayContaining(['passport-check-status__icon--color-no-issues'])
    )

    await wrapper.get('[data-tooltip="Сохранить и проверить паспорт"]').trigger('click')
    await resolveAll()
    expect(runCheckStatusAction).toHaveBeenCalledWith(
      expect.objectContaining({ id: 3 }),
      expect.any(Function),
      expect.any(Object),
      expect.any(Object),
      expect.any(Object),
      expect.any(Function),
      expect.any(Object),
      expect.objectContaining({
        updateParcel: expect.any(Function),
        beforeAction: expect.any(Function)
      })
    )
    await runCheckStatusAction.mock.calls.at(-1)[1](3)
    expect(parcelCheckPassport).toHaveBeenCalledWith(3, true)
    await wrapper.get('[data-tooltip="Очистить"]').trigger('click')
    await resolveAll()
    expect(runCheckStatusAction).toHaveBeenCalledWith(
      expect.objectContaining({ id: 3 }),
      parcelClearPassportCheck,
      expect.any(Object),
      expect.any(Object),
      expect.any(Object),
      expect.any(Function),
      expect.any(Object),
      expect.objectContaining({
        updateParcel: expect.any(Function),
        beforeAction: expect.any(Function)
      })
    )

    registerItem.value = { ...registerItem.value, passportCheckWasFinished: true }
    confirmMock.mockResolvedValue(false)
    const clearCall = runCheckStatusAction.mock.calls.find(
      (call) => call[1] === parcelClearPassportCheck
    )
    await expect(clearCall[7].beforeAction()).resolves.toBe(false)
    expect(registerGetById).toHaveBeenCalledWith(12)
    expect(confirmMock).toHaveBeenCalledWith(expect.objectContaining({
      content: expect.stringContaining('Вы очищаете статус проверки паспорта')
    }))
    wrapper.unmount()

    resetState()
    registerItem.value = {
      ...registerItem.value,
      customsProcedureCode: CUSTOMS_PROCEDURE_EXPORT
    }
    wrapper = await mountDialog()
    expect(wrapper.find('[data-testid="passport-check-actions"]').exists()).toBe(false)
    expect(wrapper.find('[data-tooltip="Сохранить и проверить паспорт"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="passport-check-status-icon"]').exists()).toBe(false)
    wrapper.unmount()

    resetState()
    authIsSrLogistPlus.value = false
    wrapper = await mountDialog()
    expect(wrapper.find('[data-testid="passport-check-actions"]').exists()).toBe(false)
    expect(wrapper.find('[data-tooltip="Сохранить и проверить паспорт"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="passport-check-status-icon"]').exists()).toBe(false)
  })

  it('disables WbrN parcel action buttons except cancel for MarkedByPartner parcels', async () => {
    const markedByPartner = CheckStatusCode.MarkedByPartner.value
    formValues = { ...baseParcel, checkStatus: markedByPartner }
    parcelItem.value = { ...baseParcel, checkStatus: markedByPartner }

    const wrapper = await mountDialog()

    expect(
      wrapper.get('[data-testid="parcel-header-actions"]').attributes('data-actions-disabled')
    ).toBe('true')
    for (const testId of ['next-parcel', 'next-issue', 'back', 'save', 'lookup', 'download']) {
      expect(wrapper.get(`[data-testid="${testId}"]`).attributes('disabled')).toBeDefined()
    }
    expect(wrapper.get('[data-testid="cancel"]').attributes('disabled')).toBeUndefined()

    expect(wrapper.get('[data-testid="parcel-status-section"]').attributes('data-disabled')).toBe(
      'true'
    )
    expect(
      wrapper.get('[data-testid="parcel-status-section"]').attributes('data-clear-disabled')
    ).toBe('true')
    for (const testId of [
      'validate-sw',
      'validate-sw-ex',
      'validate-fc',
      'approve',
      'approve-excise',
      'clear-check-status',
      'check-for-duplicate'
    ]) {
      expect(wrapper.get(`[data-testid="${testId}"]`).attributes('disabled')).toBeDefined()
    }

    expect(wrapper.get('[data-testid="feacn-code-editor"]').attributes('data-disabled')).toBe(
      'true'
    )
    expect(wrapper.get('[data-tooltip="Показать описание"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="parcel-number-ext"]').attributes('disabled')).toBeDefined()
    expect(
      wrapper.get('[data-testid="product-link-with-actions"]').attributes('data-disabled')
    ).toBe('true')
    expect(wrapper.get('[data-testid="view-image"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="delete-image"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="article-with-h"]').attributes('data-disabled')).toBe('true')
    expect(wrapper.get('[data-testid="approve-notification"]').attributes('disabled')).toBeDefined()
  })

  it('leaves a read-only parcel without sending an update', async () => {
    parcelItem.value = { ...baseParcel, readOnly: true }
    const wrapper = await mountDialog()
    parcelUpdate.mockClear()

    expect(wrapper.text()).toContain('Посылка доступна только для просмотра')
    expect(
      wrapper.get('[data-testid="parcel-header-actions"]').attributes('data-mutation-disabled')
    ).toBe('true')

    await wrapper.get('[data-testid="save"]').trigger('click')
    await resolveAll()

    const statusSection = wrapper.findComponent({ name: 'ParcelStatusSection' })
    for (const event of [
      'validate-sw',
      'validate-sw-ex',
      'validate-fc',
      'approve',
      'approve-excise',
      'clear-check-status',
      'check-for-duplicate'
    ]) {
      statusSection.vm.$emit(event, formValues)
      await resolveAll()
    }
    wrapper.findComponent({ name: 'ArticleWithH' }).vm.$emit('approve-notification')
    await resolveAll()

    expect(parcelUpdate).not.toHaveBeenCalled()
    expect(validateParcelData).not.toHaveBeenCalled()
    expect(approveParcel).not.toHaveBeenCalled()
    expect(approveParcelWithExcise).not.toHaveBeenCalled()
    expect(approveParcelWithNotification).not.toHaveBeenCalled()
    expect(runCheckStatusAction).not.toHaveBeenCalled()
    expect(routerPush).toHaveBeenCalledWith({
      path: '/registers/12/parcels',
      query: { selectedParcelId: '3', mode: OP_MODE_PAPERWORK }
    })
  })

  it('locks repeated Save events while an update is in progress', async () => {
    const wrapper = await mountDialog()
    let releaseSave
    parcelUpdate.mockImplementationOnce(() => new Promise((resolve) => {
      releaseSave = resolve
    }))
    const actionBar = wrapper.findComponent({ name: 'ParcelHeaderActionsBar' })

    actionBar.vm.$emit('save')
    await nextTick()
    await Promise.resolve()
    actionBar.vm.$emit('save')
    await nextTick()

    expect(parcelUpdate).toHaveBeenCalledTimes(1)
    releaseSave()
    await resolveAll()
  })

  it('keeps the editor open when an excluded single-parcel status is cancelled', async () => {
    formValues.statusId = 6
    confirmMock.mockResolvedValue(false)
    const wrapper = await mountDialog()
    parcelUpdate.mockClear()
    routerPush.mockClear()

    await wrapper.get('[data-testid="save"]').trigger('click')
    await resolveAll()

    expect(confirmMock).toHaveBeenCalledWith(expect.objectContaining({
      confirmationText: 'Изменить',
      cancellationText: 'Не изменять',
      content: expect.stringContaining('статус посылки на «Не выгружать»')
    }))
    expect(parcelUpdate).not.toHaveBeenCalled()
    expect(routerPush).not.toHaveBeenCalled()
  })

  it('preserves navigation context across next and previous parcel targets', async () => {
    const returnUrl = '/scanjobs/42/monitor/boxes/7'
    const boxId = 17
    nextParcels.mockResolvedValueOnce({
      withoutIssues: { ...baseParcel, id: 4, shk: 'SHK-NEXT' },
      withIssues: { ...baseParcel, id: 5, shk: 'SHK-ISSUE' }
    })
    const wrapper = await mountDialog({ mode: OP_MODE_WAREHOUSE, returnUrl, boxId })

    expect(nextParcels).toHaveBeenCalledWith(3, { boxId, mode: OP_MODE_WAREHOUSE })

    await wrapper.get('[data-testid="next-parcel"]').trigger('click')
    await resolveAll()

    expect(parcelUpdate).toHaveBeenCalledWith(3, expect.objectContaining({ id: 3 }))
    expect(parcelItem.value.id).toBe(3)
    expect(authStore.selectedParcelId).toBe(3)
    expect(routerReplace).toHaveBeenCalledWith({
      name: 'Редактирование посылки',
      params: { id: 4, registerId: 12 },
      query: { mode: OP_MODE_WAREHOUSE, returnUrl, boxId: String(boxId) }
    })

    Object.assign(formValues, { ...baseParcel, id: 3 })
    wrapper.unmount()
    nextParcels.mockResolvedValueOnce({ withoutIssues: null, withIssues: null })
    const exhaustedWrapper = await mountDialog({ mode: OP_MODE_WAREHOUSE, returnUrl, boxId })
    await exhaustedWrapper.get('[data-testid="next-issue"]').trigger('click')
    await resolveAll()
    expect(routerPush).toHaveBeenCalledWith(returnUrl)

    resetState()
    parcelViewsBack.mockResolvedValueOnce({ ...baseParcel, id: 2, shk: 'SHK-PREV' })
    const backWrapper = await mountDialog({ mode: OP_MODE_WAREHOUSE, returnUrl, boxId })
    await backWrapper.get('[data-testid="back"]').trigger('click')
    await resolveAll()
    expect(parcelItem.value.id).toBe(3)
    expect(authStore.selectedParcelId).toBe(3)
    expect(routerReplace).toHaveBeenCalledWith({
      name: 'Редактирование посылки',
      params: { id: 2, registerId: 12 },
      query: { mode: OP_MODE_WAREHOUSE, returnUrl, boxId: String(boxId) }
    })
  })

  it('runs WbrN validation, approval, notification, check-status, and lookup actions', async () => {
    const wrapper = await mountDialog()

    await wrapper.get('[data-testid="validate-sw"]').trigger('click')
    await resolveAll()
    await wrapper.get('[data-testid="validate-sw-ex"]').trigger('click')
    await resolveAll()
    await wrapper.get('[data-testid="validate-fc"]').trigger('click')
    await resolveAll()
    expect(validateParcelData).toHaveBeenCalledTimes(3)
    expect(validateParcelData).toHaveBeenCalledWith(
      expect.objectContaining({ id: 3 }),
      parcelItem,
      expect.any(Object),
      true,
      0,
      expect.any(Function),
      expect.any(Object)
    )
    expect(validateParcelData).toHaveBeenCalledWith(
      expect.objectContaining({ id: 3 }),
      parcelItem,
      expect.any(Object),
      true,
      1,
      expect.any(Function),
      expect.any(Object)
    )
    expect(validateParcelData).toHaveBeenCalledWith(
      expect.objectContaining({ id: 3 }),
      parcelItem,
      expect.any(Object),
      false,
      undefined,
      expect.any(Function),
      expect.any(Object)
    )

    await wrapper.get('[data-testid="approve"]').trigger('click')
    await resolveAll()
    expect(approveParcel).toHaveBeenCalledWith(
      expect.objectContaining({ id: 3 }),
      parcelItem,
      expect.any(Object),
      undefined,
      expect.any(Function),
      expect.any(Object)
    )

    await wrapper.get('[data-testid="approve-excise"]').trigger('click')
    await resolveAll()
    expect(approveParcelWithExcise).toHaveBeenCalledWith(
      expect.objectContaining({ id: 3 }),
      parcelItem,
      expect.any(Object),
      expect.any(Function),
      expect.any(Object)
    )
    expect(setFieldValue).toHaveBeenCalledWith('tnVed', '6403999300')

    await wrapper.get('[data-testid="approve-notification"]').trigger('click')
    await resolveAll()
    expect(approveParcelWithNotification).toHaveBeenCalledWith(
      expect.objectContaining({ id: 3 }),
      parcelItem,
      expect.any(Object),
      expect.any(Function),
      expect.any(Object)
    )

    await wrapper.get('[data-testid="clear-check-status"]').trigger('click')
    await resolveAll()
    await wrapper.get('[data-testid="check-for-duplicate"]').trigger('click')
    await resolveAll()
    expect(runCheckStatusAction).toHaveBeenCalledWith(
      expect.objectContaining({ id: 3 }),
      parcelClearCheckStatus,
      expect.any(Object),
      expect.any(Object),
      expect.any(Object),
      expect.any(Function),
      expect.any(Object),
      expect.objectContaining({ updateParcel: expect.any(Function), beforeAction: null })
    )
    expect(runCheckStatusAction).toHaveBeenCalledWith(
      expect.objectContaining({ id: 3 }),
      parcelCheckForDuplicate,
      expect.any(Object),
      expect.any(Object),
      expect.any(Object),
      expect.any(Function),
      expect.any(Object),
      expect.objectContaining({ updateParcel: expect.any(Function), beforeAction: null })
    )

    await wrapper.get('[data-testid="lookup"]').trigger('click')
    await resolveAll()
    expect(parcelUpdate).toHaveBeenCalledWith(3, expect.objectContaining({ id: 3 }))
    expect(parcelLookupFeacnCode).toHaveBeenCalledWith(3)
    expect(parcelGetById).toHaveBeenCalledWith(3)
  })

  it('handles product image actions, article fellows, description toggle, and report refresh', async () => {
    const wrapper = await mountDialog()

    expect(wrapper.get('[data-tooltip="Показать описание"]').exists()).toBe(true)
    await wrapper.get('[data-tooltip="Показать описание"]').trigger('click')
    await nextTick()
    expect(wrapper.get('[data-tooltip="Скрыть описание"]').exists()).toBe(true)

    await wrapper.get('[data-testid="view-image"]').trigger('click')
    await resolveAll()
    expect(openImageOverlay).toHaveBeenCalledWith(3)

    await wrapper.get('[data-testid="delete-image"]').trigger('click')
    await resolveAll()
    expect(deleteProductImage).toHaveBeenCalledWith(
      expect.objectContaining({ id: 3 }),
      expect.any(Object),
      expect.any(Object),
      expect.any(Object),
      expect.any(Function),
      expect.any(Object)
    )

    await wrapper.get('[data-testid="fellows"]').trigger('click')
    expect(handleFellowsClick).toHaveBeenCalledWith(12, 'SHK-N-EDIT')

    parcelGetById.mockClear()
    window.dispatchEvent(new Event(DEC_REPORT_UPLOADED_EVENT))
    await resolveAll()
    expect(parcelGetById).toHaveBeenCalledWith(3)

    imageOverlayOpen.value = true
    await nextTick()
    closeImageOverlay.mockClear()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(closeImageOverlay).toHaveBeenCalled()

    closeImageOverlay.mockClear()
    await wrapper.get('[data-testid="close-overlay"]').trigger('click')
    expect(closeImageOverlay).toHaveBeenCalledTimes(1)
  })

  it('handles Feacn editor state changes and helper errors', async () => {
    const wrapper = await mountDialog()

    await wrapper.get('[data-testid="update-item"]').trigger('click')
    expect(parcelItem.value).toEqual({ id: 99, shk: 'SHK-UPDATED' })

    await wrapper.get('[data-testid="overlay-on"]').trigger('click')
    await nextTick()
    expect(wrapper.get('[data-testid="form"]').classes()).toContain('form-disabled')

    await wrapper.get('[data-testid="overlay-off"]').trigger('click')
    await wrapper.get('[data-testid="running-on"]').trigger('click')
    await nextTick()
    expect(
      wrapper.get('[data-testid="parcel-header-actions"]').attributes('data-download-disabled')
    ).toBe('true')
    await wrapper.get('[data-testid="running-off"]').trigger('click')

    parcelItem.value = { ...baseParcel }
    validateParcelData.mockRejectedValueOnce(new Error('validation failed'))
    await wrapper.get('[data-testid="validate-sw"]').trigger('click')
    await resolveAll()
    expect(alertError).toHaveBeenCalledWith('validation failed')

    parcelUpdate.mockRejectedValueOnce(new Error('save failed'))
    await wrapper.get('[data-testid="save"]').trigger('click')
    await resolveAll()
    expect(alertError).toHaveBeenCalledWith('save failed')
  })

  it('renders parcel and alert errors and reports download and lookup failures', async () => {
    parcelItem.value = {
      ...baseParcel,
      error: 'parcel load failed',
      blockedByFellowItem: true
    }
    alertRef.value = { id: 17, severity: 'error', message: 'WbrN edit alert' }
    const wrapper = await mountDialog()

    expect(wrapper.text()).toContain('WbrN edit alert')
    expect(
      wrapper.get('[data-testid="parcel-header-actions"]').attributes('data-download-disabled')
    ).toBe('true')
    await wrapper.get('.alert .close').trigger('click')
    expect(alertDismiss).toHaveBeenCalledWith(17)

    parcelItem.value = { ...baseParcel }
    registerItem.value = { ...registerItem.value, customsProcedureCode: 10 }
    await nextTick()
    generateXml.mockRejectedValueOnce(new Error('xml failed'))
    await wrapper.get('[data-testid="download"]').trigger('click')
    await resolveAll()
    expect(alertError).toHaveBeenCalledWith('xml failed')

    parcelUpdate.mockRejectedValueOnce(new Error('lookup failed'))
    await wrapper.get('[data-testid="lookup"]').trigger('click')
    await resolveAll()
    expect(alertError).toHaveBeenCalledWith('lookup failed')
    expect(parcelGetById).toHaveBeenCalledWith(3)
  })

  it('falls back to list when back navigation has no previous parcel', async () => {
    parcelViewsBack.mockResolvedValueOnce(null)
    const wrapper = await mountDialog({ mode: OP_MODE_WAREHOUSE })

    await wrapper.get('[data-testid="back"]').trigger('click')
    await resolveAll()

    expect(routerPush).toHaveBeenCalledWith({
      path: '/registers/12/parcels',
      query: { selectedParcelId: '3', mode: OP_MODE_WAREHOUSE }
    })
  })

  it('reports approval, notification, refresh, submit, and back errors', async () => {
    const wrapper = await mountDialog()

    approveParcel.mockRejectedValueOnce(new Error('approve failed'))
    await wrapper.get('[data-testid="approve"]').trigger('click')
    await resolveAll()
    expect(alertError).toHaveBeenCalledWith('approve failed')

    approveParcelWithExcise.mockRejectedValueOnce(new Error('excise failed'))
    await wrapper.get('[data-testid="approve-excise"]').trigger('click')
    await resolveAll()
    expect(alertError).toHaveBeenCalledWith('excise failed')

    approveParcelWithNotification.mockRejectedValueOnce(new Error('notification failed'))
    await wrapper.get('[data-testid="approve-notification"]').trigger('click')
    await resolveAll()
    expect(alertError).toHaveBeenCalledWith('notification failed')

    parcelGetById.mockRejectedValueOnce(new Error('refresh failed'))
    window.dispatchEvent(new Event(DEC_REPORT_UPLOADED_EVENT))
    await resolveAll()
    expect(alertError).toHaveBeenCalledWith(expect.objectContaining({ message: 'refresh failed' }))

    parcelUpdate.mockRejectedValueOnce(new Error('submit failed'))
    await wrapper.get('[data-testid="next-parcel"]').trigger('click')
    await resolveAll()
    expect(alertError).toHaveBeenCalledWith('submit failed', {
      fallback: 'Не удалось сохранить посылку'
    })
    expect(routerPush).not.toHaveBeenCalled()
    expect(routerReplace).not.toHaveBeenCalled()

    parcelUpdate.mockResolvedValueOnce()
    parcelViewsBack.mockRejectedValueOnce(new Error('back failed'))
    await wrapper.get('[data-testid="back"]').trigger('click')
    await resolveAll()
    expect(alertError).toHaveBeenCalledWith('back failed')
  })

})
