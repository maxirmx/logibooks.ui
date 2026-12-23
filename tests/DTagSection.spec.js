/* @vitest-environment jsdom */
// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { CUSTOMS_PROCEDURE_REEXPORT, CUSTOMS_PROCEDURE_REIMPORT } from '@/helpers/customs.procedure.helpers.js'
import DTagSection from '@/components/DTagSection.vue'

const global = {
  stubs: {
    'font-awesome-icon': true
  }
}

describe('DTagSection', () => {
  it('switches between previous ДО1 and DTag without changing the current declaration', async () => {
    const item = {
      dTag: 'current',
      dTagComment: 'current comment',
      previousDTagComment: 'Предшествующий ДТЭГ',
      previousDo1Number: '10002010/301026/0000011'
    }
    const wrapper = mount(DTagSection, {
      global, props: { item, customsProcedureCode: CUSTOMS_PROCEDURE_REEXPORT }
    })
    expect(wrapper.get('#previousDo1Number').text()).toBe('Номер ДО1 10002010/301026/0000011')
    expect(wrapper.find('#previousDTagComment').exists()).toBe(false)
    expect(wrapper.get('#dtag').text()).toBe('current')
    expect(wrapper.get('#dtagComment').text()).toBe('current comment')

    await wrapper.setProps({ customsProcedureCode: CUSTOMS_PROCEDURE_REIMPORT })
    expect(wrapper.get('#previousDTagComment').text()).toBe(item.previousDTagComment)
    expect(wrapper.find('#previousDo1Number').exists()).toBe(false)
  })

  it.each([undefined, null, '', '  '])('hides missing reexport ДО1 (%s) without showing a stale DTag', (previousDo1Number) => {
    const wrapper = mount(DTagSection, {
      global,
      props: {
        item: { previousDo1Number, previousDTagComment: 'legacy' },
        customsProcedureCode: CUSTOMS_PROCEDURE_REEXPORT
      }
    })
    expect(wrapper.find('#previousDo1Number').exists()).toBe(false)
    expect(wrapper.find('#previousDTagComment').exists()).toBe(false)
  })

  it('renders customs fee and duty below dtag values', () => {
    const wrapper = mount(DTagSection, {
      global,
      props: {
        item: {
          dTag: 'DT-1',
          dTagComment: 'comment',
          customsFee: 689,
          customsDuty: 750
        }
      }
    })

    expect(wrapper.text()).toContain('Сбор:')
    expect(wrapper.text()).toContain('Пошлина:')
    expect(wrapper.find('#customsFee').text()).toBe('689.00')
    expect(wrapper.find('#customsDuty').text()).toBe('750.00')
  })

  it('renders dash for a missing charge value when the other charge is present', () => {
    const wrapper = mount(DTagSection, {
      global,
      props: {
        item: {
          dTag: 'DT-1',
          customsFee: null,
          customsDuty: 750
        }
      }
    })

    expect(wrapper.find('.customs-charges-row').exists()).toBe(true)
    expect(wrapper.find('#customsFee').text()).toBe('-')
    expect(wrapper.find('#customsDuty').text()).toBe('750.00')
  })
})
