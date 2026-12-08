// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

export const SwInheritanceFlag = 0x0080

/**
 * Common status values used across enums
 */
export const WStatusValues = Object.freeze({
  ApprovedWithExcise: 0x0230,
  ApprovedWithNotification: 0x0231,
  Duplicate2: 0x0232,
  MissingParcelNumber: 0x017B,
  EUR1000: 0x017C,
  Defect: 0x017D,

  // Obsolete duplicate status retained only for compatibility with historical persisted values.
  // Current workflows must not assign or add new behavior for this value; use Duplicate2 instead.
  Duplicate: 0x017E,
  MarkedByPartner: 0x01FF
})

/**
 * Enumeration for SW (Stop Word) check statuses
 * Lower word: stop word check status (0..65535)
 */
export const SWCheckStatus = Object.freeze({
  NotChecked: 0x0000,
  
  NoIssues: 0x0010,
  NoIssuesInherited: 0x0010 | SwInheritanceFlag,
  Approved: 0x0020,
  ApprovedInherited: 0x0020 | SwInheritanceFlag,
  ApprovedWithExcise: WStatusValues.ApprovedWithExcise,
  ApprovedWithNotification: WStatusValues.ApprovedWithNotification,
  Duplicate2: WStatusValues.Duplicate2,
  
  IssueStopWord: 0x0100,
  IssueStopWordInherited: 0x0100 | SwInheritanceFlag,
  MissingParcelNumber: WStatusValues.MissingParcelNumber,
  EUR1000: WStatusValues.EUR1000,
  Duplicate: WStatusValues.Duplicate,
  Defect: WStatusValues.Defect,
  MarkedByPartner: WStatusValues.MarkedByPartner
})

/**
 * Enumeration for FC (FEACN Code) check statuses
 * Upper word: FEACN code check status (0..65535)
 */
export const FCCheckStatus = Object.freeze({
  NotChecked: 0,
  
  NoIssues: 0x0010,
  ApprovedWithExcise: WStatusValues.ApprovedWithExcise,
  ApprovedWithNotification: WStatusValues.ApprovedWithNotification,
  Duplicate2: WStatusValues.Duplicate2,
  
  IssueFeacnCode: 0x0100,
  IssueNonexistingFeacn: 0x0101,
  IssueInvalidFeacnFormat: 0x0102,
  MissingParcelNumber: WStatusValues.MissingParcelNumber,
  EUR1000: WStatusValues.EUR1000,
  Duplicate: WStatusValues.Duplicate,
  Defect: WStatusValues.Defect,
  MarkedByPartner: WStatusValues.MarkedByPartner
})

/**
 * Russian names map for SWCheckStatus (excluding MarkedByPartner)
 */
const NotCheckedString = 'Не проверено'
const NoIssuesSwString = 'Ок стоп слова'
const ApprovedString = 'Согласовано'
const ApprovedWithExciseString = 'Согл. с акцизом'
const ApprovedWithNotificationString = 'Согл. с нотификацией'
const IssueStopWordString = 'Стоп слово'
const MissingParcelNumberString = 'Не указан номер посылки'
const EUR1000String = '>1000€'
const DuplicateString = 'Дубликат'
const DefectString = 'Брак'
const MarkedByPartnerString = 'Исключено партнёром'
const FlagString = '🔖 '


export const SWCheckStatusNames = Object.freeze({
  [SWCheckStatus.NotChecked]: NotCheckedString,
  [SWCheckStatus.NoIssues]: NoIssuesSwString,
  [SWCheckStatus.NoIssuesInherited]: FlagString + NoIssuesSwString,
  [SWCheckStatus.Approved]: ApprovedString,
  [SWCheckStatus.ApprovedInherited]: FlagString + ApprovedString,
  [SWCheckStatus.ApprovedWithExcise]: ApprovedWithExciseString,
  [SWCheckStatus.ApprovedWithNotification]: ApprovedWithNotificationString,
  [SWCheckStatus.Duplicate2]: DuplicateString,
  [SWCheckStatus.IssueStopWord]: IssueStopWordString,
  [SWCheckStatus.IssueStopWordInherited]: FlagString + IssueStopWordString,
  [SWCheckStatus.MissingParcelNumber]: MissingParcelNumberString,
  [SWCheckStatus.EUR1000]: EUR1000String
})

