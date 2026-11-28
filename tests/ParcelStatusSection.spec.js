// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import ParcelStatusSection from '@/components/ParcelStatusSection.vue'
import ActionButton from '@/components/ActionButton.vue'
import { CheckStatusCode } from '@/helpers/check.status.code.js'
import { getCheckStatusInfo } from '@/helpers/parcels.check.helpers.js'

vi.mock('@fortawesome/vue-fontawesome', () => ({
  FontAwesomeIcon: {
    name: 'FontAwesomeIcon',
    template: '<i class="fa-icon" :data-icon="icon?.iconName ?? icon"></i>',
    props: ['icon', 'size', 'class']
  }
}))

const vuetify = createVuetify({ components, directives })

const defaultProps = {
  item: { id: 1, checkStatus: 0, dTime: '2025-06-07T08:09:00.000Z' },
  values: { statusId: 2, productName: 'Item' },
  parcelStatuses: [
    { id: 1, title: 'Новый' },
    { id: 2, title: 'В работе' }
  ],
  getCheckStatusClass: vi.fn(() => 'check-status-warning'),
  checkStatusInfo: '',
  hasCheckStatusIssues: true,
  disabled: false
}

function createWrapper(props = {}) {
  return mount(ParcelStatusSection, {
    props: { ...defaultProps, ...props },
    global: {
      plugins: [vuetify],
      components: {
        'font-awesome-icon': {
          name: 'FontAwesomeIcon',
          template: '<i class="fa-icon" :data-icon="icon?.iconName ?? icon"></i>',
          props: ['icon', 'size', 'class']
        }
      }
    }
  })
}

