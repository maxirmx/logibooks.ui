// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { runWithConfirmation } from '@/helpers/confirmation.helpers.js'

export function useRegisterRestrictionChangeConfirmation({ update, confirm, isActive }) {
  return (id, payload) => {
    const request = { ...payload }
    delete request.restrictionChangeConfirmationToken
    return runWithConfirmation({
      confirm, isActive,
      code: 'RegisterRestrictionChangeConfirmationRequired',
      confirmationText: 'Изменить',
      cancellationText: 'Не изменять',
      submit: token => update(id, token
        ? { ...request, restrictionChangeConfirmationToken: token }
        : { ...request })
    })
  }
}
