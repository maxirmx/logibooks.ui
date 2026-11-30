/* @vitest-environment jsdom */
// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { enableAutoUnmount, mount, flushPromises } from '@vue/test-utils'
import { ref, unref } from 'vue'
import { getErrorMessage } from '@/helpers/error.helpers.js'
import { SupersededReportsRequestError } from '@/stores/customs.reports.store.js'
import CustomsReportsList from '@/lists/CustomsReports_List.vue'
import { defaultGlobalStubs } from './helpers/test-utils.js'

enableAutoUnmount(afterEach)

const reportsRef = ref([])
const loadingRef = ref(false)
const errorRef = ref(null)
const reportsTotalCountRef = ref(0)
const alertRef = ref(null)
const perPageRef = ref(10)
const sortByRef = ref([{ key: 'id', order: 'desc' }])
const pageRef = ref(1)
const searchRef = ref('')

const getReportsMock = vi.hoisted(() => vi.fn())
const uploadMock = vi.hoisted(() => vi.fn())
const removeMock = vi.hoisted(() => vi.fn())
const clearMock = vi.hoisted(() => vi.fn())
const alertErrorMock = vi.hoisted(() => vi.fn())
const alertWarningMock = vi.hoisted(() => vi.fn())

let customsReportsStoreMock
let alertStoreMock
let authStoreMock
const confirmMock = vi.hoisted(() => vi.fn())
const routerPushMock = vi.hoisted(() => vi.fn())