describe('ParcelStatusSection', () => {

  it('leaves the tooltip and dangerous-goods switch out for an unknown status and country', () => {
    const wrapper = createWrapper({ values: { statusId: 999 } })
    expect(wrapper.get('[name="statusId"]').attributes('aria-describedby')).toBeUndefined()
    expect(wrapper.find('[name="dangerousGoods"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it.each([
    [4, false, '4', 'Реестр после разделения № 4'],
    [12, false, '0', 'Реестр после разделения № 12'],
    [4, true, 'skull-crossbones', 'Опасный груз']
  ])('prepends the boxed badge for position %i with dangerous goods %s', (position, dangerousGoods, icon, label) => {
    const wrapper = createWrapper({
      theOtherCountryCode: 762,
      showSplitBadge: true,
      item: { ...defaultProps.item, splitTargetPosition: position, dangerousGoods }
    })

    const field = wrapper.get('.status-field')
    const badge = field.get('.parcel-status-label__badge')
    const select = field.get('#statusId')
    expect(badge.attributes('aria-label')).toBe(label)
    expect(badge.get('i').attributes('data-icon')).toBe(icon)
    expect(badge.element.compareDocumentPosition(select.element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(select.classes()).toContain('status-input-with-badge')
    expect(select.attributes('aria-describedby')).toBeTruthy()
    expect(badge.attributes('aria-describedby')).toBeUndefined()
    expect(wrapper.get('label[for="statusId"]').text()).toBe('Статус:')
    expect(wrapper.find('[name="dangerousGoods"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('puts the split description on a focusable wrapper when the status is read-only', () => {
    const wrapper = createWrapper({
      disabled: true,
      theOtherCountryCode: 762,
      showSplitBadge: true,
      item: { ...defaultProps.item, splitTargetPosition: 12 }
    })
    const field = wrapper.get('.status-field')
    const select = field.get('#statusId')
    const activator = field.get('[tabindex="0"]')
    expect(select.element.disabled).toBe(true)
    expect(select.attributes('aria-describedby')).toBeUndefined()
    expect(activator.attributes('aria-describedby')).toBeTruthy()
    expect(activator.attributes('aria-disabled')).toBe('true')
    expect(activator.element.contains(select.element)).toBe(true)
    wrapper.unmount()
  })

  it('hides the number when a saved status or check status excludes the parcel, while keeping a skull', async () => {
    const item = { ...defaultProps.item, statusId: 2, splitTargetPosition: 2 }
    const wrapper = createWrapper({
      theOtherCountryCode: 762,
      showSplitBadge: true,
      item,
      parcelStatuses: [...defaultProps.parcelStatuses, { id: 3, title: 'Исключена', useAtCustomsProcessing: false }]
    })
    const badge = () => wrapper.find('.parcel-status-label__badge')
    expect(badge().attributes('aria-label')).toBe('Реестр после разделения № 2')

    await wrapper.setProps({ item: { ...item, statusId: 3 } })
    expect(badge().exists()).toBe(false)
    await wrapper.setProps({ item: { ...item, checkStatus: CheckStatusCode.Duplicate2.value } })
    expect(badge().exists()).toBe(false)
    await wrapper.setProps({ item: { ...item, statusId: 3, checkStatus: CheckStatusCode.Duplicate2.value, dangerousGoods: true } })
    expect(badge().attributes('aria-label')).toBe('Опасный груз')
    wrapper.unmount()
  })

  it('keeps the status input unpadded when a parcel has no split assignment', () => {
    const wrapper = createWrapper({ theOtherCountryCode: 762, showSplitBadge: true })
    expect(wrapper.find('.parcel-status-label__badge').exists()).toBe(false)
    expect(wrapper.get('#statusId').classes()).not.toContain('status-input-with-badge')
    wrapper.unmount()
  })

  it('emits all action events with form values payload', async () => {
    const wrapper = createWrapper()
    const buttons = wrapper.findAllComponents(ActionButton)

    await buttons[0].vm.$emit('click')
    await buttons[1].vm.$emit('click')
    await buttons[2].vm.$emit('click')
    await buttons[3].vm.$emit('click')
    await buttons[4].vm.$emit('click')
    await buttons[5].vm.$emit('click')
    await buttons[6].vm.$emit('click')

    expect(wrapper.emitted('validate-sw')?.[0]).toEqual([defaultProps.values])
    expect(wrapper.emitted('validate-sw-ex')?.[0]).toEqual([defaultProps.values])
    expect(wrapper.emitted('validate-fc')?.[0]).toEqual([defaultProps.values])
    expect(wrapper.emitted('approve')?.[0]).toEqual([defaultProps.values])
    expect(wrapper.emitted('approve-excise')?.[0]).toEqual([defaultProps.values])
    expect(wrapper.emitted('clear-check-status')?.[0]).toEqual([defaultProps.values])
    expect(wrapper.emitted('check-for-duplicate')?.[0]).toEqual([defaultProps.values])
  })

  it('shows bookmark icon for inherited stopwords status', () => {
    const wrapper = createWrapper({ item: { ...defaultProps.item, checkStatus: 128 } })

    expect(wrapper.findComponent({ name: 'FontAwesomeIcon' }).exists()).toBe(true)
  })

  it('renders matched stop words without route-scope explanations', () => {
    const checkStatusInfo = getCheckStatusInfo(
      { stopWordIds: [1] },
      [],
      [
        {
          id: 1,
          word: 'браслет',
          scopes: [
            {
              countryIsoNumeric: 643,
              customsProcedureCode: 10,
              explanation: '971 приказ ФТС - акция'
            }
          ]
        }
      ],
      []
    )
    const wrapper = createWrapper({ checkStatusInfo })

    expect(wrapper.find('.stopwords-text').text()).toBe("Стоп-слова и фразы: 'браслет'")
    expect(wrapper.text()).not.toContain('971 приказ ФТС - акция')
  })

  it('shows approved styling when no issues exist', () => {
    const wrapper = createWrapper({
      checkStatusInfo: 'Проверка пройдена',
      hasCheckStatusIssues: false
    })

    expect(wrapper.find('.stopwords-info-approved').exists()).toBe(true)
    expect(wrapper.find('.stopwords-text-approved').text()).toContain('Проверка пройдена')
  })

  it('shows Duplicate2 styling for check status info', () => {
    const wrapper = createWrapper({
      item: { ...defaultProps.item, checkStatus: CheckStatusCode.Duplicate2.value },
      checkStatusInfo: 'Найден дубликат',
      hasCheckStatusIssues: false
    })

    expect(wrapper.find('.stopwords-info-duplicate2').exists()).toBe(true)
    expect(wrapper.find('.stopwords-info-approved').exists()).toBe(false)
    expect(wrapper.find('.stopwords-text-duplicate2').text()).toContain('Найден дубликат')
  })

})
