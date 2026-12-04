// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { mount } from '@vue/test-utils'
import { nextTick, reactive } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import RegisterCustomsSummary from '@/components/RegisterCustomsSummary.vue'

let auth
vi.mock('@/stores/auth.store.js', () => ({ useAuthStore: () => auth }))

const empty = {
  withNonzeroCustomsPayments: 0,
  releasedWithoutPayment: 0,
  releasedWithPayment: 0,
  inspectionOrReleaseExtension: 0,
  releaseProhibited: 0,
  otherDecision: 0,
  noDecision: 0
}

function register(shipments, parcels = shipments, id = 11) {
  return {
    id,
    derivedTotalsPending: true,
    customsTotals: { shipments: { ...empty, ...shipments }, parcels: { ...empty, ...parcels } }
  }
}

describe('RegisterCustomsSummary', () => {
  let wrapper

  beforeEach(() => {
    auth = reactive({ user: { id: 1 } })
  })

  afterEach(() => wrapper?.unmount())

  function show(value) {
    wrapper = mount(RegisterCustomsSummary, { props: { registerId: 11, register: value } })
  }

  function rows() {
    return wrapper.findAll('dt').map((label, index) => [label.text(), wrapper.findAll('dd')[index].text()])
  }

  it('shows goods counts for every visible counter when totals differ and totals only the outcome groups', () => {
    show(register({
      withNonzeroCustomsPayments: 2, releasedWithoutPayment: 1, releasedWithPayment: 2,
      inspectionOrReleaseExtension: 3, releaseProhibited: 4, otherDecision: 5, noDecision: 6
    }, {
      withNonzeroCustomsPayments: 9, releasedWithoutPayment: 1, releasedWithPayment: 7,
      inspectionOrReleaseExtension: 8, releaseProhibited: 4, otherDecision: 5, noDecision: 1006
    }))
    expect(rows()).toEqual([
      ['Всего посылок (товаров)', '21 (1\u00a0031)'],
      ['Платных посылок', '2 (9)'],
      ['Выпущено без уплаты', '1 (1)'],
      ['Выпущено с уплатой', '2 (7)'],
      ['Досмотр/продление срока выпуска', '3 (8)'],
      ['Запрет выпуска', '4 (4)'],
      ['Иное решение', '5 (5)'],
      ['Нет решения', '6 (1\u00a0006)']
    ])
  })

  it('omits zero rows and keeps rows with only a nonzero parcel count', () => {
    show(register({ noDecision: 8 }, { withNonzeroCustomsPayments: 3, noDecision: 10 }))
    expect(rows()).toEqual([
      ['Всего посылок (товаров)', '8 (10)'],
      ['Платных посылок', '0 (3)'],
      ['Нет решения', '8 (10)']
    ])
  })

  it('shows goods counts only on differing rows when the totals match', () => {
    show(register(
      { releasedWithoutPayment: 2, noDecision: 1 },
      { releasedWithoutPayment: 1, releasedWithPayment: 1, noDecision: 1 }
    ))
    expect(rows()).toEqual([
      ['Всего посылок', '3'],
      ['Выпущено без уплаты', '2 (1)'],
      ['Выпущено с уплатой', '0 (1)'],
      ['Нет решения', '1']
    ])
  })

  it('hides an inactive or unavailable panel', async () => {
    show(register({ noDecision: 5 }, { noDecision: 8 }))
    expect(wrapper.find('dl').exists()).toBe(false)
    for (const value of [
      register({}),
      { id: 11 },
      { id: 11, customsTotals: { shipments: empty, parcels: {} } },
      { id: 11, customsTotals: { shipments: empty } }
    ]) {
      await wrapper.setProps({ register: value })
      expect(wrapper.find('dl').exists()).toBe(false)
    }
  })

  it('keeps the previous saved snapshot during a same-register read and waits for a new account snapshot', async () => {
    const saved = register({ otherDecision: 4 })
    show(saved)
    await wrapper.setProps({ register: { loading: true } })
    expect(rows()).toContainEqual(['Иное решение', '4'])
    await wrapper.setProps({ register: { error: new Error('Refresh failed') } })
    expect(rows()).toContainEqual(['Иное решение', '4'])
    await wrapper.setProps({ register: saved })
    auth.user = { id: 2 }
    await nextTick()
    expect(wrapper.find('dl').exists()).toBe(false)
    await wrapper.setProps({ register: register({ releasedWithPayment: 2 }) })
    expect(rows()).toContainEqual(['Выпущено с уплатой', '2'])
    await wrapper.setProps({ registerId: 12 })
    expect(wrapper.find('dl').exists()).toBe(false)
    await wrapper.setProps({ register: register({ releaseProhibited: 1 }, undefined, 12) })
    expect(rows()).toContainEqual(['Запрет выпуска', '1'])
    await wrapper.setProps({ register: { id: 12 } })
    expect(wrapper.find('dl').exists()).toBe(false)
  })
})
