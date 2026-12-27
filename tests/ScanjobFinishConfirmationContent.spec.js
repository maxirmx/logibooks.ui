// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { afterEach, describe, expect, it } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { reactive } from 'vue'
import Content from '@/components/ScanjobFinishConfirmationContent.vue'

enableAutoUnmount(afterEach)

const defaultOptions = { canMarkUnscannedAsNotFound: true, targetRegisterStatus: { id: 2, title: 'На складе' } }

function render(options = defaultOptions) {
  const choices = reactive({
    markUnscannedAsNotFound: options.canMarkUnscannedAsNotFound,
    updateRegisterStatus: options.targetRegisterStatus !== null,
    verifyRedZone: options.canVerifyRedZone
  })
  return mount(Content, { props: { options, choices,
    onChange: (field, value) => { choices[field] = value }
  } })
}

describe('completion radio groups', () => {
  it('shows the verification choices only when enabled and emits boolean values', async () => {
    expect(render().find('input[name="finishVerifyRedZone"]').exists()).toBe(false)
    const wrapper = render({ canVerifyRedZone: true, targetRegisterStatus: null })
    const group = wrapper.get('[role="group"]')
    expect(group.get('#' + group.attributes('aria-labelledby')).text()).toBe('Изъятия:')
    expect(group.findAll('label').map(label => label.text())).toEqual(['Проверить', 'Не проверять'])
    const [verify, skip] = group.findAll('input[type="radio"][name="finishVerifyRedZone"]')
    expect(verify.element.checked).toBe(true)
    expect(skip.element.checked).toBe(false)
    await skip.setValue()
    expect(verify.element.checked).toBe(false)
    expect(skip.element.checked).toBe(true)
    await verify.setValue()
    expect(verify.element.checked).toBe(true)
    expect(wrapper.emitted('change')).toEqual([['verifyRedZone', false], ['verifyRedZone', true]])
  })

  it('renders the configured status and keeps all three radio groups independent', async () => {
    const wrapper = render({ ...defaultOptions, canVerifyRedZone: true })
    const skip = wrapper.get('input[name="finishVerifyRedZone"][value="false"]')
    const mark = wrapper.findAll('input[name="finishUnscannedParcels"]')
    const update = wrapper.findAll('input[name="finishRegisterStatus"]')
    expect(wrapper.text()).toContain('Изменить на «На складе»')
    expect(wrapper.element.firstElementChild.textContent).toContain('Неотсканированные посылки:')
    expect(wrapper.text()).not.toContain('Задание будет завершено при любом выборе.')
    expect(wrapper.findAll('[role="group"]')).toHaveLength(3)
    await skip.setValue()
    expect(mark[0].element.checked).toBe(true)
    expect(update[0].element.checked).toBe(true)
    await mark[1].setValue()
    expect(mark[1].element.checked).toBe(true)
    expect(update[0].element.checked).toBe(true)
    await update[1].setValue()
    expect(mark[1].element.checked).toBe(true)
    expect(update[1].element.checked).toBe(true)
    await mark[0].setValue()
    await update[0].setValue()
    expect(skip.element.checked).toBe(true)
    expect(wrapper.emitted('change')).toEqual([
      ['verifyRedZone', false],
      ['markUnscannedAsNotFound', false], ['updateRegisterStatus', false],
      ['markUnscannedAsNotFound', true], ['updateRegisterStatus', true]
    ])
  })

})
