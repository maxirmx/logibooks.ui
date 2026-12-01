// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

/* @vitest-environment jsdom */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createRouter, createWebHistory } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import App from '@/App.vue'
import { useAuthStore } from '@/stores/auth.store.js'
import { useStatusStore } from '@/stores/status.store.js'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { roleAdmin, roleLogist, roleWhOperator } from '@/helpers/user.roles.js'

const altaOnline = ref(null)
vi.mock('@/composables/useAltaStatus.js', () => ({ useAltaStatus: () => altaOnline }))

global.ResizeObserver = vi.fn().mockImplementation(function MockResizeObserver() {
  return {
    observe: vi.fn(),
    unobserve: vi.fn(),
    disconnect: vi.fn()
  }
})

vi.mock('vuetify', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    useDisplay: () => ({
      height: { value: 600 }
    })
  }
})

const vuetify = createVuetify({
  components,
  directives
})

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: { template: '<div>Home</div>' } },
    { path: '/printing/settings', component: { template: '<div>Print settings</div>' } },
    { path: '/login', component: { template: '<div>Login</div>' } },
    { path: '/registers', component: { template: '<div>Registers</div>' } },
    { path: '/parcels/by-number', component: { template: '<div>Parcels</div>' } },
    { path: '/user/edit/:id', component: { template: '<div>User Edit</div>' } },
    { path: '/users', component: { template: '<div>Users</div>' } },
    { path: '/customs-reports', component: { template: '<div>Customs Reports</div>' } },
    { path: '/countries', component: { template: '<div>Countries</div>' } },
    { path: '/feacn/codes', component: { template: '<div>FEACN Codes</div>' } },
    { path: '/feacn/orders', component: { template: '<div>FEACN Orders</div>' } },
    { path: '/export-fees', component: { template: '<div>Export Duties</div>' } },
    { path: '/feacn/prefixes', component: { template: '<div>FEACN Prefixes</div>' } },
    { path: '/keywords', component: { template: '<div>Keywords</div>' } },
    { path: '/feacn/insertitems', component: { template: '<div>FEACN Insert Items</div>' } },
    { path: '/companies', component: { template: '<div>Companies</div>' } },
    { path: '/customsstations', component: { template: '<div>Customs Stations</div>' } },
    { path: '/airports', component: { template: '<div>Airports</div>' } },
    { path: '/notifications', component: { template: '<div>Notifications</div>' } },
    { path: '/parcelstatuses', component: { template: '<div>Parcel Statuses</div>' } },
    { path: '/stopwords', component: { template: '<div>Stop Words</div>' } },
    { path: '/parcelsevents', component: { template: '<div>Parcel Events</div>' } },
    { path: '/registersevents', component: { template: '<div>Register Events</div>' } },
    { path: '/scanjobs', component: { template: '<div>Scanjobs</div>' } },
    { path: '/warehouses', component: { template: '<div>Warehouses</div>' } },
    { path: '/registerstatuses', component: { template: '<div>Register Statuses</div>' } },
    { path: '/hotkeyactionschemes', component: { template: '<div>Hotkey Action Schemes</div>' } },
    { path: '/scanner/wd4', component: { template: '<div>WD4 Scanner</div>' } }
  ]
})

