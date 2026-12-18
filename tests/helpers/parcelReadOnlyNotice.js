// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks UI application

import { expect } from 'vitest'

export function expectParcelReadOnlyNotice(wrapper, view) {
  const notices = wrapper.findAll('.read-only-notice')
  expect(notices).toHaveLength(1)
  expect(notices[0].text()).toBe(
    view === 'editor'
      ? 'Изменения посылки и выгрузка накладных запрещены.'
      : 'Изменения реестра или посылок, а также выгрузка накладных запрещены.'
  )
}
