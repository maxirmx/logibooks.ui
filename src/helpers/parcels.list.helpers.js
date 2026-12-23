// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

/**
 * Helper functions for parcels list functionality shared between WBR and Ozon components
 */

import { isReexportCustomsProcedure, isReimportCustomsProcedure } from '@/helpers/customs.procedure.helpers.js'
import { CheckStatusCode } from '@/helpers/check.status.code.js'
import { hasPassportCheckIssues } from '@/helpers/passport.check.status.helpers.js'
import { preloadFeacnInfo, getCachedFeacnInfo } from '@/helpers/feacn.info.helpers.js'
import { formatDate } from '@/helpers/date.formatters.js'
import { buildParcelEditLocation } from '@/helpers/parcel.navigation.helpers.js'
import { REMOVED_PARCEL_FILTER_MESSAGE } from '@/helpers/parcel.filters.js'
import { reportError } from '@/helpers/error.helpers.js'

import { useAlertStore } from '@/stores/alert.store.js'

function unrefValue(value) {
  return value && typeof value === 'object' && 'value' in value ? value.value : value
}

/**
 * Navigates to edit parcel page
 * @param {Object} router - Vue router instance
 * @param {Object} item - The parcel item
 * @param {string} routeName - The route name to navigate to
 * @param {Object} queryParams - Query parameters to pass
 */
export function navigateToEditParcel(router, item, routeName, queryParams = {}) {
  const { registerId, mode, returnUrl, boxId, ...otherQueryParams } = queryParams

  router.push(
    buildParcelEditLocation({
      routeName,
      registerId,
      parcelId: item.id,
      mode,
      returnUrl,
      boxId,
      query: otherQueryParams
    })
  )
}

/**
 * Checks whether the current user can follow the shared parcel edit route.
 *
 * The parcel edit route uses the same permission as Scanjob monitor parcel
 * cells: `authStore.hasLogistRole`. This helper accepts either a Pinia setup
 * store where computed values are unwrapped, or a mocked/storeToRefs-style
 * object where `hasLogistRole` is a ref.
 *
 * @param {Object|null|undefined} authStore - Auth store or auth-store-like test double.
 * @returns {boolean} True when parcel edit cell navigation should be enabled.
 */
export function hasParcelEditRouteAccess(authStore) {
  return Boolean(unrefValue(authStore?.hasLogistRole))
}

/**
 * Builds the class string for a parcel-edit clickable cell.
 *
 * The `clickable-cell` cursor class is appended only for users who can follow
 * the parcel edit route. This mirrors Scanjob monitor cursor behavior; loading
 * and disabled states are still controlled through ClickableCell's `disabled`
 * prop.
 *
 * @param {boolean|Object} canAccess - Boolean or ref-like value for edit-route access.
 * @param {string} [baseClass=''] - Existing cell classes to preserve.
 * @returns {string} Space-separated class list for ClickableCell.
 */
export function buildParcelEditCellClass(canAccess, baseClass = '') {
  return [String(baseClass || '').trim(), unrefValue(canAccess) ? 'clickable-cell' : '']
    .filter(Boolean)
    .join(' ')
}

/**
 * Validates a parcel against Stopwords or FEACN codes
 * @param {Object} item - The parcel item
 * @param {Object} parcelsStore - The parcels store instance
 * @param {Function} loadOrdersFn - Function to reload orders
 * @param {boolean} sw - Whether to validate against Stopwords (true) or FEACN (false)
 * @returns {Promise<void>}
 */
export async function validateParcelData(item, parcelsStore, loadOrdersFn, sw) {
  const alertStore = useAlertStore()
  let succeeded = false
  try {
    await parcelsStore.validate(item.id, sw)
    succeeded = true
  } catch (error) {
    parcelsStore.error =
      error?.response?.data?.message || 'Ошибка при проверке информации о посылке'
    alertStore.error(parcelsStore.error)
  } finally {
    try {
      await loadOrdersFn?.()
    } catch (refreshError) {
      alertStore.error(refreshError, { fallback: 'Не удалось обновить список посылок' })
      succeeded = false
    }
  }
  return succeeded
}

