// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { h, nextTick, reactive } from 'vue'
import { useWbSyncAvailability } from '@/composables/useWbSyncAvailability.js'
import { useCompaniesStore } from '@/stores/companies.store.js'
import { useAlertStore } from '@/stores/alert.store.js'
import { fetchWrapper } from '@/helpers/fetch.wrapper.js'
import PageAlertRegion from '@/components/PageAlertRegion.vue'

vi.mock('@/helpers/fetch.wrapper.js', () => ({ fetchWrapper: { get: vi.fn() } }))
vi.mock('@/helpers/config.js', () => ({ apiUrl: 'http://localhost/api' }))
let wrapper, state, diagnostic
function deferred() {
  let resolve, reject
  const promise = new Promise((res, rej) => { resolve=res; reject=rej })
  return { promise, resolve, reject }
}
function open(overrides={}) {
  state=reactive({ register: { id:7, companyId:2, registerType:2097154,
    customsProcedureCode:10, theOtherCompanyId:42, theOtherCountryCode:860 }, registerId:7,
    ready:true, isAdmin:true, ...overrides })
  wrapper=mount({ setup() {
    const visible=useWbSyncAvailability({ register:()=>state.register, registerId:()=>state.registerId,
      ready:()=>state.ready, isAdmin:()=>state.isAdmin })
    return ()=>h('div',[h(PageAlertRegion),h('button',{'data-testid':'normal'},'Обычное действие'),
      visible.value ? h('button',{'data-testid':'wb'},'WB') : null])
  } })
  return wrapper
}
beforeEach(()=>{
  vi.resetAllMocks(); setActivePinia(createPinia())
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
  it.each([
    {isAdmin:false}, {ready:false}, {register:null}, {registerId:8},
    ...[{id:0},{companyId:8},{registerType:2},{customsProcedureCode:31},{customsProcedureCode:40},
      {theOtherCompanyId:null},{theOtherCompanyId:0},{theOtherCompanyId:1.5}].map(change=>({register:{
        id:7,companyId:2,registerType:2097154,customsProcedureCode:10,theOtherCompanyId:42,...change}}))
  ])('does not fetch for ineligible scope %j',async overrides=>{
    open(overrides); await flushPromises()
    expect(fetchWrapper.get).not.toHaveBeenCalled(); expect(wrapper.find('[data-testid="wb"]').exists()).toBe(false)
  })
  it.each([[{id:42,wbSync:false}],[{id:42}],[{id:42,wbSync:'true'}],[{id:43,wbSync:true}],[]].map(list=>[list]))('requires an exact true flag from the matching company: %j',async list=>{
    fetchWrapper.get.mockResolvedValue(Array.isArray(list)?list:[list])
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
  it('shows one localized lookup failure without blocking existing controls or using stale true data',async()=>{
    useCompaniesStore().companies=[{id:42,wbSync:true}]
    fetchWrapper.get.mockRejectedValue(new Error('Technical lookup failure'))
    open(); await flushPromises()
    expect(wrapper.find('[data-testid="wb"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="normal"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.get('[role="alert"]').text()).toContain('Не удалось загрузить настройки синхронизации с ООО "РВБ"')
    expect(wrapper.text()).not.toContain('Technical lookup failure'); expect(diagnostic).toHaveBeenCalledTimes(1)
    state.isAdmin=false; await nextTick(); expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })
  it.each(['resolve','reject'])('ignores a superseded request that later %s',async outcome=>{
    const first=deferred(); fetchWrapper.get.mockReturnValueOnce(first.promise).mockResolvedValueOnce([{id:43,wbSync:false}])
    open(); state.register.theOtherCompanyId=43; await flushPromises()
    if(outcome==='resolve')first.resolve([{id:42,wbSync:true}]);else first.reject(new Error('Late failure'))
    await flushPromises(); expect(wrapper.find('[data-testid="wb"]').exists()).toBe(false)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })
  it.each(['resolve','reject'])('does not publish after unmount when a request %s',async outcome=>{
    const request=deferred(); fetchWrapper.get.mockReturnValue(request.promise)
    open(); wrapper.unmount(); useAlertStore().info('Следующая страница')
    if(outcome==='resolve')request.resolve([{id:42,wbSync:true}]);else request.reject(new Error('Late failure'))
    await flushPromises(); expect(useAlertStore().alert.message).toBe('Следующая страница')
  })
  it('preserves a replacement alert when dismissing its own prior error',async()=>{
    fetchWrapper.get.mockRejectedValue(new Error('Lookup failure')); open(); await flushPromises()
    useAlertStore().info('Следующая страница'); state.isAdmin=false; await nextTick()
    expect(useAlertStore().alert.message).toBe('Следующая страница')
  })
})
