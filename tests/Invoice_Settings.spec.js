// Copyright (C) 2026 Maxim [maxirmx] Samsonov (http://www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

/* @vitest-environment jsdom */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref, reactive, nextTick } from 'vue'
// Import component after mocks are registered (see below)
let InvoiceSettings
import { InvoiceOptionalColumns } from '@/models/invoice.optional.columns.js'
import { InvoiceParcelSelection } from '@/models/invoice.parcel.selection.js'
import router from '@/router'
import { defaultGlobalStubs } from './helpers/test-utils.js'
import { resolveAll } from './helpers/test-utils.js'
import {
  CUSTOMS_PROCEDURE_EXPORT,
  CUSTOMS_PROCEDURE_IMPORT,
  CUSTOMS_PROCEDURE_REEXPORT,
  CUSTOMS_PROCEDURE_REIMPORT,
  CUSTOMS_PROCEDURE_RETURN
} from '@/helpers/customs.procedure.helpers.js'

const itemRef = ref({ id: 77, invoiceNumber: 'INV-77' })
const loadingRef = ref(false)
const errorRef = ref(null)
const getByIdMock = vi.fn(() => Promise.resolve())
const downloadInvoiceFileMock = vi.fn(() => Promise.resolve())
const downloadDo1FileMock = vi.fn(() => Promise.resolve())

vi.mock('pinia', async () => {
  const actual = await vi.importActual('pinia')
  return {
    ...actual,
    storeToRefs: (store) => {
      if (store.downloadInvoiceFile === downloadInvoiceFileMock) {
        return {
          item: itemRef,
          loading: loadingRef,
          error: errorRef
        }
      }
      return {}
    }
  }
})

vi.mock('@/stores/registers.store.js', () => ({
  useRegistersStore: () => ({
    item: itemRef,
    loading: loadingRef,
    error: errorRef,
    getById: getByIdMock,
    downloadInvoiceFile: downloadInvoiceFileMock,
    downloadDo1File: downloadDo1FileMock
  })
}))

vi.mock('@/stores/alert.store.js', () => ({
  useAlertStore: () => {
    const alert = ref(null)
    return {
      alert,
      error: (msg) => {
        alert.value = { message: msg, type: 'alert-danger' }
      },
      success: (msg) => {
        alert.value = { message: msg, type: 'alert-success' }
      },
      clear: () => {
        alert.value = null
      }
    }
  }
}))

vi.mock('@/router', () => ({
  default: {
    push: vi.fn(() => Promise.resolve()),
    go: vi.fn(() => Promise.resolve())
  }
}))

// Stub vee-validate Form used in component
const FormStub = {
  name: 'Form',
  emits: ['submit'],
  template: '<form @submit.prevent="$emit(\'submit\')"><slot /></form>'
}

function mountDialog(props = { id: 77 }, attachTo) {
  const Parent = {
    template: '<Suspense><InvoiceSettings v-bind="props" /></Suspense>',
    components: { InvoiceSettings },
    setup() {
      return { props: reactive(props) }
    }
  }
  return mount(Parent, {
    attachTo,
    global: { stubs: { ...defaultGlobalStubs, Form: FormStub } }
  })
}

// Now import the component so it picks up the mocks above
beforeEach(async () => {
  if (!InvoiceSettings) {
    InvoiceSettings = (await import('@/dialogs/Invoice_Settings.vue')).default
  }
})