/**
 * Russian names map for FCCheckStatus (excluding MarkedByPartner)
 */
export const FCCheckStatusNames = Object.freeze({
  [FCCheckStatus.NotChecked]: NotCheckedString,
  [FCCheckStatus.NoIssues]: 'Ок ТН ВЭД',
  [FCCheckStatus.ApprovedWithExcise]: ApprovedWithExciseString,
  [FCCheckStatus.ApprovedWithNotification]: ApprovedWithNotificationString,
  [FCCheckStatus.Duplicate2]: DuplicateString,
  [FCCheckStatus.IssueFeacnCode]: 'Стоп ТН ВЭД',
  [FCCheckStatus.IssueNonexistingFeacn]: 'Нет ТН ВЭД',
  [FCCheckStatus.IssueInvalidFeacnFormat]: 'Формат ТН ВЭД',
  [FCCheckStatus.MissingParcelNumber]: MissingParcelNumberString,
  [FCCheckStatus.EUR1000]: EUR1000String
})

/**
 * Build selector options with the exceptional EUR1000 status shown last.
 * Numeric object keys are otherwise enumerated in ascending order.
 */
export function createCheckStatusFilterOptions(statusNames) {
  const eur1000Key = String(WStatusValues.EUR1000)
  const options = Object.entries(statusNames)
    .filter(([value]) => value !== eur1000Key)
    .map(([value, title]) => ({
      value: Number(value),
      title
    }))

  if (Object.prototype.hasOwnProperty.call(statusNames, eur1000Key)) {
    options.push({
      value: WStatusValues.EUR1000,
      title: statusNames[eur1000Key]
    })
  }

  return [
    { value: null, title: 'Все' },
    ...options
  ]
}

/**
 * Class representing a combined check status code,
 * assembled from FCCheckStatus (upper word) and SWCheckStatus (lower word).
 * This type provides helper methods for composing and parsing the code.
 */
export class CheckStatusCode {
  constructor(value) {
    if (typeof value === 'object' && value !== null) {
      // Constructor with FC and SW components
      this._value = CheckStatusCode.compose(value.fc, value.sw)
    } else {
      // Constructor with integer value
      this._value = Number(value) || 0
    }
  }

  /**
   * Gets the integer value of the combined status code
   */
  get value() {
    return this._value
  }

  /**
   * Extract FC component from a combined value
   */
  static getFC(value) {
    return ((value >> 16) & 0xFFFF)
  }

  /**
   * Extract FC component as enum value from a combined value
   */
  static getFCe(value) {
    return CheckStatusCode.getFC(value)
  }

  /**
   * Gets the FC component of this status code
   */
  get fc() {
    return CheckStatusCode.getFCe(this._value)
  }

  /**
   * Extract SW component from a combined value
   */
  static getSW(value) {
    return value & 0xFFFF
  }

  /**
   * Extract SW component as enum value from a combined value
   */
  static getSWe(value) {
    return CheckStatusCode.getSW(value)
  }

  /**
   * Gets the SW component of this status code
   */
  get sw() {
    return CheckStatusCode.getSWe(this._value)
  }

  /**
   * Check if the combined status has issues
   */
  static hasIssues(value) {
    return (CheckStatusCode.getFC(value) & 0x0100) !== 0 || 
           (CheckStatusCode.getSW(value) & 0x0100) !== 0
  }

  /**
   * Check if the combined status is Duplicate
   */
  static isDuplicate(value) {
    const fc = CheckStatusCode.getFC(value)
    const sw = CheckStatusCode.getSW(value)
    // The Duplicate branch only recognizes historical persisted values; active workflows use Duplicate2.
    return (fc === FCCheckStatus.Duplicate && sw === SWCheckStatus.Duplicate) ||
           (fc === FCCheckStatus.Duplicate2 && sw === SWCheckStatus.Duplicate2)
  }