/**
 * Returns CSS class props for table rows based on check and passport check statuses
 * @param {Object} data - Table row data containing item
 * @param {boolean} showPassportVerification - Whether passport verification is visible
 * @returns {Object} Props object with CSS class
 */
export function getRowPropsForParcel(data, showPassportVerification = false) {
  const hasIssues =
    CheckStatusCode.hasIssues(data.item.checkStatus) ||
    (showPassportVerification && hasPassportCheckIssues(data.item.passportCheckStatus))

  return { class: hasIssues ? 'parcel-has-issues' : '' }
}

export function previousDocumentHeaders(customsProcedureCode) {
  if (isReexportCustomsProcedure(customsProcedureCode)) {
    return [
      { title: 'Комментарий', key: 'previousDo1Number', sortable: true, align: 'center', width: '300px' }
    ]
  }
  if (!isReimportCustomsProcedure(customsProcedureCode)) return []
  return [
    { title: 'Комментарий', key: 'previousDTagComment', sortable: true, align: 'center', width: '170px' }
  ]
}

/**
 * Filters headers that need generic templates (excludes special template headers)
 * @param {Array} headers - Array of table headers
 * @returns {Array} Filtered headers array
 */
export function filterGenericTemplateHeadersForParcel(headers) {
  const excluded = new Set([
    'productLink',
    'previousDo1Number',
    'statusId',
    'checkStatus',
    'countryCode',
    'senderCountryCode',
    'tradingCountryCode',
    'feacnLookup',
    'tnVed',
    'postingNumber',
    'shk',
    'weightKg',
    'unitPrice',
    'customsFee',
    'customsDuty',
    'quantity',
    'passport',
    'passportNumber',
    'frozenOrder'
  ])

  return headers.filter((h) => !h.key.startsWith('actions') && !excluded.has(h.key))
}

export function formatPassport(item) {
  const parts = [item?.passportSeries, item?.passportNumber]
  if (item?.passportIssuedBy || item?.passportIssueDate) {
    parts.push('выдан')
    if (item.passportIssuedBy) parts.push(item.passportIssuedBy)
    if (item.passportIssueDate) parts.push(formatDate(item.passportIssueDate))
  }
  return parts.filter(Boolean).join(' ')
}

export { formatCustomsCharge } from '@/helpers/customs.charges.helpers.js'

/**
 * Returns sort direction for frozen order column based on the effective primary sort.
 * @param {Array<{key: string, order: 'asc'|'desc'}>} sortBy - Current sort state.
 * @returns {'asc'|'desc'|null} Sort direction for frozenOrder or null when the first sort is not frozenOrder.
 */
export function getFrozenOrderSortDir(sortBy) {
  const entry = sortBy?.[0]
  return entry?.key === 'frozenOrder' ? entry.order : null
}

/**
 * Generates register display name based on deal number or filename
 * @param {string} dealNumber - Register deal number
 * @param {string} fileName - Register file name
 * @returns {string} Formatted register name
 */
export function generateRegisterName(dealNumber, fileName) {
  if (dealNumber && String(dealNumber).trim() !== '') {
    return `Реестр для сделки ${dealNumber}`
  } else {
    return 'Реестр для сделки без номера (файл: ' + fileName + ')'
  }
}

/**
 * Helper function to get FEACN codes for keyword IDs
 * @param {Array<number>} keywordIds - Array of keyword IDs
 * @param {Object} keyWordsStore - The keywords store instance
 * @returns {Array<string>} Array of FEACN codes sorted as 10-digit integers
 */
