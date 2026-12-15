/* @vitest-environment jsdom */
// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import { createVuetify } from 'vuetify'
import { VDataTable } from 'vuetify/components'
import CustomsDecisionsList from '@/lists/CustomsDecisions_List.vue'
import RegisterCustomsDecisionsList from '@/lists/RegisterCustomsDecisions_List.vue'
import CustomsDecisionsView from '@/views/CustomsDecisions_View.vue'
import RegisterCustomsDecisionsView from '@/views/RegisterCustomsDecisions_View.vue'
import RegisterDecsList from '@/lists/RegisterDecs_List.vue'
import ActionButton from '@/components/ActionButton.vue'
import ClickableCell from '@/components/ClickableCell.vue'
import CustomsDecisionsTable from '@/components/CustomsDecisionsTable.vue'
import TruncateTooltipCell from '@/components/TruncateTooltipCell.vue'
import PaginationFooter from '@/components/PaginationFooter.vue'
import { defaultGlobalStubs } from './helpers/test-utils.js'
import { OP_MODE_PAPERWORK } from '@/helpers/op.mode.js'
import * as errorHelpers from '@/helpers/error.helpers.js'
import router from '@/router'

const decisionsRef = ref([])
const decisionSourcesRef = ref(null)
const decisionsColumnsRef = ref([])
const decisionsCustomsProcedureRef = ref(null)
const loadingRef = ref(false)
const accountVersionRef = ref(0)
const alertRef = ref(null)
const perPageRef = ref(10)
const sortByRef = ref([{ key: 'rowNumber', order: 'asc' }])
const pageRef = ref(1)
const searchRef = ref('')

const ensureOpsLoadedMock = vi.hoisted(() => vi.fn())
const registerOpsMock = vi.hoisted(() => vi.fn())
const getCustomsMock = vi.hoisted(() => vi.fn())
const deleteCustomsMock = vi.hoisted(() => vi.fn())
const confirmCustomsMock = vi.hoisted(() => vi.fn())

vi.mock('@/helpers/fetch.wrapper.js', () => ({
  fetchWrapper: { get: getCustomsMock, delete: deleteCustomsMock }
}))

vi.mock('@/composables/useAppConfirm.js', () => ({
  useAppConfirm: () => confirmCustomsMock
}))

vi.mock('@/stores/registers.store.js', () => ({
  useRegistersStore: () => ({
    ensureOpsLoaded: registerOpsMock,
    getTransportationDocument: () => 'Авиа накладная'
  })
}))
const getDecisionsMock = vi.hoisted(() => vi.fn())
const resetDecisionsMock = vi.hoisted(() => vi.fn())
const dismissMock = vi.hoisted(() => vi.fn())
const alertErrorMock = vi.hoisted(() => vi.fn())

let customsReportsStoreMock
let alertStoreMock
let authStoreMock
const routerPushMock = vi.hoisted(() => vi.fn())
const routerBackMock = vi.hoisted(() => vi.fn())
const routerReplaceMock = vi.hoisted(() => vi.fn())
const routerOnErrorMock = vi.hoisted(() => vi.fn())
const routerAfterEachMock = vi.hoisted(() => vi.fn())
const stopRouterErrorMock = vi.hoisted(() => vi.fn())
const stopRouterAfterEachMock = vi.hoisted(() => vi.fn())
const routerHistoryState = vi.hoisted(() => ({ back: null }))

const fullColumnKeys = [
  'id',
  'parcelNumber',
  'processingResult',
  'uin',
  'dTag',
  'masterInvoice',
  'recipient',
  'description',
  'tnVed',
  'quantity',
  'totalWeight',
  'totalCost',
  'previousMonthValueOrWeight',
  'customsDutiesAndTaxes',
  'customsFees',
  'prohibitionsAndRestrictions',
  'customsPaymentReservationId',
  'dateTime',
  'comments',
  'source'
]

const exportColumnKeys = [
  'id',
  'parcelNumber',
  'processingResult',
  'uin',
  'dTag',
  'recipient',
  'description',
  'tnVed',
  'quantity',
  'totalWeight',
  'totalCost',
  'dateTime',
  'comments',
  'source'
]

function createFullDecision() {
  return {
    id: 1,
    rowNumber: 9,
    parcelNumber: 'PN-001',
    processingResult: 'Выпущено',
    uin: 'UIN-001',
    dTag: 'DTAG-001',
    masterInvoice: 'MASTER-001',
    recipient: 'Получатель',
    description: 'УИН:UIN-001; описание',
    tnVed: '1234567890',
    prevTnVed: '0987654321',
    quantity: '2',
    totalWeight: '3.4',
    weightUnit: 'кг',
    totalCost: '99.95',
    currency: 'USD',
    previousMonthValueOrWeight: 'предыдущий месяц',
    customsDutiesAndTaxes: 'пошлины и налоги',
    customsFees: 'сборы',
    prohibitionsAndRestrictions: 'запреты',
    customsPaymentReservationId: 12345,
    dateTime: '2026-05-07T10:30:00+03:00',
    comments: '10-выпуск'
  }
}

const testStubs = {
  ...defaultGlobalStubs,
  'v-data-table': {
    name: 'v-data-table',
    inheritAttrs: false,
    emits: [
      'update:itemsPerPage',
      'update:items-per-page',
      'update:page',
      'update:sortBy',
      'update:sort-by'
    ],
    props: [
      'items',
      'headers',
      'loading',
      'itemsPerPage',
      'itemsPerPageOptions',
      'page',
      'sortBy',
      'density',
      'class',
      'itemValue'
    ],
    template: `
      <div class="v-data-table-stub" data-testid="v-data-table">
        <div class="v-data-table-header-row">
          <div
            v-for="header in headers"
            :key="header.key"
            class="v-data-table-header-cell"
            :data-column-key="header.key + '-header'"
          >
            <slot
              :name="'header.' + header.key"
              :column="header"
              :sort-by="sortBy"
              :is-sorted="isSorted"
              :get-sort-icon="getSortIcon"
            >
              {{ header.title }}
            </slot>
          </div>
        </div>
        <div v-for="(item, i) in items" :key="i" class="v-data-table-row">
          <template v-if="$slots.item">
            <slot name="item" :item="item" :columns="headers"></slot>
          </template>
          <template v-else>
            <div v-for="header in headers" :key="header.key" class="v-data-table-cell">
              <slot :name="'item.' + header.key" :item="item">
                {{ item[header.key] }}
              </slot>
            </div>
          </template>
        </div>
        <slot></slot>
        <slot name="bottom" />
      </div>
    `,
    methods: {
      isSorted(header) {
        return Array.isArray(this.sortBy) && this.sortBy.some((item) => item.key === header.key)
      },
      getSortIcon(header) {
        const item = Array.isArray(this.sortBy)
          ? this.sortBy.find((item) => item.key === header.key)
          : null
        return item?.order === 'desc' ? '$sortDesc' : '$sortAsc'
      }
    }
  },
  'v-data-table-server': {
    name: 'v-data-table-server',
    inheritAttrs: false,
    emits: [
      'update:itemsPerPage',
      'update:items-per-page',
      'update:page',
      'update:sortBy',
      'update:sort-by'
    ],
    props: [
      'items',
      'headers',
      'loading',
      'itemsPerPage',
      'itemsPerPageOptions',
      'page',
      'sortBy',
      'density',
      'class',
      'itemValue',
      'itemsLength'
    ],
    template: `
      <div class="v-data-table-server-stub" data-testid="v-data-table">
        <div class="v-data-table-header-row">
          <div
            v-for="header in headers"
            :key="header.key"
            class="v-data-table-header-cell"
            :data-column-key="header.key + '-header'"
          >
            <slot
              :name="'header.' + header.key"
              :column="header"
              :sort-by="sortBy"
              :is-sorted="isSorted"
              :get-sort-icon="getSortIcon"
            >
              {{ header.title }}
            </slot>
          </div>
        </div>
        <div v-for="(item, i) in items" :key="i" class="v-data-table-row">
          <template v-if="$slots.item">
            <slot name="item" :item="item" :columns="headers"></slot>
          </template>
          <template v-else>
            <div v-for="header in headers" :key="header.key" class="v-data-table-cell">
              <slot :name="'item.' + header.key" :item="item">
                {{ item[header.key] }}
              </slot>
            </div>
          </template>
        </div>
        <slot></slot>
      </div>
    `,
    methods: {
      isSorted(header) {
        return Array.isArray(this.sortBy) && this.sortBy.some((item) => item.key === header.key)
      },
      getSortIcon(header) {
        const item = Array.isArray(this.sortBy)
          ? this.sortBy.find((item) => item.key === header.key)
          : null
        return item?.order === 'desc' ? '$sortDesc' : '$sortAsc'
      }
    }
  }
}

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

