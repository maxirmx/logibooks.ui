// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

export function buildCustomsReportDecisionsLocation(reportId, { masterInvoice, decisionId, returnUrl } = {}) {
  const query = {}
  if (masterInvoice) query.masterInvoice = masterInvoice
  if (decisionId != null) query.decisionId = String(decisionId)
  if (returnUrl) query.returnUrl = returnUrl
  return { path: `/customs-reports/${reportId}/decisions`, query }
}