export function getFeacnCodesForKeywords(keywordIds, keyWordsStore) {
  if (!keywordIds || !Array.isArray(keywordIds) || keywordIds.length === 0) {
    return []
  }

  return keywordIds
    .reduce((acc, id) => {
      const keyword = keyWordsStore.keyWords.find((kw) => kw.id === id)
      if (keyword && Array.isArray(keyword.feacnCodes)) {
        acc.push(...keyword.feacnCodes)
      }
      return acc
    }, [])
    .filter((code) => code !== null && code !== '')
    .sort((a, b) => {
      const numA = parseInt(a, 10)
      const numB = parseInt(b, 10)
      return numA - numB
    })
}

/**
 * Helper function to get keyword/FEACN code pairs
 * @param {Array<number>} keywordIds - Array of keyword IDs
 * @param {Object} keyWordsStore - The keywords store instance
 * @returns {Array<Object>} Array of objects { id, word, feacnCode }
 */
export function getKeywordFeacnPairs(keywordIds, keyWordsStore) {
  if (!keywordIds || !Array.isArray(keywordIds) || keywordIds.length === 0) {
    return []
  }

  return keywordIds
    .flatMap((id) => {
      const keyword = keyWordsStore.keyWords.find((kw) => kw.id === id)
      if (keyword && Array.isArray(keyword.feacnCodes)) {
        return keyword.feacnCodes
          .filter((code) => code !== null && code !== '')
          .map((code) => ({ id: `${id}-${code}`, word: keyword.word, feacnCode: code }))
      }
      return []
    })
    .sort((a, b) => {
      const numA = parseInt(a.feacnCode, 10)
      const numB = parseInt(b.feacnCode, 10)
      return numA - numB
    })
}

/**
 * Helper function to get CSS class for FEACN code item based on match status
 * @param {string} feacnCode - The FEACN code to check
 * @param {string} tnVed - The current TN VED code
 * @param {Array<string>} allFeacnCodes - All FEACN codes for this item
 * @returns {string} CSS class name
 */
export function getFeacnCodeItemClass(feacnCode, tnVed, allFeacnCodes) {
  if (!allFeacnCodes || allFeacnCodes.length === 0) {
    return 'feacn-code-item'
  }

  const matchType = getMatchType(feacnCode, tnVed)

  switch (matchType) {
    case 'exact':
      return 'feacn-code-item clickable matched'
    case 'weak':
      return 'feacn-code-item clickable matched-weak'
    default:
      return 'feacn-code-item clickable unmatched'
  }
}

/**
 * Helper to build class for a specially highlighted matching FEACN code (matchingFC)
 * Adds global highlight class while preserving original match classification.
 * @param {string} feacnCode - FEACN code value
 * @param {string} tnVed - Current TN VED code
 * @param {Array<string>} allFeacnCodes - All FEACN codes for the item
 * @returns {string} CSS class list
 */
export function getMatchingFeacnCodeItemClass(feacnCode, tnVed, allFeacnCodes) {
  const base = getFeacnCodeItemClass(feacnCode, tnVed, allFeacnCodes)
  // Ensure clickable remains if present; add distinctive matching-feacn-code-item class
  return base + ' matching-feacn-code-item'
}

/**
 * Helper function to get CSS class for TN VED cell based on FEACN codes
 * @param {string} tnVed - The current TN VED code
 * @param {Array<string>} feacnCodes - Array of FEACN codes
 * @returns {Promise<string>} CSS class name
 */
