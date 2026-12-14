/* @vitest-environment jsdom */
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { h, ref, nextTick } from 'vue'
import { ru } from 'vuetify/locale'
import { flushPromises, mount } from '@vue/test-utils'
import ParcelHistoryView from '@/views/ParcelHistory_View.vue'
import { useParcelHistoryStore } from '@/stores/parcel.history.store.js'
import { useStopWordsStore } from '@/stores/stop.words.store.js'
import { useKeyWordsStore } from '@/stores/key.words.store.js'
import { useParcelStatusesStore } from '@/stores/parcel.statuses.store.js'
import { useAlertStore } from '@/stores/alert.store.js'
import { OP_MODE_WAREHOUSE } from '@/helpers/op.mode.js'
import PageAlertRegion from '@/components/PageAlertRegion.vue'

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  getParcelNumber: vi.fn(),
  push: vi.fn(),
  replace: vi.fn(),
  report: vi.fn(),
  clearSession: vi.fn(),
  currentRoute: { value: null }
}))
let auth
let isAdmin

vi.mock('@/helpers/fetch.wrapper.js', () => ({ fetchWrapper: { get: mocks.get } }))
vi.mock('@/router', () => ({
  default: { push: mocks.push, replace: mocks.replace, currentRoute: mocks.currentRoute }
}))
vi.mock('@/stores/auth.store.js', () => ({ useAuthStore: () => auth }))
vi.mock('@/helpers/error.helpers.js', async () => ({
  ...await vi.importActual('@/helpers/error.helpers.js'),
  reportError: mocks.report
}))

const wbReason = 'Передача статуса в ООО «РВБ»'
const row = (id = 1, reason = wbReason) => ({
  id,
  registerId: 12,
  parcelId: 3,
  dealNumber: '0001-A',
  userId: 7,
  userName: 'Иванов Иван',
  userEmail: 'admin@example.test',
  reason,
  changedAt: '2026-12-11T12:00:00Z',
  changes: [
    { field: 'WbStatus', oldValue: null, newValue: 'BrokerRegistered' },
    { field: 'WbStatusAt', oldValue: null, newValue: '2026-12-11T10:00:00Z' }
  ]
})
const result = (items = [row()], totalCount = items.length) => ({
  items,
  pagination: { totalCount },
  filterOptions: {
    users: [
      { userId: 7, userName: 'Иванов Иван', userEmail: 'admin@example.test' },
      { userId: 8, userName: '', userEmail: 'second@example.test' },
      { userId: 9, userName: '', userEmail: '' },
      { userId: 10, userName: 'same@example.test', userEmail: 'same@example.test' }
    ],
    reasons: [wbReason, 'Будущее событие']
  }
})
const Table = {
  name: 'VDataTableServer',
  props: {
    items: Array,
    headers: Array,
    noDataText: { type: String, default: ru.noDataText }
  },
  emits: ['update:page', 'update:itemsPerPage', 'update:sortBy'],
  template: '<div><p v-if="!items.length">{{ noDataText }}</p><div v-for="item in items" :key="item.id"><span data-testid="changed-at"><slot name="item.changedAt" :item="item"/></span><slot name="item.user" :item="item"/><span>{{ item.reason }}</span><span data-testid="origin-register"><slot name="item.dealNumber" :item="item"/></span><slot name="item.changes" :item="item"/></div><slot name="bottom"/></div>'
}
const Select = {
  name: 'VSelect',
  props: ['modelValue', 'items', 'label'],
  emits: ['update:modelValue'],
  template: '<div>{{ label }}</div>'
}
const stubs = {
  'v-card': { template: '<div><slot/></div>' },
  'v-data-table-server': Table,
  'v-select': Select,
  'v-btn': { template: '<button><slot/></button>' },
  ResponsiveFilterBar: { template: '<div><slot/></div>' },
  'font-awesome-icon': true,
  ActionButton: {
    props: ['item', 'tooltipText'],
    emits: ['click'],
    template: '<button @click="$emit(\'click\', item)">{{ tooltipText }}</button>'
  }
}
let wrapper

async function render(props = {}) {
  wrapper = mount(ParcelHistoryView, {
    props: {
      parcelId: 3,
      registerId: 12,
      mode: OP_MODE_WAREHOUSE,
      returnUrl: '/scanjobs/5',
      boxId: 8,
      ...props
    },
    global: { stubs }
  })
  await flushPromises()
  return wrapper
}

