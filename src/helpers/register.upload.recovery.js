// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

const drafts = new Map()

export function rememberRegisterUploadDraft(id, payload) {
  const draft = { ...payload }
  delete draft.restrictionChangeConfirmationToken
  if (draft.realWeightKg === 0) draft.realWeightKg = null
  for (const field of ['invoiceDate', 'warehouseArrivalDate', 'decDate', 'releaseDate']) {
    const value = draft[field]
    if (value instanceof Date) {
      draft[field] = `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
    }
  }
  drafts.set(Number(id), draft)
}

export async function saveUploadedRegisters(result, payload, save) {
  const ids = result.outputs?.map(output => output.id) ?? [result.registerId]
  const fields = { ...payload }
  // Keep server-assigned values out of the update and any recovery draft.
  if (ids.length > 1) delete fields.dealNumber
  if (ids.length > 1 || result.theOtherCompanyId != null) delete fields.theOtherCompanyId
  for (const id of ids) rememberRegisterUploadDraft(id, fields)
  for (const [index, id] of ids.entries()) {
    try {
      if (!await save(id, fields)) return { pending: ids.slice(index) }
    } catch (error) {
      return { pending: ids.slice(index), error }
    }
  }
  return { pending: [] }
}

export function getRegisterUploadDraft(id) {
  const draft = drafts.get(Number(id))
  return draft ? { ...draft } : null
}

export function clearRegisterUploadDraft(id) {
  drafts.delete(Number(id))
}
