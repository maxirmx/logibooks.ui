// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { reportError } from '@/helpers/error.helpers.js'

/** One token per submission. A new challenge always needs a new decision. */
export async function runWithConfirmation({
  submit, confirm, isActive, code, confirmationText, cancellationText
}) {
  let token
  try {
    while (isActive()) {
      try {
        await submit(token)
        return isActive()
      } catch (error) {
        const data = error?.data
        const nextToken = data?.details?.confirmationToken
        if (!isActive() || error?.status !== 409 || data?.code !== code ||
            typeof nextToken !== 'string' || !nextToken.trim() ||
            typeof data.msg !== 'string' || !data.msg.trim()) throw error

        const accepted = await confirm({
          title: 'Подтверждение', content: data.msg, confirmationText, cancellationText
        })
        if (!accepted) return false
        token = nextToken
      }
    }
  } catch (error) {
    if (isActive()) throw error
    reportError(error, { context: code + ' after editor disposal' })
  }
  return false
}
