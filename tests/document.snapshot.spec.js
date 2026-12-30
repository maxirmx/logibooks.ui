// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount, flushPromises } from '@vue/test-utils'
import InvoiceSettings from '@/dialogs/Invoice_Settings.vue'
import CmrSettings from '@/dialogs/Cmr_Settings.vue'
import { fetchWrapper } from '@/helpers/fetch.wrapper.js'
import router from '@/router'
import { CUSTOMS_PROCEDURE_IMPORT } from '@/helpers/customs.procedure.helpers.js'

vi.mock('@/helpers/config.js', () => ({ apiUrl: '/api' }))
vi.mock('@/helpers/fetch.wrapper.js', () => ({ fetchWrapper: { get: vi.fn(), downloadFile: vi.fn() } }))
vi.mock('@/router', () => ({ default: { go: vi.fn() } }))

const views = [
  ['invoice', InvoiceSettings, { id: 77 }],
  ['do1', InvoiceSettings, { id: 77, documentType: 'do1' }],
  ['cmr', CmrSettings, { id: 77 }]
]
const wrappers = []
let serverRegister

beforeEach(() => {
  setActivePinia(createPinia())
  vi.resetAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  serverRegister = {
    id: 77, invoiceNumber: 'INV-77', invoiceDate: '2026-06-15',
    transportationTypeCode: 1, customsProcedureCode: 10, senderId: 10, recipientId: 20,
    realWeightKg: 5, totalWeightKgToRelease: 10, derivedTotalsPending: false
  }
  fetchWrapper.get.mockImplementation(async url => {
    if (url === '/api/registers/ops') return {
      customsProcedures: [{ value: 10, isExport: true }], transportationTypes: [1], incoterms: [1]
    }
    if (url === '/api/registers/77') return { ...serverRegister }
    return []
  })
})
afterEach(() => {
  wrappers.splice(0).forEach(wrapper => wrapper.unmount())
  vi.restoreAllMocks()
})

function open(component, props) {
  const wrapper = mount(component, {
    props,
    global: { stubs: {
      Form: { template: '<form><slot /></form>' },
      ActionDialog: true,
      ActionButton: {
        props: ['tooltipText', 'disabled'], emits: ['click'],
        template: '<button type="button" :disabled="disabled" :aria-label="tooltipText" @click="$emit(\'click\')">{{ tooltipText }}</button>'
      }
    } }
  })
  wrappers.push(wrapper)
  return wrapper
}
const confirm = vi.fn()
vi.mock('@/composables/useAppConfirm.js', () => ({ useAppConfirm: () => confirm }))

const message = 'Для этого реестра уже выгружался ДО1, данные для контроля остатков будут заменены, номер ДО1 останется без изменений.'
function challenge(confirmationToken = 'first') {
  return Object.assign(new Error(message), { status: 409, data: {
    code: 'Do1ReplacementConfirmationRequired', msg: message, details: { confirmationToken }
  } })
}

async function startDo1() {
  serverRegister.customsProcedureCode = CUSTOMS_PROCEDURE_IMPORT
  const wrapper = open(InvoiceSettings, { id: 77, documentType: 'do1' })
  await flushPromises()
  await wrapper.get('.optional-columns-group input').setChecked(true)
  await wrapper.get('button[aria-label="Сформировать"]').trigger('click')
  await flushPromises()
  return wrapper
}

