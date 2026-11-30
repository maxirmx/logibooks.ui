/* @vitest-environment jsdom */
// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { shallowRef } from 'vue'
import { getErrorMessage } from '@/helpers/error.helpers.js'
import AutomatedSystemSettings from '@/dialogs/AutomatedSystem_Settings.vue'
import { roleAdapter1C, roleAdapterRegister, roleAdapterSher, roleLogist } from '@/helpers/user.roles.js'

const notification = shallowRef(null)

const mocks = vi.hoisted(() => ({
  add: vi.fn(),
  update: vi.fn(),
  getById: vi.fn(),
  ensureOpsLoaded: vi.fn(),
  getRoleName: vi.fn(),
  push: vi.fn(),
  alertError: vi.fn(),
  getWarehouses: vi.fn(),
  warehouses: []
}))

vi.mock('@/stores/users.store.js', () => ({
  useUsersStore: () => ({
    add: mocks.add,
    update: mocks.update,
    getById: mocks.getById,
    ensureOpsLoaded: mocks.ensureOpsLoaded,
    getRoleName: mocks.getRoleName
  })
}))

vi.mock('@/stores/warehouses.store.js', () => ({
  useWarehousesStore: () => ({ getAll: mocks.getWarehouses, warehouses: mocks.warehouses })
}))

vi.mock('@/stores/alert.store.js', () => ({
  useAlertStore: () => ({
    get alert() { return notification.value },
    error(...args) {
      mocks.alertError(...args)
      const [value, options] = args
      notification.value = { id: 1, severity: 'error', message: getErrorMessage(value, options?.fallback) }
    }
  })
}))

vi.mock(
  '@/router',
  () => ({
    default: { push: mocks.push }
  }),
  { virtual: true }
)

const FormStub = {
  name: 'Form',
  props: ['initialValues', 'validationSchema'],
  emits: ['submit', 'invalid-submit'],
  methods: {
    handleSubmit(eventOrHandler, maybeHandler) {
      const handler = typeof eventOrHandler === 'function' && !maybeHandler
        ? eventOrHandler
        : maybeHandler
      return handler(this.initialValues, {})
    }
  },
  template: '<form><slot :errors="{}" :isSubmitting="false" :handleSubmit="handleSubmit" :values="initialValues" /></form>'
}

const FieldStub = {
  name: 'Field',
  props: ['name', 'id', 'type', 'value'],
  template: '<input :name="name" :id="id" :type="type" :value="value" />'
}

const ActionButtonStub = {
  name: 'ActionButton',
  props: ['item', 'disabled'],
  emits: ['click'],
  template: '<button type="button" :disabled="disabled" @click="$emit(\'click\', item)"></button>'
}

const globalStubs = {
  Form: FormStub,
  Field: FieldStub,
  FieldError: true,
  PageAlertRegion: true,
  ActionButton: ActionButtonStub,
  'font-awesome-icon': true
}

async function mountDialog(props, stubs = {}) {
  const Parent = {
    components: { AutomatedSystemSettings },
    props: { register: Boolean, id: Number },
    template:
      '<Suspense><AutomatedSystemSettings :register="register" :id="id" /></Suspense>'
  }
  const wrapper = mount(Parent, { props, global: { stubs: { ...globalStubs, ...stubs } } })
  await flushPromises()
  return { wrapper, dialog: wrapper.findComponent(AutomatedSystemSettings) }
}