describe('parcel history page', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    isAdmin = ref(true)
    auth = {
      get isAdmin() { return isAdmin.value },
      clearSession: mocks.clearSession,
      returnUrl: null
    }
    mocks.currentRoute.value = {
      path: '/registers/12/parcels/3/history',
      fullPath: '/registers/12/parcels/3/history?mode=modeWarehouse'
    }
    mocks.replace.mockReset().mockImplementation(async path => {
      mocks.currentRoute.value = { path, fullPath: path }
    })
    mocks.clearSession.mockReset()
    mocks.get.mockReset().mockResolvedValue(result())
    mocks.getParcelNumber.mockReset().mockImplementation(async id => '00000-' + id)
    vi.spyOn(useParcelHistoryStore(), 'getParcelNumber').mockImplementation(mocks.getParcelNumber)
    mocks.push.mockReset().mockResolvedValue(undefined)
    mocks.report.mockReset()
  })

  afterEach(() => wrapper?.unmount())

  it('prioritizes an expired session even if another dictionary fails first', async () => {
    const changes = [{ field: 'StatusId', newValue: '1' }, { field: 'StopWordIds', newValue: '[2]' }]
    mocks.get.mockResolvedValueOnce(result([{ ...row(), changes }]))
      .mockRejectedValueOnce(Object.assign(new Error('unavailable'), { status: 503 }))
      .mockRejectedValueOnce(Object.assign(new Error('unauthorized'), { status: 401 }))
    await render()
    expect(mocks.clearSession).toHaveBeenCalledOnce()
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
  })

  it('resolves status and restriction dictionaries and retains missing IDs', async () => {
    const changes = [
      { field: 'StatusId', oldValue: '8', newValue: '1' },
      { field: 'CheckStatus', oldValue: '0', newValue: '256' },
      { field: 'StopWordIds', oldValue: '[]', newValue: '[2,9]' },
      { field: 'KeyWordIds', oldValue: '[3]', newValue: '[]' },
      { field: 'FeacnPrefixIds', oldValue: '[]', newValue: '[4,5,6]' }
    ]
    const responses = {
      parcelstatuses: [{ id: 1, title: 'Выпущена' }],
      stopwords: [{ id: 2, word: 'аккумулятор' }],
      keywords: [{ id: 3, word: 'ключ' }]
    }
    const page = { ...result([{ ...row(), changes }]), feacnPrefixCodes: { 4: '8507', 5: '8510' } }
    mocks.get.mockImplementation(async url => responses[url.split('/').pop()] ?? page)
    await render()
    expect(wrapper.text()).toContain('Статус посылки: Статус №8 → Выпущена')
    expect(wrapper.text()).toContain('Статус проверки: Не проверено → Стоп слово')
    expect(wrapper.text()).toContain('Стоп-слова и фразы: нет → аккумулятор, №9')
    expect(wrapper.text()).toContain('Ключевые слова и фразы: ключ → нет')
    expect(wrapper.text()).toContain('Запреты по ТН ВЭД: нет → 8507, 8510, №6')
  })

  it.each([
    ['StatusId', useParcelStatusesStore],
    ['StopWordIds', useStopWordsStore],
    ['KeyWordIds', useKeyWordsStore]
  ])('observes an existing %s request and allows retry after failure', async (field, useStore) => {
    const store = useStore()
    const pending = Promise.withResolvers()
    mocks.get.mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce(result([{ ...row(), changes: [{ field, newValue: '[1]' }] }]))
    const error = new Error('opaque dictionary failure')
    const rejection = expect(store.getAll()).rejects.toBe(error)
    await render()
    expect(mocks.get).toHaveBeenCalledTimes(2)
    pending.reject(error)
    await rejection
    await flushPromises()
    expect(mocks.replace).toHaveBeenCalledExactlyOnceWith('/login')
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    mocks.get.mockResolvedValueOnce([])
    await store.ensureLoaded()
    await store.ensureLoaded()
    expect(mocks.get).toHaveBeenCalledTimes(3)
  })

  it('opens the split row’s register and selects its parcel in the current mode', async () => {
    mocks.get.mockResolvedValue(result([row(), { ...row(2), registerId: 27, parcelId: 91, dealNumber: '0027-B' }]))
    await render()
    expect(wrapper.findComponent(Table).props('headers')[3].title).toBe('Номер сделки')
    const link = wrapper.findAll('[data-testid="origin-register"] button')[1]
    expect(link.text()).toBe('0027-B')
    await link.trigger('click')
    expect(mocks.push).toHaveBeenCalledExactlyOnceWith({
      path: '/registers/27/parcels',
      query: { mode: OP_MODE_WAREHOUSE, selectedParcelId: '91', returnUrl: mocks.currentRoute.value.fullPath }
    })
  })

  it.each([undefined, null, '', ' '])('leaves the cell empty for a missing deal number (%s)', async dealNumber => {
    mocks.get.mockResolvedValue(result([{ ...row(), dealNumber }]))
    await render()
    const cell = wrapper.get('[data-testid="origin-register"]')
    expect(cell.text()).toBe('')
    expect(cell.find('button').exists()).toBe(false)
  })

  it('preserves the next page alert when deal number navigation rejects after unmount', async () => {
    const navigation = Promise.withResolvers()
    mocks.push.mockReturnValueOnce(navigation.promise)
    await render()
    await wrapper.get('[data-testid="origin-register"] button').trigger('click')
    wrapper.unmount()
    wrapper = null
    const alerts = useAlertStore()
    const id = alerts.error('Ошибка на новой странице')
    const failure = new Error('navigation failed')
    navigation.reject(failure)
    await flushPromises()
    expect(alerts.alert.id).toBe(id)
    expect(mocks.report).toHaveBeenCalledExactlyOnceWith(failure, { context: 'Parcel list navigation after history disposal' })
  })

  it('reports failed deal number navigation once', async () => {
    mocks.push.mockRejectedValueOnce(new Error('navigation failed'))
    await render()
    const link = wrapper.get('[data-testid="origin-register"] button')
    expect(link.text()).toBe('0001-A')
    await link.trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.text()).toContain('Не удалось открыть список посылок')
  })

  it('uses the register-history columns and renders actor, both dates, origin and JSON changes', async () => {
    mocks.get.mockResolvedValue(result([row(), {
      ...row(2, 'Будущее событие'),
      changes: [{ field: 'FutureField', oldValue: 'A', newValue: 'B' }]
    }, { ...row(3, 'Пустое событие'), changes: [] }]))
    await render()

    expect(wrapper.get('h1').text()).toBe('История изменений: Посылка 00000-3')
    expect(wrapper.text()).toContain('Иванов Иван')
    expect(wrapper.text()).toContain('admin@example.test')
    expect(wrapper.text()).toContain(wbReason)
    expect(wrapper.text()).toContain('Будущее событие')
    expect(wrapper.text()).toContain('Статус: BrokerRegistered')
    expect(wrapper.text()).toContain('FutureField: A → B')
    expect(wrapper.text()).toContain('Нет данных')
    expect(wrapper.findAll('[data-testid="changed-at"]')[0].text())
      .toBe(new Date(row().changedAt).toLocaleString('ru-RU'))
    expect(wrapper.findAll('[data-testid="parcel-history-changes"]')[0].text())
      .toContain('Дата и время статуса: ' + new Date('2026-12-11T10:00:00Z').toLocaleString('ru-RU'))
    expect(wrapper.findAll('[data-testid="origin-register"]')[0].text()).toBe('0001-A')
    expect(wrapper.findComponent({ name: 'PaginationFooter' }).props('totalCount')).toBe(3)
    expect(wrapper.findComponent(Table).props('headers').map(header => header.key))
      .toEqual(['changedAt', 'user', 'reason', 'dealNumber', 'changes'])
    const selects = wrapper.findAllComponents(Select)
    expect(selects[0].props('items').map(item => item.title)).toEqual([
      'Все пользователи',
      'Иванов Иван (admin@example.test)',
      'second@example.test',
      'Пользователь 9',
      'same@example.test'
    ])
    expect(selects[1].props('items')[2].title).toBe('Будущее событие')
    expect(mocks.get).toHaveBeenCalledTimes(1)
    expect(mocks.getParcelNumber).toHaveBeenCalledWith(3, { signal: expect.anything() })
  })

  it('renders filter labels for incomplete user details without losing their IDs', async () => {
    const response = result()
    response.filterOptions.users = [
      { userId: 11, userName: null, userEmail: ' deleted@example.test ' },
      { userId: 12, userName: ' Системный пользователь ', userEmail: null },
      { userId: 13, userName: null, userEmail: null },
      { userId: 14 },
      { userId: 15, userName: 123, userEmail: {} }
    ]
    mocks.get.mockResolvedValue(response)
    await render()

    expect(wrapper.findAllComponents(Select)[0].props('items')).toEqual([
      { title: 'Все пользователи', value: null },
      { title: 'deleted@example.test', value: 11 },
      { title: 'Системный пользователь', value: 12 },
      { title: 'Пользователь 13', value: 13 },
      { title: 'Пользователь 14', value: 14 },
      { title: 'Пользователь 15', value: 15 }
    ])
    expect(wrapper.get('[data-testid="parcel-history-table"]').text()).toContain(wbReason)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('renders events with null or missing changes alongside populated events', async () => {
    const missingChanges = row(3, 'Событие без изменений')
    delete missingChanges.changes
    mocks.get.mockResolvedValue(result([
      row(),
      { ...row(2, 'Пустое событие'), changes: null },
      missingChanges
    ]))
    await render()

    const table = wrapper.get('[data-testid="parcel-history-table"]')
    expect(table.text()).toContain('Статус: BrokerRegistered')
    expect(table.text()).toContain('Пустое событие')
    expect(table.text()).toContain('Событие без изменений')
    expect(table.text().match(/Нет данных/g)).toHaveLength(2)
    expect(table.findAll('[data-testid="parcel-history-changes"]')).toHaveLength(1)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })

  it('renders the empty state and never fetches for a nonadministrator', async () => {
    mocks.get.mockResolvedValue(result([]))
    await render()
    expect(wrapper.text()).toContain(ru.noDataText)
    isAdmin.value = false
    await nextTick()
    expect(wrapper.text()).toContain('только администраторам')
    const requests = mocks.get.mock.calls.length
    await wrapper.setProps({ parcelId: 4 })
    await flushPromises()
    expect(mocks.get).toHaveBeenCalledTimes(requests)
  })

  it('uses the caller number without a detail read and falls back when it is removed', async () => {
    await render({ parcelNumber: '00000-AbC' })
    expect(wrapper.get('h1').text()).toBe('История изменений: Посылка 00000-AbC')
    expect(mocks.getParcelNumber).not.toHaveBeenCalled()
    expect(mocks.get).toHaveBeenCalledOnce()

    await wrapper.setProps({ parcelNumber: null })
    await flushPromises()
    expect(mocks.getParcelNumber).toHaveBeenCalledOnce()
    expect(wrapper.get('h1').text()).toBe('История изменений: Посылка 00000-3')
  })

  it('ignores a pending detail read when the caller provides the number', async () => {
    let finish
    mocks.getParcelNumber.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    await render()
    const oldSignal = mocks.getParcelNumber.mock.calls[0][1].signal
    await wrapper.setProps({ parcelNumber: '00000-CALLER' })
    await flushPromises()
    expect(oldSignal.aborted).toBe(true)
    expect(wrapper.get('h1').text()).toBe('История изменений: Посылка 00000-CALLER')
    finish('00000-OLD')
    await flushPromises()
    expect(wrapper.get('h1').text()).toBe('История изменений: Посылка 00000-CALLER')
    expect(mocks.getParcelNumber).toHaveBeenCalledOnce()
  })

  it('loads the number for an empty history and shows the existing missing-number placeholder', async () => {
    mocks.get.mockResolvedValue(result([]))
    mocks.getParcelNumber.mockResolvedValue('')
    await render({ parcelNumber: ' \t ' })
    expect(wrapper.get('h1').text()).toBe('История изменений: Посылка [без номера]')
    expect(wrapper.text()).toContain(ru.noDataText)
  })

  it('presents parcel-number load failures once without claiming an empty history', async () => {
    mocks.getParcelNumber.mockRejectedValue(Object.assign(new Error('opaque parcel read failure'), { status: 404 }))
    await render()
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось загрузить историю посылки')
    expect(wrapper.text()).not.toContain(ru.noDataText)
  })

  it('ignores a stale parcel number after moving to another parcel', async () => {
    let finish
    mocks.getParcelNumber.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
      .mockResolvedValueOnce('00000-NEW')
    await render()
    await wrapper.setProps({ parcelId: 4 })
    await flushPromises()
    expect(wrapper.get('h1').text()).toBe('История изменений: Посылка 00000-NEW')
    finish('00000-OLD')
    await flushPromises()
    expect(wrapper.get('h1').text()).toBe('История изменений: Посылка 00000-NEW')
  })

  it('uses the standard table empty message for filtered results', async () => {
    mocks.get.mockResolvedValueOnce(result([row()], 200)).mockResolvedValueOnce(result([]))
    await render()
    wrapper.findAllComponents(Select)[0].vm.$emit('update:modelValue', 7)
    wrapper.findAllComponents(Select)[1].vm.$emit('update:modelValue', wbReason)
    await flushPromises()
    expect(wrapper.text()).toContain(ru.noDataText)
  })

  it('uses server filters, paging and stable supported sort keys and resets page size', async () => {
    mocks.get.mockResolvedValue(result([row()], 200))
    await render()
    wrapper.findComponent(Table).vm.$emit('update:page', 3)
    await flushPromises()
    expect(mocks.get.mock.lastCall[0]).toContain('page=3')

    wrapper.findAllComponents(Select)[0].vm.$emit('update:modelValue', 7)
    await flushPromises()
    expect(mocks.get.mock.lastCall[0]).toContain('page=1')
    expect(mocks.get.mock.lastCall[0]).toContain('userId=7')

    wrapper.findAllComponents(Select)[1].vm.$emit('update:modelValue', wbReason)
    wrapper.findComponent(Table).vm.$emit('update:sortBy', [{ key: 'reason', order: 'asc' }])
    await flushPromises()
    expect(new URL(mocks.get.mock.lastCall[0]).searchParams.get('reason')).toBe(wbReason)
    expect(mocks.get.mock.lastCall[0]).toContain('sortBy=reason&sortOrder=asc')

    wrapper.findComponent(Table).vm.$emit('update:sortBy', [{ key: 'unsupported', order: 'invalid' }])
    await flushPromises()
    expect(mocks.get.mock.lastCall[0]).toContain('sortBy=changedAt&sortOrder=desc')
    wrapper.findComponent(Table).vm.$emit('update:sortBy', [])
    await flushPromises()
    wrapper.findComponent(Table).vm.$emit('update:page', 4)
    await flushPromises()
    const requestsBeforeResize = mocks.get.mock.calls.length
    wrapper.findComponent({ name: 'PaginationFooter' }).vm.$emit('update:itemsPerPage', 25)
    await flushPromises()
    expect(mocks.get.mock.lastCall[0]).toContain('pageSize=25')
    expect(mocks.get.mock.lastCall[0]).toContain('page=1')
    expect(mocks.get).toHaveBeenCalledTimes(requestsBeforeResize + 1)
    expect(mocks.getParcelNumber).toHaveBeenCalledTimes(1)
  })

  it('preserves a Russian domain explanation and parcel identifier through shared recovery', async () => {
    const error = Object.assign(new Error('Посылка Track-AbC не найдена'), { status: 404 })
    mocks.get.mockRejectedValue(error)
    await render()
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.get('[role="alert"]').text()).toContain('Посылка Track-AbC не найдена')
    expect(mocks.replace).toHaveBeenCalledExactlyOnceWith('/login')
    expect(useParcelHistoryStore().error).toBe(error)
  })

  it('recovers a failed history page without another GET or false empty state', async () => {
    mocks.get.mockResolvedValueOnce(result([row()], 200))
      .mockRejectedValueOnce(Object.assign(new Error('opaque domain error'), { status: 404 }))
    await render()
    wrapper.findComponent(Table).vm.$emit('update:page', 2)
    await flushPromises()
    expect(mocks.get).toHaveBeenCalledTimes(2)
    expect(mocks.get.mock.lastCall[0]).toContain('page=2')
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.text()).not.toContain(ru.noDataText)
    expect(wrapper.find('[data-testid="parcel-history-table"]').exists()).toBe(false)
    expect(mocks.replace).toHaveBeenCalledExactlyOnceWith('/login')
  })

  it.each([
    ...[400, 401, 403, 404, 503, undefined].map(status => ['history', status]),
    ...[400, 401, 403, 404, 503, undefined].map(status => ['parcel number', status]),
    ['dictionary', 503], ['dictionary', undefined],
    ['both requests', 404]
  ])('uses shared sign-in recovery for %s load failure %s', async (request, status) => {
    const error = Object.assign(new Error('opaque load failure'), { status })
    if (request === 'dictionary') {
      mocks.get.mockResolvedValueOnce(result([{ ...row(), changes: [{ field: 'StatusId', newValue: '1' }] }]))
        .mockRejectedValueOnce(error)
    } else {
      if (request !== 'parcel number') mocks.get.mockRejectedValue(error)
      if (request !== 'history') mocks.getParcelNumber.mockRejectedValue(error)
    }
    const loginVisible = ref(false)
    mocks.replace.mockImplementation(async path => {
      mocks.currentRoute.value = { path, fullPath: path }
      loginVisible.value = path === '/login'
    })
    const notify = vi.spyOn(useAlertStore(), 'error')
    wrapper = mount({
      setup: () => () => loginVisible.value
        ? h('main', { 'data-testid': 'login-page' }, [h('hr', { class: 'hr' }), h(PageAlertRegion)])
        : h(ParcelHistoryView, { parcelId: 3, registerId: 12, mode: OP_MODE_WAREHOUSE })
    }, { global: { stubs } })
    await flushPromises()
    expect(mocks.replace).toHaveBeenCalledExactlyOnceWith('/login')
    expect(mocks.clearSession).toHaveBeenCalledOnce()
    expect(auth.returnUrl).toBe('/registers/12/parcels/3/history?mode=modeWarehouse')
    expect(wrapper.findComponent(ParcelHistoryView).exists()).toBe(false)
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="login-page"] [role="alert"]').text()).toContain('Не удалось загрузить историю посылки')
    expect(wrapper.text()).not.toContain('opaque load failure')
    expect(notify).toHaveBeenCalledOnce()
    expect(mocks.report).toHaveBeenCalledExactlyOnceWith(error, { context: 'Parcel history page load' })
    expect(mocks.get).toHaveBeenCalledTimes(request === 'dictionary' ? 2 : 1)
    expect(mocks.getParcelNumber).toHaveBeenCalledOnce()
  })

  it('cancels a superseded parcel read and ignores its late success', async () => {
    let finish
    mocks.get.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    await render()
    const oldSignal = mocks.get.mock.calls[0][2].signal
    mocks.get.mockResolvedValue(result([row(2, 'new-event')]))
    await wrapper.setProps({ parcelId: 4 })
    await flushPromises()
    expect(oldSignal.aborted).toBe(true)
    finish(result([row(1, 'old-event')]))
    await flushPromises()
    expect(wrapper.text()).toContain('new-event')
    expect(wrapper.text()).not.toContain('old-event')
  })

  it('does not present a late rejection or populate history after unmount', async () => {
    let reject
    mocks.get.mockImplementationOnce(() => new Promise((resolve, fail) => {
      void resolve
      reject = fail
    }))
    await render()
    const store = useParcelHistoryStore()
    wrapper.unmount()
    reject(new Error('aborted old read'))
    await flushPromises()
    expect(store.items).toEqual([])
    expect(useAlertStore().alert).toBeNull()
    expect(mocks.report).not.toHaveBeenCalled()
  })

  it('returns to the card with its safe navigation context', async () => {
    await render()
    await wrapper.get('[data-testid="parcel-history-close"]').trigger('click')
    expect(mocks.push).toHaveBeenCalledWith({
      name: 'Редактирование посылки',
      params: { registerId: 12, id: 3 },
      query: { mode: OP_MODE_WAREHOUSE, returnUrl: '/scanjobs/5', boxId: '8' }
    })
  })

  it('presents rejected close navigation without losing the page', async () => {
    mocks.push.mockRejectedValue(new Error('opaque navigation failure'))
    await render()
    await wrapper.get('[data-testid="parcel-history-close"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось закрыть историю посылки')
  })

  it('logs a rejected close after disposal without notifying the destination', async () => {
    let reject
    mocks.push.mockImplementation(() => new Promise((resolve, fail) => {
      void resolve
      reject = fail
    }))
    await render()
    await wrapper.get('[data-testid="parcel-history-close"]').trigger('click')
    wrapper.unmount()
    reject(new Error('navigation ended after disposal'))
    await flushPromises()
    expect(useAlertStore().alert).toBeNull()
    expect(mocks.report).toHaveBeenCalledOnce()
  })
})
