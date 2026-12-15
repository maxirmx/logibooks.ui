// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { reactive } from 'vue'
import { createVuetify } from 'vuetify'
import { VDataTableServer, VIcon, VTooltip } from 'vuetify/components'
import { fetchWrapper } from '@/helpers/fetch.wrapper.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { useAlertStore } from '@/stores/alert.store.js'
import { useListStateStore } from '@/stores/list.state.store.js'
import { LIST_STATE_STORAGE_KEY } from '@/helpers/list.state.helpers.js'
import ActionButton from '@/components/ActionButton.vue'
import router from '@/router'
import PageAlertRegion from '@/components/PageAlertRegion.vue'
import Inventory from '@/lists/Inventory_List.vue'

vi.mock('@/helpers/fetch.wrapper.js', () => ({ fetchWrapper: { get: vi.fn() } }))
vi.mock('@/stores/auth.store.js', () => ({ useAuthStore: vi.fn() }))
vi.mock('@/router', () => ({ default: { currentRoute: { value: {} }, replace: vi.fn(), push: vi.fn() } }))
vi.mock('@/helpers/error.helpers.js', async original => ({ ...await original(), reportError: vi.fn() }))

const pagination = { currentPage: 1, totalPages: 2, totalCount: 60 }
const batch = {
  id: 8, dealNumber: 'DEAL', invoice: 'CMR 42', warehouse: 'Север', do1ReportNumber: 'ДО1-8',
  invoiceDate: '2026-12-10', sender: 'Компания А', recipient: 'Компания Б', documentId: 7,
  summary: { total: { count: 60, goodsCount: 63, weight: 67.5 }, issued: { count: 0, goodsCount: 0, weight: 0 },
    ready: { count: 2, goodsCount: 2, weight: 4.5 }, stored: { count: 60, goodsCount: 63, weight: 67.5 } }
}
const list = {
  items: [batch, { ...batch, id: 6, summary: { total: batch.summary.total } },
    { ...batch, id: 1, sender: '', recipient: '', summary: null, documentId: null }],
  pagination, warehouses: [{ id: 1, name: 'Север' }]
}
const parcel = { number: '0001', recipient: 'Получатель', weight: 1.5, released: true,
  releaseDate: '2026-12-10', releaseTime: '04:32', issued: false,
  goods: [{ id: 1, product: 'Ремень', weight: 0.3 }, { id: 2, product: 'Книга', weight: 1.2 }] }
const details = { documentId: 7, pagination, items: [parcel, { ...parcel, number: '1', issued: true,
  goods: [parcel.goods[1]] }, { ...parcel, number: '2', issued: null, released: false, releaseDate: null, releaseTime: null }] }
let wrapper, auth
const get = fetchWrapper.get
const field = {
  props: ['modelValue', 'label'],
  template: `<input :value="modelValue" :aria-label="label" @input="$emit('update:modelValue', label === 'СВХ' ? Number($event.target.value) : $event.target.value)" />`
}
const footer = { name: 'PaginationFooter', props: ['page', 'itemsPerPage', 'totalCount'], template: '<div />' }

async function open(attachTo) {
  wrapper = mount(Inventory, { attachTo, global: {
    plugins: [createVuetify({ components: { VDataTableServer, VIcon, VTooltip } })],
    stubs: { 'font-awesome-icon': true, VSelect: field, VTextField: field, PaginationFooter: footer }
  } })
  await flushPromises()
}

async function reload(userId = 42) {
  wrapper.unmount()
  setActivePinia(createPinia())
  useListStateStore().setUser(userId)
  get.mockClear()
  await open()
}