vi.mock('@/stores/customs.reports.store.js', () => ({
  useCustomsReportsStore: () => customsReportsStoreMock
}))

vi.mock('@/stores/alert.store.js', () => ({
  useAlertStore: () => alertStoreMock
}))

vi.mock('@/stores/auth.store.js', () => ({
  useAuthStore: () => authStoreMock
}))

vi.mock('@/router', () => ({
  default: {
    push: routerPushMock,
    back: routerBackMock,
    replace: routerReplaceMock,
    resolve: (location) => ({
      fullPath: typeof location === 'string' ? location :
        `${location.path}?${new URLSearchParams(location.query)}`
    }),
    onError: routerOnErrorMock,
    afterEach: routerAfterEachMock,
    options: { history: { state: routerHistoryState } },
    currentRoute: ref({ fullPath: '/customs-reports/5/decisions' })
  }
}))

describe('Customs decision lists', () => {
  let wrapper

  afterEach(() => {
    if (wrapper) {
      wrapper.unmount()
      wrapper = null
    }
    vi.restoreAllMocks()
  })

  beforeEach(() => {
    vi.clearAllMocks()
    routerHistoryState.back = null
    router.currentRoute.value = { fullPath: '/customs-reports/5/decisions' }
    routerBackMock.mockReset()
    routerOnErrorMock.mockReset().mockReturnValue(stopRouterErrorMock)
    routerAfterEachMock.mockReset().mockReturnValue(stopRouterAfterEachMock)
    routerReplaceMock.mockReset().mockResolvedValue(undefined)
    getDecisionsMock.mockReset().mockResolvedValue(undefined)
    ensureOpsLoadedMock.mockReset().mockResolvedValue(undefined)
    decisionSourcesRef.value = null
    resetDecisionsMock.mockReset()
    accountVersionRef.value = 0
    decisionsRef.value = []
    decisionsColumnsRef.value = []
    decisionsCustomsProcedureRef.value = null
    loadingRef.value = false
    alertRef.value = null
    searchRef.value = ''
    perPageRef.value = 10
    sortByRef.value = [{ key: 'rowNumber', order: 'asc' }]
    pageRef.value = 1

    customsReportsStoreMock = {
      decisions: decisionsRef,
      decisionSources: decisionSourcesRef,
      ensureOpsLoaded: ensureOpsLoadedMock,
      decisionsLoading: loadingRef,
      accountVersion: accountVersionRef,
      decisionsTotalCount: ref(0),
      decisionsColumns: decisionsColumnsRef,
      decisionsCustomsProcedure: decisionsCustomsProcedureRef,
      getDecisions: getDecisionsMock,
      resetDecisions: resetDecisionsMock
    }

    alertStoreMock = {
      get alert() {
        return alertRef.value
      },
      dismiss: dismissMock,
      error: alertErrorMock.mockImplementation((error, options) => {
        alertRef.value = { id: 1, severity: 'error', message: errorHelpers.getErrorMessage(error, options?.fallback) }
        return 1
      })
    }

    authStoreMock = { hasLogistRole: true }
    Object.defineProperties(authStoreMock, {
      customsdecisions_per_page: {
        get: () => perPageRef.value,
        set: (val) => {
          perPageRef.value = val
        }
      },
      customsdecisions_sort_by: {
        get: () => sortByRef.value,
        set: (val) => {
          sortByRef.value = val
        }
      },
      customsdecisions_page: {
        get: () => pageRef.value,
        set: (val) => {
          pageRef.value = val
        }
      },
      customsdecisions_search: {
        get: () => searchRef.value,
        set: (val) => {
          searchRef.value = val
        }
      }
    })
  })

  it('opens the source report and keeps synchronization text unlinked', async () => {
    const registerPath = '/registers/11/customs-decisions?decId=21'
    router.currentRoute.value = { fullPath: registerPath }
    decisionSourcesRef.value = [
      { value: 0, name: 'Отчёт о выпуске' }, { value: 1, name: 'Синхронизация' },
      { value: 2, name: 'Установлено вручную' }
    ]
    const row = { ...createFullDecision(), parcelId: 31, registerId: 11 }
    setupRegister({ decisions: [
      { ...row, id: 41, source: 0, customsReportId: 5, items: [{}, {}] },
      { ...row, id: 42, source: 1 },
      { ...row, id: 43, source: 0 },
      { ...row, id: 44, source: 2 }
    ] })
    wrapper = mount(RegisterCustomsDecisionsView, { props: { registerId: 11 }, global: { stubs: testStubs } })
    await flushPromises()

    const [report, sync, missingReport, manual] = wrapper.findAll('[data-column-key="source"]')
    expect(report.get('button').element.disabled).toBe(false)
    expect(sync.get('.unlinked-source').text()).toBe('Синхронизация')
    expect(missingReport.get('.unlinked-source').text()).toBe('Отчёт о выпуске')
    expect(sync.findComponent(ClickableCell).exists()).toBe(false)
    await sync.get('.unlinked-source').trigger('click')
    await missingReport.get('.unlinked-source').trigger('click')
    expect(routerPushMock).not.toHaveBeenCalled()

    await report.get('button').trigger('click')
    expect(routerPushMock).toHaveBeenCalledWith({
      path: '/customs-reports/5/decisions', query: { masterInvoice: 'MASTER-001', decisionId: '41', returnUrl: registerPath }
    })
    expect(wrapper.find('table[aria-label="Товары"]').exists()).toBe(false)
    await manual.getComponent(ClickableCell).trigger('click')
    expect(routerPushMock).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Редактирование посылки' }))

    routerPushMock.mockRejectedValueOnce(new Error('Route failure'))
    await report.get('button').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось открыть решения о выпуске')
    expect(alertErrorMock).toHaveBeenCalledOnce()
  })

  it('lets a search entered during positioning take precedence over the linked decision', async () => {
    vi.useFakeTimers()
    try {
      const pending = Promise.withResolvers()
      getDecisionsMock.mockReturnValueOnce(pending.promise)
      pageRef.value = 8
      wrapper = mount(CustomsDecisionsView, { props: { reportId: 5, decisionId: 41 }, global: { stubs: testStubs } })
      const input = wrapper.get('input')
      await input.setValue('UIN-NEW')
      pending.resolve({ items: [{ id: 41 }], pagination: { currentPage: 3 } })
      await vi.advanceTimersByTimeAsync(350)
      await flushPromises()

      expect(searchRef.value).toBe('UIN-NEW')
      expect(getDecisionsMock.mock.calls).toEqual([[5, { followDecisionId: 41 }], [5]])
      expect(pageRef.value).toBe(1)
      expect(wrapper.find('tr.selected-parcel-row').exists()).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })

  it('omits the stale source anchor from the parcel return route after browsing to another page', async () => {
    const registerPath = '/registers/11/customs-decisions?decId=21'
    const row = { ...createFullDecision(), id: 41, parcelId: 31, registerId: 11 }
    getDecisionsMock.mockImplementationOnce(async () => {
      decisionsRef.value = [row]
      return { items: [row], pagination: { currentPage: 2 } }
    })
    router.currentRoute.value = { fullPath: `/customs-reports/5/decisions?decisionId=41&returnUrl=${encodeURIComponent(registerPath)}` }
    wrapper = mount(CustomsDecisionsView, {
      props: { reportId: 5, decisionId: 41, returnUrl: registerPath }, global: { stubs: testStubs }
    })
    await flushPromises()

    getDecisionsMock.mockImplementationOnce(async () => {
      decisionsRef.value = [{ ...row, id: 42, parcelId: 32 }]
    })
    pageRef.value = 4
    await flushPromises()
    await wrapper.get('[data-column-key="parcelNumber"]').getComponent(ClickableCell).trigger('click')

    const target = routerPushMock.mock.lastCall[0]
    expect(target.params).toEqual({ id: 32, registerId: 11 })
    const returnUrl = new URL(target.query.returnUrl, 'http://localhost')
    expect(returnUrl.pathname).toBe('/customs-reports/5/decisions')
    expect(returnUrl.searchParams.has('decisionId')).toBe(false)
    expect(returnUrl.searchParams.get('returnUrl')).toBe(registerPath)
  })

  it.each([true])('closes to the source register URL with or without that history entry (%s)', async (fromRegister) => {
    const registerPath = '/registers/11/customs-decisions?decId=21'
    if (fromRegister) routerHistoryState.back = registerPath
    wrapper = mount(CustomsDecisionsView, {
      props: { reportId: 5, returnUrl: registerPath }, global: { stubs: testStubs }
    })
    await wrapper.get('[data-testid="customs-report-close"]').trigger('click')
    await flushPromises()

    if (fromRegister) {
      expect(routerBackMock).toHaveBeenCalledOnce()
      expect(routerReplaceMock).not.toHaveBeenCalled()
    } else {
      expect(routerReplaceMock).toHaveBeenCalledExactlyOnceWith(registerPath)
      expect(routerBackMock).not.toHaveBeenCalled()
    }
  })

  it.each([[8, 0]])('uses the fallback page for a missing linked decision (%s, %s rows)', async (currentPage, totalCount) => {
    pageRef.value = 8
    getDecisionsMock.mockResolvedValueOnce({ items: [], pagination: { currentPage, totalCount } })
    wrapper = mount(CustomsDecisionsView, { props: { reportId: 5, decisionId: 41 }, global: { stubs: testStubs } })
    await flushPromises()
    expect(getDecisionsMock).toHaveBeenCalledExactlyOnceWith(5, { followDecisionId: 41 })
    expect(pageRef.value).toBe(1)
    expect(wrapper.find('tr.selected-parcel-row').exists()).toBe(false)
  })

  it('keeps the position request when column metadata resets an unavailable sort', async () => {
    const row = { ...createFullDecision(), id: 41 }
    sortByRef.value = [{ key: 'customsPaymentReservationId', order: 'desc' }]
    getDecisionsMock.mockImplementationOnce(async () => {
      decisionsColumnsRef.value = exportColumnKeys
      return { items: [row], pagination: { currentPage: 2 } }
    }).mockImplementationOnce(async () => {
      decisionsRef.value = [row]
      return { items: [row], pagination: { currentPage: 3 } }
    })
    wrapper = mount(CustomsDecisionsView, { props: { reportId: 5, decisionId: 41 }, global: { stubs: testStubs } })
    await flushPromises()

    expect(sortByRef.value).toEqual([{ key: 'rowNumber', order: 'asc' }])
    expect(getDecisionsMock.mock.calls).toEqual([[5, { followDecisionId: 41 }], [5, { followDecisionId: 41 }]])
    expect(pageRef.value).toBe(3)
    expect(wrapper.get('tr.selected-parcel-row [data-column-key="id"]').text()).toBe('41')
  })

  it('displays a rejected positioned load in the report alert region once', async () => {
    pageRef.value = 8
    getDecisionsMock.mockRejectedValueOnce(new Error('Fetch failed'))
    wrapper = mount(CustomsDecisionsView, { props: { reportId: 5, decisionId: 41 }, global: { stubs: testStubs } })
    await flushPromises()

    expect(getDecisionsMock).toHaveBeenCalledExactlyOnceWith(5, { followDecisionId: 41 })
    expect(pageRef.value).toBe(1)
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось загрузить решения о выпуске')
    expect(alertErrorMock).toHaveBeenCalledOnce()
  })

  function setupRegister({ locked = false, canDelete = true, decisions = [createFullDecision()], appliedShipmentCount = 1, customsTotals, items } = {}) {
    authStoreMock.isShiftLeadPlus = canDelete
    registerOpsMock.mockResolvedValue(undefined)
    deleteCustomsMock.mockReset().mockResolvedValue(undefined)
    confirmCustomsMock.mockReset().mockResolvedValue(true)
    getCustomsMock.mockReset().mockImplementation(async url => url.endsWith('/decs')
      ? {
          register: { id: 11, dealNumber: 'A-11', invoiceNumber: '123', transportationTypeCode: 1, readOnly: locked, customsTotals },
          items: items ?? [{ id: 21, number: '100/010826/200', decisionCount: 1, decisionGoodsCount: 1,
            appliedShipmentCount, appliedGoodsCount: appliedShipmentCount, notAppliedShipmentCount: 0, notAppliedGoodsCount: 0 }]
        }
      : {
          items: decisions,
          pagination: { currentPage: 1, totalCount: 1 },
          columns: fullColumnKeys,
          customsProcedure: 'ЭК 10'
        })
  }

  function action(label) {
    return wrapper.findAllComponents(ActionButton).find(button => button.props('tooltipText') === label)
  }

  it('loads a URL-selected DEC, uses supported controls, and refreshes after a row deletion', async () => {
    setupRegister()
    wrapper = mount(RegisterCustomsDecisionsView, {
      props: { registerId: 11, decId: 21 }, global: { stubs: testStubs }
    })
    await flushPromises()
    expect(wrapper.text()).toContain('A-11')
    expect(getCustomsMock).toHaveBeenCalledWith(expect.stringContaining('/customs-decisions?page=1&pageSize=100'))
    expect(getCustomsMock).toHaveBeenCalledWith(expect.stringContaining('decId=21'))
    expect(registerOpsMock).toHaveBeenCalled()
    const table = wrapper.getComponent({ name: 'v-data-table-server' })
    expect(table.props('itemsPerPageOptions').map(option => option.value)).toEqual([10, 50, 100, 500])
    expect(table.props('headers').find(column => column.key === 'tnVed').sortable).toBe(false)
    expect(table.props('headers').find(column => column.key === 'actions').width).toBe('0%')
    expect(wrapper.get('[data-column-key="actions"]').findAllComponents(ActionButton)).toHaveLength(1)
    expect(table.props('headers').find(column => column.key === 'dateTime')).toMatchObject({
      width: '0%', minWidth: '112px', maxWidth: '112px'
    })
    const descriptionHeader = table.props('headers').find(column => column.key === 'description')
    expect(descriptionHeader.minWidth).toBe(descriptionHeader.width)

    action('Удалить решение').vm.$emit('click', { id: 1 })
    await flushPromises()
    expect(confirmCustomsMock).toHaveBeenCalledWith(expect.objectContaining({
      content: expect.stringContaining('решение №1')
    }))
    expect(confirmCustomsMock.mock.lastCall[0].content).toContain('восстановлена по предыдущему решению или очищена')
    expect(deleteCustomsMock).toHaveBeenCalledWith(expect.stringContaining('/registers/11/customs-decisions/1'))
    expect(getCustomsMock.mock.calls.filter(([url]) => url.endsWith('/decs'))).toHaveLength(2)
    table.vm.$emit('update:page', 9)
    await flushPromises()
    expect(getCustomsMock).toHaveBeenCalledWith(expect.stringContaining('page=9'))
    expect(table.props('page')).toBe(1)

    wrapper.getComponent({ name: 'v-select' }).vm.$emit('update:modelValue', null)
    await flushPromises()
    expect(routerReplaceMock).toHaveBeenLastCalledWith({
      name: 'Решения реестра', params: { registerId: 11 }, query: {}
    })

    await wrapper.setProps({ decId: null })
    await flushPromises()
    expect(getCustomsMock.mock.lastCall[0]).not.toContain('decId=')
    action('Удалить все решения для реестра').vm.$emit('click')
    await flushPromises()
    expect(deleteCustomsMock).toHaveBeenLastCalledWith(expect.stringMatching(/registers\/11\/customs-decisions$/))
    await wrapper.get('input').setValue('номер')
    action('Закрыть').vm.$emit('click')
    await flushPromises()
    expect(routerPushMock).toHaveBeenLastCalledWith({ name: 'ДТЭГ/ПТДЭГ реестра', params: { registerId: 11 } })
  })

  it('toggles grouped Alta goods from the decision row and opens each linked parcel', async () => {
    const registerPath = '/registers/11/customs-decisions?decId=21'
    router.currentRoute.value = { fullPath: registerPath }
    const alta = {
      id: 21, dTag: '10000000/291126/0000242', parcelNumber: '00042', rowNumber: 0,
      processingResult: 'Выпущено', source: 2, parcelId: 31, registerId: 11,
      items: [
        { description: 'Чай', tnVed: '1234567890', prevTnVed: '0987654321', quantity: '3', totalCost: '10.00',
          rowNumber: 467, parcelId: 31 },
        { description: 'Кофе', quantity: '1', totalCost: '9007199254740993.0001',
          rowNumber: 468, parcelId: 32 },
        { description: 'Какао', quantity: '1', totalCost: '0', rowNumber: 467 }
      ]
    }
    setupRegister({ locked: true, canDelete: false, decisions: [alta] })
    wrapper = mount(RegisterCustomsDecisionsView, {
      props: { registerId: 11 },
      global: { stubs: testStubs }
    })
    await flushPromises()
    const button = () => wrapper.get('[data-column-key="goods"] [aria-expanded]')
    const decisionRow = wrapper.get('tr.expandable-goods-row')
    expect(action('Товары').props('icon')).toBe('fa-solid fa-caret-right')
    expect(button().attributes('aria-label')).toBe('Товары')
    expect(button().attributes('aria-expanded')).toBe('false')
    expect(decisionRow.attributes('aria-expanded')).toBe('false')
    expect(decisionRow.attributes('tabindex')).toBe('0')
    expect(wrapper.get('[data-column-key="dTag"] .dtag-number').text()).toBe(alta.dTag)
    expect(wrapper.get('[data-column-key="dTag"] .secondary-line').text()).toBe('Позиции 467, 468')
    expect(action('Удалить решение')).toBeUndefined()
    const table = wrapper.getComponent({ name: 'v-data-table-server' })
    expect(table.props('itemsLength')).toBe(1)
    expect(table.props('headers').find(column => column.key === 'goods').width).toBe('0%')

    await decisionRow.get('.dtag-number').trigger('click')
    expect(decisionRow.attributes('aria-expanded')).toBe('true')
    expect(button().attributes('aria-expanded')).toBe('true')
    expect(action('Товары').props('icon')).toBe('fa-solid fa-caret-down')
    const goods = wrapper.get('table[aria-label="Товары"]')
    const columnKeys = table.props('headers').map(header => header.key)
    const descriptionIndex = columnKeys.indexOf('description')
    const costIndex = columnKeys.indexOf('totalCost')
    expect(Array.from(goods.element.closest('td').parentElement.cells, cell => cell.colSpan)).toEqual([
      descriptionIndex, costIndex - descriptionIndex + 1, columnKeys.length - costIndex - 1
    ])
    const tnVedHeader = wrapper.get('[data-column-key="tnVed-header"]').text()
    expect(goods.findAll('thead th').map(header => header.text())).toEqual([
      'Описание', tnVedHeader, 'Количество', 'Стоимость'
    ])
    expect(goods.findAll('tbody tr').map(row => row.findAll('td').map(cell => cell.text()))).toEqual([
      ['Чай', '12345678900987654321', '3', '10.00'],
      ['Кофе', '', '1', '9007199254740993.0001'],
      ['Какао', '', '1', '0']
    ])
    expect(routerPushMock).not.toHaveBeenCalled()
    expect(deleteCustomsMock).not.toHaveBeenCalled()
    const goodsRows = goods.findAll('tbody tr')
    expect(goodsRows.map(row => row.attributes('aria-disabled'))).toEqual([undefined, undefined, 'true'])
    expect(goodsRows.map(row => row.attributes('tabindex'))).toEqual(['0', '0', undefined])
    expect(goodsRows[0].get('.tnved-previous-line').text()).toBe('0987654321')
    expect(goods.find('tbody button, tbody a').exists()).toBe(false)
    for (const row of goodsRows) await row.get('td:last-child').trigger('click')
    const parcelLocation = id => ({
      name: 'Редактирование посылки', params: { id, registerId: 11 },
      query: { mode: OP_MODE_PAPERWORK, returnUrl: registerPath }
    })
    expect(routerPushMock.mock.calls).toEqual([31, 32].map(id => [parcelLocation(id)]))
    await goodsRows[2].trigger('keydown', { key: 'Enter' })
    expect(routerPushMock).toHaveBeenCalledTimes(2)
    await goodsRows[0].trigger('keydown', { key: 'Enter' })
    expect(routerPushMock).toHaveBeenCalledTimes(3)
    expect(routerPushMock).toHaveBeenLastCalledWith(parcelLocation(31))

    routerPushMock.mockRejectedValueOnce(new Error('Route failure'))
    await goodsRows[0].get('td').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось открыть карточку посылки')
    expect(alertErrorMock).toHaveBeenCalledTimes(1)
    await decisionRow.get('[data-column-key="description"]').trigger('click')
    expect(decisionRow.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('table[aria-label="Товары"]').exists()).toBe(false)
    await decisionRow.trigger('keydown', { key: 'Enter' })
    expect(decisionRow.attributes('aria-expanded')).toBe('true')
    await button().trigger('click')
    expect(action('Товары').emitted('click')).toEqual([[alta.id]])
    expect(action('Товары').props('icon')).toBe('fa-solid fa-caret-right')
    expect(decisionRow.attributes('aria-expanded')).toBe('false')
    routerPushMock.mockClear()
    await decisionRow.get('[data-column-key="source"] .unlinked-source').trigger('click')
    expect(decisionRow.attributes('aria-expanded')).toBe('true')
    expect(routerPushMock).not.toHaveBeenCalled()
    accountVersionRef.value++
    await flushPromises()
    expect(wrapper.find('table[aria-label="Товары"]').exists()).toBe(false)
  })

  it.each([[467, 'Позиция 467'], [null, '']])('shows only known positions for grouped decisions (%s)', async (rowNumber, label) => {
    authStoreMock.hasLogistRole = false
    setupRegister({ decisions: [{ ...createFullDecision(), rowNumber: 0, items: [
      { description: 'Чай', rowNumber, parcelId: 31 },
      { description: 'Кофе' }
    ] }] })
    wrapper = mount(RegisterCustomsDecisionsView, {
      props: { registerId: 11 }, global: { stubs: testStubs }
    })
    await flushPromises()
    const position = wrapper.find('[data-column-key="dTag"] .secondary-line')
    expect(position.exists() ? position.text() : '').toBe(label)
    await wrapper.get('[data-column-key="goods"] button').trigger('click')
    const cell = wrapper.get('table[aria-label="Товары"]').getComponent(ClickableCell)
    expect(cell.props('disabled')).toBe(true)
    await cell.trigger('click')
    expect(routerPushMock).not.toHaveBeenCalled()
  })

  it('does not restore expanded goods from a previous DEC filter', async () => {
    const initial = {
      ...createFullDecision(),
      items: [{ description: 'Первый товар', quantity: '1', totalCost: '0' },
        { description: 'Второй товар', quantity: '1', totalCost: '0' }]
    }
    setupRegister({ decisions: [initial] })
    const load = getCustomsMock.getMockImplementation()
    let returnOldDec
    const oldDec = new Promise(resolve => { returnOldDec = resolve })
    getCustomsMock.mockImplementation(url => url.includes('decId=21') ? oldDec : load(url))
    wrapper = mount(RegisterCustomsDecisionsList, {
      props: { registerId: 11 },
      global: { stubs: testStubs }
    })
    await flushPromises()
    await wrapper.get('[data-column-key="goods"] button').trigger('click')
    const goods = wrapper.get('table[aria-label="Товары"]')
    const headers = wrapper.getComponent(CustomsDecisionsTable).props('headers')
    expect(headers[0].key).toBe('actions')
    expect(goods.element.closest('td').previousElementSibling.colSpan).toBe(
      headers.findIndex(header => header.key === 'description')
    )

    await wrapper.setProps({ decId: 21 })
    await flushPromises()
    expect(getCustomsMock).toHaveBeenCalledWith(expect.stringContaining('decId=21'))
    await wrapper.setProps({ decId: 22 })
    await flushPromises()
    returnOldDec({
      ...await load('customs-decisions'),
      items: [{ ...initial, parcelNumber: 'OLD-NUMBER', items: [{ description: 'Прежний товар' }] }]
    })
    await flushPromises()

    expect(wrapper.find('table[aria-label="Товары"]').exists()).toBe(false)
    expect(wrapper.text()).toContain(initial.parcelNumber)
    expect(wrapper.text()).not.toContain('OLD-NUMBER')
    await wrapper.get('[data-column-key="goods"] button').trigger('click')
    expect(wrapper.get('table[aria-label="Товары"]').text()).toContain('Первый товар')
  })

  it('shows the DEC count table, opens its filter and handles a failed bulk delete once', async () => {
    setupRegister({ appliedShipmentCount: 3 })
    wrapper = mount(RegisterDecsList, {
      props: { registerId: 11 }, global: { stubs: testStubs }
    })
    await flushPromises()
    expect(wrapper.text()).toContain('100/010826/200')
    expect(wrapper.text()).toContain('Всего решений')
    expect(wrapper.text()).toContain('Применено')
    expect(wrapper.text()).toContain('Не применено')
    expect(wrapper.getComponent({ name: 'v-data-table' }).props('items')[0]).toMatchObject({
      decisionCount: 1, decisionGoodsCount: 1, appliedShipmentCount: 3, appliedGoodsCount: 3,
      notAppliedShipmentCount: 0, notAppliedGoodsCount: 0
    })
    const dec = { id: 21, number: '100/010826/200' }
    action('Список решений').vm.$emit('click', dec)
    await flushPromises()
    expect(routerPushMock).toHaveBeenCalledWith({
      name: 'Решения реестра', params: { registerId: 11 }, query: { decId: 21 }
    })
    deleteCustomsMock.mockRejectedValueOnce(new Error('boom'))
    action('Удалить все решения по ДТЭГ/ПТДЭГ').vm.$emit('click', dec)
    await flushPromises()
    expect(confirmCustomsMock).toHaveBeenCalledWith(expect.objectContaining({ content: expect.stringContaining('все страницы') }))
    expect(deleteCustomsMock).toHaveBeenCalledWith(expect.stringContaining('/decs/21/customs-decisions'))
    expect(wrapper.get('[role=alert]').text()).toContain('Не удалось удалить решения о выпуске')
    expect(alertErrorMock).toHaveBeenCalledTimes(1)
    action('Все решения').vm.$emit('click')
    await flushPromises()
    expect(routerPushMock).toHaveBeenLastCalledWith({
      name: 'Решения реестра', params: { registerId: 11 }, query: {}
    })
    action('Закрыть').vm.$emit('click')
    await flushPromises()
    expect(routerPushMock).toHaveBeenLastCalledWith({ path: '/registers', query: { mode: OP_MODE_PAPERWORK } })
  })

  it.each(['decision', 'applied', 'notApplied'])('shows goods only in differing cells and the affected %s column header', async prefix => {
    setupRegister({ items: [
      { id: 21, number: 'MULTI', decisionCount: 500, decisionGoodsCount: 500,
        appliedShipmentCount: 1500, appliedGoodsCount: 1500,
        notAppliedShipmentCount: 4, notAppliedGoodsCount: 4,
        [`${prefix}GoodsCount`]: prefix === 'decision' ? 502 : prefix === 'applied' ? 1502 : 7 },
      { id: 22, number: 'SINGLE', decisionCount: 1, decisionGoodsCount: 1,
        appliedShipmentCount: 1, appliedGoodsCount: 1, notAppliedShipmentCount: 0, notAppliedGoodsCount: 0 }
    ] })
    wrapper = mount(RegisterDecsList, { props: { registerId: 11 }, global: { stubs: testStubs } })
    await flushPromises()

    expect(wrapper.get('[data-column-key="decisionCount-header"]').text()).toBe(`Всего решений${prefix === 'decision' ? ' (товаров)' : ''}`)
    expect(wrapper.get('[data-column-key="appliedShipmentCount-header"]').text()).toBe(`Применено${prefix === 'applied' ? ' (товаров)' : ''}`)
    expect(wrapper.get('[data-column-key="notAppliedShipmentCount-header"]').text()).toBe(`Не применено${prefix === 'notApplied' ? ' (товаров)' : ''}`)
    const values = wrapper.findAll('.v-data-table-row').map(row => row.findAll('.v-data-table-cell').slice(-3).map(cell => cell.text()))
    expect(values).toEqual([
      [prefix === 'decision' ? '500 (502)' : '500',
        prefix === 'applied' ? '1\u00a0500 (1\u00a0502)' : '1\u00a0500', prefix === 'notApplied' ? '4 (7)' : '4'],
      ['1', '1', '0']
    ])
    expect(getCustomsMock).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('/registers/11/decs'))
  })

  it('shows single DEC counts without parentheses when every goods count matches', async () => {
    setupRegister({ items: [
      { id: 21, number: 'CURRENT', decisionCount: 2, decisionGoodsCount: 2,
        appliedShipmentCount: 1200, appliedGoodsCount: 1200, notAppliedShipmentCount: 0, notAppliedGoodsCount: 0 },
      { id: 22, number: 'OTHER', decisionCount: 1, decisionGoodsCount: 1,
        appliedShipmentCount: 2, appliedGoodsCount: 2, notAppliedShipmentCount: 3, notAppliedGoodsCount: 3 }
    ] })
    wrapper = mount(RegisterDecsList, { props: { registerId: 11 }, global: { stubs: testStubs } })
    await flushPromises()

    expect(wrapper.get('[data-column-key="decisionCount-header"]').text()).toBe('Всего решений')
    expect(wrapper.get('[data-column-key="appliedShipmentCount-header"]').text()).toBe('Применено')
    expect(wrapper.get('[data-column-key="notAppliedShipmentCount-header"]').text()).toBe('Не применено')
    expect(wrapper.findAll('.v-data-table-row').map(row => row.findAll('.v-data-table-cell').slice(-3).map(cell => cell.text())))
      .toEqual([['2', '1\u00a0200', '0'], ['1', '2', '3']])
  })

  it('sorts the displayed parcel counts numerically in both DEC columns', async () => {
    setupRegister({ items: [
      { id: 21, number: 'MORE-PARCELS', decisionCount: 2, decisionGoodsCount: 2,
        appliedShipmentCount: 10, appliedGoodsCount: 10, notAppliedShipmentCount: 3, notAppliedGoodsCount: 3 },
      { id: 22, number: 'MORE-GOODS', decisionCount: 1, decisionGoodsCount: 20,
        appliedShipmentCount: 2, appliedGoodsCount: 20, notAppliedShipmentCount: 12, notAppliedGoodsCount: 20 }
    ] })
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    try {
      wrapper = mount(RegisterDecsList, {
        props: { registerId: 11 },
        global: {
          plugins: [createVuetify({ components: { VDataTable } })],
          stubs: { ...testStubs, 'v-data-table': false }
        }
      })
      await flushPromises()
      const appliedHeader = wrapper.findAll('th').find(header => header.text() === 'Применено (товаров)')
      await appliedHeader.trigger('click')
      expect(wrapper.findAll('tbody tr').map(row => row.findAll('td')[1].text())).toEqual(['MORE-GOODS', 'MORE-PARCELS'])
      const notAppliedHeader = wrapper.findAll('th').find(header => header.text() === 'Не применено (товаров)')
      await notAppliedHeader.trigger('click')
      expect(wrapper.findAll('tbody tr').map(row => row.findAll('td')[1].text())).toEqual(['MORE-PARCELS', 'MORE-GOODS'])
      expect(wrapper.findAll('tbody tr').map(row => row.findAll('td').slice(-2).map(cell => cell.text())))
        .toEqual([['10', '3'], ['2 (20)', '12 (20)']])
    } finally {
      wrapper?.unmount()
      wrapper = null
      vi.unstubAllGlobals()
    }
  })

  it('shows saved customs totals above the DEC list and updates them after deleting decisions', async () => {
    const counts = {
      withNonzeroCustomsPayments: 2,
      releasedWithoutPayment: 0,
      releasedWithPayment: 2,
      inspectionOrReleaseExtension: 0,
      releaseProhibited: 0,
      otherDecision: 0,
      noDecision: 1
    }
    setupRegister({
      customsTotals: {
        shipments: counts,
        parcels: { ...counts, withNonzeroCustomsPayments: 5, releasedWithPayment: 5, noDecision: 2 }
      }
    })
    wrapper = mount(RegisterDecsList, {
      props: { registerId: 11 }, global: { stubs: testStubs }
    })
    expect(wrapper.find('[aria-label="Таможенные показатели"]').exists()).toBe(false)
    await flushPromises()

    const panel = wrapper.get('[aria-label="Таможенные показатели"]')
    expect(panel.findAll('dt').map(label => label.text())).toEqual([
      'Всего посылок (товаров)', 'Платных посылок', 'Выпущено с уплатой', 'Нет решения'
    ])
    expect(panel.findAll('dd').map(value => value.text())).toEqual(['3 (7)', '2 (5)', '2 (5)', '1 (2)'])
    expect(panel.element.nextElementSibling).toBe(wrapper.get('hr.hr').element)
    expect(getCustomsMock).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('/registers/11/decs'))

    const updatedCounts = { ...counts, withNonzeroCustomsPayments: 0, releasedWithPayment: 0, noDecision: 3 }
    getCustomsMock.mockResolvedValueOnce({
      register: { id: 11, readOnly: false, customsTotals: { shipments: updatedCounts, parcels: updatedCounts } },
      items: []
    })
    action('Удалить все решения по ДТЭГ/ПТДЭГ').vm.$emit('click', { id: 21, number: '100/010826/200' })
    await flushPromises()

    expect(deleteCustomsMock).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('/decs/21/customs-decisions'))
    expect(wrapper.find('[aria-label="Таможенные показатели"]').exists()).toBe(false)
    expect(getCustomsMock).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('keeps the selected DEC page size', async () => {
    setupRegister()
    wrapper = mount(RegisterDecsList, {
      props: { registerId: 11 }, global: { stubs: testStubs }
    })
    await flushPromises()
    const table = wrapper.getComponent({ name: 'v-data-table' })
    expect(table.props('itemsPerPage')).toBe(100)

    table.vm.$emit('update:itemsPerPage', 10)
    await flushPromises()
    expect(table.props('itemsPerPage')).toBe(10)

    table.vm.$emit('update:itemsPerPage', -1)
    await flushPromises()
    expect(table.props('itemsPerPage')).toBe(-1)
  })

  it('does not publish a failed summary for a previous register', async () => {
    const diagnostic = vi.spyOn(errorHelpers, 'reportError').mockImplementationOnce(() => {})
    const failure = new Error('previous register')
    setupRegister()
    let rejectOldSummary
    getCustomsMock.mockImplementationOnce(() => new Promise((_, reject) => { rejectOldSummary = reject }))
    wrapper = mount(RegisterDecsList, {
      props: { registerId: 11 }, global: { stubs: testStubs }
    })
    await wrapper.setProps({ registerId: 12 })
    await flushPromises()
    rejectOldSummary(failure)
    await flushPromises()
    expect(getCustomsMock).toHaveBeenCalledWith(expect.stringContaining('/registers/12/decs'))
    expect(wrapper.find('[role=alert]').exists()).toBe(false)
    expect(diagnostic).toHaveBeenCalledExactlyOnceWith(failure, {
      context: 'register customs summary after scope change'
    })
  })

  it('keeps a cancelled or expired confirmation from deleting decisions', async () => {
    setupRegister()
    wrapper = mount(RegisterDecsList, {
      props: { registerId: 11 }, global: { stubs: testStubs }
    })
    await flushPromises()
    const dec = { id: 21, number: '100/010826/200' }
    confirmCustomsMock.mockResolvedValueOnce(false)
    action('Удалить все решения по ДТЭГ/ПТДЭГ').vm.$emit('click', dec)
    await flushPromises()
    let confirmOld
    confirmCustomsMock.mockImplementationOnce(() => new Promise(resolve => { confirmOld = resolve }))
    action('Удалить все решения по ДТЭГ/ПТДЭГ').vm.$emit('click', dec)
    await wrapper.setProps({ registerId: 12 })
    confirmOld(true)
    await flushPromises()
    expect(deleteCustomsMock).not.toHaveBeenCalled()
  })

  it('disables deletion and goods expansion while the displayed rows belong to the previous search', async () => {
    const decision = { ...createFullDecision(), items: [{}, {}] }
    setupRegister({ decisions: [decision] })
    wrapper = mount(RegisterCustomsDecisionsView, {
      props: { registerId: 11 }, global: { stubs: testStubs }
    })
    await flushPromises()
    expect(action('Удалить решение').props('disabled')).toBe(false)
    await wrapper.get('input').setValue('новый поиск')
    expect(action('Удалить решение').props('disabled')).toBe(true)
    expect(action('Товары').props('disabled')).toBe(true)
    action('Удалить решение').vm.$emit('click', { id: 1 })
    expect(confirmCustomsMock).not.toHaveBeenCalled()
    const decisionCell = wrapper.get('[data-column-key="description"]')
    expect(decisionCell.element.parentElement.hasAttribute('tabindex')).toBe(false)
    await decisionCell.trigger('click')
    action('Товары').vm.$emit('click', decision.id)
    await flushPromises()
    expect(wrapper.find('table[aria-label="Товары"]').exists()).toBe(false)
  })

  it('drops stale rows when the current filter fails and fences an open delete confirmation', async () => {
    setupRegister()
    wrapper = mount(RegisterCustomsDecisionsView, {
      props: { registerId: 11 }, global: { stubs: testStubs }
    })
    await flushPromises()
    const table = wrapper.getComponent({ name: 'v-data-table-server' })
    expect(table.props('items')).toHaveLength(1)
    let confirmOld
    confirmCustomsMock.mockImplementationOnce(() => new Promise(resolve => { confirmOld = resolve }))
    action('Удалить решение').vm.$emit('click', { id: 1 })
    getCustomsMock.mockRejectedValueOnce(new Error('unavailable'))
    table.vm.$emit('update:sortBy', [{ key: 'dTag', order: 'asc' }])
    await flushPromises()
    expect(table.props('items')).toEqual([])
    expect(wrapper.get('[role=alert]').text()).toContain('Не удалось загрузить решения о выпуске')
    confirmOld(true)
    await flushPromises()
    expect(deleteCustomsMock).not.toHaveBeenCalled()
  })

  it('reports a rejected register request for a previous DEC only to diagnostics', async () => {
    setupRegister()
    const failure = new Error('previous DEC')
    const previous = Promise.withResolvers()
    const load = getCustomsMock.getMockImplementation()
    getCustomsMock.mockImplementation(url => url.includes('decId=21') ? previous.promise : load(url))
    const diagnostic = vi.spyOn(errorHelpers, 'reportError').mockImplementationOnce(() => {})
    wrapper = mount(RegisterCustomsDecisionsView, {
      props: { registerId: 11, decId: 21 }, global: { stubs: testStubs }
    })
    await wrapper.setProps({ decId: 22 })
    previous.reject(failure)
    await flushPromises()

    expect(getCustomsMock).toHaveBeenCalledWith(expect.stringContaining('decId=22'))
    expect(wrapper.get('[data-column-key="parcelNumber"]').text()).toBe('PN-001')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(alertErrorMock).not.toHaveBeenCalled()
    expect(diagnostic).toHaveBeenCalledExactlyOnceWith(failure, {
      context: 'customs decisions after their scope changed'
    })
  })

  it('disables deletion on a read-only register and presents read failures', async () => {
    setupRegister({ locked: true })
    getCustomsMock.mockImplementationOnce(async () => {
      throw new Error('unavailable')
    })
    wrapper = mount(RegisterCustomsDecisionsView, {
      props: { registerId: 11 }, global: { stubs: testStubs }
    })
    await flushPromises()
    expect(wrapper.get('[role=alert]').text()).toContain('Не удалось загрузить ДТЭГ/ПТДЭГ реестра')
    expect(action('Удалить все решения для реестра').props('disabled')).toBe(true)
  })

  it('ignores a late decision error from the previous report', async () => {
    const diagnostic = vi.spyOn(errorHelpers, 'reportError').mockImplementationOnce(() => {})
    const failure = new Error('Ошибка предыдущего отчёта')
    const previous = Promise.withResolvers()
    getDecisionsMock.mockReturnValueOnce(previous.promise)
    wrapper = mount(CustomsDecisionsList, { props: { reportId: 5 }, global: { stubs: testStubs } })
    await wrapper.setProps({ reportId: 6 })
    previous.reject(failure)
    await flushPromises()

    expect(getDecisionsMock.mock.calls).toEqual([[5], [6]])
    expect(alertErrorMock).not.toHaveBeenCalled()
    expect(diagnostic).toHaveBeenCalledExactlyOnceWith(failure, {
      context: 'customs decisions after their scope changed'
    })
  })

  it.each([
    ['ИМ 40', fullColumnKeys, 'Выпущено без уплаты'],
    ['ЭК 10', exportColumnKeys, 'Выпущено с уплатой'],
    ['ЭК 31', fullColumnKeys, 'Ошибка: посылка не найдена'],
    ['ИМ 60', [...exportColumnKeys, 'customsDutiesAndTaxes', 'customsFees'],
      'Предупреждение: без ДТЭГ/ПТДЭГ требуется дата решения.']
  ])(
    'shows processing results in the %s report and preserves their saved sort while hiding source',
    async (customsProcedure, columns, processingResult) => {
      decisionsColumnsRef.value = columns
      decisionsCustomsProcedureRef.value = customsProcedure
      decisionsRef.value = [{ ...createFullDecision(), processingResult, source: 0 }]
      sortByRef.value = [{ key: 'processingResult', order: 'desc' }]
      let requestedSort
      getDecisionsMock.mockImplementationOnce(async () => { requestedSort = sortByRef.value })

      wrapper = mount(CustomsDecisionsList, {
        props: { reportId: 5 },
        global: {
          stubs: testStubs
        }
      })

      await flushPromises()

      expect(getDecisionsMock).toHaveBeenCalledExactlyOnceWith(5)
      expect(requestedSort).toEqual([{ key: 'processingResult', order: 'desc' }])
      expect(wrapper.get('[data-column-key="processingResult-header"]').text()).toBe('Результат обработки')
      expect(wrapper.get('[data-column-key="processingResult"]').text()).toBe(processingResult)
      expect(wrapper.find('[data-column-key="source-header"]').exists()).toBe(false)
      expect(wrapper.find('[data-column-key="source"]').exists()).toBe(false)
      const headers = wrapper.getComponent(CustomsDecisionsTable).props('headers')
      expect(headers.slice(0, 3).map(header => header.key)).toEqual(['id', 'parcelNumber', 'processingResult'])
      expect(headers).toEqual(expect.arrayContaining([
        expect.objectContaining({ key: 'recipient', width: '0%', minWidth: '164px', maxWidth: '164px' }),
        expect.objectContaining({ key: 'dateTime', width: '0%', minWidth: '112px', maxWidth: '112px' })
      ]))
      const descriptionHeader = headers.find(header => header.key === 'description')
      expect(descriptionHeader.minWidth).toBe(descriptionHeader.width)
      expect(wrapper.get('[data-column-key="recipient"]').text()).toBe('Получатель')
      expect(wrapper.get('[data-column-key="description"]').text()).toBe('УИН:UIN-001; описание')
      expect(wrapper.get('[data-column-key="quantity"]').text()).toBe('2')
      expect(wrapper.get('[data-column-key="totalWeight"]').text()).toBe('3.4 кг')
      expect(wrapper.get('[data-column-key="totalCost"]').text()).toBe('99.95 USD')
      expect(wrapper.get('[data-column-key="comments-header"]').text()).toBe('Комментарии')
      expect(wrapper.get('[data-column-key="comments"]').text()).toBe('10-выпуск')
    }
  )

  it('resets the saved sort on the hidden source column in a report', async () => {
    decisionsColumnsRef.value = fullColumnKeys
    sortByRef.value = [{ key: 'source', order: 'desc' }]
    let requestedSort
    getDecisionsMock.mockImplementationOnce(async () => { requestedSort = sortByRef.value })

    wrapper = mount(CustomsDecisionsList, { props: { reportId: 5 }, global: { stubs: testStubs } })
    await flushPromises()

    expect(getDecisionsMock).toHaveBeenCalledExactlyOnceWith(5)
    expect(requestedSort).toEqual([{ key: 'rowNumber', order: 'asc' }])
    expect(wrapper.find('[data-column-key="source-header"]').exists()).toBe(false)
  })

  it.each([
    ['report', CustomsDecisionsList, { reportId: 5 }],
    ['register', RegisterCustomsDecisionsList, { registerId: 11 }]
  ])('shows processing result icons and full truncated text in tooltips in a %s', async (_name, component, props) => {
    const decision = {
      ...createFullDecision(),
      processingResult: 'Предупреждение: сохранено более раннее решение, ДТЭГ/ПТДЭГ при обработке не изменён.',
      badgeCodes: ['decUpdated', 'unknownCode', 'decRestored']
    }
    decisionsRef.value = [decision]
    setupRegister({ decisions: [decision] })
    wrapper = mount(component, {
      props,
      global: {
        stubs: {
          ...testStubs,
          'v-tooltip': {
            props: ['text'],
            template: `<span :data-tooltip="text"><slot name="activator" :props="{ 'data-activator': text }" /><slot /></span>`
          },
          'font-awesome-icon': {
            props: ['icon'],
            template: '<i :data-icon="icon.iconName ?? icon" />'
          }
        }
      }
    })
    await flushPromises()

    const status = wrapper.get('[data-column-key="processingResult"] .processing-result')
    const messages = [
      'Решение было обновлено',
      'После очистки было восстановлено старое решение'
    ]
    expect(Array.from(status.element.children, child => child.getAttribute('data-tooltip') ?? child.textContent))
      .toEqual([...messages, decision.processingResult])
    expect(status.text()).toBe(decision.processingResult)
    const icons = status.findAll('[role="img"]')
    expect(icons.map(icon => icon.get('[data-icon]').attributes('data-icon'))).toEqual(['turn-up', 'turn-down'])
    expect(icons.map(icon => icon.attributes('aria-label'))).toEqual(messages)
    expect(icons.map(icon => icon.attributes('data-activator'))).toEqual(messages)
    expect(icons.map(icon => icon.attributes('tabindex'))).toEqual(['0', '0'])

    const header = wrapper.getComponent(CustomsDecisionsTable).props('headers')
      .find(column => column.key === 'processingResult')
    expect(header.minWidth).toBe('180px')
    expect(header.width).toBeUndefined()
    expect(header.maxWidth).toBeUndefined()
    const text = status.getComponent(TruncateTooltipCell)
    Object.defineProperties(text.get('.truncate-cell').element, {
      scrollWidth: { value: 700 },
      clientWidth: { value: 160 }
    })
    window.dispatchEvent(new Event('resize'))
    await flushPromises()
    expect(text.get('div').text()).toBe(decision.processingResult)
  })

  it('loads decisions and changes pages while ops is pending, then shows one error and retries', async () => {
    let failOps
    ensureOpsLoadedMock.mockImplementationOnce(() => new Promise((resolve, reject) => { failOps = reject }))
    decisionsRef.value = [createFullDecision()]
    wrapper = mount(CustomsDecisionsList, { props: { reportId: 5 }, global: { stubs: testStubs } })
    await flushPromises()
    expect(wrapper.get('[data-column-key="parcelNumber"]').text()).toBe('PN-001')

    pageRef.value = 2
    await flushPromises()
    expect(getDecisionsMock).toHaveBeenCalledTimes(2)
    expect(ensureOpsLoadedMock).toHaveBeenCalledTimes(1)

    failOps(new Error('Technical failure'))
    await flushPromises()
    expect(alertErrorMock).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('Не удалось загрузить справочники решений о выпуске')
    expect(wrapper.get('[data-column-key="parcelNumber"]').text()).toBe('PN-001')

    pageRef.value = 3
    await flushPromises()
    expect(ensureOpsLoadedMock).toHaveBeenCalledTimes(2)
    expect(dismissMock).toHaveBeenCalledWith(1)
  })

  it.each(['account change'])('ignores a stale ops failure after %s', async (change) => {
    const diagnostic = vi.spyOn(errorHelpers, 'reportError').mockImplementationOnce(() => {})
    const failure = new Error('Устаревшая ошибка')
    let failOps
    ensureOpsLoadedMock.mockImplementationOnce(() => new Promise((resolve, reject) => { failOps = reject }))
    wrapper = mount(CustomsDecisionsList, { props: { reportId: 5 }, global: { stubs: testStubs } })
    await flushPromises()
    if (change === 'unmount') {
      wrapper.unmount()
      wrapper = null
    } else {
      accountVersionRef.value++
      await flushPromises()
      expect(ensureOpsLoadedMock).toHaveBeenCalledTimes(2)
    }

    failOps(failure)
    await flushPromises()
    expect(alertErrorMock).not.toHaveBeenCalled()
    expect(diagnostic).toHaveBeenCalledExactlyOnceWith(failure, {
      context: 'customs decision metadata after its scope changed'
    })
  })

  it('shows a rejected row request once in the page alert region', async () => {
    const error = new Error('Не удалось загрузить решения о выпуске')
    getDecisionsMock.mockRejectedValueOnce(error)

    wrapper = mount(CustomsDecisionsList, {
      props: { reportId: 5 },
      global: {
        stubs: testStubs
      }
    })

    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toContain(error.message)
    expect(alertErrorMock).toHaveBeenCalledTimes(1)
  })

  it('updates local search from the search field', async () => {
    wrapper = mount(CustomsDecisionsList, {
      props: { reportId: 5 },
      global: {
        stubs: testStubs
      }
    })

    await flushPromises()
    await wrapper.find('input').setValue('UIN-001')

    expect(wrapper.vm.localSearch).toBe('UIN-001')
  })

  it('updates table and footer models from emitted events', async () => {
    wrapper = mount(CustomsDecisionsList, {
      props: { reportId: 5 },
      global: {
        stubs: testStubs
      }
    })

    await flushPromises()

    const table = wrapper.findComponent({ name: 'v-data-table-server' })
    table.vm.$emit('update:itemsPerPage', 25)
    table.vm.$emit('update:page', 3)
    table.vm.$emit('update:sortBy', [{ key: 'uin', order: 'desc' }])
    await flushPromises()

    expect(perPageRef.value).toBe(25)
    expect(pageRef.value).toBe(3)
    expect(sortByRef.value).toEqual([{ key: 'uin', order: 'desc' }])

    const footer = wrapper.findComponent(PaginationFooter)
    footer.vm.$emit('update:itemsPerPage', 50)
    footer.vm.$emit('update:page', 4)
    await flushPromises()

    expect(perPageRef.value).toBe(50)
    expect(pageRef.value).toBe(4)
  })

  it('returns alignment classes for table columns', async () => {
    wrapper = mount(CustomsDecisionsList, {
      props: { reportId: 5 },
      global: {
        stubs: testStubs
      }
    })

    await flushPromises()

    const table = wrapper.getComponent(CustomsDecisionsTable)
    expect(table.vm.getColumnAlignmentClass({ align: 'center' })).toBe('text-center')
    expect(table.vm.getColumnAlignmentClass({ align: 'end' })).toBe('text-right')
    expect(table.vm.getColumnAlignmentClass({ align: 'start' })).toBe('text-start')
  })

  it('routes to parcel edit when parcelId is present', async () => {
    decisionsRef.value = [
      {
        id: 1,
        parcelId: 12,
        registerId: 5,
        rowNumber: 1,
        parcelNumber: 'PN-001',
        processingResult: 'OK',
        dTag: 'D1',
        tnVed: '123',
        prevTnVed: '122'
      }
    ]

    wrapper = mount(CustomsDecisionsList, {
      props: { reportId: 5 },
      global: { stubs: testStubs }
    })

    await flushPromises()

    const cell = wrapper.findComponent(ClickableCell)
    expect(cell.props('disabled')).toBe(false)
    expect(cell.classes()).not.toContain('clickable-cell-disabled')
    await cell.trigger('click')

    expect(routerPushMock).toHaveBeenCalledWith({
      name: 'Редактирование посылки',
      params: { id: 12, registerId: 5 },
      query: {
        mode: OP_MODE_PAPERWORK,
        returnUrl: '/customs-reports/5/decisions'
      }
    })
  })

  it('shows the stop cursor and prevents navigation without parcel-route access', async () => {
    authStoreMock.hasLogistRole = false
    decisionsRef.value = [{ ...createFullDecision(), parcelId: 12, registerId: 5 }]
    wrapper = mount(CustomsDecisionsList, {
      props: { reportId: 5 },
      global: { stubs: testStubs }
    })
    await flushPromises()

    const cell = wrapper.findComponent(ClickableCell)
    expect(cell.props('disabled')).toBe(true)
    expect(cell.classes()).toContain('clickable-cell-disabled')
    await cell.trigger('click')
    wrapper.getComponent(CustomsDecisionsTable).vm.openParcel(decisionsRef.value[0])

    expect(routerPushMock).not.toHaveBeenCalled()
  })

  it('omits upload metadata and closes to the previous reports list even while loading', async () => {
    routerHistoryState.back = '/customs-reports?search=CMR'
    loadingRef.value = true
    getDecisionsMock.mockResolvedValueOnce({ uploadedByUserName: 'Имя загрузившего' })
    wrapper = mount(CustomsDecisionsList, { props: { reportId: 5 }, global: { stubs: testStubs } })
    await flushPromises()

    expect(wrapper.text()).not.toContain('Имя загрузившего')
    expect(wrapper.find('[data-testid="report-upload-metadata"]').exists()).toBe(false)
    await wrapper.get('button[aria-label="Закрыть"]').trigger('click')
    expect(routerBackMock).toHaveBeenCalledOnce()
    expect(routerReplaceMock).not.toHaveBeenCalled()
    routerAfterEachMock.mock.calls[0][0](
      { fullPath: routerHistoryState.back },
      { fullPath: '/customs-reports/5/decisions' }
    )
    expect(stopRouterErrorMock).toHaveBeenCalledOnce()
    expect(stopRouterAfterEachMock).toHaveBeenCalledOnce()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it.each([true])('observes a failed history Back and lets the user retry it (redirected: %s)', async (redirected) => {
    routerHistoryState.back = '/customs-reports?search=CMR#results'
    wrapper = mount(CustomsDecisionsList, { props: { reportId: 5 }, global: { stubs: testStubs } })
    const button = wrapper.get('button[aria-label="Закрыть"]')
    await button.trigger('click')
    await button.trigger('click')
    expect(routerBackMock).toHaveBeenCalledOnce()

    const handleError = routerOnErrorMock.mock.calls[0][0]
    const from = { fullPath: '/customs-reports/5/decisions' }
    const error = new Error('Route guard failed')
    handleError(error, { fullPath: '/registers' }, from)
    expect(alertErrorMock).not.toHaveBeenCalled()

    const reports = { fullPath: routerHistoryState.back }
    const destination = redirected ? { fullPath: '/login', redirectedFrom: reports } : reports
    handleError(error, destination, from)
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось открыть список отчётов')
    expect(alertErrorMock).toHaveBeenCalledOnce()
    expect(stopRouterErrorMock).toHaveBeenCalledOnce()
    expect(stopRouterAfterEachMock).toHaveBeenCalledOnce()
    expect(routerReplaceMock).not.toHaveBeenCalled()
    await button.trigger('click')
    expect(routerBackMock).toHaveBeenCalledTimes(2)
  })

  it('shows a synchronous history error and releases the pending Back', async () => {
    routerHistoryState.back = '/customs-reports'
    routerBackMock.mockImplementationOnce(() => { throw new Error('History failed') })
    wrapper = mount(CustomsDecisionsList, { props: { reportId: 5 }, global: { stubs: testStubs } })
    const button = wrapper.get('button[aria-label="Закрыть"]')
    await button.trigger('click')
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось открыть список отчётов')
    expect(alertErrorMock).toHaveBeenCalledOnce()
    expect(stopRouterErrorMock).toHaveBeenCalledOnce()
    expect(stopRouterAfterEachMock).toHaveBeenCalledOnce()
    await button.trigger('click')
    expect(routerBackMock).toHaveBeenCalledTimes(2)
  })

  it('shows a navigation rejection in the page alert region', async () => {
    const error = new Error('Не удалось открыть список отчётов')
    routerReplaceMock.mockRejectedValueOnce(error)
    wrapper = mount(CustomsDecisionsList, { props: { reportId: 5 }, global: { stubs: testStubs } })
    await wrapper.get('button[aria-label="Закрыть"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain(error.message)
    expect(alertErrorMock).toHaveBeenCalledOnce()
  })

  it('uses page 1 as the page options fallback when current page is empty', async () => {
    customsReportsStoreMock.decisionsTotalCount.value = 10000
    pageRef.value = 0

    wrapper = mount(CustomsDecisionsList, {
      props: { reportId: 5 },
      global: { stubs: testStubs }
    })

    await flushPromises()

    const pageOptions = wrapper.getComponent(PaginationFooter).props('pageOptions')
    expect(pageOptions[0]).toEqual({ value: 1, title: '1' })
    expect(pageOptions.some((o) => o.value === 11)).toBe(true)
  })
})