describe('App navigation for registers', () => {
  let authStore
  let statusStore

  beforeEach(async () => {
    altaOnline.value = null
    setActivePinia(createPinia())
    authStore = useAuthStore()
    statusStore = useStatusStore()

    statusStore.fetchStatus = vi.fn().mockResolvedValue({})
    authStore.user = {
      id: 1,
      firstName: 'John',
      lastName: 'Doe',
      patronymic: 'Smith',
      email: 'john@example.com',
      roles: [roleAdmin, roleLogist]
    }

    await router.push('/')
    await router.isReady()
  })

  function mountApp({ realTooltip = false } = {}) {
    return mount(App, {
      attachTo: realTooltip ? document.body : undefined,
      global: {
        plugins: [router, vuetify],
        stubs: {
          RouterView: true,
          'v-dialog': { props: ['modelValue'], template: '<div v-if="modelValue" role="dialog"><slot /></div>' },
          'v-app': { template: '<div class="v-app"><slot /></div>' },
          'v-app-bar': { template: '<div class="v-app-bar"><slot name="prepend" /><slot /></div>' },
          'v-app-bar-nav-icon': { template: '<button class="nav-icon" />' },
          'v-app-bar-title': { template: '<div class="primary-heading"><slot /></div>' },
          'v-spacer': { template: '<div class="spacer" />' },
          'v-navigation-drawer': {
            template:
              '<div class="nav-drawer"><slot name="prepend" /><slot /><slot name="append" /></div>'
          },
          'v-list': { template: '<ul><slot /></ul>' },
          'v-list-item': { template: '<li><slot name="title" /><slot /></li>' },
          'v-list-group': {
            template: '<div class="list-group"><slot name="activator" :props="{}" /><slot /></div>'
          },
          'v-main': { template: '<main><slot /></main>' },
          'v-tooltip': realTooltip ? false : {
            props: ['text'],
            template:
              '<span class="v-tooltip-stub" :data-tooltip="text"><slot name="activator" :props="{ \'aria-describedby\': \'tip\' }" /><slot /></span>'
          },
          ActionDialog: {
            props: ['actionDialog'],
            template: '<div class="action-dialog-stub" :data-show="actionDialog?.show"></div>'
          }
        }
      }
    })
  }

  it('shows the accessible Alta status next to the menu title and keeps the reports link', async () => {
    const wrapper = mountApp()
    const indicator = wrapper.get('[data-testid="alta-status"]')
    const tooltip = indicator.element.parentElement

    expect(tooltip.previousElementSibling?.textContent).toBe('Альта Софт')
    expect(indicator.find('svg[data-prefix="fas"][data-icon="handshake"]').exists()).toBe(true)
    expect(indicator.attributes('tabindex')).toBe('0')
    expect(indicator.attributes('aria-describedby')).toBe('tip')
    expect(wrapper.find('a[href="/customs-reports"]').exists()).toBe(true)
    expect(wrapper.find('a[href="/alta-sync"]').exists()).toBe(false)
    for (const [status, color, label] of [
      [null, 'text-grey', 'Состояние синхронизации неизвестно'],
      [true, 'text-success', 'Синхронизация работает'],
      [false, 'text-error', 'Синхронизация остановлена']
    ]) {
      altaOnline.value = status
      await wrapper.vm.$nextTick()
      expect(indicator.classes()).toContain(color)
      expect(indicator.attributes('aria-label')).toBe(label)
      expect(tooltip.getAttribute('data-tooltip')).toBe(label)
    }
    wrapper.unmount()
  })

  it('opens the Vuetify Alta tooltip on keyboard focus', async () => {
    vi.stubGlobal('visualViewport', null)
    const wrapper = mountApp({ realTooltip: true })
    try {
      const indicator = wrapper.get('[data-testid="alta-status"]')
      indicator.element.focus()
      await flushPromises()
      expect(document.activeElement).toBe(indicator.element)
      const tooltip = document.getElementById(indicator.attributes('aria-describedby'))
      expect(tooltip?.classList.contains('v-overlay--active')).toBe(true)
      expect(tooltip.textContent).toContain('Состояние синхронизации неизвестно')
      indicator.element.blur()
      await vi.waitFor(() => expect(tooltip.classList.contains('v-overlay--active')).toBe(false))
    } finally {
      wrapper.unmount()
      vi.unstubAllGlobals()
    }
  })

  it('routes to the single settings page after scanning in the warehouse menu', async () => {
    const wrapper = mountApp()
    expect(wrapper.findAll('[data-testid="print-settings-menu"]')).toHaveLength(1)
    const menu = wrapper.get('[data-testid="print-settings-menu"]')
    expect(menu.element.closest('li').previousElementSibling.textContent).toContain('Сканирования')
    await menu.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/printing/settings')
    expect(router.currentRoute.value.query.returnUrl).toBe('/')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    wrapper.unmount()
  })

  const settingsPaths = [
    '/parcelstatuses', '/registerstatuses', '/parcelsevents', '/registersevents', '/hotkeyactionschemes'
  ]

  it.each([{ roles: [roleWhOperator] }])(
    'shows all settings links for human accounts with roles $roles',
    async ({ roles }) => {
      authStore.user = { id: 2, roles }
      const wrapper = mountApp()
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[data-testid="alta-status"]').exists()).toBe(false)
      for (const path of settingsPaths) {
        expect(wrapper.find(`a[href="${path}"]`).exists()).toBe(true)
      }
      wrapper.unmount()
    }
  )

})
