// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import PageAlertRegion from '@/components/PageAlertRegion.vue'
import { useAltaStatus } from '@/composables/useAltaStatus.js'
import { roleAdapterAlta, roleAdmin, roleLogist } from '@/helpers/user.roles.js'
import { useAlertStore } from '@/stores/alert.store.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { useStatusStore } from '@/stores/status.store.js'

const { build, withUrl } = vi.hoisted(() => ({ build: vi.fn(), withUrl: vi.fn() }))
vi.mock('@microsoft/signalr', () => ({
  HubConnectionState: { Connected: 'Connected', Reconnecting: 'Reconnecting' },
  LogLevel: { None: 6 },
  HubConnectionBuilder: class {
    withUrl(...args) { withUrl(...args); return this }
    withAutomaticReconnect() { return this }
    configureLogging() { return this }
    build() { return build() }
  }
}))
vi.mock('@/helpers/config.js', () => ({ apiUrl: 'http://localhost:8080/api' }))

function makeConnection() {
  const handlers = {}
  const connection = {
    state: 'Disconnected',
    on: (name, handler) => { handlers[name] = handler },
    onreconnecting: (handler) => { handlers.reconnecting = handler },
    onreconnected: (handler) => { handlers.reconnected = handler },
    onclose: (handler) => { handlers.close = handler },
    start: vi.fn(async () => { connection.state = 'Connected' }),
    stop: vi.fn(async () => connection.close()),
    invoke: vi.fn().mockResolvedValue(undefined),
    push: (snapshot) => handlers.AltaStatusChanged(snapshot),
    reconnecting: () => { connection.state = 'Reconnecting'; handlers.reconnecting() },
    reconnected: () => { connection.state = 'Connected'; handlers.reconnected() },
    close: (error) => { connection.state = 'Disconnected'; handlers.close(error) }
  }
  return connection
}

const account = { id: 1, token: 'token', roles: [roleAdmin] }
const transportError = new Error('test transport error')
const errorWithStatus = (status) => Object.assign(new Error('test HTTP error'), { status })

