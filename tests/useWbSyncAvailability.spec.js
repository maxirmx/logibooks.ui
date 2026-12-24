// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { h, nextTick, reactive } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { useAuthStore } from '@/stores/auth.store.js'
import { roleAdmin } from '@/helpers/user.roles.js'
import { useWbSyncAvailability, useWbSyncCompanyFlag } from '@/composables/useWbSyncAvailability.js'
import { useCompaniesStore } from '@/stores/companies.store.js'
import { useAlertStore } from '@/stores/alert.store.js'
import { fetchWrapper } from '@/helpers/fetch.wrapper.js'
import PageAlertRegion from '@/components/PageAlertRegion.vue'

vi.mock('@/helpers/fetch.wrapper.js', () => ({ fetchWrapper: { get: vi.fn() } }))
vi.mock('@/helpers/config.js', () => ({ apiUrl: 'http://localhost/api', enableLog: false }))
vi.mock('@/router', () => ({ default: {
  get currentRoute() { return router.currentRoute },
  replace: (...args) => router.replace(...args)
} }))
let wrapper, state, diagnostic, router
function deferred() {
  let resolve, reject
  const promise = new Promise((res, rej) => { resolve=res; reject=rej })
  return { promise, resolve, reject }
}
function pageState(overrides = {}) {
  return reactive({ register: { id:7, companyId:2, registerType:2097154,
    customsProcedureCode:10, theOtherCompanyId:42, theOtherCountryCode:860 }, registerId:7,
    ready:true, isAdmin:true, ...overrides })
}
function setupPage(isAdmin = () => state.isAdmin) {
  const visible = useWbSyncAvailability({ register:()=>state.register, registerId:()=>state.registerId,
    ready:()=>state.ready, isAdmin })
  return ()=>h('div', { 'data-testid': 'company-page' }, [h('hr', { class: 'hr' }), h(PageAlertRegion),
    h('button',{'data-testid':'normal'},'Обычное действие'),
    visible.value ? h('button',{'data-testid':'wb'},'WB') : null])
}
function open(overrides={}) {
  state = pageState(overrides)
  wrapper = mount({ setup: () => setupPage() })
  return wrapper
}
async function openRouted(path) {
  state = pageState()
  router.addRoute({ path: '/registers/:registerId/parcels', component: { setup() {
    const auth = useAuthStore()
    return setupPage(() => state.isAdmin && auth.isAdmin)
  } } })
  router.addRoute({ path: '/registers/:registerId/parcels/edit/:parcelId', component: { setup() {
    const enabled = useWbSyncCompanyFlag({ register:()=>state.register, registerId:()=>state.registerId, ready:()=>state.ready })
    return () => h('div', { 'data-testid': 'company-page' }, [h('hr', { class: 'hr' }), h(PageAlertRegion),
      enabled.value ? h('section', { 'data-testid': 'tracking-number-section' }, 'Трек-номер') : null])
  } } })
  router.addRoute({ path: '/login', component: { render: () => h('main', { 'data-testid': 'login-page' }, [
    h('hr', { class: 'hr' }), h(PageAlertRegion)
  ]) } })
  await router.push(path)
  wrapper = mount(RouterView, { global: { plugins: [router] } })
  await flushPromises()
}
beforeEach(()=>{
  vi.resetAllMocks(); setActivePinia(createPinia())
  router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/:pathMatch(.*)*', component: { template: '<div />' } }
  ] })
  fetchWrapper.get.mockResolvedValue([{id:42,wbSync:true}])
  diagnostic=vi.spyOn(console,'error').mockImplementation(()=>{})
})
afterEach(()=>{wrapper?.unmount(); diagnostic.mockRestore()})
describe('WB status action availability',()=>{
  it('loads the recipient flag on a cold non-Tajik page without mutating company state',async()=>{
    const companies=useCompaniesStore()
    companies.companies=[{id:99,wbSync:false}]; companies.company={id:99}; companies.error='previous'
    open(); await flushPromises()
    expect(wrapper.find('[data-testid="wb"]').exists()).toBe(true)
    expect(fetchWrapper.get).toHaveBeenCalledExactlyOnceWith('http://localhost/api/companies')
    expect(companies.companies).toEqual([{id:99,wbSync:false}])
    expect(companies.company).toEqual({id:99}); expect(companies.error).toBe('previous'); expect(companies.loading).toBe(false)
  })
  it.each([{registerType:2},{theOtherCompanyId:0}].map(change => ({
    register: {id:7,companyId:2,registerType:2097154,customsProcedureCode:10,theOtherCompanyId:42,...change}
  })))('does not fetch for ineligible scope %j',async overrides=>{
    open(overrides); await flushPromises()
    expect(fetchWrapper.get).not.toHaveBeenCalled(); expect(wrapper.find('[data-testid="wb"]').exists()).toBe(false)
  })
  it.each([[{id:42,wbSync:'true'}],[{id:43,wbSync:true}]].map(list=>[list]))('requires an exact true flag from the matching company: %j',async list=>{
    fetchWrapper.get.mockResolvedValue(list)
    open(); await flushPromises(); expect(wrapper.find('[data-testid="wb"]').exists()).toBe(false)
  })
  it('accepts serialized numeric identifiers and waits for normal readiness',async()=>{
    open({ready:false,register:{id:'7',companyId:'2',registerType:'2097154',customsProcedureCode:'10',theOtherCompanyId:'42'}})
    expect(fetchWrapper.get).not.toHaveBeenCalled()
    state.ready=true; await flushPromises(); expect(wrapper.find('[data-testid="wb"]').exists()).toBe(true)
    state.isAdmin=false; await nextTick(); expect(wrapper.find('[data-testid="wb"]').exists()).toBe(false)
  })
  it('keeps ordinary controls usable and the WB action hidden during a slow request',async()=>{
    const request=deferred(); fetchWrapper.get.mockReturnValue(request.promise)
    useCompaniesStore().companies=[{id:42,wbSync:true}]
    open(); await nextTick()
    expect(wrapper.find('[data-testid="wb"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="normal"]').attributes('disabled')).toBeUndefined()
    request.resolve([{id:42,wbSync:false}]); await flushPromises()
    expect(wrapper.find('[data-testid="wb"]').exists()).toBe(false)
  })
  it.each([[401, 'list'], [403, 'editor']])(
    'recovers a current company lookup %s from the %s with one login alert and its return URL', async (status, page) => {
    const auth = useAuthStore()
    auth.user = { id: 42, roles: page === 'editor' ? [] : [roleAdmin] }
    const path = `/registers/7/parcels${page === 'editor' ? '/edit/3' : ''}?mode=modePaperwork&returnUrl=%2Fscanjobs%2F5#selected`
    const error = Object.assign(new Error('Technical lookup failure'), { status })
    useCompaniesStore().companies = [{ id:42, wbSync:true }]
    fetchWrapper.get.mockRejectedValueOnce(error)
    const notify = vi.spyOn(useAlertStore(), 'error')
    const clearSession = vi.spyOn(auth, 'clearSession')
    await openRouted(path)
    expect(router.currentRoute.value.path).toBe('/login')
    expect(auth.returnUrl).toBe(path)
    expect(auth.user).toBeNull()
    expect(clearSession).toHaveBeenCalledOnce()
    expect(wrapper.find('[data-testid="company-page"]').exists()).toBe(false)
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="login-page"] [role="alert"]').text()).toContain(status === 401
      ? 'Необходимо войти в систему' : 'Не удалось загрузить настройки синхронизации с ООО "РВБ"')
    expect(wrapper.text()).not.toContain('Technical lookup failure')
    expect(notify).toHaveBeenCalledOnce()
    expect(diagnostic).toHaveBeenCalledExactlyOnceWith('[WB synchronization company lookup recovery]', error)
    expect(fetchWrapper.get).toHaveBeenCalledOnce()
  })
  it.each([
    [{ response: { status: 401 } }, 'Technical lookup failure', 'Необходимо войти в систему']
  ])('normalizes the recovery message for %j without changing the original error', async (details, message, expected) => {
    useAuthStore().user = { id: 42, roles: [roleAdmin] }
    const error = Object.assign(new Error(message), details)
    fetchWrapper.get.mockRejectedValueOnce(error)
    await openRouted('/registers/7/parcels')
    expect(wrapper.get('[data-testid="login-page"] [role="alert"]').text()).toContain(expected)
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(error.message).toBe(message)
    expect(diagnostic).toHaveBeenCalledExactlyOnceWith('[WB synchronization company lookup recovery]', error)
  })
  it.each([''])('uses the WB context for a real transport 503 with body %j', async body => {
    const { fetchWrapper: transport } = await vi.importActual('@/helpers/fetch.wrapper.js')
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false, status: 503, text: async () => body
    })
    useAuthStore().user = { id: 42, roles: [roleAdmin] }
    fetchWrapper.get.mockImplementationOnce((...args) => transport.get(...args))
    try {
      await openRouted('/registers/7/parcels')
      expect(wrapper.get('[data-testid="login-page"] [role="alert"]').text()).toContain('Не удалось загрузить настройки синхронизации с ООО "РВБ"')
      expect(wrapper.text()).not.toContain('Ошибка 503')
      expect(wrapper.text()).not.toContain('upstream unavailable')
      expect(diagnostic).toHaveBeenCalledOnce()
      expect(diagnostic.mock.calls[0][1]).toMatchObject({ message: 'Ошибка 503', status: 503, cause: body })
      expect(fetch).toHaveBeenCalledOnce()
    } finally {
      fetch.mockRestore()
    }
  })
  it('does not recover a stale company lookup 403 after unmount', async () => {
    await router.push('/registers/7/parcels')
    const request = deferred()
    fetchWrapper.get.mockReturnValueOnce(request.promise).mockResolvedValue([{ id:43, wbSync:false }])
    open()
    wrapper.unmount()
    await flushPromises()
    request.reject(Object.assign(new Error('Technical lookup failure'), { status: 403 }))
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/registers/7/parcels')
    expect(useAlertStore().alert).toBeNull()
    expect(diagnostic).toHaveBeenCalledTimes(1)
  })
  it.each([[503, { id: 42 }]])(
    'ignores a lookup %s after the originating session changes to %j', async (status, nextUser) => {
    const auth = useAuthStore()
    auth.user = { id: 42 }
    auth.returnUrl = '/previous-return'
    await router.push('/registers/7/parcels')
    const request = deferred()
    fetchWrapper.get.mockReturnValueOnce(request.promise)
    open()
    auth.user = nextUser
    const error = Object.assign(new Error('Technical lookup failure'), { status })
    request.reject(error)
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/registers/7/parcels')
    expect(auth.returnUrl).toBe('/previous-return')
    expect(auth.user).toEqual(nextUser)
    expect(useAlertStore().alert).toBeNull()
    expect(diagnostic).toHaveBeenCalledExactlyOnceWith('[WB synchronization company lookup]', error)
  })
  it('ignores a successful lookup from a replaced session', async () => {
    const auth = useAuthStore()
    auth.user = { id: 42 }
    const request = deferred()
    fetchWrapper.get.mockReturnValueOnce(request.promise)
    open()
    auth.user = { id: 99 }
    request.resolve([{ id: 42, wbSync: true }])
    await flushPromises()
    expect(wrapper.find('[data-testid="wb"]').exists()).toBe(false)
    expect(useAlertStore().alert).toBeNull()
  })
  it('ignores a superseded request that later reject', async () => {
    const first=deferred(); fetchWrapper.get.mockReturnValueOnce(first.promise).mockResolvedValueOnce([{id:43,wbSync:false}])
    open(); state.register.theOtherCompanyId=43; await flushPromises()
    first.reject(new Error('Late failure'))
    await flushPromises(); expect(wrapper.find('[data-testid="wb"]').exists()).toBe(false)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })
  it('does not publish after unmount when a request reject', async () => {
    const request=deferred(); fetchWrapper.get.mockReturnValue(request.promise)
    open(); wrapper.unmount(); useAlertStore().info('Следующая страница')
    request.reject(new Error('Late failure'))
    await flushPromises(); expect(useAlertStore().alert.message).toBe('Следующая страница')
  })
})
