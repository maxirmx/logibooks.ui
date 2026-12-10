// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr'
import { apiUrl } from '@/helpers/config.js'
import { reportError } from '@/helpers/error.helpers.js'
import { isLoginPage, isPublicPage, LOGIN_REQUIRED_MESSAGE, recoverPageLoad } from '@/helpers/login.navigation.js'
import { isAutomatedSystem } from '@/helpers/user.roles.js'
import { useAlertStore } from '@/stores/alert.store.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { useStatusStore } from '@/stores/status.store.js'

const hubUrl = `${apiUrl.replace(/\/api\/?$/i, '')}/hubs/status`
const accessDenied = 'Доступ к состоянию синхронизации с Альта Софт запрещён'
const requestTimeout = 5_000
const restartDelay = 30_000

const httpStatus = (error) => error?.status ?? error?.statusCode

export function useAltaStatus() {
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()
  const alerts = useAlertStore()
  const status = useStatusStore()
  const online = ref(null)

  function eligible() {
    return route.matched.length > 0 && !isLoginPage(route) && !isPublicPage(route)
      && auth.isSrLogistPlus && !isAutomatedSystem(auth.user) && Boolean(auth.user?.token)
  }

  watch([eligible, () => auth.user?.id, () => auth.user?.token], ([enabled, , token], _, onCleanup) => {
    if (!enabled) return

    let active = true
    let current = null
    let restartTimer
    let outageReported = false

    const isCurrent = (attempt) => active && current === attempt

    async function readStatus(attempt) {
      const request = new globalThis.AbortController()
      const timeout = setTimeout(() => request.abort(), requestTimeout)
      attempt.request = request
      try {
        return await status.fetchAltaStatus(request.signal)
      } finally {
        clearTimeout(timeout)
        if (attempt.request === request) attempt.request = null
      }
    }

    async function stopConnection(attempt) {
      try {
        await attempt.connection?.stop()
      } catch (error) {
        // The retired connection cannot supply status to this session.
        reportError(error, { context: 'Alta status connection cleanup' })
      }
    }

    async function fail(attempt, error) {
      if (!isCurrent(attempt) || attempt.failed) return

      attempt.failed = true
      online.value = null
      attempt.request?.abort()
      attempt.stopping = stopConnection(attempt)

      let code = httpStatus(error)
      let failure = error
      if (code == null) {
        try {
          await readStatus(attempt)
        } catch (probeError) {
          code = httpStatus(probeError)
          if (code === 401 || code === 403) failure = probeError
        }
      }

      if (!isCurrent(attempt)) return

      if (code === 401) {
        try {
          await recoverPageLoad(router, failure, undefined, {
            diagnosticContext: 'Alta status session rejected',
            message: LOGIN_REQUIRED_MESSAGE
          })
        } catch (recoveryError) {
          reportError(recoveryError, { context: 'Alta status sign-in recovery' })
        }
        return
      }

      if (!outageReported) {
        outageReported = true
        reportError(error, { context: 'Alta status observation' })
        // The gray handshake indicates an Alta status connection outage.
        if (code === 403) alerts.error(accessDenied)
      }
      if (code !== 403) {
        restartTimer = setTimeout(async () => {
          await attempt.stopping
          if (isCurrent(attempt)) await connect(false)
        }, restartDelay)
      }
    }

    async function bootstrap(attempt) {
      const canApply = () => isCurrent(attempt) && !attempt.failed
        && attempt.transport === 0 && !attempt.received
      try {
        const snapshot = await readStatus(attempt)
        if (canApply()) online.value = snapshot
      } catch (error) {
        // Disconnect, a hub snapshot, or teardown superseded this request.
        if (!canApply()) return
        const code = httpStatus(error)
        if (code === 401 || code === 403) await fail(attempt, error)
        else reportError(error, { context: 'Alta status snapshot' })
      }
    }

    async function observe(attempt) {
      const transport = attempt.transport
      try {
        await attempt.connection.invoke('ObserveAltaStatus')
      } catch (error) {
        // SignalR cancels in-flight calls when it starts reconnecting.
        if (transport === attempt.transport
          && attempt.connection.state !== HubConnectionState.Reconnecting) {
          await fail(attempt, error)
        }
      }
    }

    async function connect(initial) {
      const attempt = { connection: null, request: null, transport: 0, received: false, failed: false }
      current = attempt

      try {
        const connection = new HubConnectionBuilder()
          .withUrl(hubUrl, { accessTokenFactory: () => token, withCredentials: false })
          .withAutomaticReconnect()
          .configureLogging(LogLevel.None)
          .build()
        attempt.connection = connection

        connection.on('AltaStatusChanged', (snapshot) => {
          if (!isCurrent(attempt) || attempt.failed || connection.state !== HubConnectionState.Connected) return
          if (typeof snapshot?.online !== 'boolean' && snapshot?.online !== null) {
            void fail(attempt, new Error('The hub returned an invalid Alta synchronization status'))
            return
          }
          attempt.received = true
          attempt.request?.abort()
          online.value = snapshot.online
          outageReported = false
        })
        connection.onreconnecting(() => {
          if (!isCurrent(attempt) || attempt.failed) return
          ++attempt.transport
          attempt.request?.abort()
          online.value = null
        })
        connection.onreconnected(() => {
          if (isCurrent(attempt) && !attempt.failed) void observe(attempt)
        })
        connection.onclose((error) => {
          ++attempt.transport
          void fail(attempt, error ?? new Error('The Alta status connection closed'))
        })

        if (initial) void bootstrap(attempt)
        await connection.start()
        if (isCurrent(attempt) && !attempt.failed) await observe(attempt)
      } catch (error) {
        await fail(attempt, error)
      }
    }

    onCleanup(() => {
      active = false
      clearTimeout(restartTimer)
      online.value = null
      current?.request?.abort()
      if (current && !current.stopping) void stopConnection(current)
    })
    void connect(true)
  }, { immediate: true, flush: 'sync' })

  return online
}
