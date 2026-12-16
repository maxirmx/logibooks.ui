/* @vitest-environment jsdom */
// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { ref, reactive, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import ActionDialog from '@/l2/ActionDialog.vue'
import RegisterActionsDialogs from '@/l2/RegisterActionsDialogs.vue'
import PageAlertRegion from '@/components/PageAlertRegion.vue'
import { useAlertStore } from '@/stores/alert.store.js'
import { useRegistersStore } from '@/stores/registers.store.js'
import { fetchWrapper } from '@/helpers/fetch.wrapper.js'
import { vuetifyStubs } from './helpers/test-utils.js'
import { refreshAfterCheckStatusFreeze, useRegisterHeaderActions } from '@/helpers/register.actions.js'
import { WBRN_REGISTER_ID } from '@/helpers/company.constants.js'

const confirmMock = vi.hoisted(() => vi.fn())

vi.mock('vuetify-use-dialog', () => ({
  useConfirm: () => confirmMock
}))

function createDeferred() {
  let resolve
  let reject
  const promise = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })

  return { promise, resolve, reject }
}

describe('useRegisterHeaderActions', () => {
  let registersStore
  let alertStore
  let runningAction
  let tableLoading
  let registerLoading
  let loadParcels
  let isComponentMounted

  beforeEach(() => {
    confirmMock.mockReset()
    confirmMock.mockResolvedValue(true)
    registersStore = {
      item: reactive({
        id: 1,
        invoiceNumber: 'INV-1',
        fileName: 'register.xlsx',
        hasPendingPassportChecks: true,
        passportChecksNotCheckedCount: 1,
        passportChecksInProgressCount: 0,
        passportCheckWasFinished: false,
        parcelsTotal: 2,
        loading: false,
        error: null
      }),
      validate: vi.fn(),
      getValidationProgress: vi.fn(),
      cancelValidation: vi.fn(),
      lookupFeacnCodes: vi.fn(),
      // The store method with extended flag will reuse lookupFeacnCodes with second param true
      getLookupFeacnCodesProgress: vi.fn(),
      cancelLookupFeacnCodes: vi.fn().mockResolvedValue(),
      generate: vi.fn().mockResolvedValue(),
      cancelXmlArchive: vi.fn().mockResolvedValue(),
      generateOrdinary: vi.fn().mockResolvedValue(),
      generateExcise: vi.fn().mockResolvedValue(),
      generateNotifications: vi.fn().mockResolvedValue(),
      download: vi.fn().mockResolvedValue(),
      getDownloadFormats: vi.fn().mockResolvedValue({ company: { available: true, name: 'Receiver' } }),
      downloadAdditionalRestrictions: vi.fn().mockResolvedValue(),
      downloadPackingList: vi.fn().mockResolvedValue(),
      downloadTajikistanManifestFile: vi.fn().mockResolvedValue(),
      freezeCheckStatus: vi.fn().mockResolvedValue(),
      freezeTnVedOrder: vi.fn().mockResolvedValue(),
      checkPassports: vi.fn().mockResolvedValue(),
      finishPassportCheck: vi.fn().mockResolvedValue(),
      refreshCustomsChargeDetails: vi.fn().mockResolvedValue(undefined),
      calculateCustomsCharges: vi.fn().mockResolvedValue(),
      refreshDerived: vi.fn().mockResolvedValue(),
      getById: vi.fn().mockResolvedValue(),
      getAll: vi.fn().mockResolvedValue()
    }

    alertStore = { error: vi.fn() }
    runningAction = ref(false)
    tableLoading = ref(false)
    registerLoading = ref(false)
    loadParcels = vi.fn().mockResolvedValue()
    isComponentMounted = ref(true)
  })

  it('offers company output for a WbrN paperwork download and keeps the action locked', async () => {
    registersStore.item.registerType = WBRN_REGISTER_ID
    const deferred = createDeferred()
    registersStore.download.mockReturnValueOnce(deferred.promise)
    const actions = useRegisterHeaderActions({
      registersStore, alertStore, runningAction, tableLoading, registerLoading,
      loadParcels, isComponentMounted
    })
    await Promise.resolve()
    expect(actions.companyFormatName.value).toBe('Receiver')
    const first = actions.downloadRegister('company')
    await Promise.resolve()
    expect(runningAction.value).toBe(true)
    expect(await actions.downloadRegister('generic')).toBe(false)
    deferred.resolve(true)
    expect(await first).toBe(true)
    expect(registersStore.getDownloadFormats).toHaveBeenCalledTimes(1)
    expect(registersStore.download).toHaveBeenCalledWith(1, 'register.xlsx', null, undefined, false, 'company')
    expect(actions.actionDialog.show).toBe(false)
    expect(alertStore.error).not.toHaveBeenCalled()
  })

  it.each(['exportAllXmlOrdinary', 'exportAllXmlExcise', 'exportAllXmlNotifications'])('blocks %s before confirmation for a read-only register', async action => {
    registersStore.item.readOnly = true
    registersStore.item.realWeightKg = 5
    registersStore.item.totalWeightKgToRelease = 10
    const actions = useRegisterHeaderActions({
      registersStore, alertStore, runningAction, tableLoading, registerLoading,
      loadParcels, isComponentMounted
    })
    await actions[action]()
    expect(confirmMock).not.toHaveBeenCalled()
    expect(registersStore.generateOrdinary).not.toHaveBeenCalled()
    expect(registersStore.generateExcise).not.toHaveBeenCalled()
    expect(registersStore.generateNotifications).not.toHaveBeenCalled()
    expect(actions.actionDialog.show).toBe(false)
    expect(runningAction.value).toBe(false)
  })

  it('refreshes the download event status and blocks further XML exports when it becomes read-only', async () => {
    registersStore.refreshDerived.mockImplementationOnce(async () => { registersStore.item.readOnly = true })
    const actions = useRegisterHeaderActions({
      registersStore, alertStore, runningAction, tableLoading, registerLoading,
      loadParcels, isComponentMounted
    })
    await actions.exportAllXmlOrdinary()
    expect(registersStore.refreshDerived).toHaveBeenCalledExactlyOnceWith(1)
    await actions.exportAllXmlOrdinary()
    expect(registersStore.generateOrdinary).toHaveBeenCalledOnce()
    expect(runningAction.value).toBe(false)
  })

  it('presents a failed post-download register refresh once and releases the operation lock', async () => {
    const pinia = createPinia()
    const realStore = useRegistersStore(pinia)
    realStore.item = registersStore.item
    registersStore.refreshDerived = realStore.refreshDerived
    const get = vi.spyOn(fetchWrapper, 'get').mockRejectedValueOnce(new Error('Unexpected refresh failure'))
    const alerts = useAlertStore(pinia)
    const wrapper = mount(PageAlertRegion, { global: { plugins: [pinia] } })
    const actions = useRegisterHeaderActions({
      registersStore, alertStore: alerts, runningAction, tableLoading, registerLoading,
      loadParcels, isComponentMounted
    })
    try {
      await actions.exportAllXmlOrdinary()
      await nextTick()
      expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
      expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось обновить данные реестра')
      expect(realStore.item.id).toBe(1)
      expect(realStore.item.error).toBeNull()
      expect(actions.generalActionsDisabled.value).toBe(false)
      await actions.downloadPackingList()
      expect(registersStore.downloadPackingList).toHaveBeenCalledExactlyOnceWith(1, 'INV-1')
      expect(runningAction.value).toBe(false)
      expect(actions.actionDialog.show).toBe(false)
    } finally { get.mockRestore(); wrapper.unmount() }
  })

  it('exports raw XML when weight correction is declined', async () => {
    registersStore.item.realWeightKg = 5
    registersStore.item.totalWeightKgToRelease = 10
    confirmMock.mockResolvedValueOnce(false)

    const actions = useRegisterHeaderActions({
      registersStore,
      alertStore,
      runningAction,
      tableLoading,
      registerLoading,
      loadParcels,
      isComponentMounted
    })

    await actions.exportAllXmlOrdinary()

    expect(confirmMock).toHaveBeenCalledWith(
      expect.objectContaining({
        content: 'Применить поправочный коэффициент 0,500 для веса посылок?'
      })
    )
    expect(registersStore.generateOrdinary).toHaveBeenCalledWith(1, 'INV-1', false, expect.objectContaining({ onProgress: expect.any(Function) }))
    expect(actions.actionDialog.show).toBe(false)
  })

  it('offers optional correction before register download and applies selected correction', async () => {
    registersStore.item.realWeightKg = 5
    registersStore.item.totalWeightKgToRelease = 10
    confirmMock.mockResolvedValueOnce(true)

    const actions = useRegisterHeaderActions({
      registersStore,
      alertStore,
      runningAction,
      tableLoading,
      registerLoading,
      loadParcels,
      isComponentMounted
    })

    await actions.downloadRegister()

    expect(confirmMock).toHaveBeenCalledWith(
      expect.objectContaining({
        content: 'Применить поправочный коэффициент 0,500 для веса посылок?'
      })
    )
    expect(registersStore.download).toHaveBeenCalledWith(1, 'register.xlsx', null, null, true)
  })

  it('reports download errors and hides action dialog when download fails', async () => {
    const error = new Error('Download failed')
    registersStore.download.mockRejectedValueOnce(error)

    const actions = useRegisterHeaderActions({
      registersStore,
      alertStore,
      runningAction,
      tableLoading,
      registerLoading,
      loadParcels,
      isComponentMounted
    })

    const { actionDialog, downloadRegister } = actions

    const promise = downloadRegister()

    expect(actionDialog.show).toBe(true)

    await expect(promise).resolves.toBeUndefined()

    expect(actionDialog.show).toBe(false)
    expect(actionDialog.title).toBe('')
    expect(alertStore.error).toHaveBeenCalledWith('Download failed')
  })

  it('shows packing list progress, locks duplicates, and presents a failure once', async () => {
    const deferred = createDeferred()
    registersStore.downloadPackingList.mockReturnValueOnce(deferred.promise)
    const actions = useRegisterHeaderActions({
      registersStore,
      alertStore,
      runningAction,
      tableLoading,
      registerLoading,
      loadParcels,
      isComponentMounted
    })

    const firstPromise = actions.downloadPackingList()
    const duplicatePromise = actions.downloadPackingList()

    expect(actions.actionDialog.show).toBe(true)
    expect(actions.actionDialog.title).toBe('Подготовка файла packing list')
    expect(registersStore.downloadPackingList).toHaveBeenCalledTimes(1)
    expect(registersStore.downloadPackingList).toHaveBeenCalledWith(1, 'INV-1')

    deferred.reject(new Error('Box metrics are missing'))
    await firstPromise
    await duplicatePromise

    expect(actions.actionDialog.show).toBe(false)
    expect(alertStore.error).toHaveBeenCalledTimes(1)
    expect(alertStore.error).toHaveBeenCalledWith('Box metrics are missing')
  })

  it('shows one localized XML error and releases the lock for a fresh export', async () => {
    const error = new Error('TypeError: archive stream failed')
    registersStore.generateOrdinary.mockRejectedValueOnce(error)
    const pinia = createPinia()
    const alerts = useAlertStore(pinia)
    const notify = vi.spyOn(alerts, 'error')
    const wrapper = mount(PageAlertRegion, { global: { plugins: [pinia] } })
    const actions = useRegisterHeaderActions({
      registersStore, alertStore: alerts, runningAction, tableLoading, registerLoading,
      loadParcels, isComponentMounted
    })

    try {
      await actions.exportAllXmlOrdinary()
      await nextTick()
      expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
      expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось сформировать XML архив')
      expect(wrapper.text()).not.toContain(error.message)
      expect(notify).toHaveBeenCalledOnce()
      expect(actions.actionDialog.show).toBe(false)
      expect(runningAction.value).toBe(false)

      await wrapper.get('[aria-label="Закрыть сообщение"]').trigger('click')
      await actions.exportAllXmlOrdinary()
      expect(registersStore.generateOrdinary).toHaveBeenCalledTimes(2)
      expect(registersStore.generateOrdinary).toHaveBeenLastCalledWith(1, 'INV-1', false, expect.objectContaining({ onProgress: expect.any(Function) }))
      expect(wrapper.find('[role="alert"]').exists()).toBe(false)
      expect(actions.actionDialog.show).toBe(false)
      expect(runningAction.value).toBe(false)
    } finally {
      actions.stop()
      wrapper.unmount()
    }
  })

  it('renders XML progress from accepted responses and resets for the next dialog', async () => {
    const download = createDeferred()
    registersStore.generateNotifications.mockReturnValueOnce(download.promise)
    const actions = useRegisterHeaderActions({ registersStore, alertStore, runningAction, isComponentMounted })
    const wrapper = mount(ActionDialog, {
      props: { actionDialog: actions.actionDialog },
      global: { stubs: { ...vuetifyStubs,
        'v-dialog': { props: ['modelValue'], template: '<section v-if="modelValue" role="dialog"><slot /></section>' },
        'v-progress-circular': { props: ['indeterminate'], template: '<div :data-indeterminate="indeterminate"><slot /></div>' }
      } }
    })
    try {
      const work = actions.exportAllXmlNotifications()
      await nextTick()
      const update = registersStore.generateNotifications.mock.calls[0][3].onProgress
      expect(wrapper.find('[data-indeterminate="true"]').exists()).toBe(true)
      update({ handleId: 'archive', stage: 'checking', total: 0, processed: 1 })
      await nextTick()
      expect(wrapper.get('.app-dialog-frame__title-text').text()).toBe('Проверка кодов ТН ВЭД')
      expect(wrapper.get('[role="dialog"]').text()).not.toContain('Подготовка файлов')
      expect(wrapper.findAll('p')).toHaveLength(0)
      expect(actions.actionDialog.percent).toBeNull()
      update({ handleId: 'archive', stage: 'generating', total: 3, processed: 2 })
      await nextTick()
      expect(wrapper.get('[role="dialog"]').text()).toContain('66%')
      expect(wrapper.get('.app-dialog-frame__title-text').text()).toBe('Формирование XML архива')
      update({ handleId: 'archive', total: 3, processed: 1 })
      expect(actions.actionDialog.percent).toBe(66)
      update({ handleId: 'archive', total: 3, processed: 3 })
      await nextTick()
      expect(wrapper.get('[role="dialog"]').text()).toContain('99%')
      download.resolve(true)
      await work
      await nextTick()
      expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
      expect(actions.actionDialog.percent).toBeNull()

      const report = createDeferred()
      registersStore.downloadAdditionalRestrictions.mockReturnValueOnce(report.promise)
      const next = actions.downloadAdditionalRestrictions()
      await nextTick()
      expect(wrapper.find('[data-indeterminate="true"]').exists()).toBe(true)
      report.resolve(true)
      await next
    } finally {
      actions.stop()
      wrapper.unmount()
    }
  })

  function mountXmlDialogs(actions, pinia = createPinia()) {
    return mount(RegisterActionsDialogs, {
      props: {
        actionDialog: actions.actionDialog,
        xmlDialog: actions.xmlDialog,
        cancelXmlArchive: actions.cancelXmlArchive,
        validationState: actions.validationState,
        progressPercent: actions.progressPercent,
        cancelValidation: actions.cancelValidation
      },
      global: { plugins: [pinia], stubs: { ...vuetifyStubs,
        'v-btn': { template: '<button><slot /></button>' },
        'v-dialog': { props: ['modelValue'], template: '<section v-if="modelValue" role="dialog"><slot /></section>' }
      } }
    })
  }

  it('enables Cancel after the handle and keeps the dialog open through cleanup', async () => {
    const download = createDeferred()
    const acknowledgement = createDeferred()
    registersStore.generateOrdinary.mockReturnValueOnce(download.promise)
    registersStore.cancelXmlArchive.mockReturnValueOnce(acknowledgement.promise)
    const actions = useRegisterHeaderActions({ registersStore, alertStore, runningAction, isComponentMounted })
    const wrapper = mountXmlDialogs(actions)
    const cancelButton = '[data-testid="operation-cancel"]'
    try {
      const work = actions.exportAllXmlOrdinary()
      await nextTick()
      expect(wrapper.get(cancelButton).element.disabled).toBe(true)
      await actions.cancelXmlArchive()
      expect(registersStore.cancelXmlArchive).not.toHaveBeenCalled()

      const { onProgress: update, isCancelling } = registersStore.generateOrdinary.mock.calls[0][3]
      expect(isCancelling()).toBe(false)
      update({ handleId: 'archive', total: 10, processed: 4 })
      await nextTick()
      expect(wrapper.get(cancelButton).element.disabled).toBe(false)
      await wrapper.get(cancelButton).trigger('click')
      await actions.cancelXmlArchive()
      expect(registersStore.cancelXmlArchive).toHaveBeenCalledExactlyOnceWith('archive')
      expect(wrapper.get(cancelButton).element.disabled).toBe(true)
      expect(wrapper.get(cancelButton).text()).toBe('Отмена…')
      expect(isCancelling()).toBe(true)

      acknowledgement.resolve()
      await nextTick()
      expect(wrapper.find('[role="dialog"]').exists()).toBe(true)
      expect(runningAction.value).toBe(true)
      download.resolve(false)
      await work
      await nextTick()
      expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
      expect(runningAction.value).toBe(false)
      expect(alertStore.error).not.toHaveBeenCalled()
    } finally {
      actions.stop()
      wrapper.unmount()
    }
  })

  it('reports a rejected cancellation once and observes cancellation from another holder', async () => {
    const download = createDeferred()
    const pinia = createPinia()
    const alerts = useAlertStore(pinia)
    const notify = vi.spyOn(alerts, 'error')
    const error = new Error('TypeError: request failed unexpectedly')
    registersStore.cancelXmlArchive.mockRejectedValueOnce(error)
    registersStore.generateExcise.mockReturnValueOnce(download.promise)
    const actions = useRegisterHeaderActions({ registersStore, alertStore: alerts, runningAction, isComponentMounted })
    const wrapper = mountXmlDialogs(actions, pinia)
    try {
      const work = actions.exportAllXmlExcise()
      const update = registersStore.generateExcise.mock.calls[0][3].onProgress
      update({ handleId: 'shared', total: 10, processed: 1 })
      await actions.cancelXmlArchive()
      await nextTick()
      expect(notify).toHaveBeenCalledOnce()
      const dialog = wrapper.get('[role="dialog"]')
      expect(dialog.findAll('[role="alert"]')).toHaveLength(1)
      expect(dialog.get('[role="alert"]').text()).toContain('Не удалось отменить формирование XML архива')
      expect(wrapper.get('[data-testid="operation-cancel"]').element.disabled).toBe(false)

      update({ handleId: 'shared', total: 10, processed: 2, cancelling: true })
      await nextTick()
      expect(wrapper.get('[data-testid="operation-cancel"]').text()).toBe('Отмена…')
      download.resolve(false)
      await work
      expect(alerts.alert).toBeNull()
      expect(notify).toHaveBeenCalledOnce()
    } finally {
      actions.stop()
      wrapper.unmount()
    }
  })

  it('ignores a stale cancellation error after the register changes', async () => {
    const registerId = ref(1)
    const oldCancellation = createDeferred()
    const oldDownload = createDeferred()
    registersStore.cancelXmlArchive.mockReturnValueOnce(oldCancellation.promise)
    registersStore.generateOrdinary.mockReturnValueOnce(oldDownload.promise)
    const actions = useRegisterHeaderActions({
      registersStore, alertStore, runningAction, isComponentMounted, registerId
    })
    const oldWork = actions.exportAllXmlOrdinary()
    registersStore.generateOrdinary.mock.calls[0][3].onProgress({ handleId: 'old', total: 10, processed: 4 })
    const cancel = actions.cancelXmlArchive()
    registerId.value = 2
    const diagnostics = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      oldCancellation.reject(new Error('Previous cancellation failed'))
      await cancel
      expect(alertStore.error).not.toHaveBeenCalled()
      expect(actions.xmlDialog.cancelling).toBe(false)
    } finally {
      oldDownload.resolve(false)
      await oldWork
      diagnostics.mockRestore()
      actions.stop()
    }
  })

  it.each([
    false
  ])('cleans up the XML dialog when the page stops (newer alert: %s)', async newerAlert => {
    const download = createDeferred()
    const alerts = useAlertStore(createPinia())
    registersStore.generateOrdinary.mockReturnValueOnce(download.promise)
    registersStore.cancelXmlArchive.mockRejectedValueOnce(new Error('TypeError: request failed unexpectedly'))
    const actions = useRegisterHeaderActions({ registersStore, alertStore: alerts, runningAction })
    const work = actions.exportAllXmlOrdinary()
    const tracking = registersStore.generateOrdinary.mock.calls[0][3]
    tracking.onProgress({ handleId: 'archive', total: 10, processed: 1 })
    await actions.cancelXmlArchive()
    expect(alerts.alert?.message).toBe('Не удалось отменить формирование XML архива')
    const replacementId = newerAlert ? alerts.error('Ошибка на странице') : null
    tracking.onProgress({ handleId: 'archive', total: 10, processed: 1, cancelling: true })
    expect(tracking.isCancelling()).toBe(true)

    actions.stop()
    expect(tracking.isCancelling()).toBe(false)
    expect(actions.actionDialog.show).toBe(false)
    expect(runningAction.value).toBe(false)
    expect(alerts.alert?.id ?? null).toBe(replacementId)
    download.resolve(false)
    await work
  })

  it('blocks XML export for pending totals or an outdated register view', async () => {
    const registerId = ref(2)
    const actions = useRegisterHeaderActions({ registersStore, alertStore, runningAction, registerId })
    await actions.exportAllXmlOrdinary()
    registerId.value = 1
    registersStore.item.derivedTotalsPending = true
    await actions.exportAllXmlOrdinary()
    expect(registersStore.generateOrdinary).not.toHaveBeenCalled()
    expect(actions.actionDialog.show).toBe(false)
    actions.stop()
  })

  it('discards a stale XML weight choice and stale progress after navigation', async () => {
    const registerId = ref(1)
    const choice = createDeferred()
    registersStore.item.realWeightKg = 5
    registersStore.item.totalWeightKgToRelease = 10
    confirmMock.mockReturnValueOnce(choice.promise)
    const actions = useRegisterHeaderActions({
      registersStore, alertStore, runningAction, isComponentMounted, registerId: () => registerId.value
    })
    const preparing = actions.exportAllXmlOrdinary()
    registerId.value = 2
    choice.resolve(true)
    await preparing
    expect(registersStore.generateOrdinary).not.toHaveBeenCalled()

    registersStore.item.id = 2
    registersStore.item.realWeightKg = 0
    const old = createDeferred()
    registersStore.generateOrdinary.mockReturnValueOnce(old.promise)
    const oldWork = actions.exportAllXmlOrdinary()
    const oldProgress = registersStore.generateOrdinary.mock.calls[0][3].onProgress
    registerId.value = 3
    registersStore.item.id = 3
    const current = createDeferred()
    registersStore.generateOrdinary.mockReturnValueOnce(current.promise)
    const currentWork = actions.exportAllXmlOrdinary()
    oldProgress({ total: 5, processed: 4 })
    const diagnostics = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      old.reject(new Error('Previous download failed'))
      await oldWork
      expect(alertStore.error).not.toHaveBeenCalled()
    } finally {
      diagnostics.mockRestore()
    }
    expect(actions.actionDialog.percent).toBeNull()
    expect(actions.actionDialog.show).toBe(true)
    expect(runningAction.value).toBe(true)
    current.resolve(true)
    await currentWork
    expect(runningAction.value).toBe(false)
    actions.stop()
  })

  it('cancels extended FEACN lookup via cancelLookupFeacnCodes', async () => {
    // Arrange: simulate active extended lookup
    registersStore.lookupFeacnCodes.mockResolvedValueOnce({ id: 'handle-ex' })
    registersStore.getLookupFeacnCodesProgress.mockResolvedValueOnce({
      total: 5,
      processed: 0,
      finished: false
    })

    const actions = useRegisterHeaderActions({
      registersStore,
      alertStore,
      runningAction,
      tableLoading,
      registerLoading,
      loadParcels,
      isComponentMounted
    })

    await actions.lookupFeacnCodesEx()
    expect(actions.validationState.operation).toBe('lookup-feacn-codes')
    // Act: invoke cancel
    await actions.cancelValidation()

    // Assert: correct cancel path used
    expect(registersStore.cancelLookupFeacnCodes).toHaveBeenCalledWith('handle-ex')
    expect(registersStore.cancelValidation).not.toHaveBeenCalled()
    expect(actions.validationState.show).toBe(true)
    expect(actions.validationState.cancelling).toBe(true)
    actions.stop()
  })

  it('shows action dialog while freeze tn ved order runs', async () => {
    const deferred = createDeferred()
    registersStore.freezeTnVedOrder.mockReturnValueOnce(deferred.promise)

    const actions = useRegisterHeaderActions({
      registersStore,
      alertStore,
      runningAction,
      tableLoading,
      registerLoading,
      loadParcels,
      isComponentMounted
    })

    const { actionDialog, freezeTnVedOrder } = actions

    const promise = freezeTnVedOrder()

    expect(actionDialog.show).toBe(true)
    expect(actionDialog.title).toBe('Сортировка')
    expect(registersStore.freezeTnVedOrder).toHaveBeenCalledWith(1)

    deferred.resolve()
    await promise

    expect(actionDialog.show).toBe(false)
    expect(actionDialog.title).toBe('')
  })

  it('returns false and reports a freeze check status failure exactly once', async () => {
    registersStore.freezeCheckStatus.mockRejectedValueOnce(new Error('Freeze failed'))
    const actions = useRegisterHeaderActions({
      registersStore,
      alertStore,
      runningAction,
      tableLoading,
      registerLoading,
      loadParcels,
      isComponentMounted
    })

    await expect(actions.freezeCheckStatus()).resolves.toBe(false)

    expect(alertStore.error).toHaveBeenCalledTimes(1)
    expect(alertStore.error).toHaveBeenCalledWith('Freeze failed')
    expect(actions.actionDialog.show).toBe(false)
  })

  it('does not change the filter when the component unmounts while refreshing the register', async () => {
    const hideLegacyRestrictions = ref(false)
    const isComponentMounted = ref(true)
    const registerRefresh = createDeferred()
    const fetchRegister = vi.fn().mockReturnValue(registerRefresh.promise)
    const loadParcelsAfterFreeze = vi.fn()

    const refreshPromise = refreshAfterCheckStatusFreeze({
      succeeded: true,
      hideLegacyRestrictions,
      fetchRegister,
      loadParcels: loadParcelsAfterFreeze,
      isComponentMounted
    })

    expect(fetchRegister).toHaveBeenCalledTimes(1)
    isComponentMounted.value = false
    registerRefresh.resolve()

    await expect(refreshPromise).resolves.toBe(false)
    expect(hideLegacyRestrictions.value).toBe(false)
    expect(loadParcelsAfterFreeze).not.toHaveBeenCalled()
  })

  it('reports a parcel refresh rejection exactly once', async () => {
    const hideLegacyRestrictions = ref(true)
    const refreshError = new Error('Parcel refresh failed')
    const fetchRegister = vi.fn().mockResolvedValue()
    const loadParcelsAfterFreeze = vi.fn().mockRejectedValue(refreshError)

    await expect(refreshAfterCheckStatusFreeze({
      succeeded: true,
      hideLegacyRestrictions,
      fetchRegister,
      loadParcels: loadParcelsAfterFreeze,
      alertStore
    })).resolves.toBe(false)

    expect(alertStore.error).toHaveBeenCalledTimes(1)
    expect(alertStore.error).toHaveBeenCalledWith(refreshError, {
      fallback: 'Запреты применены, но не удалось обновить данные'
    })
  })

  it('does not show a refresh error after the component unmounts', async () => {
    const hideLegacyRestrictions = ref(false)
    const mounted = ref(true)
    const registerRefresh = createDeferred()
    const fetchRegister = vi.fn().mockReturnValue(registerRefresh.promise)
    const loadParcelsAfterFreeze = vi.fn()
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})

    const refreshPromise = refreshAfterCheckStatusFreeze({
      succeeded: true,
      hideLegacyRestrictions,
      fetchRegister,
      loadParcels: loadParcelsAfterFreeze,
      isComponentMounted: mounted,
      alertStore
    })

    mounted.value = false
    registerRefresh.reject(new Error('Refresh failed after unmount'))

    await expect(refreshPromise).resolves.toBe(false)
    expect(alertStore.error).not.toHaveBeenCalled()
    expect(consoleError).toHaveBeenCalledTimes(1)
    expect(hideLegacyRestrictions.value).toBe(false)

    consoleError.mockRestore()
  })

  it('checks register passports and refreshes parcels after completion', async () => {
    const deferred = createDeferred()
    registersStore.checkPassports.mockReturnValueOnce(deferred.promise)

    const actions = useRegisterHeaderActions({
      registersStore,
      alertStore,
      runningAction,
      tableLoading,
      registerLoading,
      loadParcels,
      isComponentMounted
    })

    const promise = actions.checkPassports()

    await vi.waitFor(() => {
      expect(registersStore.checkPassports).toHaveBeenCalledWith(1, true)
    })
    expect(actions.actionDialog.show).toBe(true)
    expect(actions.actionDialog.title).toBe('Проверка паспортов')

    deferred.resolve()
    await promise

    expect(registersStore.getById).toHaveBeenCalledWith(1)
    expect(loadParcels).toHaveBeenCalledTimes(1)
    expect(actions.actionDialog.show).toBe(false)
    expect(actions.actionDialog.title).toBe('')
  })

  it('shows a rejected register presence check once and uses the same mode on retry', async () => {
    const pinia = createPinia()
    const alerts = useAlertStore(pinia)
    const page = mount(PageAlertRegion, { global: { plugins: [pinia] } })
    const presentError = vi.spyOn(alerts, 'error')
    registersStore.checkPassports.mockRejectedValueOnce(new Error('Не удалось проверить наличие паспортных данных'))
    const actions = useRegisterHeaderActions({
      registersStore, alertStore: alerts, runningAction, tableLoading, registerLoading,
      loadParcels, isComponentMounted
    })

    await actions.checkPassports(false)
    await nextTick()

    expect(page.get('.page-alert-region__content').text()).toBe('Не удалось проверить наличие паспортных данных')
    expect(presentError).toHaveBeenCalledOnce()
    expect(loadParcels).not.toHaveBeenCalled()
    expect(actions.actionDialog.show).toBe(false)

    await actions.checkPassports(false)

    expect(registersStore.checkPassports.mock.calls).toEqual([[1, false], [1, false]])
    expect(loadParcels).toHaveBeenCalledOnce()
    expect(presentError).toHaveBeenCalledOnce()
    alerts.clear()
    page.unmount()
  })

  it('confirms and finishes passport checks, then refreshes register and parcels', async () => {
    const deferred = createDeferred()
    registersStore.finishPassportCheck.mockReturnValueOnce(deferred.promise)
    const actions = useRegisterHeaderActions({
      registersStore,
      alertStore,
      runningAction,
      tableLoading,
      registerLoading,
      loadParcels,
      isComponentMounted
    })

    const promise = actions.finishPassportCheck()
    await vi.waitFor(() => expect(confirmMock).toHaveBeenCalledOnce())

    expect(confirmMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Подтверждение',
        confirmationText: 'Применить',
        cancellationText: 'Отменить',
        content:
          'Вы завершаете проверку паспортов, хотя для 1 посылки она не проводилась. Целостность выгружаемых данных может быть нарушена.'
      })
    )
    expect(actions.actionDialog.show).toBe(true)
    expect(actions.actionDialog.title).toBe('Завершение проверки паспортов')
    expect(registersStore.finishPassportCheck).toHaveBeenCalledWith(1)

    deferred.resolve()
    await promise

    expect(registersStore.getById).toHaveBeenCalledWith(1)
    expect(loadParcels).toHaveBeenCalledTimes(1)
    expect(actions.actionDialog.show).toBe(false)
  })

  it('finishes passport checks without confirmation when none are pending', async () => {
    registersStore.item.hasPendingPassportChecks = false
    registersStore.item.passportChecksNotCheckedCount = 0
    registersStore.item.passportChecksInProgressCount = 0
    const actions = useRegisterHeaderActions({
      registersStore,
      alertStore,
      runningAction,
      tableLoading,
      registerLoading,
      loadParcels,
      isComponentMounted
    })

    await actions.finishPassportCheck()

    expect(confirmMock).not.toHaveBeenCalled()
    expect(registersStore.finishPassportCheck).toHaveBeenCalledWith(1)
    expect(registersStore.getById).toHaveBeenCalledWith(1)
    expect(loadParcels).toHaveBeenCalledTimes(1)
  })

  it('uses the legacy warning when live pending state is newer than zero exact counts', async () => {
    registersStore.item.hasPendingPassportChecks = true
    registersStore.item.passportChecksNotCheckedCount = 0
    registersStore.item.passportChecksInProgressCount = 0
    confirmMock.mockResolvedValueOnce(false)
    const actions = useRegisterHeaderActions({
      registersStore,
      alertStore,
      runningAction,
      tableLoading,
      registerLoading,
      loadParcels,
      isComponentMounted
    })

    await actions.finishPassportCheck()

    expect(confirmMock).toHaveBeenCalledWith(
      expect.objectContaining({
        content:
          'Из таможенного оформления могут быть исключены посылки с незавершённой проверкой паспорта получателя. Продолжить?'
      })
    )
    expect(registersStore.finishPassportCheck).not.toHaveBeenCalled()
  })

  it('locks other header actions while finish confirmation is pending', async () => {
    const confirmation = createDeferred()
    confirmMock.mockReturnValueOnce(confirmation.promise)
    const actions = useRegisterHeaderActions({
      registersStore,
      alertStore,
      runningAction,
      tableLoading,
      registerLoading,
      loadParcels,
      isComponentMounted
    })

    const finishPromise = actions.finishPassportCheck()
    expect(actions.generalActionsDisabled.value).toBe(true)

    await actions.checkPassports()
    expect(registersStore.checkPassports).not.toHaveBeenCalled()

    confirmation.resolve(false)
    await finishPromise
    expect(actions.generalActionsDisabled.value).toBe(false)
  })

  it('warns before restarting register passport checks after a prior finish', async () => {
    registersStore.item.passportCheckWasFinished = true
    registersStore.item.parcelsTotal = 12
    confirmMock.mockResolvedValueOnce(false)
    const actions = useRegisterHeaderActions({
      registersStore,
      alertStore,
      runningAction,
      tableLoading,
      registerLoading,
      loadParcels,
      isComponentMounted
    })

    await actions.checkPassports()

    expect(registersStore.getById).toHaveBeenCalledWith(1)
    expect(confirmMock).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Подтверждение',
      confirmationText: 'Применить',
      cancellationText: 'Отменить',
      content: expect.stringContaining('проверку паспортов, хотя')
    }))
    expect(registersStore.checkPassports).not.toHaveBeenCalled()
  })

  it('reports a passport decision refresh failure once and prevents mutation', async () => {
    const error = new Error('refresh failed')
    registersStore.getById.mockRejectedValueOnce(error)
    const actions = useRegisterHeaderActions({
      registersStore,
      alertStore,
      runningAction,
      tableLoading,
      registerLoading,
      loadParcels,
      isComponentMounted
    })

    await actions.finishPassportCheck()

    expect(alertStore.error).toHaveBeenCalledOnce()
    expect(alertStore.error).toHaveBeenCalledWith(error, {
      fallback: 'Не удалось обновить данные реестра'
    })
    expect(confirmMock).not.toHaveBeenCalled()
    expect(registersStore.finishPassportCheck).not.toHaveBeenCalled()
  })

  it('reloads visible register and parcel rows before reporting a cached detail failure', async () => {
    const error = new Error('Не удалось обновить сохранённую карточку')
    const order = []
    registersStore.getById.mockImplementation(async () => { order.push('register') })
    loadParcels.mockImplementation(async () => { order.push('list') })
    registersStore.refreshCustomsChargeDetails.mockImplementation(async () => { order.push('detail'); throw error })
    const actions = useRegisterHeaderActions({ registersStore, alertStore, runningAction, tableLoading,
      registerLoading, loadParcels, isComponentMounted })
    await actions.calculateCustomsCharges()
    expect(order).toEqual(['register', 'list', 'detail'])
    expect(alertStore.error).toHaveBeenCalledTimes(1)
    expect(actions.actionDialog.show).toBe(false)
  })
  it.each([['confirmation', 'Enter', 'confirm'], ['confirmation', 'Escape', 'decline'], ['error', 'Enter', 'close'], ['error', 'Escape', 'close']])('handles %s keyboard acknowledgement with %s', async (mode, key, expected) => {
      const state = reactive({ show: true, mode, message: 'Сообщение', percent: 50 })
      const wrapper = mount(ActionDialog, { props: { actionDialog: state }, global: { stubs: vuetifyStubs } })
      try {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', cancelable: true }))
        expect(wrapper.emitted(expected)).toBeUndefined()
        document.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }))
        expect(wrapper.emitted(expected)).toHaveLength(1)
        state.show = false; await nextTick()
        document.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }))
        expect(wrapper.emitted(expected)).toHaveLength(1)
      } finally { wrapper.unmount() }
    })

  it.each(['confirm', 'decline'])('preserves native Enter activation for the focused %s button', async action => {
    const state = reactive({ show: true, mode: 'confirmation', message: 'Продолжить выгрузку?', percent: 50 })
    const wrapper = mount(ActionDialog, { props: { actionDialog: state }, global: { stubs: { ...vuetifyStubs,
      'v-btn': { props: ['disabled'], emits: ['click'], template: '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>' }
    } }, attachTo: document.body })
    try {
      const button = wrapper.get('[data-testid="operation-' + action + '"]')
      button.element.focus()
      const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
      button.element.dispatchEvent(enter)
      expect(enter.defaultPrevented).toBe(false)
      expect(wrapper.emitted('confirm')).toBeUndefined()
      expect(wrapper.emitted('decline')).toBeUndefined()
      // jsdom does not synthesize the native keyboard click.
      await button.trigger('click')
      expect(wrapper.emitted(action)).toHaveLength(1)
      expect(wrapper.emitted(action === 'confirm' ? 'decline' : 'confirm')).toBeUndefined()
    } finally { wrapper.unmount() }
  })

  it.each(['click', 'Enter', 'Escape'])('closes a blocking error immediately during refresh via %s', async key => {
    const refresh = createDeferred()
    registersStore.refreshDerived.mockReturnValueOnce(refresh.promise)
    registersStore.generateOrdinary.mockRejectedValueOnce(Object.assign(new Error('Все посылки были исключены из таможенного оформления'), {
      data: { code: 'RegisterXmlAllExcluded' }
    }))
    const actions = useRegisterHeaderActions({ registersStore, alertStore, runningAction, isComponentMounted })
    const wrapper = mount(RegisterActionsDialogs, {
      props: { actionDialog: actions.actionDialog, xmlDialog: actions.xmlDialog,
        validationState: actions.validationState, progressPercent: actions.progressPercent, cancelValidation: actions.cancelValidation,
        cancelXmlArchive: actions.cancelXmlArchive },
      global: { stubs: { ...vuetifyStubs,
        'v-dialog': { props: ['modelValue'], template: '<section v-if="modelValue" role="dialog"><slot /></section>' },
        'v-btn': { props: ['disabled'], emits: ['click'], template: '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>' }
      } }
    })
    try {
      const work = actions.exportAllXmlOrdinary()
      await new Promise(resolve => setTimeout(resolve, 0)); await nextTick()
      expect(wrapper.get('[data-testid="operation-message"]').text()).toContain('Все посылки')
      if (key === 'click') await wrapper.get('[data-testid="operation-close"]').trigger('click')
      else document.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }))
      await nextTick()
      expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
      expect(runningAction.value).toBe(true)
      refresh.resolve()
      await work
      expect(runningAction.value).toBe(false)
      expect(registersStore.refreshDerived).toHaveBeenCalledTimes(1)
      expect(alertStore.error).not.toHaveBeenCalled()
    } finally { refresh.resolve(); wrapper.unmount(); actions.stop() }
  })

  it.each([['confirm', false], ['confirm', true], ['decline', false]])('keeps terminal error acknowledgeable after delayed %s, rejection=%s', async (action, rejected) => {
    const completed = createDeferred(), decision = createDeferred()
    registersStore.continueXmlArchive = vi.fn().mockReturnValueOnce(decision.promise)
    if (action === 'decline') registersStore.cancelXmlArchive.mockReturnValueOnce(decision.promise)
    registersStore.generateOrdinary.mockReturnValueOnce(completed.promise)
    const actions = useRegisterHeaderActions({ registersStore, alertStore, runningAction, isComponentMounted })
    const wrapper = mount(RegisterActionsDialogs, {
      props: { actionDialog: actions.actionDialog, xmlDialog: actions.xmlDialog,
        validationState: actions.validationState, progressPercent: actions.progressPercent, cancelValidation: actions.cancelValidation,
        cancelXmlArchive: actions.cancelXmlArchive },
      global: { stubs: { ...vuetifyStubs,
        'v-dialog': { props: ['modelValue'], template: '<section v-if="modelValue" role="dialog"><slot /></section>' },
        'v-btn': { props: ['disabled'], emits: ['click'], template: '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>' }
      } }
    })
    try {
      const work = actions.exportAllXmlOrdinary()
      await nextTick()
      await registersStore.generateOrdinary.mock.lastCall[3].onProgress({ handleId: 'job', stage: 'awaitingConfirmation', percent: 50 })
      const deciding = actions.xmlDialog[action]()
      completed.reject(Object.assign(new Error('Данные реестра изменились. Запустите выгрузку заново.'), { data: { code: 'RegisterXmlChanged' } }))
      await new Promise(resolve => setTimeout(resolve, 0)); await nextTick()
      expect(wrapper.get('[data-testid="operation-message"]').text()).toContain('Запустите выгрузку заново')
      if (rejected) decision.reject(new Error('Decision response failed'))
      else decision.resolve({})
      await deciding
      await nextTick()
      expect(actions.actionDialog.mode).toBe('error')
      expect(wrapper.get('[data-testid="operation-message"]').text()).toContain('Запустите выгрузку заново')
      await actions.xmlDialog[action]()
      expect(registersStore.continueXmlArchive).toHaveBeenCalledTimes(action === 'confirm' ? 1 : 0)
      expect(registersStore.cancelXmlArchive).toHaveBeenCalledTimes(action === 'decline' ? 1 : 0)
      await wrapper.get('[data-testid="operation-close"]').trigger('click')
      await work
      expect(runningAction.value).toBe(false)
      expect(registersStore.refreshDerived).toHaveBeenCalledTimes(1)
      expect(alertStore.error).not.toHaveBeenCalled()
    } finally { decision.resolve({}); completed.resolve(false); wrapper.unmount(); actions.stop() }
  })

  it.each(['yes', 'no', 'rejected', 'readonly'])('mutates the same XML dialog for partial exclusion and handles %s', async decision => {
    const completed = createDeferred()
    registersStore.continueXmlArchive = vi.fn().mockResolvedValue({})
    const failure = Object.assign(new Error('Данные реестра изменились. Запустите выгрузку заново.'), { status: 409, data: { code: 'RegisterXmlChanged' } })
    if (decision === 'readonly') failure.data.code = 'RegisterReadOnly'
    if (decision === 'rejected' || decision === 'readonly') registersStore.continueXmlArchive.mockRejectedValueOnce(failure)
    registersStore.generateOrdinary.mockImplementationOnce(async (_id, _name, _weight, tracking) => {
      await tracking.onProgress({ handleId: 'job', stage: 'checking', percent: 30, total: 10, processed: 6 })
      await tracking.onProgress({ handleId: 'job', stage: 'awaitingConfirmation', percent: 50, excluded: 1,
        message: '1 посылка была исключена из таможенного оформления. Продолжить выгрузку?' })
      return completed.promise
    })
    const actions = useRegisterHeaderActions({ registersStore, alertStore, runningAction, isComponentMounted })
    const wrapper = mount(RegisterActionsDialogs, {
      props: { actionDialog: actions.actionDialog, xmlDialog: actions.xmlDialog,
        validationState: actions.validationState, progressPercent: actions.progressPercent, cancelValidation: actions.cancelValidation,
        cancelXmlArchive: actions.cancelXmlArchive },
      global: { stubs: { ...vuetifyStubs,
        'v-dialog': { props: ['modelValue'], template: '<section v-if="modelValue" role="dialog"><slot /></section>' },
        'v-btn': { props: ['disabled'], emits: ['click'], template: '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>' },
        'v-progress-circular': { template: '<span><slot /></span>' } } }
    })
    try {
      const work = actions.exportAllXmlOrdinary()
      await new Promise(resolve => setTimeout(resolve, 0)); await nextTick()
      const dialog = wrapper.get('[role="dialog"]').element
      expect(wrapper.get('[data-testid="operation-message"]').text()).toContain('1 посылка была исключена')
      expect(actions.actionDialog.percent).toBe(50)
      expect(actions.generalActionsDisabled.value).toBe(true)
      await wrapper.findAll('button').find(button => button.text() === (decision === 'no' ? 'Нет' : 'Да')).trigger('click')
      await new Promise(resolve => setTimeout(resolve, 0)); await nextTick()
      completed.resolve(decision === 'yes')
      await new Promise(resolve => setTimeout(resolve, 0)); await nextTick()
      if (decision === 'rejected' || decision === 'readonly') {
        expect(wrapper.get('[role="dialog"]').element).toBe(dialog)
        expect(wrapper.get('[data-testid="operation-message"]').text()).toContain('Запустите выгрузку заново')
        await wrapper.findAll('button').find(button => button.text() === 'Закрыть').trigger('click')
      }
      await work
      expect(registersStore.continueXmlArchive).toHaveBeenCalledTimes(decision === 'no' ? 0 : 1)
      expect(registersStore.cancelXmlArchive).toHaveBeenCalledTimes(decision === 'yes' ? 0 : 1)
      expect(registersStore.refreshDerived).toHaveBeenCalledTimes(1)
      expect(alertStore.error).not.toHaveBeenCalled()
      expect(actions.actionDialog.show).toBe(false)
    } finally { wrapper.unmount(); actions.stop() }
  })

  it('allows cancellation after Yes and ignores stale confirmation polling', async () => {
    const completed = createDeferred()
    registersStore.continueXmlArchive = vi.fn().mockResolvedValue({})
    registersStore.generateOrdinary.mockReturnValueOnce(completed.promise)
    const actions = useRegisterHeaderActions({ registersStore, alertStore, runningAction, isComponentMounted })
    const work = actions.exportAllXmlOrdinary()
    await nextTick()
    const tracking = registersStore.generateOrdinary.mock.lastCall[3]
    const confirmation = { handleId: 'job', stage: 'awaitingConfirmation', percent: 50, message: 'Подтверждение' }
    await tracking.onProgress(confirmation)
    await actions.xmlDialog.confirm()
    expect(actions.xmlDialog.cancelDisabled).toBe(false)
    await tracking.onProgress(confirmation)
    expect(actions.actionDialog.mode).toBe('progress')
    await actions.cancelXmlArchive()
    expect(registersStore.cancelXmlArchive).toHaveBeenCalledExactlyOnceWith('job')
    completed.resolve(false)
    await work
  })

  it('does not cancel a new export when an old continuation fails after navigation', async () => {
    const first = createDeferred(), second = createDeferred(), continuation = createDeferred()
    const registerId = ref(1)
    registersStore.continueXmlArchive = vi.fn().mockReturnValueOnce(continuation.promise)
    registersStore.generateOrdinary.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const actions = useRegisterHeaderActions({ registersStore, alertStore, runningAction, isComponentMounted, registerId })
    const oldWork = actions.exportAllXmlOrdinary()
    await nextTick()
    await registersStore.generateOrdinary.mock.lastCall[3].onProgress({ handleId: 'old', stage: 'awaitingConfirmation', percent: 50 })
    const decision = actions.xmlDialog.confirm()
    registerId.value = 2
    registersStore.item.id = 2
    const newWork = actions.exportAllXmlOrdinary()
    await nextTick()
    await registersStore.generateOrdinary.mock.lastCall[3].onProgress({ handleId: 'new', stage: 'generating', percent: 70 })
    continuation.reject(new Error('Old decision failed'))
    await decision
    expect(registersStore.cancelXmlArchive).not.toHaveBeenCalled()
    expect(actions.xmlDialog.cancelDisabled).toBe(false)
    expect(actions.actionDialog.percent).toBe(70)
    first.resolve(false); second.resolve(true)
    await Promise.all([oldWork, newWork])
  })

  it('allows retrying Yes when continuation and its cancellation fail', async () => {
    const completed = createDeferred()
    registersStore.continueXmlArchive = vi.fn().mockRejectedValueOnce(Object.assign(new Error('Continue failed'), { status: 409, data: { code: 'RegisterXmlChanged' } })).mockResolvedValue({})
    registersStore.cancelXmlArchive.mockRejectedValueOnce(new Error('Cancel failed'))
    registersStore.generateOrdinary.mockReturnValueOnce(completed.promise)
    const actions = useRegisterHeaderActions({ registersStore, alertStore, runningAction, isComponentMounted })
    const work = actions.exportAllXmlOrdinary()
    await nextTick()
    await registersStore.generateOrdinary.mock.lastCall[3].onProgress({ handleId: 'job', stage: 'awaitingConfirmation', percent: 50 })
    await actions.xmlDialog.confirm()
    expect(actions.xmlDialog.cancelDisabled).toBe(false)
    await actions.xmlDialog.confirm()
    completed.resolve(true)
    await work
    expect(registersStore.continueXmlArchive).toHaveBeenCalledTimes(2)
    expect(registersStore.refreshDerived).toHaveBeenCalledTimes(1)
    expect(alertStore.error).toHaveBeenCalledTimes(1)
  })

  it.each([false, true])('reconciles a lost Yes response via polling, progress already received=%s', async received => {
    const completed = createDeferred(), continuation = createDeferred()
    registersStore.continueXmlArchive = vi.fn().mockReturnValueOnce(continuation.promise)
    registersStore.generateOrdinary.mockReturnValueOnce(completed.promise)
    const actions = useRegisterHeaderActions({ registersStore, alertStore, runningAction, isComponentMounted })
    const work = actions.exportAllXmlOrdinary()
    await nextTick()
    const tracking = registersStore.generateOrdinary.mock.lastCall[3]
    await tracking.onProgress({ handleId: 'job', stage: 'awaitingConfirmation', percent: 50 })
    const decision = actions.xmlDialog.confirm()
    if (received) await tracking.onProgress({ handleId: 'job', stage: 'generating', percent: 70 })
    continuation.reject(new Error('Response lost'))
    await decision
    expect(registersStore.cancelXmlArchive).not.toHaveBeenCalled()
    expect(actions.xmlDialog.cancelDisabled).toBe(false)
    if (!received) await tracking.onProgress({ handleId: 'job', stage: 'generating', percent: 70 })
    expect(actions.actionDialog.mode).toBe('progress')
    completed.resolve(true)
    await work
  })

  it('does not replace a new confirmation after a delayed No response', async () => {
    const first = createDeferred(), second = createDeferred(), cancellation = createDeferred()
    const registerId = ref(1)
    registersStore.cancelXmlArchive.mockReturnValueOnce(cancellation.promise)
    registersStore.generateOrdinary.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const actions = useRegisterHeaderActions({ registersStore, alertStore, runningAction, isComponentMounted, registerId })
    const oldWork = actions.exportAllXmlOrdinary()
    await nextTick()
    await registersStore.generateOrdinary.mock.lastCall[3].onProgress({ handleId: 'old', stage: 'awaitingConfirmation', percent: 50 })
    const refusal = actions.xmlDialog.decline()
    registerId.value = 2; registersStore.item.id = 2
    const newWork = actions.exportAllXmlOrdinary()
    await nextTick()
    await registersStore.generateOrdinary.mock.lastCall[3].onProgress({ handleId: 'new', stage: 'awaitingConfirmation', percent: 50, message: 'New question' })
    cancellation.resolve()
    await refusal
    expect(actions.actionDialog.mode).toBe('confirmation')
    expect(actions.actionDialog.message).toBe('New question')
    first.resolve(false); second.resolve(false)
    await Promise.all([oldWork, newWork])
  })

  it.each([[403, false], [404, false], [403, true], [404, true]])('does not cancel a shared pending export when continuation and polling deny access with %s, coded=%s', async (status, coded) => {
    const completed = createDeferred()
    const failure = Object.assign(new Error('Доступ запрещён'), { status, data: { msg: 'Доступ запрещён', ...(coded ? { code: 'AccessDenied' } : {}) } })
    registersStore.continueXmlArchive = vi.fn().mockRejectedValueOnce(failure)
    registersStore.generateOrdinary.mockReturnValueOnce(completed.promise)
    const actions = useRegisterHeaderActions({ registersStore, alertStore, runningAction, isComponentMounted })
    const work = actions.exportAllXmlOrdinary()
    await nextTick()
    await registersStore.generateOrdinary.mock.lastCall[3].onProgress({ handleId: 'job', stage: 'awaitingConfirmation', percent: 50 })
    await actions.xmlDialog.confirm()
    await registersStore.generateOrdinary.mock.lastCall[3].onProgress({ handleId: 'job', stage: 'awaitingConfirmation', percent: 50 })
    expect(alertStore.error).not.toHaveBeenCalled()
    completed.reject(failure)
    await work
    expect(registersStore.cancelXmlArchive).not.toHaveBeenCalled()
    expect(alertStore.error).toHaveBeenCalledTimes(1)
    expect(registersStore.refreshDerived).not.toHaveBeenCalled()
  })

  it('reports an ambiguous Yes failure once only when polling confirms it is still awaiting', async () => {
    const completed = createDeferred()
    registersStore.continueXmlArchive = vi.fn().mockRejectedValueOnce(new Error('Response lost')).mockResolvedValue({})
    registersStore.generateOrdinary.mockReturnValueOnce(completed.promise)
    const actions = useRegisterHeaderActions({ registersStore, alertStore, runningAction, isComponentMounted })
    const work = actions.exportAllXmlOrdinary()
    await nextTick()
    const tracking = registersStore.generateOrdinary.mock.lastCall[3]
    const progress = { handleId: 'job', stage: 'awaitingConfirmation', percent: 50 }
    await tracking.onProgress(progress)
    await actions.xmlDialog.confirm()
    expect(alertStore.error).not.toHaveBeenCalled()
    await tracking.onProgress(progress)
    await tracking.onProgress(progress)
    expect(alertStore.error).toHaveBeenCalledTimes(1)
    await actions.xmlDialog.confirm()
    expect(registersStore.continueXmlArchive).toHaveBeenCalledTimes(2)
    expect(registersStore.cancelXmlArchive).not.toHaveBeenCalled()
    completed.resolve(true)
    await work
  })

  it('keeps polling when stale confirmation arrives during cancellation', async () => {
    const completed = createDeferred(), cancelled = createDeferred()
    registersStore.cancelXmlArchive.mockReturnValueOnce(cancelled.promise)
    registersStore.generateOrdinary.mockReturnValueOnce(completed.promise)
    const actions = useRegisterHeaderActions({ registersStore, alertStore, runningAction, isComponentMounted })
    const work = actions.exportAllXmlOrdinary()
    await nextTick()
    const tracking = registersStore.generateOrdinary.mock.lastCall[3]
    await tracking.onProgress({ handleId: 'job', stage: 'checking', percent: 30 })
    const cancel = actions.cancelXmlArchive()
    await tracking.onProgress({ handleId: 'job', stage: 'awaitingConfirmation', percent: 50, message: 'Подтверждение' })
    expect(actions.actionDialog.mode).toBe('progress')
    expect(actions.xmlDialog.cancelling).toBe(true)
    cancelled.resolve()
    await cancel
    completed.resolve(false)
    await work
    expect(actions.actionDialog.show).toBe(false)
    expect(registersStore.refreshDerived).toHaveBeenCalledTimes(1)
  })

  it('observes confirmation resolved by another client and stops progress after navigation', async () => {
    const completed = createDeferred()
    registersStore.generateOrdinary.mockReturnValueOnce(completed.promise)
    const actions = useRegisterHeaderActions({ registersStore, alertStore, runningAction, isComponentMounted })
    const work = actions.exportAllXmlOrdinary()
    await nextTick()
    const tracking = registersStore.generateOrdinary.mock.lastCall[3]
    await tracking.onProgress({ handleId: 'job', stage: 'awaitingConfirmation', percent: 50, message: 'Подтверждение' })
    expect(actions.actionDialog.mode).toBe('confirmation')
    await tracking.onProgress({ handleId: 'job', stage: 'generating', percent: 70 })
    expect(actions.actionDialog.mode).toBe('progress')
    expect(actions.actionDialog.percent).toBe(70)
    actions.stop()
    expect(await tracking.onProgress({ handleId: 'job', stage: 'generating', percent: 80 })).toBe(false)
    completed.resolve(false)
    await work
    expect(registersStore.refreshDerived).not.toHaveBeenCalled()
  })

  it('refreshes committed preflight changes after a terminal generation failure', async () => {
    registersStore.generateOrdinary.mockRejectedValueOnce(Object.assign(new Error('Не удалось получить курс UZS/RUB'), {
      data: { details: { finished: true } }
    }))
    const actions = useRegisterHeaderActions({ registersStore, alertStore, runningAction, isComponentMounted })
    await actions.exportAllXmlOrdinary()
    expect(registersStore.refreshDerived).toHaveBeenCalledTimes(1)
    expect(alertStore.error).toHaveBeenCalledTimes(1)
  })

  it.each(['RegisterXmlAllExcluded', 'RegisterXmlEmpty'])('shows %s once in the existing dialog until acknowledgement', async code => {
    registersStore.generateOrdinary.mockRejectedValueOnce(Object.assign(new Error('Все посылки были исключены из таможенного оформления'), { data: { code } }))
    const actions = useRegisterHeaderActions({ registersStore, alertStore, runningAction, isComponentMounted })
    const work = actions.exportAllXmlOrdinary()
    await new Promise(resolve => setTimeout(resolve, 0)); await nextTick()
    expect(actions.actionDialog.mode).toBe('error')
    expect(actions.actionDialog.message).toContain('Все посылки')
    expect(runningAction.value).toBe(true)
    actions.xmlDialog.close()
    await work
    expect(registersStore.refreshDerived).toHaveBeenCalledTimes(1)
    expect(alertStore.error).not.toHaveBeenCalled()
  })

  it('does not refresh cached cards after an already handled parcel reload failure', async () => {
    loadParcels.mockResolvedValueOnce(false)
    const actions = useRegisterHeaderActions({ registersStore, alertStore, runningAction, tableLoading,
      registerLoading, loadParcels, isComponentMounted })
    await actions.calculateCustomsCharges()
    expect(loadParcels).toHaveBeenCalledTimes(1)
    expect(registersStore.refreshCustomsChargeDetails).not.toHaveBeenCalled()
    expect(alertStore.error).not.toHaveBeenCalled()
  })})