describe('Invoice_Settings.vue', () => {
  it('retains optional columns and submits without a weight choice', async () => {
    itemRef.value = { ...itemRef.value, realWeightKg: 12, totalWeightKgToRelease: 10 }
    const wrapper = mountDialog(undefined, document.body)
    await resolveAll()
    const option = wrapper.get('.checkbox-grid .custom-checkbox')
    option.get('.custom-checkbox-label').element.click()
    await nextTick()
    expect(option.get('input').element.checked).toBe(true)
    option.get('.custom-checkbox-box').element.click()
    await nextTick()
    expect(option.get('input').element.checked).toBe(false)

    expect(wrapper.find('.weight-correction-checkbox').exists()).toBe(false)
    await wrapper.findComponent(InvoiceSettings).vm.$.setupState.onSubmit()
    expect(downloadInvoiceFileMock).toHaveBeenCalledWith(77, 'INV-77', expect.anything(), 0)
    wrapper.unmount()
  })

  beforeEach(() => {
    vi.clearAllMocks()
    itemRef.value = { id: 77, invoiceNumber: 'INV-77' }
    loadingRef.value = false
    errorRef.value = null
    downloadInvoiceFileMock.mockResolvedValue(undefined)
    downloadDo1FileMock.mockResolvedValue(undefined)
  })

  it('submits and calls downloadInvoiceFile with selected options', async () => {
    const wrapper = mountDialog({ id: 77, selection: InvoiceParcelSelection.Ordinal })
    await resolveAll()
    const comp = wrapper.findComponent(InvoiceSettings).vm.$.setupState
    // toggle two columns
    comp.toggleColumn(InvoiceOptionalColumns.BagNumber)
    comp.toggleColumn(InvoiceOptionalColumns.Url)
    await nextTick()
    await comp.onSubmit()
    expect(downloadInvoiceFileMock).toHaveBeenCalledWith(
      77,
      'INV-77',
      InvoiceParcelSelection.Ordinal,
      InvoiceOptionalColumns.BagNumber | InvoiceOptionalColumns.Url
    )
    // Implementation now uses router.go(-1) instead of router.push
    expect(router.go).toHaveBeenCalledWith(-1)
  })

  it('offers the previous declaration as an unchecked reimport invoice option', async () => {
    itemRef.value.customsProcedureCode = CUSTOMS_PROCEDURE_REIMPORT
    const wrapper = mountDialog()
    await resolveAll()
    const option = wrapper.findAll('.checkbox-grid label').find(label => label.text() === 'Предшествующий ДТЭГ')
    expect(option.get('input').element.checked).toBe(false)
    await option.get('input').setValue(true)
    await wrapper.findComponent(InvoiceSettings).vm.$.setupState.onSubmit()
    expect(downloadInvoiceFileMock).toHaveBeenCalledWith(
      77, 'INV-77', expect.anything(), InvoiceOptionalColumns.PreviousDteg
    )
    wrapper.unmount()
  })

  it.each([
    CUSTOMS_PROCEDURE_EXPORT,
    CUSTOMS_PROCEDURE_IMPORT,
    CUSTOMS_PROCEDURE_REEXPORT,
    CUSTOMS_PROCEDURE_RETURN
  ])('hides and strips a stale previous declaration selection for procedure %s', async (procedure) => {
    itemRef.value.customsProcedureCode = CUSTOMS_PROCEDURE_REIMPORT
    const wrapper = mountDialog()
    await resolveAll()
    const comp = wrapper.findComponent(InvoiceSettings).vm.$.setupState
    comp.toggleColumn(InvoiceOptionalColumns.PreviousDteg)
    comp.toggleColumn(InvoiceOptionalColumns.Uin)
    itemRef.value.customsProcedureCode = procedure
    await nextTick()
    expect(wrapper.text()).not.toContain('Предшествующий ДТЭГ')
    await comp.onSubmit()
    expect(downloadInvoiceFileMock).toHaveBeenCalledWith(77, 'INV-77', expect.anything(), InvoiceOptionalColumns.Uin)
    wrapper.unmount()
  })

  it.each([CUSTOMS_PROCEDURE_REEXPORT])('downloads a WBR-N invoice for procedure %s', async (procedure) => {
    itemRef.value = { id: 77, registerType: 2097154, customsProcedureCode: procedure }
    const wrapper = mountDialog()
    await resolveAll()
    const comp = wrapper.findComponent(InvoiceSettings).vm.$.setupState
    expect(comp.isFormDisabled).toBe(false)

    await comp.onSubmit()
    expect(downloadInvoiceFileMock).toHaveBeenCalledOnce()
  })

  it('blocks a direct ДО1 visit for WBR-N reexport', async () => {
    itemRef.value = { id: 77, registerType: 2097154, customsProcedureCode: CUSTOMS_PROCEDURE_REEXPORT }
    const wrapper = mountDialog({ id: 77, documentType: 'do1' })
    await resolveAll()
    const comp = wrapper.findComponent(InvoiceSettings).vm.$.setupState
    expect(comp.isFormDisabled).toBe(true)

    await comp.onSubmit()
    expect(downloadDo1FileMock).not.toHaveBeenCalled()
  })

  it('cancel navigates back to registers', async () => {
    const wrapper = mountDialog()
    await resolveAll()
    const comp = wrapper.findComponent(InvoiceSettings).vm.$.setupState
    await comp.onCancel()
    // Implementation now uses router.go(-1) instead of router.push
    expect(router.go).toHaveBeenCalledWith(-1)
  })

  it('shows ДО1-specific fallback error', async () => {
    itemRef.value = { ...itemRef.value, registerType: 2097154, customsProcedureCode: CUSTOMS_PROCEDURE_IMPORT }
    downloadDo1FileMock.mockRejectedValueOnce(null)
    const wrapper = mountDialog({ id: 77, documentType: 'do1' })
    await resolveAll()
    const comp = wrapper.findComponent(InvoiceSettings).vm.$.setupState

    await comp.onSubmit()

    expect(comp.alertStore.alert.value.message).toBe('Не удалось сформировать форму ДО1')
  })

})
