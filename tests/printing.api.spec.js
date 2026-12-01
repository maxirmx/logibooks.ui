// Copyright (C) 2026 Maxim [maxirmx] Samsonov (http://www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { afterEach, describe, expect, it, vi } from 'vitest'
import { printingRequest, printingApi, createPrintChannel } from '@/services/printing.api.js'
import { flushPromises } from '@vue/test-utils'
const auth = vi.hoisted(() => ({ user: { token: 'token' } }))
const hub = vi.hoisted(() => ({ on: vi.fn(), onclose: vi.fn(), onreconnecting: vi.fn(), onreconnected: vi.fn(), start: vi.fn(), stop: vi.fn(), invoke: vi.fn() }))
const builder = vi.hoisted(() => ({ withUrl: vi.fn(), withAutomaticReconnect: vi.fn(), build: vi.fn() }))
vi.mock('@/stores/auth.store.js', () => ({ useAuthStore: () => auth }))
vi.mock('@microsoft/signalr', () => ({ HubConnectionState: { Connected: 'Connected', Disconnected: 'Disconnected', Reconnecting: 'Reconnecting' }, HubConnectionBuilder: function () { return builder } }))
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); auth.user = { token: 'token' } })
function response(text, status = 200, type = 'application/json') { return { ok: status < 400, status, text: async () => text, headers: { get: () => type } } }
describe('printing API', () => {
  it('prints parcel labels outside scan jobs and propagates rejected requests', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(response('{"template":"WBRN"}'))
      .mockResolvedValueOnce(response('{"msg":"no sticker","code":"Unavailable"}', 409))
      .mockRejectedValueOnce(new Error('offline'))
    vi.stubGlobal('fetch', fetch)
    expect(await printingApi.label({ parcelId: 7, template: 'WBRN' })).toEqual({ template: 'WBRN' })
    expect(fetch.mock.calls[0][0]).toContain('/parcels/7/label?template=WBRN')
    expect(fetch.mock.calls[0][1]).toMatchObject({ headers: { Authorization: 'Bearer token' }, cache: 'no-store' })
    await expect(printingApi.label({ parcelId: 7, template: 'WBRN' })).rejects.toMatchObject({ status: 409 })
    await expect(printingApi.label({ parcelId: 7, template: 'WBRN' })).rejects.toThrow('offline')
  })
  it('fetches fresh PEM and signs exact strings with authentication, without logging', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(response('PEM\n', 200, 'text/plain')).mockResolvedValueOnce(response('{"signature":"sig"}')).mockResolvedValueOnce(response('{}')).mockResolvedValueOnce(response('{}'))
    vi.stubGlobal('fetch', fetch)
    expect(await printingApi.certificate()).toBe('PEM\n')
    const data = ' \n{}'
    expect(await printingApi.sign(data)).toBe('sig')
    expect(fetch.mock.calls[1][1]).toMatchObject({ headers: { Authorization: 'Bearer token' }, cache: 'no-store', body: JSON.stringify({ data }) })
    await printingApi.label({ scanJobId: 42, parcelId: 7, template: 'WBRN' })
    expect(fetch.mock.calls[2][0]).toContain('/scanjobs/42/monitor/parcels/7/label?template=WBRN')
    await printingApi.label({ scanJobId: 42, scanCodeId: 8, template: 'TJ_EXPORT' })
    expect(fetch.mock.calls[3][0]).toContain('/monitor/scans/8/label?template=TJ_EXPORT')
  })
  it('loads box labels without a scan-job dependency and propagates failures', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(response('{"template":"WBR_BOX"}'))
      .mockResolvedValueOnce(response('{"msg":"missing sticker","code":"Unavailable"}', 409))
      .mockRejectedValueOnce(new Error('offline'))
    vi.stubGlobal('fetch', fetch)
    expect(await printingApi.label({ boxId: 7, template: 'WBR_BOX' })).toEqual({ template: 'WBR_BOX' })
    expect(fetch.mock.calls[0][0]).toContain('/boxes/7/label?template=WBR_BOX')
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer token')
    await expect(printingApi.label({ boxId: 7, template: 'WBR_BOX' })).rejects.toMatchObject({ status: 409, message: 'missing sticker' })
    await expect(printingApi.label({ boxId: 7, template: 'WBR_BOX' })).rejects.toThrow('offline')
  })
  it('rejects transport, server, malformed and text failures without notification', async () => {
    const fetch = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(response('{"msg":"disabled","code":"QzDisabled"}', 503)).mockResolvedValueOnce(response('failure', 500, 'text/plain')).mockResolvedValueOnce(response('invalid'))
    vi.stubGlobal('fetch', fetch)
    await expect(printingApi.certificate()).rejects.toThrow('offline')
    await expect(printingApi.sign('x')).rejects.toMatchObject({ message: 'disabled', status: 503, data: { code: 'QzDisabled' } })
    await expect(printingRequest('/qz/certificate')).rejects.toMatchObject({ status: 500 })
    await expect(printingApi.label({ scanJobId: 1, parcelId: 2, template: 'OZON' })).rejects.toThrow()
    auth.user = null
    fetch.mockResolvedValueOnce(response('{}'))
    await printingRequest('/qz/certificate')
    expect(fetch.mock.calls.at(-1)[1].headers.Authorization).toBe('Bearer ')
  })
})
describe('dedicated live printing channel', () => {
  function setup() {
    builder.withUrl.mockReturnValue(builder); builder.withAutomaticReconnect.mockReturnValue(builder); builder.build.mockReturnValue(hub)
    hub.state = 'Connected'; hub.start.mockImplementation(async () => { hub.state = 'Connected' }); hub.stop.mockResolvedValue(); hub.invoke.mockResolvedValue()
    const event = vi.fn(), error = vi.fn(), channel = createPrintChannel(event, error)
    return { channel, event, error }
  }
  it('consumes only live follow events and resubscribes without snapshots', async () => {
    const { channel, event, error } = setup()
    await channel.start(42, 8)
    expect(hub.on.mock.calls.map(([name]) => name)).toEqual(['ScanJobMonitorFollowEvent'])
    const follow = hub.on.mock.calls[0][1]
    follow({ scanCodeId: 9 })
    expect(event).toHaveBeenCalledWith({ scanCodeId: 9 })
    expect(builder.withUrl.mock.calls[0][1].accessTokenFactory()).toBe('token')
    auth.user = null
    expect(builder.withUrl.mock.calls[0][1].accessTokenFactory()).toBe('')
    const reconnected = hub.onreconnected.mock.calls[0][0]
    const disconnect = () => {
      hub.state = 'Reconnecting'
      for (const [handler] of hub.onreconnecting.mock.calls) handler()
    }
    disconnect()
    expect(error).not.toHaveBeenCalled()
    hub.state = 'Connected'
    const interruptedObservation = Promise.withResolvers()
    hub.invoke.mockReturnValueOnce(interruptedObservation.promise)
    reconnected()
    disconnect()
    interruptedObservation.reject(new Error('observation interrupted'))
    await flushPromises()
    expect(error).not.toHaveBeenCalled()
    hub.state = 'Connected'
    reconnected()
    await flushPromises()
    expect(hub.invoke).toHaveBeenLastCalledWith('ObserveScanJobFollowUser', { scanJobId: 42, userId: 8 })
    hub.invoke.mockRejectedValueOnce(new Error('resubscribe failed'))
    reconnected()
    await flushPromises()
    expect(error).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ message: 'resubscribe failed' }))
    hub.onclose.mock.calls[0][0](new Error('closed'))
    hub.onclose.mock.calls[0][0]()
    await channel.stop()
    follow({ scanCodeId: 10 })
    reconnected()
    disconnect()
    hub.onclose.mock.calls[0][0]()
    expect(event).toHaveBeenCalledTimes(1)
    expect(error).toHaveBeenCalledTimes(3)
    await channel.stop()
  })
  it('restores a terminal follow connection and verifies subscription before continuing', async () => {
    const { channel } = setup()
    expect(await channel.resume()).toBe(false)
    await channel.start(42, 8)
    hub.state = 'Disconnected'
    expect(await channel.resume()).toBe(true)
    expect(hub.start).toHaveBeenCalledTimes(2)
    expect(hub.invoke).toHaveBeenLastCalledWith('ObserveScanJobFollowUser', { scanJobId: 42, userId: 8 })
    hub.invoke.mockRejectedValueOnce(new Error('subscribe denied'))
    await expect(channel.resume()).rejects.toThrow('subscribe denied')
    hub.state = 'Reconnecting'
    hub.invoke.mockClear()
    await expect(channel.resume()).resolves.toBe(false)
    expect(hub.invoke).not.toHaveBeenCalled()
    hub.state = 'Disconnected'
    hub.start.mockRejectedValueOnce(new Error('start failed'))
    await expect(channel.resume()).rejects.toThrow('start failed')
    let resolve
    hub.start.mockImplementationOnce(() => new Promise((done) => { resolve = done }))
    const resuming = channel.resume()
    await channel.stop()
    resolve()
    expect(await resuming).toBe(false)
  })
  it('propagates start, observation and stop failures and cancels pending start', async () => {
    const { channel } = setup()
    hub.start.mockRejectedValueOnce(new Error('start'))
    await expect(channel.start(42, 8)).rejects.toThrow('start')
    hub.invoke.mockRejectedValueOnce(new Error('observe'))
    await expect(channel.start(42, 8)).rejects.toThrow('observe')
    hub.stop.mockRejectedValueOnce(new Error('stop'))
    await expect(channel.stop()).rejects.toThrow('stop')
    let complete
    hub.start.mockImplementationOnce(() => new Promise((done) => { complete = done }))
    const pending = channel.start(42, 8)
    await channel.stop()
    complete()
    await pending
  })
})