export async function getTnVedCellClass(tnVed, feacnCodes, matchingFC) {
  // Treat matchingFC as part of the feacnCodes set if provided (avoid duplicates)
  const allCodes = Array.isArray(feacnCodes) ? [...feacnCodes] : []
  if (matchingFC && !allCodes.includes(matchingFC)) {
    allCodes.push(matchingFC)
  }
  // Check if tnVed code was not found in globalFeacnInfo
  if (tnVed) {
    let cachedInfo = getCachedFeacnInfo(tnVed)

    // If not found in cache, load it first
    if (cachedInfo == null) {
      await preloadFeacnInfo([tnVed])
      cachedInfo = getCachedFeacnInfo(tnVed)
    }

    if (!cachedInfo || cachedInfo.found === false) {
      return 'tnved-cell not-exists'
    }
  }

  if (!allCodes || allCodes.length === 0) {
    return 'tnved-cell orphan'
  }

  // Check for exact match first (include matchingFC override)
  if (tnVed && allCodes.includes(tnVed)) {
    return 'tnved-cell matched'
  }

  // Check for weak match using getMatchType helper
  const hasWeakMatch = tnVed && allCodes.some((code) => getMatchType(code, tnVed) === 'weak')

  return hasWeakMatch ? 'tnved-cell matched-weak' : 'tnved-cell unmatched'
}

/**
 * Helper function to check if a code is exactly matched or weakly matched
 * @param {string} code - The code to check
 * @param {string} tnVed - The current TN VED code
 * @returns {string} 'exact', 'weak', or 'none'
 */
export function getMatchType(code, tnVed) {
  if (!code || !tnVed) {
    return 'none'
  }

  if (code === tnVed) {
    return 'exact'
  }

  if (code.substring(0, 6) === tnVed.substring(0, 6)) {
    return 'weak'
  }

  return 'none'
}

/**
 * Loads parcels for a register with FEACN info preloading
 * @param {number} registerId - The register ID
 * @param {Object} parcelsStore - The parcels store instance
 * @param {Object} isComponentMounted - Ref indicating if component is mounted
 * @param {Object} alertStore - The alert store instance for error reporting
 * @param {Object} options - Loading options forwarded to parcelsStore.getAll
 * @returns {Promise<void>}
 */
export async function loadParcels(
  registerId,
  parcelsStore,
  isComponentMounted,
  alertStore,
  { throwOnError = false, ...options } = {}
) {
  if (isComponentMounted.value) {
    try {
      // Get data without updating the reactive store yet
      const safeOptions = { ...options }
      delete safeOptions.updateStore
      const response = await parcelsStore.getAll(registerId, {
        ...safeOptions,
        updateStore: false
      })
      if (!isComponentMounted.value || parcelsStore.isCurrentListResponse?.(response) === false) return false
      if (response?.parcelFilterRemoved && isComponentMounted.value) alertStore.warning(REMOVED_PARCEL_FILTER_MESSAGE)

      if (response && response.items && response.items.length > 0) {
        const tnvedCodes = response.items
          .map((parcel) => parcel.tnVed)
          .filter((tnved) => tnved && tnved.trim() !== '')

        if (tnvedCodes.length > 0) {
          try {
            await preloadFeacnInfo(tnvedCodes)
          } catch (error) {
            if (isComponentMounted.value && parcelsStore.isCurrentListResponse?.(response) !== false) {
              alertStore?.error(error, {
                fallback: 'Не удалось загрузить информацию о кодах ТН ВЭД'
              })
            } else {
              // FEACN metadata belongs to a superseded parcel page.
              reportError(error, { context: 'Parcel FEACN preload failed after replacement' })
            }
          }
        }
      }

      // Now update the reactive store - watchers will fire with FEACN data ready
      if (!isComponentMounted.value || parcelsStore.isCurrentListResponse?.(response) === false) return false
      parcelsStore.updateItems(response)
      return true
    } catch (error) {
      if (throwOnError) throw error
      if (isComponentMounted.value && parcelsStore.isCurrentListFailure?.(error) !== false) {
        const status = error?.status ?? error?.response?.status
        if (!status || status >= 500) reportError(error, { context: 'Parcel list load failed' })
        alertStore?.error(error, { fallback: 'Не удалось загрузить список посылок' })
      } else {
        // The rejected request belongs to a disposed page or was superseded by a newer read.
        reportError(error, { context: 'Parcel list load failed after replacement' })
      }
      return false
    }
  }
  return false
}
