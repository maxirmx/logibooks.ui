// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { h, ref, Suspense } from 'vue'
import CompanySettings from '@/dialogs/Company_Settings.vue'
import { defaultGlobalStubs } from './helpers/test-utils.js'
const actions=vi.hoisted(()=>({getById:vi.fn(),create:vi.fn(),update:vi.fn(),push:vi.fn()}))
const company=ref(null), countries=ref([{isoNumeric:643,nameRuOfficial:'Российская Федерация'}])
vi.mock('@/stores/companies.store.js',()=>({useCompaniesStore:()=>({...actions,company})}))
vi.mock('@/stores/countries.store.js',()=>({useCountriesStore:()=>({countries,ensureLoaded:async()=>{}})}))
vi.mock('@/stores/auth.store.js',()=>({useAuthStore:()=>({isSrLogistPlus:ref(false)})}))
vi.mock('@/router',()=>({default:{push:actions.push}}))
let wrapper
const saved={id:42,inn:'123',shortName:'Компания',countryIsoNumeric:643,phone:'12345',wbSync:true}
beforeEach(()=>{
  vi.resetAllMocks(); company.value={...saved}
  actions.getById.mockImplementation(async()=>company.value)
  actions.create.mockResolvedValue({id:43}); actions.update.mockResolvedValue(); actions.push.mockResolvedValue()
})
afterEach(()=>wrapper?.unmount())
async function open(mode){
  wrapper=mount({render:()=>h(Suspense,null,{default:()=>h(CompanySettings,{mode,companyId:42})})},
    {attachTo:document.body,global:{plugins:[createPinia()],stubs:{...defaultGlobalStubs,CompanyRegisterOutputFormatsTable:true}}})
  await flushPromises()
}
describe('company code and WB synchronization checkbox',()=>{
  it('places optional Code after Phone and submits an unchecked WB checkbox for a new company',async()=>{
    await open('create')
    const checkbox=wrapper.get('#wbSync')
    expect(checkbox.element.checked).toBe(false)
    expect(wrapper.get('label[for="wbSync"]').text()).toBe('Синхронизация с ООО "РВБ"')
    const phoneGroup=wrapper.get('#phone').element.closest('.form-group')
    const code = wrapper.get('#code')
    expect(phoneGroup.nextElementSibling.querySelector('#code')).toBe(code.element)
    expect(wrapper.get('label[for="code"]').text()).toBe('Код:')
    expect(code.element.value).toBe('')
    expect(code.element.closest('.form-group').nextElementSibling.querySelector('#wbSync')).toBe(checkbox.element)
    await wrapper.get('#inn').setValue('456'); await wrapper.get('#shortName').setValue('Новая компания')
    await wrapper.get('#countryIsoNumeric').setValue('643')
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(()=>expect(actions.create).toHaveBeenCalledWith(expect.objectContaining({code:'',wbSync:false})))
  })
  it.each(['00-Ab 12', ''])('loads the saved code and submits %j on edit', async (value) => {
    company.value = { ...saved, code: '001' }
    await open('edit')
    const code = wrapper.get('#code')
    expect(code.element.value).toBe('001')
    await code.setValue(value)
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(() => expect(actions.update).toHaveBeenCalledWith(42, expect.objectContaining({ code: value })))
  })
  it('loads true and persists an explicit unchecked false value',async()=>{
    await open('edit'); expect(wrapper.get('#wbSync').element.checked).toBe(true)
    wrapper.get('label[for="wbSync"]:not([aria-hidden])').element.click()
    await flushPromises()
    expect(wrapper.get('#wbSync').element.checked).toBe(false)
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(()=>expect(actions.update).toHaveBeenCalledWith(42,expect.objectContaining({wbSync:false})))
    expect(actions.push).toHaveBeenCalledWith('/companies')
  })
  it('persists a checked true value',async()=>{
    company.value={...saved,wbSync:false}; await open('edit')
    wrapper.get('#wbSync + label').element.click()
    await flushPromises()
    expect(wrapper.get('#wbSync').element.checked).toBe(true)
    await wrapper.get('form').trigger('submit')
    await vi.waitFor(()=>expect(actions.update).toHaveBeenCalledWith(42,expect.objectContaining({wbSync:true})))
  })
})
