// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'

const css = readFileSync(resolve('src/assets/main.css'), 'utf8')
let wrapper, style

beforeEach(() => {
  style = document.createElement('style')
  style.textContent = css
  document.head.append(style)
})
afterEach(() => {
  wrapper?.unmount()
  style.remove()
})

describe.each([
  ['adjacent label', '<input id="flag" v-model="checked" :disabled="disabled" type="checkbox" class="checkbox checkbox-styled"><label for="flag">Применить</label>'],
  ['wrapping label', '<label class="custom-checkbox"><input id="flag" v-model="checked" :disabled="disabled" type="checkbox" class="custom-checkbox-input"><span class="custom-checkbox-box" aria-hidden="true"></span><span class="label custom-checkbox-label">Применить</span></label>']
])('shared checkbox with %s', (name, template) => {
  function open(disabled = false) {
    wrapper = mount({
      data: () => ({ checked: false, disabled }),
      template: `<div>${template}</div>`
    }, { attachTo: document.body })
    return wrapper.get('input').element
  }

  it('keeps one named native focus target and toggles the bound Boolean from either label part', async () => {
    const input = open()
    const computed = window.getComputedStyle(input)
    expect(computed.visibility).toBe('visible')
    expect(computed.display).not.toBe('none')
    expect(computed.position).toBe('absolute')
    expect(computed.width).toBe('1px')
    expect(computed.height).toBe('1px')
    expect(input.tabIndex).toBe(0)
    expect(wrapper.findAll('input, [tabindex]')).toHaveLength(1)
    expect(Array.from(input.labels).map(label => label.textContent).join('')).toContain('Применить')
    const focusSelector = name === 'adjacent label'
      ? '.checkbox-styled:focus-visible + label::after'
      : '.custom-checkbox-input:focus-visible + .custom-checkbox-box'
    const drawnTarget = input.nextElementSibling
    const targetSelector = focusSelector.replace('::after', '').replace(':focus-visible', '')
    input.focus()
    expect(document.activeElement).toBe(input)
    expect(drawnTarget.matches(targetSelector)).toBe(true)
    // jsdom cannot render ::after; check the active target against the real CSSOM rule.
    // Browser checks verify the resulting outline on both drawn variants.
    const focusRule = Array.from(style.sheet.cssRules).find(rule => rule.selectorText?.includes(focusSelector))
    expect(focusRule?.style.outline).toBe('2px solid var(--primary-color)')
    expect(focusRule?.style.outlineOffset).toBe('3px')
    const caption = wrapper.find('.custom-checkbox-label')
    if (caption.exists()) {
      expect(window.getComputedStyle(caption.element).whiteSpace).toBe('normal')
      expect(window.getComputedStyle(caption.element).flexShrink).toBe('1')
    }

    wrapper.get('label').element.click()
    await wrapper.vm.$nextTick()
    expect(input.checked).toBe(true)
    expect(wrapper.vm.checked).toBe(true)
    const drawnBox = wrapper.find('.custom-checkbox-box')
    const target = drawnBox.exists() ? drawnBox.element : wrapper.get('label').element
    target.click()
    await wrapper.vm.$nextTick()
    expect(input.checked).toBe(false)
    expect(wrapper.vm.checked).toBe(false)
  })

  it('leaves a disabled control unfocusable and unchanged after label or checkbox clicks', async () => {
    const input = open(true)
    input.focus()
    expect(document.activeElement).not.toBe(input)
    wrapper.get('label').element.click()
    input.click()
    await wrapper.vm.$nextTick()
    expect(input.checked).toBe(false)
    expect(wrapper.vm.checked).toBe(false)
  })
})
