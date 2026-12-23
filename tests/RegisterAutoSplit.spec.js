/* @vitest-environment jsdom */
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { defaultGlobalStubs, resolveAll } from './helpers/test-utils.js'
import RegisterEditDialog from '@/dialogs/Register_EditDialog.vue'
import { useRegistersStore } from '@/stores/registers.store.js'
import { useCountriesStore } from '@/stores/countries.store.js'
import { useCompaniesStore } from '@/stores/companies.store.js'
import { useAirportsStore } from '@/stores/airports.store.js'
import { useWarehousesStore } from '@/stores/warehouses.store.js'
import { useRegisterStatusesStore } from '@/stores/register.statuses.store.js'
import { useAlertStore } from '@/stores/alert.store.js'
import { fetchWrapper } from '@/helpers/fetch.wrapper.js'
import { getRegisterUploadDraft, clearRegisterUploadDraft } from '@/helpers/register.upload.recovery.js'
import router from '@/router'

vi.mock('@/router', () => ({ default: { push: vi.fn() } }))
vi.mock('@/helpers/fetch.wrapper.js', () => ({ fetchWrapper: { postFile: vi.fn() } }))
vi.mock('@/composables/useAppConfirm.js', () => ({ useAppConfirm: () => async () => false }))

const outputs = [
  { id: 11, name: '123 EUR A', count: 2, available: true },
  { id: 12, name: '123 RUB НЕ НАШИ', count: 1, available: true }
]
const fields = { dealNumber: '123', theOtherCompanyId: 55, invoiceNumber: 'INV', customsProcedureCode: 60 }
const file = new File(['data'], 'split.xlsx')
let store

enableAutoUnmount(afterEach)
beforeEach(() => {
  vi.clearAllMocks()
  setActivePinia(createPinia())
  store = useRegistersStore()
  store.item = { ...fields, registerType: 2, fileName: file.name }
  store.uploadFile = file
  store.ops.transportationTypes = [{ value: 1, name: 'Авто' }]
  store.ops.customsProcedures = [{ value: 60, isRe: true, isExport: false, allowedRegisterTypes: [2] }]
  vi.spyOn(store, 'ensureOpsLoaded').mockResolvedValue()
  vi.spyOn(store, 'update').mockResolvedValue()
  for (const lookup of [useCountriesStore(), useWarehousesStore(), useRegisterStatusesStore()]) {
    vi.spyOn(lookup, 'ensureLoaded').mockResolvedValue()
  }
  for (const lookup of [useCompaniesStore(), useAirportsStore()]) {
    vi.spyOn(lookup, 'getAll').mockResolvedValue()
  }
  fetchWrapper.postFile.mockResolvedValue({ success: true, outputs })
})
afterEach(() => {
  for (const { id } of outputs) clearRegisterUploadDraft(id)
})

async function editor(id, autoSplit = true) {
  const wrapper = mount({
    components: { RegisterEditDialog },
    setup: () => ({ id }),
    template: '<Suspense><RegisterEditDialog :create="!id" :id="id" /></Suspense>'
  }, {
    global: {
      stubs: {
        ...defaultGlobalStubs, Form: true, ActionDialog: true, RegisterCurrencySelectionDialog: true,
        'v-btn': { template: '<button><slot /></button>' },
        RouterLink: { props: ['to', 'custom'], template: '<slot :navigate="() => {}" />' },
        ActionButton: { template: '<button />' },
        ErrorDialog: {
          props: ['show', 'message'],
          template: '<button v-if="show" data-testid="error" @click="$emit(\'close\')">{{ message }}</button>'
        }
      }
    }
  })
  await resolveAll()
  const dialog = wrapper.getComponent(RegisterEditDialog).vm
  if (!autoSplit) dialog.autoSplit = false
  const done = dialog.onSubmit(id ? { ...store.item } : fields)
  await resolveAll()
  return { wrapper, done }
}

it('posts both dialog fields and shows the TJ summary only after saving all outputs', async () => {
  fetchWrapper.postFile.mockResolvedValueOnce({ success: true, outputs, rowNumbers: [4, 7], hasUnreadableFillColors: true })
  let finish
  store.update.mockResolvedValueOnce().mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  const { wrapper, done } = await editor()
  const [url, form] = fetchWrapper.postFile.mock.calls[0]
  expect(url).toContain('autoSplit=true')
  expect(form.get('file')).toBe(file)
  expect(form.get('dealNumber')).toBe('123')
  expect(form.get('theOtherCompanyId')).toBe('55')
  expect(store.update.mock.calls.map(([id]) => id)).toEqual([11, 12])
  for (const [, data] of store.update.mock.calls) {
    expect(data.invoiceNumber).toBe('INV')
    expect(data).not.toHaveProperty('dealNumber')
    expect(data).not.toHaveProperty('theOtherCompanyId')
  }
  expect(wrapper.find('[data-testid="split-results"]').exists()).toBe(false)
  finish()
  await resolveAll()
  expect(router.push).not.toHaveBeenCalled()
  const rows = wrapper.findAll('[data-testid="split-output"]')
  expect(rows.map(row => row.text())).toEqual(['123 EUR A2 посылки', '123 RUB НЕ НАШИ1 посылка'])
  expect(wrapper.find('[data-testid="split-source-only"]').exists()).toBe(false)
  expect(wrapper.get('[data-testid="split-open-12"]').attributes('aria-label')).toContain('123 RUB НЕ НАШИ')
  await wrapper.findAll('button').find(button => button.text() === 'Закрыть').trigger('click')
  await done
  expect(router.push).toHaveBeenCalledWith('/registers?mode=modePaperwork')
  expect(getRegisterUploadDraft(12)).toBeNull()
  expect(useAlertStore().alert.message).toMatch(/4, 7.*заливку/)
})