  /**
   * Check if the combined status is Defect
   */
  static isDefect(value) {
    return CheckStatusCode.getFC(value) === FCCheckStatus.Defect && 
           CheckStatusCode.getSW(value) === SWCheckStatus.Defect
  }

  /**
   * Check if the combined status has no parcel number
   */
  static isMissingParcelNumber(value) {
    return value === CheckStatusCode.MissingParcelNumber.value
  }

  /**
   * Check if the combined status is EUR1000
   */
  static isEUR1000(value) {
    return CheckStatusCode.getFC(value) === FCCheckStatus.EUR1000 &&
           CheckStatusCode.getSW(value) === SWCheckStatus.EUR1000
  }

  /**
   * Check if the combined status is MarkedByPartner
   */
  static isMarkedByPartner(value) {
    return CheckStatusCode.getFC(value) === FCCheckStatus.MarkedByPartner &&
           CheckStatusCode.getSW(value) === SWCheckStatus.MarkedByPartner
  }

  static isInheritedSw(value) {
    return (CheckStatusCode.getSW(value) & SwInheritanceFlag) !== 0
  }
  
  /**
   * Compose FC and SW components into a single integer
   */
  static compose(fc, sw) {
    return ((fc << 16) | sw) >>> 0 // Use unsigned right shift to ensure positive result
  }

  /**
   * Create CheckStatusCode from FC and SW parts
   */
  static fromParts(fc, sw) {
    return new CheckStatusCode({ fc, sw })
  }

  /**
   * Create CheckStatusCode from integer value
   */
  static fromInt(value) {
    return new CheckStatusCode(value)
  }

  /**
   * Convert to integer value
   */
  toInt() {
    return this._value
  }

  /**
   * String representation
   */
  toString(wFlag = false) {
    // Special cases for combined statuses
    if (this.fc === FCCheckStatus.NotChecked && this.sw === SWCheckStatus.NotChecked) {
      return NotCheckedString
    }
    if (this.fc === FCCheckStatus.ApprovedWithExcise && this.sw === SWCheckStatus.ApprovedWithExcise) {
      return ApprovedWithExciseString
    }

    if (this.fc === FCCheckStatus.ApprovedWithNotification && this.sw === SWCheckStatus.ApprovedWithNotification) {
      return ApprovedWithNotificationString
    }

    if (CheckStatusCode.isMissingParcelNumber(this._value)) {
      return MissingParcelNumberString
    }

    if (CheckStatusCode.isEUR1000(this._value)) {
      return EUR1000String
    }

    if (this.fc === FCCheckStatus.Duplicate && this.sw === SWCheckStatus.Duplicate) {
      return DuplicateString
    }

    if (this.fc === FCCheckStatus.Duplicate2 && this.sw === SWCheckStatus.Duplicate2) {
      return DuplicateString
    }

    if (this.fc === FCCheckStatus.Defect && this.sw === SWCheckStatus.Defect) {
      return DefectString
    }

    if (this.fc === FCCheckStatus.MarkedByPartner && this.sw === SWCheckStatus.MarkedByPartner) {
      return MarkedByPartnerString
    }

    // SW status strings
    const swStrings1 = Object.assign(
      {}, 
      SWCheckStatusNames, 
      {        
        [SWCheckStatus.NotChecked]: '',
      })

    const swStrings2 = Object.assign(
      {}, 
      SWCheckStatusNames, 
      {        
        [SWCheckStatus.NotChecked]: '',
        [SWCheckStatus.NoIssuesInherited]: NoIssuesSwString,
        [SWCheckStatus.ApprovedInherited]: ApprovedString,
        [SWCheckStatus.IssueStopWordInherited]: IssueStopWordString
      })

    const fcStrings = Object.assign(
      {}, 
      FCCheckStatusNames, 
      { 
        [FCCheckStatus.NotChecked]: ''
      }
    )

    const swString = (wFlag ? swStrings1[this.sw] : swStrings2[this.sw]) || ''
    const fcString = fcStrings[this.fc] || ''

    // Combine non-empty strings with comma
    const parts = [swString, fcString].filter(str => str !== '')
    return parts.length > 0
      ? parts.join(', ')
      : `Статус 0x${(this._value >>> 0).toString(16).toUpperCase().padStart(8, '0')}`
  }