const testStubs = {
  ...defaultGlobalStubs,
  'font-awesome-icon': { template: '<i class="fa-icon-stub" />' },
  'v-btn': {
    inheritAttrs: false,
    emits: ['click'],
    template:
      '<button class="v-btn-stub" data-testid="v-btn" v-bind="$attrs" @click="$emit(\'click\', $event)"><slot></slot></button>'
  },
  'v-data-table-server': {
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
      <div class="v-data-table-stub" data-testid="v-data-table">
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
    `
  },
  ActionButton: {
    inheritAttrs: false,
    emits: ['click'],
    template:
      '<button class="action-button-stub" data-testid="action-button" v-bind="$attrs" @click="$emit(\'click\', $event)"><slot></slot></button>'
  },
  DataTablePaginationFooter: true,
  ActionDialog: {
    props: ['actionDialog'],
    template:
      '<div class="action-dialog-stub" :data-show="actionDialog?.show" :data-title="actionDialog?.title"></div>'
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

vi.mock('@/stores/customs.reports.store.js', async (importOriginal) => ({
  ...(await importOriginal()),
  useCustomsReportsStore: () => customsReportsStoreMock
}))

vi.mock('@/stores/alert.store.js', () => ({
  useAlertStore: () => alertStoreMock
}))

vi.mock('@/stores/auth.store.js', () => ({
  useAuthStore: () => authStoreMock
}))

vi.mock('vuetify-use-dialog', () => ({
  useConfirm: () => confirmMock
}))

vi.mock('@/router', () => ({
  default: {
    push: routerPushMock
  }
}))

describe('CustomsReports_List.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    confirmMock.mockReset()
    uploadMock.mockReset()
    removeMock.mockReset()
    routerPushMock.mockReset().mockResolvedValue(undefined)
    getReportsMock.mockReset().mockResolvedValue(undefined)
    reportsRef.value = []
    loadingRef.value = false
    errorRef.value = null
    reportsTotalCountRef.value = 0
    alertRef.value = null

    customsReportsStoreMock = {
      accountVersion: ref(0),
      reports: reportsRef,
      loading: loadingRef,
      error: errorRef,
      reportsTotalCount: reportsTotalCountRef,
      getReports: getReportsMock,
      upload: uploadMock,
      remove: removeMock
    }

    alertStoreMock = {
      get alert() { return alertRef.value },
      clear: clearMock,
      warning: alertWarningMock.mockImplementation(message => {
        alertRef.value = { severity: 'warning', message }
      }),
      error: alertErrorMock.mockImplementation((error, options) => {
        alertRef.value = { severity: 'error', message: getErrorMessage(error, options?.fallback) }
      })
    }

    authStoreMock = {}
    Object.defineProperties(authStoreMock, {
      uploadcustomsreports_per_page: {
        get: () => perPageRef.value,
        set: (val) => {
          perPageRef.value = val
        }
      },
      uploadcustomsreports_sort_by: {
        get: () => sortByRef.value,
        set: (val) => {
          sortByRef.value = val
        }
      },
      uploadcustomsreports_page: {
        get: () => pageRef.value,
        set: (val) => {
          pageRef.value = val
        }
      },
      uploadcustomsreports_search: {
        get: () => searchRef.value,
        set: (val) => {
          searchRef.value = val
        }
      }
    })
    authStoreMock.isSrLogistPlus = true
    authStoreMock.isShiftLeadPlus = true
  })

  it('renders report data with calculated fields', async () => {
    reportsRef.value = [
      {
        id: 1,
        success: true,
        fileName: 'report.xlsx',
        customsProcedure: 'IM',
        masterInvoice: 'INV-1',
        processedRows: 50,
        emptyRows: 1,
        errorInvalidTnVedRecords: 2,
        errorDecisionRecords: 3,
        errorProcedureMismatchRecords: 4,
        errorParcelNotFoundRecords: 5,
        errorAlreadyProcessedParcels: 6,
        dTagOrDecisionDateWarningCount: 2,
        earlierDecisionWarningCount: 3,
        releasedParcels: 7,
        releasedWithDutyParcels: 8,
        heldParcels: 9,
        updatedTnVedParcels: 10,
        errMsg: 'Some error'
      }
    ]
    reportsTotalCountRef.value = 1

    const wrapper = mount(CustomsReportsList, {
      global: {
        stubs: testStubs
      }
    })

    await flushPromises()

    const textFor = (key) => wrapper.find(`[data-column-key="${key}"]`).text()

    expect(textFor('id')).toBe('1')
    expect(textFor('fileName')).toBe('report.xlsx')
    expect(textFor('result')).toBe('Успешно')
    expect(textFor('customsProcedure')).toBe('IM')
    expect(textFor('masterInvoice')).toBe('INV-1')
    expect(textFor('processedRows')).toBe('50')
    expect(textFor('releasedParcels')).toBe('7')
    expect(textFor('releasedWithDutyParcels')).toBe('8')
    expect(textFor('heldParcels')).toBe('9')
    expect(textFor('updatedTnVedParcels')).toBe('10')
    expect(textFor('errorCount')).toContain('21')
    const warningCell = wrapper.get('[data-column-key="warningCount"]')
    expect(warningCell.get('.clickable-cell').text()).toBe('5')
    expect(warningCell.text()).toContain('Некорректный ДТЭГ/ПТДЭГ или отсутствует дата решения — 2')
    expect(warningCell.text()).toContain('Более ранние решения — 3')
    reportsRef.value[0].dTagOrDecisionDateWarningCount = 0
    await wrapper.vm.$nextTick()
    expect(warningCell.get('.clickable-cell').text()).toBe('3')
    expect(warningCell.text()).not.toContain('отсутствует дата решения')
    expect(textFor('errMsg')).toBe('Some error')

    const actionsCell = wrapper.find('[data-column-key="actions"]')
    expect(actionsCell.find('[data-testid="reports-delete-button"]').exists()).toBe(true)
  })

  it('binds pagination and sorting to authStore', async () => {
    reportsRef.value = [
      {
        id: 5,
        success: true,
        fileName: 'report.xlsx'
      }
    ]
    reportsTotalCountRef.value = 1
    perPageRef.value = 50
    pageRef.value = 2
    sortByRef.value = [{ key: 'fileName', order: 'asc' }]

    const wrapper = mount(CustomsReportsList, {
      global: {
        stubs: testStubs
      }
    })

    await flushPromises()

    const dataTable = wrapper.findComponent('[data-testid="v-data-table"]')

    expect(unref(dataTable.props('itemsPerPage'))).toBe(50)
    expect(unref(dataTable.props('page'))).toBe(2)
    expect(unref(dataTable.props('sortBy'))).toEqual([{ key: 'fileName', order: 'asc' }])

    const updatedSort = [{ key: 'masterInvoice', order: 'desc' }]
    dataTable.vm.$emit('update:items-per-page', 25)
    dataTable.vm.$emit('update:itemsPerPage', 25)
    dataTable.vm.$emit('update:page', 3)
    dataTable.vm.$emit('update:sort-by', updatedSort)
    dataTable.vm.$emit('update:sortBy', updatedSort)

    await wrapper.vm.$nextTick()

    expect(perPageRef.value).toBe(25)
    expect(pageRef.value).toBe(3)
    expect(sortByRef.value).toEqual(updatedSort)
  })

  it('shows header upload button and triggers file input', async () => {
    const wrapper = mount(CustomsReportsList, {
      global: {
        stubs: testStubs
      }
    })

    await wrapper.vm.$nextTick()

    const headerActions = wrapper.find('.header-actions .action-button-stub')
    expect(headerActions.exists()).toBe(true)

    const input = wrapper.find('[data-testid="reports-upload-input"]')
    const clickSpy = vi.fn()
    Object.defineProperty(input.element, 'click', {
      value: clickSpy,
      writable: true
    })

    await headerActions.trigger('click')
    expect(clickSpy).toHaveBeenCalled()
  })

  it('shows a single upload warning after the report list refresh closes progress', async () => {
    const refresh = Promise.withResolvers()
    uploadMock.mockResolvedValueOnce({ dTagOrDecisionDateWarningCount: 2, earlierDecisionWarningCount: 3 })
    const wrapper = mount(CustomsReportsList, { global: { stubs: testStubs } })
    await flushPromises()
    getReportsMock.mockReturnValueOnce(refresh.promise)
    const input = wrapper.get('[data-testid="reports-upload-input"]')
    Object.defineProperty(input.element, 'files', { value: [new File(['report'], 'report.xlsx')] })

    await input.trigger('change')
    await flushPromises()

    expect(wrapper.get('.action-dialog-stub').attributes('data-show')).toBe('true')
    expect(alertWarningMock).not.toHaveBeenCalled()
    refresh.resolve()
    await flushPromises()

    expect(wrapper.get('.action-dialog-stub').attributes('data-show')).toBe('false')
    expect(wrapper.get('.alert-warning').text()).toContain('Предупреждений при загрузке отчёта — 5.')
    expect(alertWarningMock).toHaveBeenCalledTimes(1)
    expect(getReportsMock).toHaveBeenCalledTimes(2)
  })

  it('preserves a report refresh error after an upload with warnings', async () => {
    uploadMock.mockResolvedValueOnce({ dTagOrDecisionDateWarningCount: 1 })
    const wrapper = mount(CustomsReportsList, { global: { stubs: testStubs } })
    await flushPromises()
    getReportsMock.mockRejectedValueOnce(new Error('Technical failure'))
    const input = wrapper.get('[data-testid="reports-upload-input"]')
    Object.defineProperty(input.element, 'files', { value: [new File(['report'], 'report.xlsx')] })

    await input.trigger('change')
    await flushPromises()

    expect(wrapper.get('.action-dialog-stub').attributes('data-show')).toBe('false')
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось загрузить отчёты')
    expect(alertWarningMock).not.toHaveBeenCalled()
  })

  it('handles upload errors and clears the file input', async () => {
    getReportsMock.mockResolvedValue()
    const wrapper = mount(CustomsReportsList, {
      global: {
        stubs: testStubs
      }
    })

    await flushPromises()

    uploadMock.mockRejectedValue(new Error('Technical failure'))

    const input = wrapper.find('[data-testid="reports-upload-input"]')
    const file = new File(['dummy'], 'broken.xlsx', { type: 'application/vnd.ms-excel' })
    Object.defineProperty(input.element, 'files', {
      value: [file],
      configurable: true
    })
    let assignedInputValue = null
    Object.defineProperty(input.element, 'value', {
      configurable: true,
      get() {
        return assignedInputValue ?? ''
      },
      set(v) {
        assignedInputValue = v
      }
    })

    await input.trigger('change')
    await flushPromises()

    expect(uploadMock).toHaveBeenCalledWith(file)
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось загрузить отчёт')
    expect(wrapper.find('.action-dialog-stub').attributes('data-show')).toBe('false')
    expect(assignedInputValue).toBe('')
  })

  it('disables deletion for reports tied to read-only registers or missing current eligibility', async () => {
    reportsRef.value = [
      { id: 11, deletionBlockedByReadOnlyRegister: true },
      { id: 12 },
      { id: 13, deletionBlockedByReadOnlyRegister: false, errorRegisterReadOnlyRecords: 1 }
    ]
    const wrapper = mount(CustomsReportsList, { global: { stubs: { ...testStubs, ActionButton: false } } })
    await flushPromises()

    const buttons = wrapper.findAll('[data-testid="reports-delete-button"]')
    expect(buttons.map(button => button.element.disabled)).toEqual([true, true, false])
    expect(wrapper.find('[aria-label="Отчёт связан с реестром, закрытым для изменений"]').exists()).toBe(true)
    await buttons[0].trigger('click')
    await buttons[1].trigger('click')
    await wrapper.vm.handleDeleteReport(reportsRef.value[0])
    expect(confirmMock).not.toHaveBeenCalled()
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('checks the latest report eligibility again after confirmation', async () => {
    reportsRef.value = [{ id: 11, deletionBlockedByReadOnlyRegister: false }]
    const confirmation = Promise.withResolvers()
    confirmMock.mockReturnValueOnce(confirmation.promise)
    const wrapper = mount(CustomsReportsList, { global: { stubs: testStubs } })
    await flushPromises()

    await wrapper.get('[data-testid="reports-delete-button"]').trigger('click')
    reportsRef.value = [{ id: 11, deletionBlockedByReadOnlyRegister: true }]
    confirmation.resolve(true)
    await flushPromises()

    expect(confirmMock).toHaveBeenCalledOnce()
    expect(removeMock).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="reports-delete-button"]').element.disabled).toBe(true)
    expect(wrapper.get('.action-dialog-stub').attributes('data-show')).toBe('false')
  })

  it('shows alert when a report becomes read-only after loading', async () => {
    reportsRef.value = [
      {
        id: 11,
        success: false,
        fileName: 'bad',
        deletionBlockedByReadOnlyRegister: false
      }
    ]
    reportsTotalCountRef.value = 1
    const message = "Изменения запрещены для реестра '23'"
    removeMock.mockRejectedValue({ status: 409, data: { msg: message, code: 'RegisterReadOnly' } })
    confirmMock.mockResolvedValue(true)

    const wrapper = mount(CustomsReportsList, {
      global: {
        stubs: testStubs
      }
    })

    await flushPromises()

    const deleteButton = wrapper.find('[data-testid="reports-delete-button"]')
    await deleteButton.trigger('click')
    await flushPromises()

    expect(removeMock).toHaveBeenCalledWith(11)
    expect(wrapper.get('[role="alert"]').text()).toContain(message)
    expect(alertErrorMock).toHaveBeenCalledTimes(1)
    expect(wrapper.get('.action-dialog-stub').attributes('data-show')).toBe('false')
    expect(getReportsMock).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('does not call delete if confirmation is cancelled', async () => {
    reportsRef.value = [
      {
        id: 9,
        success: false,
        fileName: 'nope',
        deletionBlockedByReadOnlyRegister: false
      }
    ]
    reportsTotalCountRef.value = 1
    confirmMock.mockResolvedValue(false)
    removeMock.mockResolvedValue()

    const wrapper = mount(CustomsReportsList, {
      global: {
        stubs: testStubs
      }
    })

    await flushPromises()

    const deleteButton = wrapper.find('[data-testid="reports-delete-button"]')
    await deleteButton.trigger('click')
    await flushPromises()

    expect(removeMock).not.toHaveBeenCalled()
    expect(wrapper.get('.action-dialog-stub').attributes('data-show')).toBe('false')
    wrapper.unmount()
  })

  it('keeps delete progress through the refresh and consumes a queued filter load', async () => {
    vi.useFakeTimers()
    reportsRef.value = [{ id: 11, fileName: 'report.xlsx', deletionBlockedByReadOnlyRegister: false }]
    const confirmation = Promise.withResolvers()
    const deletion = Promise.withResolvers()
    const refresh = Promise.withResolvers()
    confirmMock.mockReturnValueOnce(confirmation.promise)
    removeMock.mockReturnValueOnce(deletion.promise)
    const wrapper = mount(CustomsReportsList, { global: { stubs: testStubs } })
    try {
      await flushPromises()
      getReportsMock.mockReturnValueOnce(refresh.promise)
      await wrapper.get('[data-testid="v-text-field"] input').setValue('new filter')
      await wrapper.vm.$nextTick()
      const button = wrapper.get('[data-testid="reports-delete-button"]')
      const dialog = wrapper.get('.action-dialog-stub')
      await button.trigger('click')
      expect(dialog.attributes('data-show')).toBe('false')
      expect(confirmMock).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
        content: expect.stringContaining('восстановлена по предыдущему решению или очищена')
      }))
      expect(button.attributes('disabled')).toBeDefined()
      confirmation.resolve(true)
      await flushPromises()
      expect(dialog.attributes('data-show')).toBe('true')
      expect(dialog.attributes('data-title')).toBe('Удаление отчёта')
      expect(wrapper.get('[data-testid="reports-upload-header-button"]').attributes('disabled')).toBeDefined()
      deletion.resolve()
      await flushPromises()
      await vi.advanceTimersByTimeAsync(350)
      expect(dialog.attributes('data-show')).toBe('true')
      expect(getReportsMock).toHaveBeenCalledTimes(2)
      expect(searchRef.value).toBe('new filter')
      refresh.resolve()
      await flushPromises()
      expect(dialog.attributes('data-show')).toBe('false')
      expect(removeMock).toHaveBeenCalledExactlyOnceWith(11)
    } finally {
      wrapper.unmount()
      vi.useRealTimers()
    }
  })

  it('reports a failed post-delete refresh as a list error and closes progress', async () => {
    reportsRef.value = [{ id: 11, deletionBlockedByReadOnlyRegister: false }]
    confirmMock.mockResolvedValueOnce(true)
    removeMock.mockResolvedValueOnce(undefined)
    const wrapper = mount(CustomsReportsList, { global: { stubs: testStubs } })
    await flushPromises()
    getReportsMock.mockRejectedValueOnce(new Error('Technical failure'))
    await wrapper.get('[data-testid="reports-delete-button"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось загрузить отчёты')
    expect(alertErrorMock).toHaveBeenCalledTimes(1)
    expect(wrapper.get('.action-dialog-stub').attributes('data-show')).toBe('false')
    wrapper.unmount()
  })

  it('keeps new delete progress open when an old upload finishes', async () => {
    reportsRef.value = [{ id: 11, deletionBlockedByReadOnlyRegister: false }]
    const upload = Promise.withResolvers()
    const deletion = Promise.withResolvers()
    uploadMock.mockReturnValueOnce(upload.promise)
    removeMock.mockReturnValueOnce(deletion.promise)
    confirmMock.mockResolvedValueOnce(true)
    const wrapper = mount(CustomsReportsList, { global: { stubs: testStubs } })
    const input = wrapper.get('[data-testid="reports-upload-input"]')
    Object.defineProperty(input.element, 'files', { value: [new File(['report'], 'report.xlsx')] })
    await input.trigger('change')
    customsReportsStoreMock.accountVersion.value++
    await flushPromises()
    await wrapper.get('[data-testid="reports-delete-button"]').trigger('click')
    await flushPromises()
    const loaded = getReportsMock.mock.calls.length
    upload.resolve({ dTagOrDecisionDateWarningCount: 3 })
    await flushPromises()

    expect(alertWarningMock).not.toHaveBeenCalled()
    expect(wrapper.get('.action-dialog-stub').attributes('data-title')).toBe('Удаление отчёта')
    expect(wrapper.get('.action-dialog-stub').attributes('data-show')).toBe('true')
    expect(getReportsMock).toHaveBeenCalledTimes(loaded)
    deletion.resolve()
    await flushPromises()
    expect(wrapper.get('.action-dialog-stub').attributes('data-show')).toBe('false')
    wrapper.unmount()
  })

  it('omits actions column when user lacks permissions', async () => {
    authStoreMock.isSrLogistPlus = false
    authStoreMock.isShiftLeadPlus = false
    reportsRef.value = [
      {
        id: 3,
        success: true,
        fileName: 'file.xlsx'
      }
    ]
    reportsTotalCountRef.value = 1

    const wrapper = mount(CustomsReportsList, {
      global: {
        stubs: testStubs
      }
    })

    await flushPromises()

    expect(wrapper.find('[data-column-key="actions"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="reports-delete-button"]').exists()).toBe(false)
  })

  it('navigates to rows view when report ID is clicked', async () => {
    reportsRef.value = [
      {
        id: 7,
        success: true,
        fileName: 'report.xlsx'
      }
    ]
    reportsTotalCountRef.value = 1

    const wrapper = mount(CustomsReportsList, {
      global: {
        stubs: testStubs
      }
    })

    await flushPromises()

    const idLink = wrapper.find('[data-testid="report-id-link-7"]')
    expect(idLink.exists()).toBe(true)

    await idLink.trigger('click')
    expect(routerPushMock).toHaveBeenCalledWith({ path: '/customs-reports/7/decisions', query: {} })
  })

  it('shows one page alert when opening report decisions rejects', async () => {
    const error = new Error('Failed to load the route component')
    routerPushMock.mockRejectedValueOnce(error)
    reportsRef.value = [{ id: 7, masterInvoice: 'MAWB-7' }]
    const wrapper = mount(CustomsReportsList, { global: { stubs: testStubs } })

    await wrapper.get('[data-testid="report-id-link-7"]').trigger('click')
    await flushPromises()

    expect(routerPushMock).toHaveBeenCalledExactlyOnceWith({
      path: '/customs-reports/7/decisions',
      query: { masterInvoice: 'MAWB-7' }
    })
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось открыть решения о выпуске')
    expect(alertErrorMock).toHaveBeenCalledOnce()
  })

  it.each(['list load'])('keeps a rejected superseded %s out of the page alerts', async (operation) => {
    reportsRef.value = [{ id: 11, fileName: 'current-report.xlsx', deletionBlockedByReadOnlyRegister: false }]
    const error = new Error('Ошибка предыдущего запроса')
    const superseded = new SupersededReportsRequestError(error)
    const diagnostics = vi.spyOn(console, 'error').mockImplementation(() => {})
    const wrapper = mount(CustomsReportsList, { global: { stubs: testStubs } })
    try {
      const input = wrapper.get('[data-testid="reports-upload-input"]')
      if (operation === 'list load') {
        uploadMock.mockResolvedValueOnce(undefined)
        getReportsMock.mockRejectedValueOnce(superseded)
        Object.defineProperty(input.element, 'files', { value: [new File(['report'], 'report.xlsx')] })
        await input.trigger('change')
      } else {
        confirmMock.mockResolvedValueOnce(true)
        removeMock.mockResolvedValueOnce(undefined)
        getReportsMock.mockRejectedValueOnce(superseded)
        await wrapper.get('[data-testid="reports-delete-button"]').trigger('click')
      }
      await flushPromises()

      expect(wrapper.text()).toContain('current-report.xlsx')
      expect(wrapper.find('[role="alert"]').exists()).toBe(false)
      expect(diagnostics).toHaveBeenCalledWith(expect.any(String), error)
    } finally {
      diagnostics.mockRestore()
      wrapper.unmount()
    }
  })
})