describe('ДО1 replacement', () => {
  it('confirms each change with the current token and keeps the selected columns', async () => {
    fetchWrapper.downloadFile.mockRejectedValueOnce(challenge()).mockRejectedValueOnce(challenge('next'))
    confirm.mockResolvedValue(true)
    const wrapper = await startDo1()
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(confirm).toHaveBeenCalledWith({
      title: 'Подтверждение', content: message, confirmationText: 'Продолжить', cancellationText: 'Отменить'
    })
    const url = '/api/registers/77/download-do1?optionalColumns=1'
    expect(fetchWrapper.downloadFile.mock.calls.map(([request]) => request)).toEqual([
      url, url + '&confirmationToken=first', url + '&confirmationToken=next'
    ])
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(router.go).toHaveBeenCalledExactlyOnceWith(-1)
  })

  it('hides progress for the prompt, blocks duplicate submission and cancels without navigating', async () => {
    fetchWrapper.downloadFile.mockRejectedValueOnce(challenge())
    let resolve
    confirm.mockImplementation(() => new Promise(done => { resolve = done }))
    const wrapper = await startDo1()
    expect(wrapper.vm.$.setupState.actionDialogState.show).toBe(false)
    await wrapper.vm.$.setupState.onSubmit()
    resolve(false)
    await flushPromises()
    expect(fetchWrapper.downloadFile).toHaveBeenCalledTimes(1)
    expect(wrapper.get('.optional-columns-group input').element.checked).toBe(true)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(router.go).not.toHaveBeenCalled()
    await wrapper.get('button[aria-label="Сформировать"]').trigger('click')
    await flushPromises()
    expect(fetchWrapper.downloadFile.mock.calls[1][0]).not.toContain('confirmationToken')
    expect(router.go).toHaveBeenCalledExactlyOnceWith(-1)
  })

  it('does not retry a confirmation after the form was closed', async () => {
    fetchWrapper.downloadFile.mockRejectedValueOnce(challenge())
    let resolve
    confirm.mockImplementation(() => new Promise(done => { resolve = done }))
    await startDo1()
    wrappers.pop().unmount()
    resolve(true)
    await flushPromises()
    expect(fetchWrapper.downloadFile).toHaveBeenCalledTimes(1)
    expect(router.go).not.toHaveBeenCalled()
  })

  it.each(['unrelated', 'malformed', 'dialog', 'retry'])('shows a single error for %s failure', async kind => {
    const error = challenge()
    if (kind === 'unrelated') error.data.code = 'AnotherConflict'
    if (kind === 'malformed') error.data.details = {}
    fetchWrapper.downloadFile.mockRejectedValueOnce(error)
    confirm.mockResolvedValue(true)
    if (kind === 'dialog') confirm.mockRejectedValueOnce(new Error('dialog failed'))
    if (kind === 'retry') fetchWrapper.downloadFile.mockRejectedValueOnce(new Error('retry failed'))
    const wrapper = await startDo1()
    expect(confirm).toHaveBeenCalledTimes(['dialog', 'retry'].includes(kind) ? 1 : 0)
    expect(router.go).not.toHaveBeenCalled()
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.text()).not.toContain('failed')
  })
})

describe.each(views)('%s document saved snapshot', (kind, component, props) => {
  it('preserves settings after generation failure and retries the requested document', async () => {
    if (kind === 'do1') serverRegister.customsProcedureCode = CUSTOMS_PROCEDURE_IMPORT
    const wrapper = open(component, props)
    await flushPromises()
    if (kind === 'cmr') {
      await wrapper.get('#vehicleRegistrationNumber').setValue('А123ВС')
      await wrapper.get('#vehicleMakeModel').setValue('Volvo / Schmitz')
      await wrapper.get('#documentDate').setValue('2026-11-02')
    } else {
      await wrapper.get('.optional-columns-group input').setChecked(true)
    }
    fetchWrapper.downloadFile.mockRejectedValueOnce(new Error('Technical document failure')).mockResolvedValueOnce(undefined)
    const generate = wrapper.get('button[aria-label="Сформировать"]')
    await generate.trigger('click')
    await flushPromises()
    expect(router.go).not.toHaveBeenCalled()
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.text()).not.toContain('Technical document failure')
    expect(wrapper.find('.weight-correction-checkbox').exists()).toBe(false)
    if (kind === 'cmr') expect(wrapper.get('#vehicleRegistrationNumber').element.value).toBe('А123ВС')
    else expect(wrapper.get('.optional-columns-group input').element.checked).toBe(true)
    await generate.trigger('click')
    await flushPromises()
    expect(fetchWrapper.downloadFile).toHaveBeenCalledTimes(2)
    expect(router.go).toHaveBeenCalledExactlyOnceWith(-1)
  })
})
