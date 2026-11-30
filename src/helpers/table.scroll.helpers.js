// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

export function scrollToLastMatchingTableRow(table, selector) {
  const tableElement = table?.$el || table
  const rows = tableElement?.querySelectorAll(selector)
  rows?.[rows.length - 1]?.scrollIntoView?.({ behavior: 'smooth', block: 'center', inline: 'nearest' })
}