describe('AutomatedSystem_Settings.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    notification.value = null
    mocks.add.mockResolvedValue(undefined)
    mocks.update.mockResolvedValue(undefined)
    mocks.ensureOpsLoaded.mockResolvedValue(undefined)
    mocks.getRoleName.mockReturnValue('Адаптер грузового терминала')
    mocks.getById.mockResolvedValue({
      id: 7,
      firstName: '',
      lastName: 'Production 1C',
      patronymic: '',
      email: 'adapter-1c/prod',
      roles: [roleAdapter1C]
    })
    mocks.push.mockResolvedValue(undefined)
    mocks.getWarehouses.mockResolvedValue(undefined)
    mocks.warehouses = [{ id: 3, name: 'Склад А' }, { id: 7, name: 'Склад Б' }]
  })

  it.each([{ register: true }, { register: false, id: 7 }])(
    'uses the Core role name for the Sher checkbox in $register mode',
    async (props) => {
      const { wrapper } = await mountDialog(props)

      expect(mocks.ensureOpsLoaded).toHaveBeenCalledTimes(1)
      expect(mocks.getRoleName).toHaveBeenCalledWith(roleAdapterSher)
      expect(wrapper.get('label[for="roleAdapterSher"]').text()).toBe('Адаптер грузового терминала')
      wrapper.unmount()
    }
  )

  it('disables registration and shows one Russian page alert when Core role metadata fails to load', async () => {
    const error = new Error('Request failed')
    mocks.ensureOpsLoaded.mockRejectedValueOnce(error)
    const { wrapper } = await mountDialog({ register: true }, { PageAlertRegion: false })

    expect(mocks.alertError).toHaveBeenCalledTimes(1)
    const alerts = wrapper.findAll('.page-alert-region [role="alert"]')
    expect(alerts).toHaveLength(1)
    expect(alerts[0].text()).toContain('Не удалось загрузить данные автоматизированной системы')
    expect(alerts[0].text()).not.toContain(error.message)
    expect(wrapper.get('fieldset').element.disabled).toBe(true)
    expect(wrapper.get('.header-actions button').element.disabled).toBe(true)
    expect(mocks.add).not.toHaveBeenCalled()
    expect(mocks.push).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('does not request warehouses when the editor closes before initialization finishes', async () => {
    let resolveAccount
    mocks.getById.mockReturnValueOnce(new Promise((resolve) => { resolveAccount = resolve }))
    const { wrapper } = await mountDialog({ register: false, id: 7 })

    wrapper.unmount()
    resolveAccount({ id: 7, roles: [roleAdapterSher] })
    await flushPromises()

    expect(mocks.getWarehouses).not.toHaveBeenCalled()
    expect(mocks.alertError).not.toHaveBeenCalled()
  })

  it('submits from the save action using the Form slot handleSubmit contract', async () => {
    const { dialog } = await mountDialog({ register: false, id: 7 })

    await dialog.findAllComponents(ActionButtonStub)[0].trigger('click')
    await flushPromises()

    expect(mocks.update).toHaveBeenCalledWith(7, {
      lastName: 'Production 1C',
      email: 'adapter-1c/prod',
      firstName: '',
      patronymic: '',
      roles: [roleAdapter1C]
    })
    expect(mocks.push).toHaveBeenCalledWith('/users')
  })

  it('blocks a human account opened through the automated-system route', async () => {
    mocks.getById.mockResolvedValueOnce({
      id: 8,
      firstName: 'Human',
      lastName: 'User',
      email: 'human@example.com',
      roles: [roleLogist]
    })

    const { dialog } = await mountDialog({ register: false, id: 8 })

    expect(dialog.vm.$.setupState.initializationFailed).toBe(true)
    expect(mocks.alertError).toHaveBeenCalledWith(
      'Выбранная учетная запись не является автоматизированной системой'
    )
    expect(dialog.find('fieldset').attributes('disabled')).toBeDefined()

    await dialog.vm.$.setupState.onSubmit({
      lastName: 'Should not save',
      email: 'blocked',
      roles: [roleAdapter1C]
    })
    expect(mocks.update).not.toHaveBeenCalled()
  })

  describe('responsive role controls with real form validation', () => {
    let wrapper

    async function mountRoleForm(stubs = {}) {
      const mounted = await mountDialog({ register: true }, {
        Form: false,
        Field: false,
        FieldError: false,
        ...stubs
      })
      wrapper = mounted.wrapper
      await wrapper.get('#lastName').setValue('Сарафан')
      await wrapper.get('#email').setValue('Sarafan')
      await wrapper.get('#password').setValue('Password1!')
      await wrapper.get('#password2').setValue('Password1!')
    }

    afterEach(() => {
      wrapper?.unmount()
      vi.restoreAllMocks()
    })

    it('creates Sher with the selected numeric warehouse IDs', async () => {
      await mountRoleForm()
      expect(wrapper.find('#sher-warehouse-3').exists()).toBe(false)

      await wrapper.get('#roleAdapterSher').setValue(true)
      await flushPromises()
      await wrapper.get('#sher-warehouse-7').setValue(true)
      await wrapper.get('.header-actions button').trigger('click')
      await vi.waitFor(() => expect(mocks.add).toHaveBeenCalledWith(expect.objectContaining({
        roles: [roleAdapterSher], warehouseIds: [7]
      })))
      expect(mocks.getWarehouses).toHaveBeenCalledTimes(1)
    })

    it('saves an empty warehouse list when there are no available warehouses', async () => {
      mocks.warehouses = []
      await mountRoleForm()
      await wrapper.get('#roleAdapterSher').setValue(true)
      await flushPromises()
      expect(wrapper.get('[aria-labelledby="sher-warehouses-label"]').text()).toContain('Склады отсутствуют')
      await wrapper.get('.header-actions button').trigger('click')
      await vi.waitFor(() => expect(mocks.add).toHaveBeenCalledWith(expect.objectContaining({
        roles: [roleAdapterSher], warehouseIds: []
      })))
    })

    it('keeps the Sher form open after a warehouse load error and allows another selection', async () => {
      const failure = new Error('Request failed')
      mocks.getWarehouses.mockRejectedValueOnce(failure)
      await mountRoleForm({ PageAlertRegion: false })
      await wrapper.get('#roleAdapterSher').setValue(true)
      await flushPromises()
      expect(mocks.alertError).toHaveBeenCalledExactlyOnceWith(failure, expect.objectContaining({
        fallback: 'Не удалось загрузить список складов'
      }))
      const alerts = wrapper.findAll('.page-alert-region [role="alert"]')
      expect(alerts).toHaveLength(1)
      expect(alerts[0].text()).toContain('Не удалось загрузить список складов')
      expect(wrapper.get('.header-actions button').element.disabled).toBe(true)
      expect(mocks.add).not.toHaveBeenCalled()
      expect(mocks.push).not.toHaveBeenCalled()

      await wrapper.get('#roleAdapterSher').setValue(false)
      await wrapper.get('#roleAdapterSher').setValue(true)
      await flushPromises()
      expect(wrapper.find('#sher-warehouse-3').exists()).toBe(true)
      expect(wrapper.get('.header-actions button').element.disabled).toBe(false)
    })

    it('reports a warehouse load error to diagnostics after leaving the editor without publishing an alert', async () => {
      const diagnostics = vi.spyOn(console, 'error').mockImplementation(() => {})
      const failure = new Error('Request failed')
      let rejectWarehouseLoad
      mocks.getWarehouses.mockReturnValueOnce(new Promise((_, reject) => { rejectWarehouseLoad = reject }))
      await mountRoleForm()
      await wrapper.get('#roleAdapterSher').setValue(true)
      expect(mocks.getWarehouses).toHaveBeenCalledTimes(1)
      expect(wrapper.get('[aria-labelledby="sher-warehouses-label"]').text()).toContain('Загружаются склады')

      await wrapper.findAll('.header-actions button')[1].trigger('click')
      expect(mocks.push).toHaveBeenCalledExactlyOnceWith('/users')
      wrapper.unmount()
      wrapper = undefined

      rejectWarehouseLoad(failure)
      await flushPromises()
      expect(diagnostics).toHaveBeenCalledExactlyOnceWith('[Не удалось загрузить список складов]', failure)
      expect(mocks.alertError).not.toHaveBeenCalled()
    })

    it('loads the saved Sher warehouse and clears assignments when removing the role', async () => {
      mocks.getById.mockResolvedValueOnce({
        id: 7, lastName: 'Перевозчик', email: 'cargo', roles: [roleAdapterSher, roleAdapter1C], warehouseIds: [3]
      })
      const mounted = await mountDialog({ register: false, id: 7 }, {
        Form: false, Field: false, FieldError: false
      })
      wrapper = mounted.wrapper
      expect(wrapper.get('#sher-warehouse-3').element.checked).toBe(true)
      expect(wrapper.get('#sher-warehouse-7').element.checked).toBe(false)
      await wrapper.get('#roleAdapterSher').setValue(false)
      expect(wrapper.get('#sher-warehouses-label').element.parentElement.style.display).toBe('none')
      await wrapper.get('.header-actions button').trigger('click')
      await vi.waitFor(() => expect(mocks.update).toHaveBeenCalledWith(7, expect.objectContaining({
        roles: [roleAdapter1C], warehouseIds: []
      })))
    })

    it.each([[3], [3, 7]].map((ids) => ({ ids })))('keeps $ids selected after toggling Sher off and on', async ({ ids }) => {
      mocks.warehouses = mocks.warehouses.filter((warehouse) => ids.includes(warehouse.id))
      mocks.getById.mockResolvedValueOnce({
        id: 7, lastName: 'Перевозчик', email: 'cargo', roles: [roleAdapterSher, roleAdapter1C], warehouseIds: ids
      })
      const mounted = await mountDialog({ register: false, id: 7 }, {
        Form: false, Field: false, FieldError: false
      })
      wrapper = mounted.wrapper

      const panel = wrapper.get('#sher-warehouses-label').element.parentElement
      await wrapper.get('#roleAdapterSher').setValue(false)
      expect(panel.style.display).toBe('none')
      await wrapper.get('#roleAdapterSher').setValue(true)
      expect(panel.style.display).not.toBe('none')
      for (const id of ids) {
        expect(wrapper.get('#sher-warehouse-' + id).element.checked).toBe(true)
      }

      await wrapper.get('.header-actions button').trigger('click')
      await vi.waitFor(() => expect(mocks.update).toHaveBeenCalledWith(7, expect.objectContaining({
        roles: expect.arrayContaining([roleAdapterSher, roleAdapter1C]), warehouseIds: ids
      })))
      expect(mocks.getWarehouses).toHaveBeenCalledTimes(1)
    })

    it('renders one role error below the group and retries with the register role', async () => {
      await mountRoleForm()
      await wrapper.get('.header-actions button').trigger('click')
      await vi.waitFor(() => expect(wrapper.findAll('.invalid-feedback')).toHaveLength(1))

      const error = wrapper.get('.role-group > .invalid-feedback')
      expect(error.text()).toBe('Необходимо выбрать роль автоматизированной системы')
      expect(error.attributes('role')).toBe('alert')
      expect(error.element.previousElementSibling).toBe(wrapper.get('.role-selection').element)
      expect(wrapper.findAll('.role-option .invalid-feedback')).toHaveLength(0)
      expect(mocks.add).not.toHaveBeenCalled()
      expect(mocks.push).not.toHaveBeenCalled()

      const serverError = Object.assign(new Error('Ошибка проверки'), {
        data: { errors: { Email: ['Идентификатор уже используется'] } }
      })
      mocks.add.mockRejectedValueOnce(serverError)
      await wrapper.get('#roleAdapterRegister').setValue(true)
      await wrapper.get('.header-actions button').trigger('click')
      await vi.waitFor(() => expect(wrapper.get('#email').classes()).toContain('is-invalid'))

      expect(wrapper.findAll('.invalid-feedback')).toHaveLength(1)
      const emailError = wrapper.get('#email').element.nextElementSibling
      expect(emailError.textContent.trim()).toBe('Идентификатор уже используется')
      expect(emailError.getAttribute('role')).toBe('alert')
      expect(wrapper.get('#lastName').element.value).toBe('Сарафан')
      expect(wrapper.get('#email').element.value).toBe('Sarafan')
      expect(wrapper.get('#password').element.value).toBe('Password1!')
      expect(wrapper.get('#roleAdapterRegister').element.checked).toBe(true)
      expect(mocks.push).not.toHaveBeenCalled()
      expect(mocks.alertError).not.toHaveBeenCalled()

      await wrapper.get('#email').setValue('Sarafan2')
      await wrapper.get('.header-actions button').trigger('click')
      await vi.waitFor(() => expect(mocks.push).toHaveBeenCalledExactlyOnceWith('/users'))

      expect(mocks.add).toHaveBeenCalledTimes(2)
      expect(mocks.add).toHaveBeenLastCalledWith(expect.objectContaining({
        email: 'Sarafan2',
        roles: [roleAdapterRegister]
      }))
      expect(wrapper.findAll('.invalid-feedback')).toHaveLength(0)
    })
  })
})