  /**
   * Check equality with another CheckStatusCode
   */
  equals(other) {
    if (!(other instanceof CheckStatusCode)) {
      return false
    }
    return this._value === other._value
  }

  /**
   * Return new combined status with replaced FC component,
   * SW component is preserved
   */
  static withFC(old, newFc) {
    const oldCode = old instanceof CheckStatusCode ? old : new CheckStatusCode(old)
    return CheckStatusCode.fromParts(newFc, oldCode.sw)
  }

  /**
   * Return new combined status with replaced SW component,
   * FC component is preserved
   */
  static withSW(old, newSw) {
    const oldCode = old instanceof CheckStatusCode ? old : new CheckStatusCode(old)
    return CheckStatusCode.fromParts(oldCode.fc, newSw)
  }

  // Predefined constants
  static get NotChecked() {
    return CheckStatusCode.fromParts(FCCheckStatus.NotChecked, SWCheckStatus.NotChecked)
  }

  static get MissingParcelNumber() {
    return CheckStatusCode.fromParts(FCCheckStatus.MissingParcelNumber, SWCheckStatus.MissingParcelNumber)
  }

  static get NoIssues() {
    return CheckStatusCode.fromParts(FCCheckStatus.NoIssues, SWCheckStatus.NoIssues)
  }

  static get ApprovedWithExcise() {
    return CheckStatusCode.fromParts(FCCheckStatus.ApprovedWithExcise, SWCheckStatus.ApprovedWithExcise)
  }

  static get ApprovedWithNotification() {
    return CheckStatusCode.fromParts(FCCheckStatus.ApprovedWithNotification, SWCheckStatus.ApprovedWithNotification)
  }

  static get Duplicate() {
    return CheckStatusCode.fromParts(FCCheckStatus.Duplicate, SWCheckStatus.Duplicate)
  }

  static get Duplicate2() {
    return CheckStatusCode.fromParts(FCCheckStatus.Duplicate2, SWCheckStatus.Duplicate2)
  }

  static get Defect() {
    return CheckStatusCode.fromParts(FCCheckStatus.Defect, SWCheckStatus.Defect)
  }

  static get EUR1000() {
    return CheckStatusCode.fromParts(FCCheckStatus.EUR1000, SWCheckStatus.EUR1000)
  }

  static get MarkedByPartner() {
    return CheckStatusCode.fromParts(FCCheckStatus.MarkedByPartner, SWCheckStatus.MarkedByPartner)
  }
}

/**
 * Helper class for working with combined statuses.
 * Contains constructors and mappers between legacy values and new representation.
 */
export class CheckStatusHelper {
  /**
   * Compose integer value of combined status
   */
  static compose(fc, sw) {
    return CheckStatusCode.compose(fc, sw)
  }

  /**
   * Decompose integer value into components
   */
  static decompose(combined) {
    const s = CheckStatusCode.fromInt(combined)
    return {
      fc: s.fc,
      sw: s.sw
    }
  }

  /**
   * Check if a combined status has issues
   */
  static hasIssues(combined) {
    return CheckStatusCode.hasIssues(combined)
  }

  /**
   * Create a CheckStatusCode from parts
   */
  static fromParts(fc, sw) {
    return CheckStatusCode.fromParts(fc, sw)
  }

  /**
   * Create a CheckStatusCode from integer
   */
  static fromInt(value) {
    return CheckStatusCode.fromInt(value)
  }
}

// Export default for convenience
export default CheckStatusCode