describe('Inventory', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    sessionStorage.removeItem(LIST_STATE_STORAGE_KEY)
    setActivePinia(createPinia())
    useListStateStore().setUser(42)
    auth = reactive({ isAdmin: true, clearSession: vi.fn() })
    useAuthStore.mockReturnValue(auth)
    router.currentRoute.value = { path: '/inventory', fullPath: '/inventory' }
    router.push.mockReset().mockResolvedValue(undefined)
    router.replace.mockImplementation(async path => { router.currentRoute.value = { path } })
    get.mockReset().mockImplementation(async url => url.includes('/parcels') ? details : list)
  })
  afterEach(() => {
    wrapper?.unmount()
    sessionStorage.removeItem(LIST_STATE_STORAGE_KEY)
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it('shows one sortable batch table with two-line register cells and optional goods counts', async () => {
    await open()
    const table = wrapper.get('.inventory-batches')
    expect(wrapper.find('h2').exists()).toBe(false)
    const headers = table.findAll('thead tr')[0].findAll('th')
    expect(headers.map(h => h.text())).toEqual([
      '', '№', 'Номерсделки', 'ТСД', 'ОтправительПолучатель', 'На выдачу, кгПосылок (товаров)',
      'Остаток на СВХ, кгПосылок (товаров)', 'Уже выдано, кгПосылок (товаров)',
      'Всего, кгПосылок (товаров)', 'НомерДО1'
    ])
    for (const i of [2, 4, 5, 6, 7, 8, 9]) expect(headers[i].findAll('.multiline-header > span')).toHaveLength(2)
    const cells = table.get('tbody tr').findAll('td')
    expect(cells).toHaveLength(10)
    expect(cells[0].get('button').attributes('aria-expanded')).toBe('true')
    expect(cells[1].text()).toBe('8')
    expect(cells[1].find('button').exists()).toBe(false)
    expect(cells[2].text()).toBe('DEAL')
    expect(cells[3].get('.invoice-number').text()).toBe('CMR 42')
    expect(cells[3].get('.invoice-date').text()).toContain('10.12.2026')
    expect(cells[4].findAll('.data-box > div').map(el => el.text())).toEqual(['Компания А', 'Компания Б'])
    expect(table.findAll('.data-box').at(-1).findAll('div').map(el => el.text())).toEqual(['Неизвестно', 'Неизвестно'])
    expect(cells[5].findAll('.text-no-wrap > div').map(el => el.text())).toEqual(['4,500', '2'])
    expect(cells[7].text()).not.toContain('(0)')
    expect(cells[8].text()).toContain('60 (63)')
    expect(cells[9].get('span.text-no-wrap').text()).toBe('ДО1-8')
    await wrapper.get('[aria-label="Посылки партии № 8"] td button').trigger('click')
    for (const [i, key] of [[1, 'id'], [2, 'dealNumber'], [3, 'invoice'], [4, 'senderRecipient'], [9, 'do1ReportNumber']]) {
      await headers[i].trigger('click')
      await flushPromises()
      expect(get.mock.calls.at(-2)[0]).toContain(`sortBy=${key}&sortOrder=asc&page=1`)
      expect(get.mock.calls.at(-1)[0]).toContain('8/parcels?search=&category=All&sortBy=number')
      expect(wrapper.get('[aria-label="Товары посылки 0001"]').text()).toContain('Книга')
    }
  })

  it('opens the selected batch from its data cells or Enter and keeps the caret independent', async () => {
    auth.hasLogistRole = true
    router.currentRoute.value.fullPath = '/inventory?view=all#batch'
    await open()
    const [first, second, unavailable] = wrapper.findAll('tr.edit-register-link')
    expect(first.attributes('tabindex')).toBe('0')
    await first.get('.batch-toggle').trigger('keydown', { key: 'Enter' })
    await first.get('.batch-toggle').trigger('click')
    expect(first.get('.batch-toggle').attributes('aria-expanded')).toBe('false')
    await first.get('.batch-actions').trigger('click')
    await unavailable.get('[aria-disabled="true"]').trigger('click')
    await first.get('.invoice-number').trigger('click', { ctrlKey: true })
    expect(router.push).not.toHaveBeenCalled()
    await first.get('.invoice-number').trigger('click')
    await second.trigger('keydown', { key: 'Enter' })
    await unavailable.get('td:last-child').trigger('click')
    const location = id => ({
      name: 'Редактирование реестра', params: { id },
      query: { mode: 'modeWarehouse', returnUrl: '/inventory?view=all#batch' }
    })
    expect(router.push.mock.calls).toEqual([[location(8)], [location(6)], [location(1)]])
    expect(first.get('.batch-toggle').attributes('aria-expanded')).toBe('false')
  })

  it('keeps the batch read-only without editor access and shows failed navigation once', async () => {
    await open()
    const row = wrapper.get('.inventory-batches tbody tr')
    expect(row.attributes('tabindex')).toBeUndefined()
    await row.get('.data-box').trigger('click')
    await row.trigger('keydown', { key: 'Enter' })
    expect(router.push).not.toHaveBeenCalled()
    auth.hasLogistRole = true
    await flushPromises()
    router.push.mockRejectedValueOnce(new Error('technical failure'))
    const error = vi.spyOn(useAlertStore(), 'error')
    await row.get('.data-box').trigger('click')
    await flushPromises()
    expect(error).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось открыть карточку партии')
    expect(wrapper.text()).not.toContain('technical failure')
    expect(row.get('.batch-toggle').attributes('aria-expanded')).toBe('true')
    await row.get('.data-box').trigger('click')
    expect(router.push).toHaveBeenCalledTimes(2)
    expect(error).toHaveBeenCalledTimes(1)
  })

  it('keeps full summaries visible and expands batches and goods independently', async () => {
    await open()
    expect(get).toHaveBeenCalledTimes(2)
    expect(wrapper.findAllComponents(PageAlertRegion)).toHaveLength(1)
    expect(wrapper.text()).toContain('Данные ДО1 недоступны')
    expect(wrapper.text()).toContain('Данные о выдаче недоступны')
    expect(wrapper.text()).toContain('67,500')
    expect(wrapper.text()).toContain('0,000')
    expect(wrapper.text()).toContain('10.12.2026')
    expect(wrapper.text()).toContain('04:32')
    expect(wrapper.text()).toContain('ДО2')
    expect(wrapper.text()).toContain('Нет')
    const buttons = wrapper.findAll('.batch-toggle')
    expect(buttons[2].attributes('disabled')).toBeDefined()
    expect(wrapper.get('[aria-disabled="true"][tabindex="0"]').attributes('aria-label')).toContain('Север')
    expect(buttons[2].attributes('aria-label')).toContain('Север')
    await buttons[2].trigger('click')
    expect(get).toHaveBeenCalledTimes(2)
    const goods = wrapper.get('[aria-label="Посылки партии № 8"] td button')
    await goods.trigger('click')
    expect(wrapper.get('[aria-label="Товары посылки 0001"]').text()).toContain('0,300')
    await goods.trigger('click')
    expect(wrapper.find('[aria-label="Товары посылки 0001"]').exists()).toBe(false)
    await buttons[1].trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[aria-label^="Посылки партии"]')).toHaveLength(2)
    const secondPage = { ...details, pagination: { ...pagination, currentPage: 2 } }
    get.mockResolvedValueOnce(secondPage).mockResolvedValueOnce(secondPage)
    wrapper.findAllComponents(footer)[1].vm.$emit('update:page', 2)
    await flushPromises()
    expect(get.mock.calls.at(-1)[0]).toMatch(/6\/parcels.*page=2/)
    expect(wrapper.get('[aria-label="Посылки партии № 8"]').text()).toContain('0001')
    await buttons[1].trigger('click')
    expect(buttons[1].attributes('aria-expanded')).toBe('false')
    await buttons[1].trigger('click')
    await flushPromises()
    expect(get.mock.calls.at(-1)[0]).toMatch(/6\/parcels.*page=2/)
    expect(wrapper.findAllComponents(footer)[1].props('page')).toBe(2)
    wrapper.findAllComponents(footer)[1].vm.$emit('update:itemsPerPage', 100)
    await flushPromises()
    expect(get.mock.calls.at(-1)[0]).toMatch(/page=1&pageSize=100/)
  })

  it('toggles one goods table per batch from its caret, row or Enter like customs decisions', async () => {
    await open()
    const region = wrapper.get('[aria-label="Посылки партии № 8"]')
    const [first, single, last] = region.findAll('tbody > tr')
    expect(first.attributes('tabindex')).toBe('0')
    expect(first.attributes('aria-expanded')).toBe('false')
    expect(first.get('.goods-name').text()).toBe('2 товара')
    expect(first.getComponent(ActionButton).props('icon')).toBe('fa-solid fa-caret-right')
    expect(single.find('button').exists()).toBe(false)
    expect(single.attributes('tabindex')).toBeUndefined()
    await first.get('.goods-name').trigger('click', { ctrlKey: true })
    expect(first.attributes('aria-expanded')).toBe('false')
    await first.get('.goods-name').trigger('click')
    expect(first.attributes('aria-expanded')).toBe('true')
    expect(first.getComponent(ActionButton).props('icon')).toBe('fa-solid fa-caret-down')
    const goods = region.get('[aria-label="Товары посылки 0001"]')
    expect(Array.from(goods.element.closest('td').parentElement.cells, cell => cell.colSpan)).toEqual([1, 5, 3])
    expect(first.findAll('td')[1].text()).toBe('...')
    expect(first.get('.goods-name').text()).toBe('2 товара')
    expect(goods.get('thead th:last-child').text()).toBe('Вес по ДО1, кг')
    expect(goods.get('tfoot td:last-child').text()).toBe('1,500')
    expect(goods.findAll(':scope > tbody > tr').map(row => row.findAll('td').map(cell => cell.text()))).toEqual([
      ['1', 'Ремень', '0,300'], ['2', 'Книга', '1,200']
    ])
    await last.trigger('keydown', { key: 'Enter' })
    expect(first.attributes('aria-expanded')).toBe('false')
    expect(last.attributes('aria-expanded')).toBe('true')
    expect(region.findAll('table[aria-label]')).toHaveLength(1)
    await last.get('button').trigger('click')
    expect(last.attributes('aria-expanded')).toBe('false')
    expect(region.find('table[aria-label]').exists()).toBe(false)
    expect(get).toHaveBeenCalledTimes(2)
  })

  it('opens the selected parcel record in warehouse mode and keeps grouped rows expandable only', async () => {
    auth.hasLogistRole = true
    router.currentRoute.value.fullPath = '/inventory?view=all#batch'
    await open()
    const region = wrapper.get('[aria-label="Посылки партии № 8"]')
    const [group, single] = region.findAll('.parcel-row')
    expect(single.classes()).toContain('clickable-cell')
    expect(single.attributes('tabindex')).toBe('0')
    await single.get('td:last-child').trigger('click', { ctrlKey: true })
    await group.get('.goods-name').trigger('click')
    await group.trigger('keydown', { key: 'Enter' })
    await group.get('button').trigger('click')
    const table = region.get('[aria-label="Товары посылки 0001"]')
    await table.get('tfoot td').trigger('click')
    expect(router.push).not.toHaveBeenCalled()
    const [first, second] = table.findAll(':scope > tbody > tr')
    expect(first.classes()).toContain('clickable-cell')
    expect(first.attributes('tabindex')).toBe('0')
    const location = id => ({
      name: 'Редактирование посылки',
      params: { id, registerId: 8 },
      query: { mode: 'modeWarehouse', returnUrl: '/inventory?view=all#batch' }
    })
    await single.get('td:last-child').trigger('click')
    await first.get('td').trigger('click')
    await second.trigger('keydown', { key: 'Enter' })
    await single.trigger('keydown', { key: 'Enter' })
    expect(router.push.mock.calls).toEqual([[location(2)], [location(1)], [location(2)], [location(2)]])
    expect(group.attributes('aria-expanded')).toBe('true')
  })

  it('leaves inspection available without parcel edit access and handles permission changes', async () => {
    await open()
    const [group, single] = wrapper.findAll('.parcel-row')
    await group.get('button').trigger('click')
    const goods = wrapper.get('[aria-label="Товары посылки 0001"] tbody > tr')
    for (const row of [single, goods]) {
      expect(row.attributes('aria-disabled')).toBe('true')
      expect(row.attributes('tabindex')).toBeUndefined()
      expect(row.classes()).not.toContain('clickable-cell')
      await row.get('td').trigger('click')
      await row.trigger('keydown', { key: 'Enter' })
    }
    expect(router.push).not.toHaveBeenCalled()
    auth.hasLogistRole = true
    await flushPromises()
    await goods.get('td').trigger('click')
    expect(router.push).toHaveBeenCalledTimes(1)
  })

  it('shows a rejected edit navigation once and keeps the selected goods open', async () => {
    auth.hasLogistRole = true
    router.push.mockRejectedValueOnce(new Error('technical failure'))
    await open()
    await wrapper.get('.expandable-goods-row').trigger('click')
    const goods = wrapper.get('[aria-label="Товары посылки 0001"] tbody > tr')
    const error = vi.spyOn(useAlertStore(), 'error')
    await goods.get('td').trigger('click')
    await flushPromises()
    expect(error).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось открыть карточку посылки')
    expect(wrapper.text()).not.toContain('technical failure')
    expect(wrapper.get('.expandable-goods-row').attributes('aria-expanded')).toBe('true')
    expect(router.replace).not.toHaveBeenCalled()
    await goods.get('td').trigger('click')
    expect(router.push).toHaveBeenCalledTimes(2)
    expect(error).toHaveBeenCalledTimes(1)
  })

  it('uses the Russian form of the goods count in multi-goods parcel names', async () => {
    const items = [4, 5, 11, 12, 21, 22, 25].map(count => ({
      ...parcel, number: String(count),
      goods: Array.from({ length: count }, (_, id) => ({ ...parcel.goods[0], id }))
    }))
    get.mockResolvedValueOnce(list).mockResolvedValueOnce({ ...details, items })
    await open()
    expect(wrapper.findAll('.goods-name').map(cell => cell.text())).toEqual([
      '4 товара', '5 товаров', '11 товаров', '12 товаров', '21 товар', '22 товара', '25 товаров'
    ])
  })

  it('omits the goods control column on a page of single-goods parcels', async () => {
    get.mockResolvedValueOnce(list).mockResolvedValueOnce({ ...details, items: [details.items[1]] })
    await open()
    const row = wrapper.get('[aria-label="Посылки партии № 8"] tbody tr')
    expect(row.findAll('td')).toHaveLength(8)
    expect(row.get('td').text()).toBe('2')
    expect(row.get('.goods-name').text()).toBe('Книга')
    expect(row.find('button').exists()).toBe(false)
  })

  it('uses the server table sort and resets only the affected batch page', async () => {
    await open()
    const region = () => wrapper.get('[aria-label="Посылки партии № 8"]')
    const cells = region().get('tbody > tr').findAll('td')
    expect(cells).toHaveLength(9)
    expect(cells[0].get('button').attributes('aria-expanded')).toBe('false')
    expect(cells[1].text()).toBe('...')
    expect(cells[8].text()).toBe('10.12.2026 04:32')
    expect(region().findAll('th.v-data-table__th--sortable').map(th => th.text()))
      .toEqual(['№', 'Номер посылки', 'Выпуск', 'Статус СВХ', 'Дата и времявыпуска'])
    await wrapper.findAll('.batch-toggle')[1].trigger('click')
    await flushPromises()
    get.mockResolvedValueOnce({ ...details, pagination: { ...pagination, currentPage: 2 } })
    wrapper.findAllComponents(footer)[0].vm.$emit('update:page', 2)
    await flushPromises()
    for (const [index, key, order] of [[1, 'id', 'asc'], [1, 'id', 'desc'], [8, 'releaseDate', 'asc']]) {
      const count = get.mock.calls.length
      await region().findAll('th')[index].trigger('click')
      await flushPromises()
      expect(get).toHaveBeenCalledTimes(count + 1)
      expect(get.mock.calls.at(-1)[0]).toContain(`sortBy=${key}&sortOrder=${order}&page=1`)
    }
    expect(wrapper.findAllComponents(VDataTableServer)[2].props('sortBy')).toEqual([{ key: 'number', order: 'asc' }])
  })

  it('preserves the focused header and expanded goods through a delayed server sort', async () => {
    await open(document.body)
    await wrapper.get('[aria-label="Посылки партии № 8"] td button').trigger('click')
    const header = wrapper.get('[aria-label="Посылки партии № 8"] th.v-data-table__th--sortable')
    header.element.focus()
    const pending = Promise.withResolvers()
    get.mockReturnValueOnce(pending.promise)
    await header.trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(header.element)
    expect(wrapper.text()).toContain('Загрузка посылок')
    expect(wrapper.text()).not.toContain('Книга')
    pending.resolve(details)
    await flushPromises()
    expect(document.activeElement).toBe(header.element)
    expect(wrapper.get('[aria-label="Товары посылки 0001"]').text()).toContain('Книга')
  })

  it('restores both server lists and their expanded rows on refresh for the same account', async () => {
    get.mockImplementation(async url => ({
      ...(url.includes('/parcels') ? details : list),
      pagination: { currentPage: Number(new URLSearchParams(url.split('?')[1]).get('page')), totalPages: 15, totalCount: 1500 }
    }))
    await open()
    await wrapper.get('input[aria-label="СВХ"]').setValue('1')
    await wrapper.get('input[aria-label="Посылки"]').setValue('Ready')
    vi.useFakeTimers()
    await wrapper.get('input[aria-label^="Поиск"]').setValue('001')
    await vi.advanceTimersByTimeAsync(310)
    vi.useRealTimers()
    await flushPromises()
    await wrapper.findAll('thead th')[2].trigger('click')
    await flushPromises()
    async function change(index, event, value) {
      wrapper.findAllComponents(footer).at(index).vm.$emit(event, value)
      await flushPromises()
    }
    await change(-1, 'update:itemsPerPage', 50)
    await change(-1, 'update:page', 3)
    await wrapper.get('[aria-label="Посылки партии № 8"] th.v-data-table__th--sortable').trigger('click')
    await flushPromises()
    await change(0, 'update:itemsPerPage', 100)
    await change(0, 'update:page', 2)
    await wrapper.get('[aria-label="Посылки партии № 8"] td button').trigger('click')
    await reload()
    expect(get).toHaveBeenCalledTimes(2)
    expect(get.mock.calls[0][0]).toContain('warehouseId=1&search=001&category=Ready&sortBy=dealNumber&sortOrder=asc&page=3&pageSize=50')
    expect(get.mock.calls[1][0]).toContain('8/parcels?warehouseId=1&search=001&category=Ready&sortBy=id&sortOrder=asc&page=2&pageSize=100')
    expect(wrapper.get('input[aria-label^="Поиск"]').element.value).toBe('001')
    expect(wrapper.get('[aria-label="Товары посылки 0001"]').text()).toContain('Книга')
    expect(wrapper.getComponent(ActionButton).props('icon')).toBe('fa-solid fa-caret-down')
    await wrapper.get('.batch-toggle').trigger('click')
    await reload()
    expect(get).toHaveBeenCalledTimes(1)
    expect(wrapper.getComponent(ActionButton).props('icon')).toBe('fa-solid fa-caret-right')
    await wrapper.get('input[aria-label="Посылки"]').setValue('Stored')
    await flushPromises()
    await wrapper.get('.batch-toggle').trigger('click')
    await flushPromises()
    expect(get.mock.calls.at(-1)[0]).toContain('category=Stored&sortBy=id&sortOrder=asc&page=1&pageSize=100')
    await reload(43)
    expect(get.mock.calls[0][0]).toContain('?search=&category=All&sortBy=id&sortOrder=desc&page=1&pageSize=10')
    expect(get.mock.calls[1][0]).toContain('sortBy=number&sortOrder=asc&page=1&pageSize=50')
    expect(wrapper.find('[aria-label="Товары посылки 0001"]').exists()).toBe(false)
  })

  it('keeps a closed batch closed when filtering removes the open batch', async () => {
    await open()
    get.mockResolvedValueOnce({ ...list, items: [list.items[1]] })
    await wrapper.get('input[aria-label="Посылки"]').setValue('Stored')
    await flushPromises()
    expect(get).toHaveBeenCalledTimes(3)
    expect(wrapper.get('.batch-toggle').attributes('aria-expanded')).toBe('false')
    await wrapper.get('input[aria-label="Посылки"]').setValue('All')
    await flushPromises()
    expect(get.mock.calls.at(-1)[0]).toContain('/8/parcels')
  })

  it('starts on page one when refreshed before the saved search debounce completes', async () => {
    await open()
    get.mockResolvedValueOnce({ ...list, pagination: { ...pagination, currentPage: 2 } })
    wrapper.findAllComponents(footer).at(-1).vm.$emit('update:page', 2)
    await flushPromises()
    expect(wrapper.findAllComponents(footer).at(-1).props('page')).toBe(2)
    vi.useFakeTimers()
    await wrapper.get('input[aria-label^="Поиск"]').setValue('new')
    await reload()
    expect(get.mock.calls[0][0]).toContain('search=new&category=All&sortBy=id&sortOrder=desc&page=1')
  })

  it('ignores stale sorting and does not apply goods expansion to a replacement ДО1', async () => {
    await open()
    await wrapper.get('[aria-label="Посылки партии № 8"] td button').trigger('click')
    const saved = JSON.parse(sessionStorage.getItem(LIST_STATE_STORAGE_KEY))
    const parent = saved.lists[JSON.stringify(['inventory', ''])]
    parent.sortBy = []
    parent.pageSize = -1
    sessionStorage.setItem(LIST_STATE_STORAGE_KEY, JSON.stringify(saved))
    get.mockResolvedValueOnce({ ...list, items: [{ ...batch, documentId: 99 }] })
      .mockResolvedValueOnce({ ...details, documentId: 99 })
    await reload()
    expect(get.mock.calls[0][0]).toContain('sortBy=id&sortOrder=desc&page=1&pageSize=10')
    expect(wrapper.get('[aria-label="Посылки партии № 8"] td button').attributes('aria-expanded')).toBe('false')
  })

  it('retains the corrected page after reopening without an extra request', async () => {
    await open()
    wrapper.findAllComponents(footer)[0].vm.$emit('update:page', 2)
    await flushPromises()
    expect(get).toHaveBeenCalledTimes(3)
    expect(wrapper.findAllComponents(footer)[0].props('page')).toBe(1)
    const first = wrapper.get('.batch-toggle')
    await first.trigger('click')
    await first.trigger('click')
    await flushPromises()
    expect(get.mock.calls.at(-1)[0]).toMatch(/8\/parcels.*page=1/)
  })

  it('resets paging on filters and ignores delayed searches and cancellations', async () => {
    await open()
    wrapper.findAllComponents(footer).at(-1).vm.$emit('update:page', 2)
    await flushPromises()
    expect(get.mock.calls.at(-2)[0]).toContain('page=2')
    const old = Promise.withResolvers()
    get.mockReturnValueOnce(old.promise)
    await wrapper.get('input[aria-label="СВХ"]').setValue('1')
    await flushPromises()
    expect(get.mock.calls.at(-1)[0]).toContain('warehouseId=1')
    expect(get.mock.calls.at(-1)[0]).toContain('page=1')
    const signal = get.mock.calls.at(-1)[2].signal
    get.mockResolvedValueOnce({ ...list, items: [], incomplete: true })
    await wrapper.get('input[aria-label="Посылки"]').setValue('Ready')
    await flushPromises()
    expect(signal.aborted).toBe(true)
    old.resolve(list)
    await flushPromises()
    expect(wrapper.text()).toContain('Результаты неполные')
    expect(wrapper.text()).toContain('Партии не найдены')
    const pending = Promise.withResolvers()
    get.mockReturnValueOnce(pending.promise)
    await wrapper.get('input[aria-label="Посылки"]').setValue('All')
    expect(wrapper.text()).not.toContain('Результаты неполные')
    pending.resolve(list)
    await flushPromises()
    vi.useFakeTimers()
    await wrapper.get('input[aria-label^="Поиск"]').setValue(' 001 ')
    await vi.advanceTimersByTimeAsync(310)
    expect(get.mock.calls.at(-1)[0]).toContain('search=001&category=All')
    const cancelled = Promise.withResolvers()
    get.mockReturnValueOnce(cancelled.promise)
    wrapper.findAllComponents(footer).at(-1).vm.$emit('update:itemsPerPage', 100)
    await wrapper.vm.$nextTick()
    wrapper.unmount()
    cancelled.reject(new Error('aborted'))
    await flushPromises()
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('blocks non-admin reads and rejects mismatched document details', async () => {
    auth.isAdmin = false
    await open()
    expect(get).not.toHaveBeenCalled()
    get.mockResolvedValueOnce(list).mockResolvedValueOnce({ ...details, documentId: 88 })
    auth.isAdmin = true
    await flushPromises()
    expect(get).toHaveBeenCalledTimes(3)
    expect(wrapper.get('.batch-toggle').attributes('aria-expanded')).toBe('false')
    expect(wrapper.text()).not.toContain('Книга')
    auth.isAdmin = false
    await flushPromises()
    expect(wrapper.text()).toBe('')
  })

  it('rechecks eligibility without clearing the session when a batch disappears', async () => {
    get.mockResolvedValueOnce(list).mockRejectedValueOnce(Object.assign(new Error('gone'), { status: 404 }))
      .mockResolvedValueOnce({ ...list, items: [] })
    await open()
    expect(wrapper.text()).toContain('Партии не найдены')
    expect(auth.clearSession).not.toHaveBeenCalled()
  })

  it.each([false, true])('presents a rejected request once on login, detail = %s', async detail => {
    if (detail) get.mockResolvedValueOnce(list)
    get.mockRejectedValueOnce(new Error('technical failure'))
    await open()
    expect(router.replace).toHaveBeenCalledExactlyOnceWith('/login')
    expect(auth.returnUrl).toBe('/inventory')
    expect(useAlertStore().alert).toBeTruthy()
    wrapper.unmount()
    wrapper = mount(PageAlertRegion)
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось загрузить данные инвентаризации')
    expect(wrapper.text()).not.toContain('technical failure')
  })
})
