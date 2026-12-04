// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import { describe, it, expect } from 'vitest'
import { normalizeCustomsProcedureCode, isReimportCustomsProcedure } from '@/helpers/customs.procedure.helpers.js'
import { matchesProhibitionScope, getRestrictionRouteScopeKeys, getApplicableScopeExplanations } from '@/helpers/prohibition.scope.helpers.js'

describe('procedure.helpers', () => {

  describe('normalizeCustomsProcedureCode', () => {
    it('returns null for invalid procedure codes', () => {
      for (const value of [' ', '   ', '\t', 'abc', 'ИМ40', NaN, Infinity, -Infinity]) {
        expect(normalizeCustomsProcedureCode(value)).toBeNull()
      }
    })
  })

  describe('isReimportCustomsProcedure', () => {
    it('returns true for value 60', () => {
      expect(isReimportCustomsProcedure(60)).toBe(true)
      expect(isReimportCustomsProcedure('60')).toBe(true)
    })
  })

  describe('restriction scopes', () => {
    const rule = {
      scopes: [
        { countryIsoNumeric: 643, customsProcedureCode: 10, explanation: 'RU export' },
        { countryIsoNumeric: 860, customsProcedureCode: 40, explanation: 'UZ import' }
      ]
    }

    it('matches country and procedure filters against the same scope', () => {
      expect(matchesProhibitionScope(rule, 'export', 643)).toBe(true)
      expect(matchesProhibitionScope(rule, 'import', 860)).toBe(true)
      expect(matchesProhibitionScope(rule, 'export', 860)).toBe(false)
      expect(matchesProhibitionScope(rule, 'all', 'all')).toBe(true)
    })

    it('resolves bilateral routes for all supported families without fallback', () => {
      expect(getRestrictionRouteScopeKeys({
        theOtherCountryCode: 860,
        customsProcedureCode: 31
      })).toEqual(['643:10', '860:40'])
      expect(getRestrictionRouteScopeKeys({
        theOtherCountryCode: 860,
        customsProcedureCode: 60
      })).toEqual(['860:10', '643:40'])
      expect(getRestrictionRouteScopeKeys({ customsProcedureCode: 10 })).toEqual([])
    })

    it('returns distinct explanations only from active route scopes', () => {
      const routeRule = {
        scopes: [
          { countryIsoNumeric: 643, customsProcedureCode: 10, explanation: 'same' },
          { countryIsoNumeric: 860, customsProcedureCode: 40, explanation: 'same' },
          { countryIsoNumeric: 156, customsProcedureCode: 40, explanation: 'other' }
        ]
      }
      expect(getApplicableScopeExplanations(routeRule, {
        theOtherCountryCode: 860,
        customsProcedureCode: 10
      })).toEqual(['same'])
    })
  })
})