it.each([false, true])('keeps the assigned sender and the dialog deal number for one output (failure=%s)', async failure => {
  fetchWrapper.postFile.mockResolvedValueOnce({ success: true, registerId: 11, theOtherCompanyId: 20 })
  if (failure) store.update.mockRejectedValueOnce(new Error('Не удалось сохранить данные'))
  const { wrapper, done } = await editor()
  expect(store.update).toHaveBeenCalledWith(11, expect.objectContaining({ dealNumber: '123', invoiceNumber: 'INV' }))
  expect(store.update.mock.calls[0][1]).not.toHaveProperty('theOtherCompanyId')
  expect(wrapper.find('[data-testid="split-results"]').exists()).toBe(false)
  if (failure) {
    expect(getRegisterUploadDraft(11)).toMatchObject({ dealNumber: '123' })
    expect(getRegisterUploadDraft(11)).not.toHaveProperty('theOtherCompanyId')
    const error = wrapper.get('[data-testid="error"]')
    expect(error.text()).toContain('Не удалось сохранить данные')
    await error.trigger('click')
  }
  await done
  expect(router.push).toHaveBeenCalledWith(failure ? '/register/edit/11?mode=modePaperwork' : '/registers?mode=modePaperwork')
})

it('preserves both dialog values and skips the summary when autoSplit is unchecked', async () => {
  fetchWrapper.postFile.mockResolvedValueOnce({ success: true, registerId: 11 })
  const { wrapper, done } = await editor(undefined, false)
  await done
  expect(fetchWrapper.postFile.mock.calls[0][0]).toContain('autoSplit=false')
  expect(store.update).toHaveBeenCalledWith(11, expect.objectContaining(fields))
  expect(wrapper.find('[data-testid="split-results"]').exists()).toBe(false)
  expect(router.push).toHaveBeenCalledOnce()
})

it.each([true, false])('recovers only pending fields after an error or refusal (error=%s)', async failure => {
  const error = failure ? new Error('Не удалось сохранить данные') : {
    status: 409, data: { code: 'RegisterRestrictionChangeConfirmationRequired', msg: 'Подтвердите изменение',
      details: { confirmationToken: 'token' } }
  }
  store.update.mockResolvedValueOnce().mockRejectedValueOnce(error)
  const { wrapper, done } = await editor()
  expect(wrapper.find('[data-testid="split-results"]').exists()).toBe(false)
  expect(wrapper.get('[data-testid="error"]').text()).toContain('реестров: 12')
  expect(getRegisterUploadDraft(11)).toBeNull()
  const draft = getRegisterUploadDraft(12)
  expect(draft.invoiceNumber).toBe('INV')
  expect(draft).not.toHaveProperty('dealNumber')
  expect(draft).not.toHaveProperty('theOtherCompanyId')
  await wrapper.get('[data-testid="error"]').trigger('click')
  await done
  expect(router.push).toHaveBeenCalledWith('/register/edit/12?mode=modePaperwork')
  wrapper.unmount()
  vi.spyOn(store, 'getById').mockImplementationOnce(async id => {
    store.item = { id, registerType: 2, dealNumber: 'NEW', theOtherCompanyId: 99, customsProcedureCode: 60 }
  })
  const retry = await editor(12)
  await retry.done
  expect(store.update).toHaveBeenLastCalledWith(12, expect.objectContaining({
    dealNumber: 'NEW', theOtherCompanyId: 99, invoiceNumber: 'INV'
  }))
  expect(getRegisterUploadDraft(12)).toBeNull()
  expect(fetchWrapper.postFile).toHaveBeenCalledOnce()
})

it('keeps the form open with the original Russian row error', async () => {
  const errMsg = 'В строке 17, в столбце «Валюта» не указано значение.'
  fetchWrapper.postFile.mockResolvedValueOnce({ success: false, errMsg })
  const { wrapper, done } = await editor()
  expect(wrapper.get('[data-testid="error"]').text()).toBe(errMsg)
  await wrapper.get('[data-testid="error"]').trigger('click')
  await done
  expect(store.update).not.toHaveBeenCalled()
  expect(router.push).not.toHaveBeenCalled()
})

it('opens an output through the summary and retains workbook warnings', async () => {
  fetchWrapper.postFile.mockResolvedValueOnce({ success: true, outputs, rowNumbers: [8] })
  const { wrapper, done } = await editor()
  await wrapper.get('[data-testid="split-open-12"]').trigger('click')
  await done
  expect(router.push).toHaveBeenCalledExactlyOnceWith({ path: '/registers/12/parcels', query: { mode: 'modePaperwork' } })
  expect(useAlertStore().alert.message).toContain('Excel: 8')
})

it('clears a late successful save but stops before the next register when unmounted', async () => {
  let finish
  store.update.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  const { wrapper, done } = await editor()
  expect(getRegisterUploadDraft(11)).toBeTruthy()
  wrapper.unmount()
  finish()
  await done
  expect(getRegisterUploadDraft(11)).toBeNull()
  expect(getRegisterUploadDraft(12)).toBeTruthy()
  expect(store.update).toHaveBeenCalledOnce()
  expect(router.push).not.toHaveBeenCalled()
})

it('does not navigate back when the editor unmounts during the summary', async () => {
  const { wrapper, done } = await editor()
  expect(wrapper.find('[data-testid="split-results"]').exists()).toBe(true)
  wrapper.unmount()
  await done
  expect(router.push).not.toHaveBeenCalled()
})