describe('app-wide Alta status observation', () => {
  let router
  let auth
  let snapshot
  let wrapper
  let connection
  let diagnostic

  beforeEach(() => {
    vi.useFakeTimers()
    build.mockReset()
    withUrl.mockClear()
    diagnostic = vi.spyOn(console, 'error').mockImplementation(() => {})
    const pinia = createPinia()
    setActivePinia(pinia)
    auth = useAuthStore()
    auth.user = account
    snapshot = vi.spyOn(useStatusStore(), 'fetchAltaStatus').mockResolvedValue(false)
    connection = makeConnection()
    build.mockReturnValue(connection)

    const page = { template: '<div />' }
    router = createRouter({
      history: createMemoryHistory(),
      routes: ['/', '/work', '/reports', '/login', '/recover', '/register'].map(path => ({ path, component: page }))
    })
  })

  afterEach(async () => {
    wrapper?.unmount()
    wrapper = undefined
    await flushPromises()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  function mountObserver() {
    const observer = defineComponent({
      setup: () => ({ online: useAltaStatus() }),
      components: { PageAlertRegion },
      template: '<div><hr class="hr"><PageAlertRegion /><output>{{ online ?? "unknown" }}</output></div>'
    })
    wrapper = mount(observer, { global: { plugins: [router] } })
  }

  async function showWork() {
    await router.push('/work?mode=modePaperwork')
    mountObserver()
    await flushPromises()
  }

  const displayed = () => wrapper.get('output').text()
  const alerts = () => wrapper.findAll('[role="alert"]')

  it('waits for the initial deep link, hydrates and shares the hub across protected pages', async () => {
    const ready = Promise.withResolvers()
    router.options.history.replace('/work?mode=modePaperwork')
    router.beforeEach(() => ready.promise)
    mountObserver()
    await flushPromises()
    expect(build).not.toHaveBeenCalled()

    ready.resolve(true)
    await router.isReady()
    await flushPromises()
    expect(displayed()).toBe('false')
    expect(withUrl).toHaveBeenCalledExactlyOnceWith('http://localhost:8080/hubs/status', {
      accessTokenFactory: expect.any(Function), withCredentials: false
    })
    expect(withUrl.mock.calls[0][1].accessTokenFactory()).toBe('token')
    expect(connection.invoke).toHaveBeenCalledExactlyOnceWith('ObserveAltaStatus')

    connection.push({ online: true })
    await wrapper.vm.$nextTick()
    expect(displayed()).toBe('true')
    await router.push('/reports')
    expect(build).toHaveBeenCalledTimes(1)
    expect(displayed()).toBe('true')
    connection.push({ online: false })
    await wrapper.vm.$nextTick()
    expect(displayed()).toBe('false')
  })

  it.each([true, false])('keeps startup status unknown until Core reports %s', async (online) => {
    snapshot.mockResolvedValueOnce(null)
    await showWork()
    expect(displayed()).toBe('unknown')
    connection.push({ online: null })
    await flushPromises()
    expect(displayed()).toBe('unknown')
    await vi.advanceTimersByTimeAsync(30_000)
    expect(build).toHaveBeenCalledTimes(1)
    expect(connection.stop).not.toHaveBeenCalled()
    expect(diagnostic).not.toHaveBeenCalled()
    expect(alerts()).toHaveLength(0)

    connection.push({ online })
    await wrapper.vm.$nextTick()
    expect(displayed()).toBe(String(online))
    expect(alerts()).toHaveLength(0)
  })

  it('gives an unknown hub snapshot precedence over an in-flight HTTP result', async () => {
    const initial = Promise.withResolvers()
    snapshot.mockReturnValueOnce(initial.promise)
    await showWork()
    connection.push({ online: null })
    initial.resolve(false)
    await flushPromises()
    expect(snapshot.mock.calls[0][0].aborted).toBe(true)
    expect(displayed()).toBe('unknown')
    expect(connection.stop).not.toHaveBeenCalled()
    expect(diagnostic).not.toHaveBeenCalled()
    expect(alerts()).toHaveLength(0)

    connection.push({ online: true })
    await wrapper.vm.$nextTick()
    expect(displayed()).toBe('true')
  })

  it('skips accounts ineligible for observation', async () => {
    auth.user = { ...account, roles: [roleLogist] }
    await showWork()
    expect(displayed()).toBe('unknown')
    for (const user of [{ ...account, roles: [roleAdmin, roleAdapterAlta] }, { ...account, token: null }]) {
      auth.user = user
      await flushPromises()
      expect(displayed()).toBe('unknown')
    }
    expect(snapshot).not.toHaveBeenCalled()
    expect(build).not.toHaveBeenCalled()
  })

  it('prefers the hub snapshot and ignores HTTP and events from a retired session', async () => {
    const initial = Promise.withResolvers()
    snapshot.mockReturnValueOnce(initial.promise)
    await showWork()
    connection.push({ online: true })
    initial.resolve(false)
    await flushPromises()
    expect(snapshot.mock.calls[0][0].aborted).toBe(true)
    expect(displayed()).toBe('true')

    const next = makeConnection()
    build.mockReturnValue(next)
    auth.user = { ...account, token: 'next-token' }
    connection.push({ online: true })
    await flushPromises()
    expect(connection.stop).toHaveBeenCalledTimes(1)
    expect(displayed()).toBe('false')

    auth.clearSession()
    next.push({ online: true })
    await flushPromises()
    expect(next.stop).toHaveBeenCalledTimes(1)
    expect(displayed()).toBe('unknown')
    expect(alerts()).toHaveLength(0)
  })

  it('ignores a canceled observation on disconnect and resubscribes on the same connection', async () => {
    const first = Promise.withResolvers()
    const second = Promise.withResolvers()
    connection.invoke.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    await showWork()
    expect(displayed()).toBe('false')
    connection.reconnecting()
    first.reject(transportError)
    await flushPromises()
    expect(displayed()).toBe('unknown')
    connection.reconnected()
    expect(connection.invoke).toHaveBeenCalledTimes(2)
    connection.reconnecting()
    second.reject(transportError)
    connection.reconnected()
    connection.push({ online: true })
    await flushPromises()
    expect(connection.invoke).toHaveBeenCalledTimes(3)
    expect(displayed()).toBe('true')
    expect(alerts()).toHaveLength(0)
    expect(snapshot).toHaveBeenCalledTimes(1)
  })

  it('keeps the page during an outage, logs once and recovers without an alert', async () => {
    connection.start.mockRejectedValue(transportError)
    const retry = makeConnection()
    retry.start.mockRejectedValue(Object.assign(new Error('test hub not found'), { statusCode: 404 }))
    const restored = makeConnection()
    build.mockReturnValueOnce(connection).mockReturnValueOnce(retry).mockReturnValueOnce(restored)
    await showWork()
    expect(displayed()).toBe('unknown')
    expect(router.currentRoute.value.path).toBe('/work')
    expect(auth.user).toEqual(account)
    expect(alerts()).toHaveLength(0)
    expect(diagnostic).toHaveBeenCalledExactlyOnceWith('[Alta status observation]', transportError)

    await vi.advanceTimersByTimeAsync(30_000)
    expect(build).toHaveBeenCalledTimes(2)
    expect(alerts()).toHaveLength(0)
    expect(diagnostic).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(build).toHaveBeenCalledTimes(3)
    restored.push({ online: true })
    await wrapper.vm.$nextTick()
    expect(displayed()).toBe('true')
    useAlertStore().error('Не удалось удалить решение')
    restored.close()
    await flushPromises()
    expect(displayed()).toBe('unknown')
    expect(alerts()).toHaveLength(1)
    expect(alerts()[0].text()).toContain('Не удалось удалить решение')
    expect(diagnostic).toHaveBeenCalledTimes(2)
  })

  it('recovers once to login with the actual protected URL on an active 401', async () => {
    snapshot.mockRejectedValueOnce(errorWithStatus(401))
    await showWork()
    expect(router.currentRoute.value.path).toBe('/login')
    expect(auth.returnUrl).toBe('/work?mode=modePaperwork')
    expect(auth.user).toBeNull()
    expect(alerts()).toHaveLength(1)
    expect(alerts()[0].text()).toContain('Необходимо войти в систему')
    await vi.advanceTimersByTimeAsync(30_000)
    expect(build).toHaveBeenCalledTimes(1)
    expect(diagnostic).toHaveBeenCalledExactlyOnceWith(
      '[Alta status session rejected]',
      expect.objectContaining({ status: 401 })
    )
  })

  it('uses the status ACL to detect permission loss after an established connection', async () => {
    await showWork()
    connection.push({ online: true })
    snapshot.mockRejectedValueOnce(errorWithStatus(403))
    connection.close(transportError)
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/work')
    expect(displayed()).toBe('unknown')
    expect(alerts()).toHaveLength(1)
    expect(alerts()[0].text()).toContain('Доступ к состоянию синхронизации с Альта Софт запрещён')
    await vi.advanceTimersByTimeAsync(30_000)
    expect(build).toHaveBeenCalledTimes(1)
    expect(snapshot).toHaveBeenCalledTimes(2)
  })

  it('bounds a stalled probe and clears the pending restart on unmount', async () => {
    await showWork()
    snapshot.mockImplementationOnce(signal => new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(new globalThis.DOMException('test abort', 'AbortError')), { once: true })
    }))
    connection.close(transportError)
    await vi.advanceTimersByTimeAsync(5_000)
    expect(snapshot.mock.calls[1][0].aborted).toBe(true)
    expect(alerts()).toHaveLength(0)
    expect(diagnostic).toHaveBeenCalledExactlyOnceWith('[Alta status observation]', transportError)
    wrapper.unmount()
    wrapper = undefined
    await vi.advanceTimersByTimeAsync(30_000)
    expect(build).toHaveBeenCalledTimes(1)
  })

  it('ignores an old probe rejection after new credentials take over', async () => {
    await showWork()
    const old = Promise.withResolvers()
    snapshot.mockReturnValueOnce(old.promise)
    connection.close(transportError)
    const next = makeConnection()
    build.mockReturnValue(next)
    auth.user = { ...account, id: 2, token: 'new-token' }
    await flushPromises()
    expect(snapshot.mock.calls[1][0].aborted).toBe(true)
    old.reject(errorWithStatus(401))
    await flushPromises()
    expect(auth.user.id).toBe(2)
    expect(router.currentRoute.value.path).toBe('/work')
    expect(alerts()).toHaveLength(0)
  })

  it('logs a failed bootstrap and accepts a valid hub event', async () => {
    snapshot.mockRejectedValueOnce(transportError)
    await showWork()
    connection.push({ online: false })
    await wrapper.vm.$nextTick()
    expect(displayed()).toBe('false')
    expect(diagnostic).toHaveBeenCalledTimes(1)
    expect(alerts()).toHaveLength(0)
  })

  it.each([{ online: 'false' }, {}, null])('logs malformed hub event %j and rejected cleanup without showing an alert', async (invalid) => {
    await showWork()
    connection.stop.mockRejectedValueOnce(transportError)
    connection.push(invalid)
    await flushPromises()
    expect(displayed()).toBe('unknown')
    expect(alerts()).toHaveLength(0)
    expect(diagnostic).toHaveBeenCalledTimes(2)
  })

  it('handles an observation failure that occurs on a connected transport', async () => {
    const wrapped = new Error(
      "An unexpected error occurred invoking 'ObserveAltaStatus' on the server. HubException: Доступ запрещён."
    )
    connection.invoke.mockRejectedValueOnce(wrapped)
    await showWork()
    expect(displayed()).toBe('unknown')
    expect(alerts()).toHaveLength(0)
    expect(diagnostic).toHaveBeenCalledWith('[Alta status observation]', wrapped)
    expect(connection.stop).toHaveBeenCalledTimes(1)
  })
})
