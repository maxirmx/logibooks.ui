// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { describe, expect, it } from 'vitest'
import { createVuetify } from 'vuetify'
import { VDataTableServer } from 'vuetify/components'
import { useParcelCustomsChargeSort } from '@/composables/useParcelCustomsChargeSort.js'
import { getCustomsChargeHeaders } from '@/helpers/customs.charges.helpers.js'

describe('parcel customs charge sort', () => {
  it('hides both charges outside import and reimport even with saved totals', () => {
    for (const customsProcedureCode of [1, 10, 31, null]) {
      expect(getCustomsChargeHeaders({ customsProcedureCode, customsFee: 200, customsDuty: 0 })).toEqual([])
    }
  })

  it('uses the real table headers to cycle charge sort and keeps the selected preference through refreshes', async () => {
    const preference = ref([])
    const pageAvailability = ref(null)
    const registerId = ref(1)
    const importRegister = { id: 1, customsProcedureCode: 40, customsFee: 0, customsDuty: 100 }
    const register = ref(importRegister)
    const view = defineComponent({
      setup() {
        const { chargeHeaders, sortBy } = useParcelCustomsChargeSort({
          registerId: () => registerId.value,
          register: () => register.value,
          preference,
          pageAvailability: () => pageAvailability.value
        })
        return () => h(VDataTableServer, {
          headers: [{ key: 'id', title: '№' }, ...chargeHeaders.value],
          items: [{ id: 1, customsFee: 0, customsDuty: 100 }],
          itemsLength: 1,
          hideDefaultFooter: true,
          sortBy: sortBy.value,
          'onUpdate:sortBy': value => { sortBy.value = value }
        })
      }
    })
    const wrapper = mount(view, { global: { plugins: [createVuetify()] } })
    const header = title => wrapper.findAll('th').find(cell => cell.text() === title)

    await header('Сбор, руб').trigger('click')
    expect(preference.value).toEqual([{ key: 'customsFee', order: 'asc' }])
    await header('Сбор, руб').trigger('click')
    expect(preference.value).toEqual([{ key: 'customsFee', order: 'desc' }])
    await header('Сбор, руб').trigger('click')
    expect(preference.value).toEqual([])
    expect(header('№').attributes('aria-sort')).toBeUndefined()
    await header('№').trigger('click')
    expect(preference.value).toEqual([{ key: 'id', order: 'asc' }])
    await header('Пошлина, руб').trigger('click')
    expect(preference.value).toEqual([{ key: 'customsDuty', order: 'asc' }])

    register.value = { loading: true }
    await nextTick()
    expect(header('Пошлина, руб').attributes('aria-sort')).toBe('ascending')

    // A reply for the warehouse table cannot change this table's indicator.
    pageAvailability.value = { registerId: 1, warehouse: true, sorts: [] }
    await nextTick()
    expect(header('Пошлина, руб').attributes('aria-sort')).toBe('ascending')
    // The accepted page takes precedence over an older header in both directions.
    register.value = { ...importRegister, customsDuty: null }
    pageAvailability.value = { registerId: 1, warehouse: false, sorts: ['customsFee', 'customsDuty'] }
    await nextTick()
    expect(header('Пошлина, руб').attributes('aria-sort')).toBe('ascending')
    register.value = importRegister
    pageAvailability.value = { ...pageAvailability.value, sorts: ['customsFee'] }
    await nextTick()
    expect(header('№').attributes('aria-sort')).toBe('ascending')
    expect(header('Пошлина, руб')).toBeUndefined()

    registerId.value = 2
    await nextTick()
    expect(header('Пошлина, руб')).toBeUndefined()
    register.value = { id: 2, customsProcedureCode: 60, customsFee: 0, customsDuty: null }
    await nextTick()
    expect(header('Сбор, руб')).toBeDefined()
    expect(header('Пошлина, руб')).toBeUndefined()
    expect(header('№').attributes('aria-sort')).toBe('ascending')
    expect(preference.value).toEqual([{ key: 'customsDuty', order: 'asc' }])

    registerId.value = 1
    register.value = importRegister
    pageAvailability.value = null
    await nextTick()
    expect(header('Пошлина, руб').attributes('aria-sort')).toBe('ascending')
    wrapper.unmount()
  })
})
