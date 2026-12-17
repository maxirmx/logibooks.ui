// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

export function parseWeightCorrectionValue(value) {
  if (value === null || value === undefined || value === '') return null

  const normalized = String(value).trim().replace(',', '.')
  if (!normalized) return null

  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}

export function canChangeParcelWeights(register) {
  const realWeightKg = parseWeightCorrectionValue(register?.realWeightKg)
  return realWeightKg === null || realWeightKg <= 0
}
