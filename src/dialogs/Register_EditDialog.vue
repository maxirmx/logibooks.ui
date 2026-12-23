<script setup>
// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import FieldError from '@/components/FieldError.vue'
import PageAlertRegion from '@/components/PageAlertRegion.vue'
import { focusFirstInvalidField } from '@/helpers/form.validation.helpers.js'
import { getErrorMessage, getServerFieldErrors, reportFormError } from '@/helpers/error.helpers.js'
import router from '@/router'
import { Form, Field } from 'vee-validate'
import * as Yup from 'yup'
import { storeToRefs } from 'pinia'
import { watch, ref, computed, onMounted, onUnmounted, unref } from 'vue'
import { useRegistersStore } from '@/stores/registers.store.js'
import { useAuthStore } from '@/stores/auth.store.js'
import { useCountriesStore } from '@/stores/countries.store.js'
import { useCompaniesStore } from '@/stores/companies.store.js'
import { useAirportsStore } from '@/stores/airports.store.js'
import { useWarehousesStore } from '@/stores/warehouses.store.js'
import { useRegisterStatusesStore } from '@/stores/register.statuses.store.js'
import {
  WBR_COMPANY_ID,
  WBRN_REGISTER_ID,
  GTC_COMPANY_ID,
  OZON_COMPANY_ID
} from '@/helpers/company.constants.js'
import { getCompanyDisplayName } from '@/helpers/register.display.helpers.js'
import ActionButton from '@/components/ActionButton.vue'
import ActionDialog from '@/l2/ActionDialog.vue'
import RegisterSplitDialogs from '@/l2/RegisterSplitDialogs.vue'
import ErrorDialog from '@/l2/ErrorDialog.vue'
import RegisterCurrencySelectionDialog from '@/l2/RegisterCurrencySelectionDialog.vue'
import { useActionDialog } from '@/composables/useActionDialog.js'
import { useAlertStore } from '@/stores/alert.store.js'
import { useAppConfirm } from '@/composables/useAppConfirm.js'
import { useRegisterRestrictionChangeConfirmation } from '@/composables/useRegisterRestrictionChangeConfirmation.js'
import AirportSelectField from '@/components/AirportSelectField.vue'
import { OP_MODE_PAPERWORK, getRegisterNouns } from '@/helpers/op.mode.js'
import { formatDate, formatTime } from '@/helpers/date.formatters.js'
import { formatWeight } from '@/helpers/number.formatters.js'
import {
  CUSTOMS_PROCEDURE_RETURN,
  isImportCustomsProcedure,
  isReimportCustomsProcedure
} from '@/helpers/customs.procedure.helpers.js'
import RegisterStatusSelect from '@/components/RegisterStatusSelect.vue'
import { saveUploadedRegisters, getRegisterUploadDraft, clearRegisterUploadDraft } from '@/helpers/register.upload.recovery.js'

const DEFAULT_OTHER_COUNTRY_CODE = 860 // UZ
const DEFAULT_TRANSPORTATION_TYPE_NAME = 'Авто'
const DEFAULT_INCOTERMS_CODE = 2 // CPT

const props = defineProps({
  id: { type: Number, required: false },
  create: { type: Boolean, default: false },
  mode: { type: String, default: OP_MODE_PAPERWORK },
  returnUrl: { type: String, default: null }
})

const alertStore = useAlertStore()

const authStore = useAuthStore()
const registersStore = useRegistersStore()
const { item, uploadFile, ops } = storeToRefs(registersStore)

const countriesStore = useCountriesStore()
const { countries } = storeToRefs(countriesStore)

const companiesStore = useCompaniesStore()
const { companies } = storeToRefs(companiesStore)

const airportsStore = useAirportsStore()
const { airports } = storeToRefs(airportsStore)

const warehousesStore = useWarehousesStore()
const { warehouses } = storeToRefs(warehousesStore)

const registerStatusesStore = useRegisterStatusesStore()

const returnUrl = computed(() => {
  if (props.returnUrl) return props.returnUrl
  return props.mode ? `/registers?mode=${props.mode}` : '/registers'
})

const registerNouns = computed(() => getRegisterNouns(props.mode))

const { actionDialogState, showActionDialog, hideActionDialog } = useActionDialog()

// Error dialog state
const errorDialogState = ref({
  show: false,
  title: '',
  message: '',
  missingHeaders: [],
  missingColumns: []
})

const currencySelectionDialogState = ref({
  show: false,
  currencies: []
})
let resolveCurrencySelection = null
const splitSummary = ref(null)

function hideErrorDialog() {
  errorDialogState.value.show = false
}

function requestCurrencySelection(currencies) {
  hideActionDialog()
  currencySelectionDialogState.value = {
    show: true,
    currencies: [...currencies]
  }

  return new Promise((resolve) => {
    resolveCurrencySelection = resolve
  })
}

function finishCurrencySelection(currency) {
  currencySelectionDialogState.value.show = false
  const resolve = resolveCurrencySelection
  resolveCurrencySelection = null
  resolve?.(currency)
}

function selectCurrency(currency) {
  finishCurrencySelection(currency)
}

function cancelCurrencySelection() {
  finishCurrencySelection(null)
}

// Id = 1 --> Code = 10 (Экспорт)
const isExport = ref(true)
const isRe = ref(false)
const restorePreviousData = ref(true)
const autoSplit = ref(true)
const procedureCodeLoaded = ref(false)
const isComponentMounted = ref(true)
const isInitializing = ref(true)
const registerLoadFailed = ref(false)
const isSubmitting = ref(false)
const checkForDuplicates = ref(true)
const originalCustomsProcedureCode = ref(null)
const isLoadReportExpanded = ref(false)
const isAdditionalInfoExpanded = ref(false)
const isAltaExpanded = ref(false)
const isWarehouseArrivalDateEdited = ref(false)
const isRealWeightEdited = ref(false)
const isRegisterStatusEdited = ref(false)
const readOnly = computed(() => {
  if (props.create) return false
  const selectedStatus = isRegisterStatusEdited.value
    ? registerStatusesStore.getStatusById(item.value?.statusId)
    : null
  return (selectedStatus?.readOnly ?? item.value?.readOnly) === true
})
// Status and save permissions belong to the saved register, even while previewing a new lock.
const canChangeStatus = computed(
  () => props.create || item.value?.readOnly !== true || unref(authStore.isShiftLeadPlus)
)

const airportOptions = computed(() => (Array.isArray(airports.value) ? airports.value : []))
const selectedCustomsProcedureCode = computed(() =>
  parseNumber(item.value?.customsProcedureCode, null)
)
const isReimport = computed(() => isReimportCustomsProcedure(selectedCustomsProcedureCode.value))
const selectedWarehouseId = computed(() => parseNumber(item.value?.warehouseId, 0))
const isReturnProcedureSelected = computed(() =>
  isReturnProcedureCode(selectedCustomsProcedureCode.value)
)
const hasEffectiveWarehouse = computed(() => selectedWarehouseId.value > 0)
const shouldShowEditDuplicateCheck = computed(() =>
  hasProcedureChangedToNonReturn(selectedCustomsProcedureCode.value)
)
const warehouseOptions = computed(() => {
  const available = Array.isArray(warehouses.value) ? warehouses.value : []
  return isReturnProcedureSelected.value ? available : [{ id: 0, name: 'Не задано' }, ...available]
})
const isWbrNRegister = computed(() => item.value?.registerType === WBRN_REGISTER_ID)
const isWbrRegister = computed(() => item.value?.registerType === WBR_COMPANY_ID)
const isOzonRegister = computed(() => item.value?.registerType === OZON_COMPANY_ID)
const isWarehouseCapableRegister = computed(
  () => isWbrRegister.value || isWbrNRegister.value || isOzonRegister.value
)
const isGtcRegister = computed(() => item.value?.registerType === GTC_COMPANY_ID)
const selectedCustomsProcedure = computed(() => {
  const procedureCode = selectedCustomsProcedureCode.value
  return (
    ops.value?.customsProcedures?.find((procedure) => Number(procedure.value) === procedureCode) ||
    null
  )
})
const fixedCompanyId = computed(() => {
  if (isOzonRegister.value && selectedCustomsProcedure.value?.isGtc) {
    return GTC_COMPANY_ID
  }
  if (isWbrNRegister.value) {
    return WBR_COMPANY_ID
  }
  return item.value?.registerType || null
})
const loadReport = computed(() => item.value?.loadReport ?? null)
const canViewLoadReport = computed(() =>
  Boolean(unref(authStore.isAdmin) || unref(authStore.isShiftLead))
)
const hasLoadReport = computed(() => canViewLoadReport.value && Boolean(loadReport.value))
const loadReportToggleIcon = computed(() =>
  isLoadReportExpanded.value ? 'fa-solid fa-angles-up' : 'fa-solid fa-angles-down'
)
const loadReportToggleTooltip = computed(() =>
  isLoadReportExpanded.value ? 'Скрыть отчет загрузки' : 'Показать отчет загрузки'
)
const additionalInfoToggleIcon = computed(() =>
  isAdditionalInfoExpanded.value ? 'fa-solid fa-angles-up' : 'fa-solid fa-angles-down'
)
const additionalInfoToggleTooltip = computed(() =>
  isAdditionalInfoExpanded.value
    ? 'Скрыть дополнительную информацию для 1С'
    : 'Показать дополнительную информацию для 1С'
)
const altaDatabaseNames = computed(() => ops.value?.altaDatabaseNames ?? [])
const unavailableAltaDatabaseName = computed(() => {
  const saved = item.value?.altaDatabaseName
  return saved && !altaDatabaseNames.value.includes(saved) ? saved : null
})
const uploadDateDisplay = computed(() => formatDate(item.value?.date))
const realWeightValidationMessage =
  'Фактический вес к оформлению должен быть больше 0. Если взвешивание не проводилось, оставьте поле пустым.'

watch(
  () => item.value?.warehouseArrivalDate,
  () => {
    isWarehouseArrivalDateEdited.value = false
  }
)

watch(
  () => item.value?.realWeightKg,
  () => {
    isRealWeightEdited.value = false
  }
)

function formatWarehouseArrivalDateInputValue(fieldValue) {
  if (
    !isWarehouseArrivalDateEdited.value &&
    (fieldValue === null || fieldValue === undefined || fieldValue === '')
  ) {
    return formatDateInputValue(item.value?.warehouseArrivalDate)
  }

  return formatDateInputValue(fieldValue)
}

function formatDateInputValue(value) {
  if (value === null || value === undefined || value === '') return ''
  const trimmed = String(value).trim()
  if (!trimmed) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed

  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return ''

  const year = parsed.getFullYear()
  const month = String(parsed.getMonth() + 1).padStart(2, '0')
  const day = String(parsed.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function handleWarehouseArrivalDateInput(event, handleChange) {
  isWarehouseArrivalDateEdited.value = true
  handleChange(event.target.value || null)
}

function getRealWeightFieldValue(fieldValue) {
  if (
    !isRealWeightEdited.value &&
    (fieldValue === null || fieldValue === undefined || fieldValue === '')
  ) {
    return item.value?.realWeightKg ?? null
  }

  return fieldValue
}

function formatRealWeightInputValue(fieldValue) {
  const value = getRealWeightFieldValue(fieldValue)
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') return String(value)
  return normalizeDecimalSeparator(value)
}

function handleRealWeightInput(event, handleChange) {
  isRealWeightEdited.value = true
  const value = event.target.value === '' ? null : normalizeDecimalSeparator(event.target.value)
  if (value !== null) {
    event.target.value = value
  }
  handleChange(value)
}

function normalizeDecimalSeparator(value) {
  return String(value).replace(/,/g, '.')
}

function ensureDefaultOtherCountry() {
  if (!item.value) return
  const countryCode = item.value.theOtherCountryCode
  if (countryCode === null || countryCode === undefined || countryCode === '') {
    item.value.theOtherCountryCode = DEFAULT_OTHER_COUNTRY_CODE
  }
}

function getDefaultRegisterStatusId() {
  const procedureCode = getCustomsProcedureCodeOrDefault(item.value?.customsProcedureCode)
  const procedure = ops.value?.customsProcedures?.find(
    (candidate) => parseNumber(candidate?.value, null) === procedureCode
  )
  return parseNumber(procedure?.initialRegisterStatusId, null)
}

function ensureDefaultRegisterStatus({ force = false } = {}) {
  if (!props.create || !item.value) return
  const statusId = item.value.statusId
  if (force || statusId === null || statusId === undefined || statusId === '') {
    item.value.statusId = getDefaultRegisterStatusId()
  }
}

function isMissingCustomsProcedureCode(value) {
  const procedureCode = parseNumber(value, null)
  return procedureCode === null || procedureCode === 0
}

function getDefaultCustomsProcedureCode() {
  return parseNumber(filteredCustomsProcedures.value[0]?.value, null)
}

function getCustomsProcedureCodeOrDefault(value) {
  const procedureCode = parseNumber(value, null)
  return isMissingCustomsProcedureCode(procedureCode)
    ? getDefaultCustomsProcedureCode()
    : procedureCode
}

function ensureDefaultCustomsProcedure() {
  if (!item.value || !isMissingCustomsProcedureCode(item.value.customsProcedureCode)) return
  const defaultProcedureCode = getDefaultCustomsProcedureCode()
  if (defaultProcedureCode !== null) {
    item.value.customsProcedureCode = defaultProcedureCode
  }
}

function ensureDefaultIncoterms() {
  if (!item.value) return
  const currentValue = parseNumber(item.value.incotermsCode, null)
  if (currentValue === null) {
    item.value.incotermsCode = DEFAULT_INCOTERMS_CODE
  }
}

const filteredCustomsProcedures = computed(() => {
  const all = ops.value?.customsProcedures
  if (!Array.isArray(all)) return []
  const registerType = item.value?.registerType

  return all.filter((procedure) => {
    const procedureCode = parseNumber(procedure.value, null)
    if (procedureCode === null || procedureCode === 0) {
      return false
    }
    if (Array.isArray(procedure.allowedRegisterTypes)) {
      if (!procedure.allowedRegisterTypes.map(Number).includes(Number(registerType))) {
        return false
      }
    } else if (isGtcRegister.value ? procedure.isGtc !== true : procedure.isGtc === true) {
      return false
    }

    if (isReturnProcedureCode(procedure.value)) {
      return !props.create && hasEffectiveWarehouse.value
    }

    return true
  })
})

function getTransportationTypeByValue(typeValue) {
  const numericId = typeof typeValue === 'string' ? parseInt(typeValue, 10) : typeValue
  if (numericId === null || numericId === undefined || Number.isNaN(numericId)) {
    return null
  }
  return ops.value?.transportationTypes?.find((type) => Number(type.value) === numericId) || null
}

function getDefaultTransportationTypeCode() {
  const transportationTypes = ops.value?.transportationTypes
  if (!Array.isArray(transportationTypes) || transportationTypes.length === 0) {
    return null
  }

  const defaultType =
    transportationTypes.find((type) => type.name === DEFAULT_TRANSPORTATION_TYPE_NAME) ||
    transportationTypes.find((type) => type.isAvia === false) ||
    transportationTypes[0]

  return defaultType?.value ?? null
}

// Track current form transportation type for reactive UI updates
const currentTransportationTypeId = ref(null)

function isAviaTransportationValue(typeValue) {
  return getTransportationTypeByValue(typeValue)?.isAvia || false
}

const isAviaTransportation = computed(() => {
  // Use current form value if available, otherwise fall back to item value
  const typeId = currentTransportationTypeId.value ?? item.value?.transportationTypeCode
  if (typeId == null) return false
  return isAviaTransportationValue(typeId)
})

// Watch for form field changes to update UI reactively
function handleTransportationTypeChange(e, setFieldValue, handleChange, values) {
  const wasAvia = isAviaTransportation.value
  const newValue = e.target.value
  currentTransportationTypeId.value = newValue ? parseInt(newValue, 10) : null
  item.value.transportationTypeCode = currentTransportationTypeId.value
  if (handleChange && typeof handleChange === 'function') {
    handleChange(currentTransportationTypeId.value)
  }

  // Handle airport field updates based on transportation type
  const type = getTransportationTypeByValue(currentTransportationTypeId.value)

  if (!type?.isAvia) {
    if (wasAvia) {
      item.value.departureAirportId = parseNumber(
        values?.departureAirportId ?? item.value.departureAirportId, 0
      )
      item.value.arrivalAirportId = parseNumber(
        values?.arrivalAirportId ?? item.value.arrivalAirportId, 0
      )
    }
    // Clear form fields only (not item.value) when switching to non-aviation transport
    if (setFieldValue && typeof setFieldValue === 'function') {
      setFieldValue('departureAirportId', 0)
      setFieldValue('arrivalAirportId', 0)
    }
  } else {
    // If switching back to aviation, restore airport codes from item.value if they exist
    if (item.value) {
      const departureId = item.value.departureAirportId || 0
      const arrivalId = item.value.arrivalAirportId || 0
      // Update form fields if setFieldValue is available (real form, not test stub)
      if (setFieldValue && typeof setFieldValue === 'function') {
        setFieldValue('departureAirportId', departureId)
        setFieldValue('arrivalAirportId', arrivalId)
      }
    }
  }
}

function normalizeAirportField(fieldName) {
  watch(
    () => item.value?.[fieldName],
    (newVal) => {
      if (!item.value) return
      if (typeof newVal === 'string') {
        const parsed = parseInt(newVal, 10)
        item.value[fieldName] = Number.isNaN(parsed) ? 0 : parsed
        return
      }
      if (newVal === null || newVal === undefined) {
        item.value[fieldName] = 0
      }
    },
    { immediate: true }
  )
}

normalizeAirportField('departureAirportId')
normalizeAirportField('arrivalAirportId')

watch(
  () => item.value?.transportationTypeCode,
  (newVal) => {
    if (!item.value) return
    if (typeof newVal === 'string') {
      const parsed = parseInt(newVal, 10)
      item.value.transportationTypeCode = Number.isNaN(parsed) ? null : parsed
      return
    }
    if (newVal === null || newVal === undefined) {
      return
    }
  },
  { immediate: true }
)

watch([loadReport, canViewLoadReport], ([report, canViewReport]) => {
  if (!report || !canViewReport) {
    isLoadReportExpanded.value = false
  }
})

async function loadRegister() {
  registerLoadFailed.value = false
  try {
    await registersStore.getById(props.id, { refreshOps: true })
    if (item.value.lookupByArticle === undefined || item.value.lookupByArticle === null) {
      item.value.lookupByArticle = false
    }
    if (item.value.warehouseId === undefined || item.value.warehouseId === null) {
      item.value.warehouseId = 0
    }
    originalCustomsProcedureCode.value = parseNumber(item.value.customsProcedureCode, null)
    const draft = getRegisterUploadDraft(props.id)
    if (draft) item.value = { ...item.value, ...draft }
    ensureDefaultOtherCountry()
    ensureDefaultIncoterms()
  } catch (error) {
    registerLoadFailed.value = true
    alertStore.error(error, {
      fallback: `Не удалось загрузить ${registerNouns.value.accusative}`
    })
  }
}

if (!props.create) {
  await loadRegister()
} else {
  // Set default values for new records
  ensureDefaultCustomsProcedure()
  ensureDefaultIncoterms()
  if (item.value.transportationTypeCode == null) {
    item.value.transportationTypeCode = getDefaultTransportationTypeCode()
  }
  if (item.value.departureAirportId === undefined || item.value.departureAirportId === null) {
    item.value.departureAirportId = 0
  }
  if (item.value.arrivalAirportId === undefined || item.value.arrivalAirportId === null) {
    item.value.arrivalAirportId = 0
  }
  if (item.value.lookupByArticle === undefined || item.value.lookupByArticle === null) {
    item.value.lookupByArticle = false
  }
  if (item.value.checkForDuplicates === undefined || item.value.checkForDuplicates === null) {
    item.value.checkForDuplicates = true
  }
  if (item.value.warehouseId === undefined || item.value.warehouseId === null) {
    item.value.warehouseId = 0
  }
  originalCustomsProcedureCode.value = null
  ensureDefaultOtherCountry()
  ensureDefaultRegisterStatus()
}

async function initializeDependencies() {
  isInitializing.value = true
  try {
    if (!isComponentMounted.value) return

    await countriesStore.ensureLoaded()
    if (!isComponentMounted.value) return

    await registersStore.ensureOpsLoaded()
    if (!isComponentMounted.value) return
    ensureDefaultIncoterms()

    await registerStatusesStore.ensureLoaded()
    if (!isComponentMounted.value) return
    ensureDefaultRegisterStatus()

    await companiesStore.getAll()
    if (!isComponentMounted.value) return

    await airportsStore.getAll()
    if (!isComponentMounted.value) return

    if (isWarehouseCapableRegister.value) {
      await warehousesStore.ensureLoaded()
      if (!isComponentMounted.value) return
    }

    if (isComponentMounted.value) {
      updateExportStatusFromProc()
    }
  } catch (error) {
    if (isComponentMounted.value) {
      alertStore.error(error, {
        fallback: 'Не удалось загрузить данные формы'
      })
    }
  } finally {
    if (isComponentMounted.value) {
      isInitializing.value = false
    }
  }
}

onMounted(initializeDependencies)

onUnmounted(() => {
  isComponentMounted.value = false
  splitSummary.value?.close()
  if (props.create) {
    uploadFile.value = null
  }
  if (resolveCurrencySelection) {
    finishCurrencySelection(null)
  }
})

function isValidIsoCalendarDate(value) {
  if (value === null || value === undefined) return true
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (year < 1 || month < 1 || month > 12) return false

  const isLeapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const daysInMonth = [31, isLeapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return day >= 1 && day <= daysInMonth[month - 1]
}

function optionalCalendarDateSchema(message) {
  return Yup.string()
    .transform((value, originalValue) => (originalValue === '' ? null : value))
    .nullable()
    .test('valid-calendar-date', message, isValidIsoCalendarDate)
}

function aviaAirportSchema(message) {
  return Yup.number()
    .transform(parseNumberOrZero)
    .min(0)
    .nullable()
    .test('avia-airport-required', message, function (value) {
      const typeId = this.parent.transportationTypeCode ?? item.value?.transportationTypeCode
      return !isAviaTransportationValue(typeId) || (value ?? 0) > 0
    })
}

const schema = Yup.object().shape({
  dealNumber: Yup.string().nullable(),
  customerOrderNumber: Yup.string().trim().nullable(),
  do1ReportNumber: Yup.string().trim().nullable(),
  do1ReportDate: optionalCalendarDateSchema('Укажите корректную дату отчёта ДО1'),
  statusId: Yup.number().nullable(),
  invoiceDate: Yup.date().nullable(),
  warehouseArrivalDate: Yup.date().nullable(),
  invoiceNumber: Yup.string()
    .nullable()
    .test(
      'avia-invoice-format',
      'Номер накладной для авиаперевозки должен быть в формате <три цифры>-<восемь цифр>',
      function (value) {
        const typeId = this?.parent?.transportationTypeCode ?? item.value?.transportationTypeCode
        if (!isAviaTransportationValue(typeId)) return true
        if (value === null || value === undefined || value === '') return true
        return /^\d{3}-\d{8}$/.test(value)
      }
    ),
  transportationTypeCode: Yup.number().nullable(),
  customsProcedureCode: Yup.number().nullable(),
  incotermsCode: Yup.number()
    .typeError('Необходимо выбрать условия поставки')
    .default(DEFAULT_INCOTERMS_CODE)
    .required('Необходимо выбрать условия поставки'),
  theOtherCompanyId: Yup.number().nullable(),
  theOtherCountryCode: Yup.number()
    .transform((value) => (value === '' ? null : value))
    .typeError('Необходимо выбрать страну')
    .required('Необходимо выбрать страну'),
  departureAirportId: aviaAirportSchema('Необходимо выбрать аэропорт отправления'),
  arrivalAirportId: aviaAirportSchema('Необходимо выбрать аэропорт назначения'),
  warehouseId: Yup.number()
    .transform(parseNumberOrZero)
    .min(0)
    .nullable()
    .test('return-warehouse-required', 'Склад обязателен для процедуры возврата', function (value) {
      const procedureCode = parseNumber(
        this?.parent?.customsProcedureCode ?? item.value?.customsProcedureCode,
        null
      )
      const warehouseId = parseNumber(value ?? item.value?.warehouseId, 0)
      return !isReturnProcedureCode(procedureCode) || warehouseId > 0
    }),
  realWeightKg: Yup.number()
    .transform((value, originalValue) => parseNullableDecimal(originalValue))
    .typeError(realWeightValidationMessage)
    .moreThan(0, realWeightValidationMessage)
    .nullable(),
  cargoPlacesTotal: Yup.number()
    .transform((value, originalValue) =>
      originalValue === '' || originalValue === null || originalValue === undefined
        ? 0
        : Number(originalValue)
    )
    .typeError('Количество грузовых мест должно быть целым неотрицательным числом')
    .integer('Количество грузовых мест должно быть целым неотрицательным числом')
    .min(0, 'Количество грузовых мест должно быть целым неотрицательным числом')
    .max(2147483647, 'Количество грузовых мест превышает допустимое значение'),
  inspectionsCount: Yup.number()
    .transform((value, originalValue) =>
      originalValue === '' || originalValue === null || originalValue === undefined
        ? 0
        : Number(originalValue)
    )
    .typeError('Количество досмотренных посылок должно быть целым неотрицательным числом')
    .integer('Количество досмотренных посылок должно быть целым неотрицательным числом')
    .min(0, 'Количество досмотренных посылок должно быть целым неотрицательным числом'),
  withTransit: Yup.boolean().default(false),
  decDate: optionalCalendarDateSchema('Укажите корректную дату подачи ДТЭГ'),
  releaseDate: optionalCalendarDateSchema('Укажите корректную дату выпуска'),
  lookupByArticle: Yup.boolean().default(false),
  checkForDuplicates: Yup.boolean().default(true)
})

// This computed property only checks if procedures are loaded and if we have a valid procedure
const shouldUpdateExportStatus = computed(() => {
  return (
    Array.isArray(ops.value?.customsProcedures) &&
    ops.value.customsProcedures.length > 0 &&
    !procedureCodeLoaded.value
  )
})

// Function to update export status based on the procedure
function updateExportStatusFromProc() {
  if (Array.isArray(ops.value?.customsProcedures) && ops.value.customsProcedures.length > 0) {
    const procedureCode = getCustomsProcedureCodeOrDefault(item.value?.customsProcedureCode)
    const proc = ops.value.customsProcedures.find((p) => Number(p.value) === procedureCode)
    if (proc) {
      isExport.value = proc.isExport
      isRe.value = proc.isRe || false
      updateDirection()
      procedureCodeLoaded.value = true
    }
  }
}

// Watch for changes that should trigger an update to export status
watch(shouldUpdateExportStatus, (shouldUpdate) => {
  if (shouldUpdate) {
    updateExportStatusFromProc()
  }
})

const proceduresLoaded = computed(() => filteredCustomsProcedures.value.length > 0)

const typesLoaded = computed(
  () => Array.isArray(ops.value?.transportationTypes) && ops.value.transportationTypes.length > 0
)

const canSubmit = computed(
  () =>
    !isInitializing.value &&
    !registerLoadFailed.value &&
    typesLoaded.value &&
    canChangeStatus.value &&
    (!props.create || Boolean(uploadFile.value) && proceduresLoaded.value)
)

const registerStatusesLoaded = computed(
  () =>
    Array.isArray(registerStatusesStore.registerStatuses) &&
    registerStatusesStore.registerStatuses.length > 0
)

function updateDirection() {
  if (props.create) {
    item.value.companyId = fixedCompanyId.value
  }
  if (isExport.value) {
    item.value.destCountryCode = item.value.theOtherCountryCode
    item.value.origCountryCode = 643
    item.value.recipientId = item.value.theOtherCompanyId
    item.value.senderId = item.value.companyId
  } else {
    item.value.destCountryCode = 643
    item.value.origCountryCode = item.value.theOtherCountryCode
    item.value.recipientId = item.value.companyId
    item.value.senderId = item.value.theOtherCompanyId
  }
}

watch(
  () => item.value.theOtherCountryCode,
  () => updateDirection()
)

watch(
  () => item.value.theOtherCompanyId,
  () => updateDirection()
)

watch(proceduresLoaded, (loaded) => {
  if (loaded) {
    ensureDefaultCustomsProcedure()
    if (props.create && !isRegisterStatusEdited.value) {
      ensureDefaultRegisterStatus({ force: true })
    }
  }
})

watch(typesLoaded, (loaded) => {
  if (loaded && item.value.transportationTypeCode == null) {
    item.value.transportationTypeCode = getDefaultTransportationTypeCode()
  }
})

watch(registerStatusesLoaded, (loaded) => {
  if (loaded) {
    ensureDefaultRegisterStatus()
  }
})

function handleProcedureChange(e, setFieldValue, handleChange) {
  const procedureCode = getCustomsProcedureCodeOrDefault(e.target.value)
  if (e.target) {
    e.target.value = procedureCode === null ? '' : String(procedureCode)
  }
  item.value.customsProcedureCode = procedureCode
  if (props.create && !isRegisterStatusEdited.value) {
    ensureDefaultRegisterStatus({ force: true })
    if (setFieldValue && typeof setFieldValue === 'function') {
      setFieldValue('statusId', item.value.statusId)
    }
  }
  if (handleChange && typeof handleChange === 'function') {
    handleChange(procedureCode)
  }
  const proc =
    procedureCode === null
      ? null
      : ops.value?.customsProcedures?.find((p) => Number(p.value) === procedureCode)
  isExport.value = Boolean(proc?.isExport)
  isRe.value = Boolean(proc?.isRe)
  if (hasProcedureChangedToNonReturn(procedureCode)) {
    checkForDuplicates.value = true
    item.value.checkForDuplicates = true
    if (setFieldValue && typeof setFieldValue === 'function') {
      setFieldValue('checkForDuplicates', true)
    }
  }
  updateDirection()
}

function handleWarehouseChange(e) {
  item.value.warehouseId = parseNumber(e.target.value, 0)
}

function getFieldOrItemValue(fieldValue, itemValue) {
  return fieldValue === '' || fieldValue === null || fieldValue === undefined
    ? itemValue
    : fieldValue
}

function getTransportationTypeFieldValue(fieldValue) {
  const value = parseNumber(
    getFieldOrItemValue(fieldValue, item.value?.transportationTypeCode),
    null
  )
  return value === null ? '' : value
}

function getCustomsProcedureFieldValue(fieldValue) {
  const value = getCustomsProcedureCodeOrDefault(
    getFieldOrItemValue(fieldValue, item.value?.customsProcedureCode)
  )
  return value === null ? '' : value
}

function getStatusFieldValue(fieldValue) {
  return parseNumber(getFieldOrItemValue(fieldValue, item.value?.statusId), null)
}

function handleRegisterStatusChange(value, handleChange) {
  const statusId = parseNumber(value, null)
  isRegisterStatusEdited.value = true
  if (item.value) {
    item.value.statusId = statusId
  }
  handleChange(statusId)
}

function getTitle() {
  return props.create
    ? `Загрузка ${registerNouns.value.genitiveSingular}`
    : `Редактирование информации о ${registerNouns.value.prepositional}`
}

function getButton() {
  return props.create ? 'Загрузить' : 'Сохранить'
}

function parseNumberOrZero(_, value) {
  return parseNumber(value, 0)
}

// Generic parsing helper used by the two wrappers above.
function parseNumber(value, defaultValue) {
  if (value === '' || value === null || value === undefined) {
    return defaultValue
  }
  if (typeof value === 'number') {
    return Number.isNaN(value) ? defaultValue : value
  }
  const parsed = parseInt(value, 10)
  return Number.isNaN(parsed) ? defaultValue : parsed
}

function isReturnProcedureCode(value) {
  return parseNumber(value, null) === CUSTOMS_PROCEDURE_RETURN
}

function hasProcedureChangedToNonReturn(procedureCode) {
  const parsedProcedureCode = parseNumber(procedureCode, null)
  return (
    !props.create &&
    originalCustomsProcedureCode.value !== null &&
    parsedProcedureCode !== null &&
    parsedProcedureCode !== originalCustomsProcedureCode.value &&
    !isReturnProcedureCode(parsedProcedureCode)
  )
}

function parseDecimal(value, defaultValue) {
  if (value === '' || value === null || value === undefined) {
    return defaultValue
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : defaultValue
  }
  const parsed = Number(String(value).replace(',', '.'))
  return Number.isFinite(parsed) ? parsed : defaultValue
}

function isBlankString(value) {
  return typeof value === 'string' && value.trim().length === 0
}

function parseNullableDecimal(value) {
  return value === '' || value === null || value === undefined || isBlankString(value)
    ? null
    : parseDecimal(value, Number.NaN)
}

function parseRealWeightPayloadValue(value) {
  if (value === '' || value === null || value === undefined || isBlankString(value)) {
    return 0
  }

  return parseDecimal(value, null)
}

function getOptionalNumber(formValues, propertyName) {
  const value = String(formValues[propertyName] ?? item.value?.[propertyName] ?? '').trim()
  return props.create && value === '' ? null : value
}

function getNullableEditDate(formValues, propertyName) {
  const value = Object.prototype.hasOwnProperty.call(formValues, propertyName)
    ? formValues[propertyName]
    : item.value?.[propertyName]

  return value === '' || value === null || value === undefined ? null : value
}

function prepareRegisterPayload(formValues) {
  ensureDefaultCustomsProcedure()
  const payload = { ...formValues }
  delete payload.checkForDuplicates
  if (props.create || (formValues.altaDatabaseName ?? '') === (item.value?.altaDatabaseName ?? '')) {
    delete payload.altaDatabaseName
  }
  payload.customerOrderNumber = getOptionalNumber(formValues, 'customerOrderNumber')

  const selectedTransportationTypeId = parseNumber(
    getFieldOrItemValue(formValues.transportationTypeCode, item.value?.transportationTypeCode),
    null
  )
  payload.transportationTypeCode = selectedTransportationTypeId
  payload.theOtherCompanyId = parseNumber(formValues.theOtherCompanyId, null)
  payload.theOtherCountryCode = parseNumber(formValues.theOtherCountryCode, null)
  payload.customsProcedureCode = getCustomsProcedureCodeOrDefault(
    getFieldOrItemValue(formValues.customsProcedureCode, item.value?.customsProcedureCode)
  )
  payload.incotermsCode = parseNumber(
    getFieldOrItemValue(formValues.incotermsCode, item.value?.incotermsCode),
    DEFAULT_INCOTERMS_CODE
  )

  // Handle boolean checkbox value
  payload.lookupByArticle = Boolean(
    formValues.lookupByArticle ?? item.value?.lookupByArticle ?? false
  )

  const isAviaSelected =
    selectedTransportationTypeId !== null &&
    (getTransportationTypeByValue(selectedTransportationTypeId)?.isAvia || false)

  payload.departureAirportId = isAviaSelected
    ? parseNumberOrZero(null, formValues.departureAirportId ?? item.value?.departureAirportId)
    : 0
  payload.arrivalAirportId = isAviaSelected
    ? parseNumberOrZero(null, formValues.arrivalAirportId ?? item.value?.arrivalAirportId)
    : 0
  payload.warehouseId = parseNumber(formValues.warehouseId ?? item.value?.warehouseId, 0)
  payload.statusId = parseNumber(
    getFieldOrItemValue(formValues.statusId, item.value?.statusId),
    null
  )
  if (isImportCustomsProcedure(payload.customsProcedureCode)) {
    payload.do1ReportNumber = getOptionalNumber(formValues, 'do1ReportNumber')
    payload.do1ReportDate = getNullableEditDate(formValues, 'do1ReportDate')
  } else {
    delete payload.do1ReportNumber
    delete payload.do1ReportDate
  }
  payload.warehouseArrivalDate =
    formValues.warehouseArrivalDate ?? item.value?.warehouseArrivalDate ?? null
  payload.realWeightKg = parseRealWeightPayloadValue(formValues.realWeightKg)
  if (!props.create) {
    payload.cargoPlacesTotal = parseNumber(
      formValues.cargoPlacesTotal ?? item.value?.cargoPlacesTotal,
      0
    )
    payload.inspectionsCount = parseNumber(
      formValues.inspectionsCount ?? item.value?.inspectionsCount,
      0
    )
    payload.withTransit = Boolean(formValues.withTransit ?? item.value?.withTransit ?? false)
    payload.decDate = getNullableEditDate(formValues, 'decDate')
    payload.releaseDate = getNullableEditDate(formValues, 'releaseDate')
  } else {
    delete payload.cargoPlacesTotal
    delete payload.inspectionsCount
    delete payload.withTransit
    delete payload.decDate
    delete payload.releaseDate
  }
  if (hasProcedureChangedToNonReturn(payload.customsProcedureCode)) {
    payload.checkForDuplicates = Boolean(
      formValues.checkForDuplicates ??
        item.value?.checkForDuplicates ??
        checkForDuplicates.value ??
        true
    )
  }

  return payload
}

const saveWithRestrictionConfirmation = useRegisterRestrictionChangeConfirmation({
  update: async (id, fields) => {
    await registersStore.update(id, fields)
    // A completed PUT is saved even if the editor unmounted while waiting.
    clearRegisterUploadDraft(id)
  },
  confirm: useAppConfirm(),
  isActive: () => isComponentMounted.value
})

function cancelEditing() {
  if (!props.create) clearRegisterUploadDraft(props.id)
  return router.push(returnUrl.value)
}

async function navigateAfterUpload(path, result) {
  const navigationFailure = await router.push(path)
  if (navigationFailure && !isComponentMounted.value) return
  const warnings = []
  if (result.rowNumbers?.length) {
    warnings.push(`Не загружены строки файла Excel: ${result.rowNumbers.join(', ')}.`)
  }
  if (result.hasUnreadableFillColors) {
    warnings.push('Реестр загружен. Не удалось прочитать цветовую заливку из файла Excel. Статусы посылок могут быть частично не восстановлены.')
  }
  if (warnings.length) alertStore.warning(warnings.join(' '), { timeout: null })
}

async function finishUpload(result, payload) {
  const { pending, error } = await saveUploadedRegisters(result, payload, saveWithRestrictionConfirmation)
  if (!isComponentMounted.value) return
  if (pending.length) {
    if (error || result.outputs) {
      const reason = error ? getErrorMessage(error) : 'Сохранение отменено.'
      const message = result.outputs
        ? `${reason} Повторите сохранение для реестров: ${pending.join(', ')}.`
        : reason
      await showErrorAndAwaitClose(
        result.outputs ? 'Информация о реестрах сохранена не полностью'
          : `${registerNouns.value.singular} создан, но информация сохранена не полностью`,
        message
      )
    }
    if (isComponentMounted.value) await navigateAfterUpload(`/register/edit/${pending[0]}?mode=${props.mode}`, result)
    return
  }
  if (result.outputs) {
    hideActionDialog()
    const destination = await new Promise(close => {
      splitSummary.value = { result, summaryVisible: true, progress: actionDialogState, close }
    })
    splitSummary.value = null
    if (destination) return navigateAfterUpload(destination, result)
  }
  if (isComponentMounted.value) await navigateAfterUpload(returnUrl.value, result)
}

async function onSubmit(values, { setErrors } = {}) {
  if (!isComponentMounted.value) return
  if (!canSubmit.value) return

  // Guard against multiple submissions
  if (isSubmitting.value) return

  // Set submitting state
  isSubmitting.value = true

  ensureDefaultCustomsProcedure()
  const payload = prepareRegisterPayload(values)

  try {
    if (!props.create) {
      if (!await saveWithRestrictionConfirmation(props.id, payload)) return
      if (isComponentMounted.value) await router.push(returnUrl.value)
      return
    }

    if (!filteredCustomsProcedures.value.some((procedure) => Number(procedure.value) === payload.customsProcedureCode)) return

    showActionDialog('upload-register')
    const splitOnUpload = props.mode === OP_MODE_PAPERWORK &&
      isReimportCustomsProcedure(payload.customsProcedureCode) && autoSplit.value
    const uploadArgs = [
      splitOnUpload
        ? { file: uploadFile.value, dealNumber: payload.dealNumber, theOtherCompanyId: payload.theOtherCompanyId }
        : uploadFile.value,
      item.value.registerType,
      payload.customsProcedureCode,
      Boolean(values.checkForDuplicates ?? checkForDuplicates.value ?? false),
      Boolean(isRe.value && (values.transfer2Re ?? restorePreviousData.value))
    ]
    let selectedCurrency = null
    let result

    while (true) {
      result = await registersStore.upload(
        ...uploadArgs,
        selectedCurrency,
        payload.incotermsCode,
        splitOnUpload
      )

      if (!isComponentMounted.value) return
      if (!result?.requiresCurrencySelection) break

      const availableCurrencies = Array.isArray(result.availableCurrencies)
        ? result.availableCurrencies
        : []
      if (availableCurrencies.length < 2) break

      selectedCurrency = await requestCurrencySelection(availableCurrencies)
      if (!selectedCurrency || !isComponentMounted.value) return
      showActionDialog('upload-register')
    }

    if (!result?.success) {
      await showErrorAndAwaitClose(
        `Ошибка загрузки файла ${registerNouns.value.genitiveSingular}`,
        result?.errMsg,
        result?.missingHeaders || [],
        result?.missingColumns || []
      )
      return
    }

    await finishUpload(result, payload)
  } catch (error) {
    if (!isComponentMounted.value) return

    if (props.create) {
      await showErrorAndAwaitClose(
        `Ошибка загрузки файла ${registerNouns.value.genitiveSingular}`,
        error?.message
      )
    } else {
      const fieldErrors = getServerFieldErrors(error)
      revealAdditionalInfoErrors(fieldErrors)
      if (fieldErrors.altaDatabaseName) isAltaExpanded.value = true
      reportFormError(error, {
        setErrors,
        alertStore,
        fallback: `Ошибка при сохранении информации о ${registerNouns.value.prepositional}`
      })
    }
  } finally {
    hideActionDialog()
    isSubmitting.value = false
  }
}

// Helper: show the error dialog and wait until it's closed by the user
async function showErrorAndAwaitClose(title, message, missingHeaders = [], missingColumns = []) {
  // Ensure any action dialog is hidden first
  hideActionDialog()

  errorDialogState.value = {
    show: true,
    title,
    message: message || 'Неизвестная ошибка',
    missingHeaders: missingHeaders,
    missingColumns: missingColumns
  }

  // Wait until dialog is closed (watch for show -> false)
  await new Promise((resolve) => {
    const unwatch = watch(
      () => errorDialogState.value.show,
      (newShow) => {
        if (!newShow) {
          unwatch()
          resolve()
        }
      }
    )
  })
}

function getCustomerName(customerId) {
  return getCompanyDisplayName(companies.value, customerId)
}

function toggleLoadReport() {
  isLoadReportExpanded.value = !isLoadReportExpanded.value
}

function revealAdditionalInfoErrors(errors) {
  if (['cargoPlacesTotal', 'inspectionsCount', 'decDate', 'releaseDate'].some(name => errors?.[name])) {
    isAdditionalInfoExpanded.value = true
  }
}

function onInvalidSubmit(submission) {
  revealAdditionalInfoErrors(submission.errors)
  return focusFirstInvalidField(submission)
}

function toggleAdditionalInfo() {
  isAdditionalInfoExpanded.value = !isAdditionalInfoExpanded.value
}

function formatNumberValue(value) {
  // Ordinary views show saved snapshot values; source operations own final calculation.
  if (value === null || value === undefined || value === '') {
    return '—'
  }

  const numericValue = Number(value)
  return Number.isFinite(numericValue) ? formatWeight(numericValue) : String(value)
}

function formatCorrectionCoefficient(fieldValue) {
  if (item.value?.derivedTotalsPending === true) return 'Пересчёт'
  const realWeightKg = parseDecimal(getRealWeightFieldValue(fieldValue), null)
  if (realWeightKg === null || realWeightKg <= 0) {
    return '1'
  }

  const weightToRelease = parseDecimal(item.value?.totalWeightKgToRelease, null)
  if (weightToRelease === null || weightToRelease <= 0) {
    return '—'
  }

  return (realWeightKg / weightToRelease).toFixed(3)
}

function formatReportCounter(value) {
  if (value === null || value === undefined || Number(value) === -1) {
    return '—'
  }

  const numericValue = Number(value)
  return Number.isFinite(numericValue) ? numericValue.toLocaleString('ru-RU') : String(value)
}

function formatReportDuplicates(report) {
  const duplicates = formatReportCounter(report.duplicates)
  if (
    report.duplicate2ColorRejections === null ||
    report.duplicate2ColorRejections === undefined ||
    Number(report.duplicate2ColorRejections) === -1
  ) {
    return duplicates
  }

  const unconfirmedDuplicates = Number(report.duplicate2ColorRejections)

  return Number.isFinite(unconfirmedDuplicates) && unconfirmedDuplicates !== 0
    ? `${duplicates} (${formatReportCounter(report.duplicate2ColorRejections)})`
    : duplicates
}

const loadReportFields = computed(() => {
  const report = loadReport.value
  if (!report) return []

  return [
    { key: 'processed', label: 'Обработано строк', value: formatReportCounter(report.processed) },
    { key: 'failed', label: 'Ошибочных строк', value: formatReportCounter(report.failed) },
    {
      key: 'skippedByCurrency',
      label: 'Пропущено по валюте',
      value: formatReportCounter(report.skippedByCurrency)
    },
    {
      key: 'markedByPartner',
      label: 'Исключено партнёром',
      value: formatReportCounter(report.markedByPartner)
    },
    {
      key: 'markedForExcise',
      label: 'Согласовано с акцизом',
      value: formatReportCounter(report.markedForExcise)
    },
    {
      key: 'markedForNotifications',
      label: 'Согласовано с нотификацией',
      value: formatReportCounter(report.markedForNotifications)
    },
    { key: 'duplicates', label: 'Дубликатов', value: formatReportDuplicates(report) },
    { key: 'updated', label: 'С предшествующими', value: formatReportCounter(report.updated) },
    { key: 'createdAt', label: 'Время загрузки', value: formatTime(report.createdAt) || '—' }
  ]
})
</script>

<template>
  <div class="settings form-3x form-compact">
    <Form
      @invalid-submit="onInvalidSubmit"
      @submit="onSubmit"
      :initial-values="item"
      :validation-schema="schema"
      v-slot="{ errors, values, setFieldValue, handleSubmit }"
    >
      <div class="header-with-actions">
        <h1 class="primary-heading responsive-edit-heading">
          {{ getTitle() }}
        </h1>
        <!-- Action buttons moved inside Form scope -->
        <div class="header-actions">
          <ActionButton
            :item="{}"
            icon="fa-solid fa-check-double"
            :iconSize="'2x'"
            tooltip-text="Сохранить"
            :disabled="isSubmitting || !canSubmit"
            @click="handleSubmit(onSubmit)"
          />
          <ActionButton
            :item="{}"
            icon="fa-solid fa-xmark"
            :iconSize="'2x'"
            tooltip-text="Отменить"
            :disabled="isSubmitting"
            @click="cancelEditing"
          />
        </div>
      </div>

      <hr class="hr" />

      <PageAlertRegion />
      <div class="form-section" :inert="isSubmitting || undefined">
        <div v-if="readOnly" class="alert alert-warning register-read-only-notice">
          Реестр доступен только для просмотра. Изменить статус может администратор или старший смены.
          Для редактирования информации сначала выберите статус, разрешающий изменения.
          Поля станут доступны сразу, без предварительного сохранения.
        </div>
        <h2 v-if="!props.create" class="section-title" data-testid="register-deal-section-title">
          Сделка
        </h2>
        <div class="form-row">
          <div class="form-group">
            <label for="dealNumber" class="label">Номер сделки:</label>
            <Field
              name="dealNumber"
              id="dealNumber"
              type="text"
              class="form-control input"
              :disabled="readOnly"
            />
          </div>
          <div class="form-group">
            <label for="customerOrderNumber" class="label">Номер заказа клиента:</label>
            <Field
              name="customerOrderNumber"
              id="customerOrderNumber"
              type="text"
              class="form-control input"
              :disabled="readOnly || isInitializing || registerLoadFailed"
            />
          </div>
          <div class="form-group">
            <label for="statusId" class="label">Статус:</label>
            <Field name="statusId" v-slot="{ field, handleChange }">
              <div class="form-control input register-status-input">
                <RegisterStatusSelect
                  id="statusId"
                  class="register-status-input-select"
                  :model-value="getStatusFieldValue(field?.value)"
                  :items="registerStatusesStore.registerStatuses"
                  variant="plain"
                  density="compact"
                  hide-details
                  :disabled="!canChangeStatus"
                  @update:model-value="(value) => handleRegisterStatusChange(value, handleChange)"
                />
              </div>
            </Field>
          </div>
            <div class="form-group">
              <label for="incotermsCode" class="label">Условия поставки:</label>
              <Field
                as="select"
                name="incotermsCode"
                id="incotermsCode"
                class="form-control input"
                :class="{ 'is-invalid': errors.incotermsCode }"
                :disabled="readOnly || isInitializing || registerLoadFailed"
              >
                <option
                  v-for="term in ops.incoterms"
                  :key="term.value"
                  :value="term.value"
                >
                  {{ term.charCode }} — {{ term.name }}
                </option>
              </Field>
              <FieldError name="incotermsCode" :errors="errors" />
            </div>
        </div>

        <fieldset
          class="register-fields-fieldset"
          :disabled="readOnly || isInitializing || registerLoadFailed"
        >
          <div class="form-row">
            <div class="form-group">
              <label for="invoiceNumber" class="label">Номер накладной:</label>
              <Field
                name="invoiceNumber"
                id="invoiceNumber"
                type="text"
                class="form-control input"
                :class="{ 'is-invalid': errors.invoiceNumber }"
              />
              <FieldError name="invoiceNumber" :errors="errors" />
            </div>
            <div class="form-group">
              <label for="invoiceDate" class="label">Дата накладной:</label>
              <Field
                name="invoiceDate"
                id="invoiceDate"
                type="date"
                class="form-control input"
                :class="{ 'is-invalid': errors.invoiceDate }"
              />
              <FieldError name="invoiceDate" :errors="errors" />
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label class="label" for="theOtherCompanyId">Отправитель:</label>
              <template v-if="!isExport">
                <Field
                  as="select"
                  name="theOtherCompanyId"
                  id="theOtherCompanyId"
                  class="form-control input"
                >
                  <option value="">Выберите компанию</option>
                  <option v-for="c in companies" :key="c.id" :value="c.id">
                    {{ c.shortName }}
                  </option>
                </Field>
              </template>
              <div v-else class="readonly-field">{{ getCustomerName(item.companyId) }}</div>
            </div>
            <div class="form-group">
              <label class="label" for="theOtherCountryCode">Страна отправления:</label>
              <template v-if="!isExport">
                <Field
                  as="select"
                  name="theOtherCountryCode"
                  id="theOtherCountryCode"
                  class="form-control input"
                  :class="{ 'is-invalid': errors.theOtherCountryCode }"
                >
                  <option value="">Выберите страну</option>
                  <option v-for="c in countries" :key="c.id" :value="c.isoNumeric">
                    {{ c.nameRuOfficial }}
                  </option>
                </Field>
                <FieldError name="theOtherCountryCode" :errors="errors" />
              </template>
              <div v-else class="readonly-field">Россия</div>
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label class="label" for="theOtherCompanyId">Получатель:</label>
              <template v-if="isExport">
                <Field
                  as="select"
                  name="theOtherCompanyId"
                  id="theOtherCompanyId"
                  class="form-control input"
                >
                  <option value="">Выберите компанию</option>
                  <option v-for="c in companies" :key="c.id" :value="c.id">
                    {{ c.shortName }}
                  </option>
                </Field>
              </template>
              <div v-else class="readonly-field">{{ getCustomerName(item.companyId) }}</div>
            </div>
            <div class="form-group">
              <label class="label" for="theOtherCountryCode">Страна назначения:</label>
              <template v-if="isExport">
                <Field
                  as="select"
                  name="theOtherCountryCode"
                  id="theOtherCountryCode"
                  class="form-control input"
                  :class="{ 'is-invalid': errors.theOtherCountryCode }"
                >
                  <option v-for="c in countries" :key="c.id" :value="c.isoNumeric">
                    {{ c.nameRuOfficial }}
                  </option>
                </Field>
              </template>
              <div v-else class="readonly-field">Россия</div>
            </div>
          </div>

          <div class="form-row">
            <AirportSelectField
              label="Аэропорт отправления:"
              name="departureAirportId"
              :airports="airportOptions"
              :disabled="!isAviaTransportation"
              :required="isAviaTransportation"
              :errors="errors"
            />
            <AirportSelectField
              label="Аэропорт назначения:"
              name="arrivalAirportId"
              :airports="airportOptions"
              :disabled="!isAviaTransportation"
              :required="isAviaTransportation"
              :errors="errors"
            />
          </div>

          <div class="form-row">
            <div class="form-group">
              <label for="transportationTypeCode" class="label">Транспорт:</label>
              <Field name="transportationTypeCode" v-slot="{ field, handleChange }">
                <select
                  id="transportationTypeCode"
                  class="form-control input"
                  :disabled="!typesLoaded"
                  :value="getTransportationTypeFieldValue(field?.value)"
                  @change="(e) => handleTransportationTypeChange(e, setFieldValue, handleChange, values)"
                >
                  <option value="">Выберите тип</option>
                  <option v-for="t in ops.transportationTypes" :key="t.value" :value="t.value">
                    {{ t.name }}
                  </option>
                </select>
              </Field>
            </div>
            <div class="form-group">
              <label for="customsProcedureCode" class="label">Процедура:</label>
              <Field name="customsProcedureCode" v-slot="{ field, handleChange }">
                <select
                  id="customsProcedureCode"
                  class="form-control input"
                  :disabled="!proceduresLoaded"
                  :value="getCustomsProcedureFieldValue(field?.value)"
                  @change="(e) => handleProcedureChange(e, setFieldValue, handleChange)"
                >
                  <option v-for="p in filteredCustomsProcedures" :key="p.value" :value="p.value">
                    {{ p.name }}
                  </option>
                </select>
              </Field>
            </div>
          </div>

          <div class="form-row" v-if="isWarehouseCapableRegister">
            <div class="form-group">
              <label for="warehouseId" class="label">Склад:</label>
              <Field
                as="select"
                name="warehouseId"
                id="warehouseId"
                class="form-control input"
                :class="{ 'is-invalid': errors.warehouseId }"
                @change="handleWarehouseChange"
              >
                <option
                  v-for="warehouse in warehouseOptions"
                  :key="warehouse.id"
                  :value="warehouse.id"
                >
                  {{ warehouse.name }}
                </option>
              </Field>
              <FieldError name="warehouseId" :errors="errors" />
            </div>
            <div class="form-group">
              <label for="warehouseArrivalDate" class="label">Дата прибытия:</label>
              <Field name="warehouseArrivalDate" v-slot="{ field, handleChange }">
                <input
                  id="warehouseArrivalDate"
                  type="date"
                  class="form-control input"
                  :value="formatWarehouseArrivalDateInputValue(field?.value)"
                  @input="(event) => handleWarehouseArrivalDateInput(event, handleChange)"
                />
              </Field>
            </div>
          </div>

          <div v-if="isImportCustomsProcedure(selectedCustomsProcedureCode)" class="form-row">
            <div class="form-group">
              <label for="do1ReportNumber" class="label">Номер ДО1:</label>
              <Field
                name="do1ReportNumber"
                id="do1ReportNumber"
                type="text"
                class="form-control input"
                :class="{ 'is-invalid': errors.do1ReportNumber }"
              />
              <FieldError name="do1ReportNumber" :errors="errors" />
            </div>
            <div class="form-group">
              <label for="do1ReportDate" class="label">Дата ДО1:</label>
              <Field
                name="do1ReportDate"
                id="do1ReportDate"
                type="date"
                class="form-control input"
                :class="{ 'is-invalid': errors.do1ReportDate }"
              />
              <FieldError name="do1ReportDate" :errors="errors" />
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <span class="label">Файл:</span>
              <div id="fileName" class="readonly-field">{{ item.fileName }}</div>
            </div>
            <div class="form-group">
              <span class="label">Дата загрузки:</span>
              <div id="uploadDate" class="readonly-field">{{ uploadDateDisplay }}</div>
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label
                v-if="!props.create && props.mode === OP_MODE_PAPERWORK"
                class="custom-checkbox"
              >
                <Field
                  id="lookupByArticle"
                  type="checkbox"
                  name="lookupByArticle"
                  :value="true"
                  :unchecked-value="false"
                  class="custom-checkbox-input"
                />
                <span class="custom-checkbox-box"></span>
                <span class="label custom-checkbox-label"
                  >Использовать для подбора кода ТН ВЭД и анализа стоп-слов</span
                >
              </label>
            </div>
          </div>

          <div class="form-row" v-if="props.create || shouldShowEditDuplicateCheck">
            <div class="form-group">
              <label for="checkForDuplicates" class="custom-checkbox">
                <Field
                  id="checkForDuplicates"
                  type="checkbox"
                  name="checkForDuplicates"
                  :value="true"
                  :unchecked-value="false"
                  class="custom-checkbox-input"
                />
                <span class="custom-checkbox-box"></span>
                <span class="label custom-checkbox-label">Проверить на дубликаты</span>
              </label>
            </div>

            <div class="form-group" v-if="props.create && props.mode === OP_MODE_PAPERWORK">
              <label for="transfer2Re" class="custom-checkbox" :class="{ disabled: !isRe }">
                <input
                  id="transfer2Re"
                  type="checkbox"
                  name="transfer2Re"
                  class="custom-checkbox-input"
                  :checked="isRe && restorePreviousData"
                  :disabled="!isRe"
                  @change="restorePreviousData = $event.target.checked"
                />
                <span class="custom-checkbox-box"></span>
                <span class="label custom-checkbox-label"
                  >Для реимпорта и реэкспорта использовать предшествующие данные</span
                >
              </label>
            </div>
          </div>

          <div class="form-row" v-if="props.create && props.mode === OP_MODE_PAPERWORK">
            <div class="form-group">
              <label for="autoSplit" class="custom-checkbox" :class="{ disabled: !isReimport }">
                <input
                  id="autoSplit"
                  type="checkbox"
                  name="autoSplit"
                  class="custom-checkbox-input"
                  :checked="isReimport && autoSplit"
                  :disabled="!isReimport"
                  @change="autoSplit = $event.target.checked"
                />
                <span class="custom-checkbox-box"></span>
                <span class="label custom-checkbox-label"
                  >Автоматическое разделение реестра по валютам и партнёрам</span
                >
              </label>
            </div>
          </div>

          <div v-if="!props.create" class="weight-section" data-testid="register-weight-section">
            <div class="weight-section-header">
              <h2 class="section-title weight-section-title">Вес</h2>
            </div>
            <Field name="realWeightKg" v-slot="{ field, handleChange }">
              <div class="form-row weight-grid">
                <div class="form-group weight-field">
                  <span class="label">Общий вес, кг:</span>
                  <div class="readonly-field weight-value">
                    {{ formatNumberValue(item.totalWeightKg) }}
                  </div>
                </div>
                <div class="form-group weight-field">
                  <span class="label">К оформлению, кг:</span>
                  <div class="readonly-field weight-value">
                    {{ formatNumberValue(item.totalWeightKgToRelease) }}
                  </div>
                </div>
                <div class="form-group weight-field">
                  <label for="realWeightKg" class="label">Фактический к оформлению:</label>
                  <input
                    id="realWeightKg"
                    type="text"
                    class="form-control input"
                    :class="{ 'is-invalid': errors.realWeightKg }"
                    inputmode="decimal"
                    :value="formatRealWeightInputValue(field?.value)"
                    @input="(event) => handleRealWeightInput(event, handleChange)"
                  />
                </div>
                <div class="form-group weight-field">
                  <span class="label">Поправочный коэффициент:</span>
                  <div class="readonly-field weight-value">
                    {{ formatCorrectionCoefficient(field?.value) }}
                  </div>
                </div>
              </div>
            </Field>
            <FieldError name="realWeightKg" :errors="errors" />
          </div>

        </fieldset>

        <div
          v-if="!props.create"
          class="additional-info-section"
          data-testid="register-additional-info-section"
        >
          <div class="additional-info-header">
            <h2 class="section-title additional-info-title">Доп. информация для 1С</h2>
            <ActionButton
              :item="{}"
              :icon="additionalInfoToggleIcon"
              :iconSize="'2x'"
              :tooltip-text="additionalInfoToggleTooltip"
              :aria-expanded="isAdditionalInfoExpanded"
              aria-controls="register-additional-info-body"
              data-testid="register-additional-info-toggle"
              @click="toggleAdditionalInfo"
            />
          </div>
          <div
            v-show="isAdditionalInfoExpanded"
            id="register-additional-info-body"
            class="form-row additional-info-grid"
          >
            <div class="form-group additional-info-field">
              <label for="inspectionsCount" class="label">Досмотрено посылок:</label>
              <Field
                id="inspectionsCount"
                name="inspectionsCount"
                type="number"
                min="0"
                step="1"
                class="form-control input"
                :class="{ 'is-invalid': errors.inspectionsCount }"
                :disabled="readOnly || isInitializing || registerLoadFailed"
              />
              <FieldError name="inspectionsCount" :errors="errors" />
            </div>
            <div class="form-group additional-info-field">
              <label for="cargoPlacesTotal" class="label">Количество мест:</label>
              <Field
                id="cargoPlacesTotal"
                name="cargoPlacesTotal"
                type="number"
                min="0"
                max="2147483647"
                step="1"
                class="form-control input"
                :class="{ 'is-invalid': errors.cargoPlacesTotal }"
                :disabled="readOnly || isInitializing || registerLoadFailed"
              />
              <FieldError name="cargoPlacesTotal" :errors="errors" />
            </div>
            <div class="form-group additional-info-field">
              <label for="decDate" class="label">Дата подачи ДТЭГ:</label>
              <Field
                id="decDate"
                name="decDate"
                type="date"
                class="form-control input"
                :class="{ 'is-invalid': errors.decDate }"
                :disabled="readOnly || isInitializing || registerLoadFailed"
              />
              <FieldError name="decDate" :errors="errors" />
            </div>
            <div class="form-group additional-info-field">
              <label for="releaseDate" class="label">Дата выпуска:</label>
              <Field
                id="releaseDate"
                name="releaseDate"
                type="date"
                class="form-control input"
                :class="{ 'is-invalid': errors.releaseDate }"
                :disabled="readOnly || isInitializing || registerLoadFailed"
              />
              <FieldError name="releaseDate" :errors="errors" />
            </div>
            <div class="form-group additional-info-field">
              <label for="withTransit" class="custom-checkbox">
                <Field
                  id="withTransit"
                  name="withTransit"
                  type="checkbox"
                  :value="true"
                  :unchecked-value="false"
                  class="custom-checkbox-input"
                  :disabled="readOnly || isInitializing || registerLoadFailed"
                />
                <span class="custom-checkbox-box"></span>
                <span class="label custom-checkbox-label">Транзит:</span>
              </label>
            </div>
          </div>
        </div>

        <div v-if="hasLoadReport" class="load-report-section" data-testid="register-load-report">
          <div class="load-report-header">
            <h2 class="section-title load-report-title">Отчёт о загрузке файла реестра</h2>
            <ActionButton
              :item="{}"
              :icon="loadReportToggleIcon"
              :iconSize="'2x'"
              :tooltip-text="loadReportToggleTooltip"
              :aria-expanded="isLoadReportExpanded"
              aria-controls="register-load-report-body"
              data-testid="register-load-report-toggle"
              @click="toggleLoadReport"
            />
          </div>
          <div
            v-if="isLoadReportExpanded"
            id="register-load-report-body"
            class="form-row load-report-grid"
          >
            <div
              v-for="field in loadReportFields"
              :key="field.key"
              class="form-group load-report-field"
            >
              <span class="label">{{ field.label }}:</span>
              <div class="readonly-field load-report-value">{{ field.value }}</div>
            </div>
          </div>
        </div>
      </div>

      <section v-if="!props.create" class="form-section alta-section" :inert="isSubmitting || undefined">
        <div class="alta-header">
          <h2 class="section-title alta-title">Интеграция с Альта-Софт</h2>
          <ActionButton
            :item="{}"
            :icon="isAltaExpanded ? 'fa-solid fa-angles-up' : 'fa-solid fa-angles-down'"
            :iconSize="'2x'"
            :tooltip-text="isAltaExpanded ? 'Скрыть настройки Альта-Софт' : 'Показать настройки Альта-Софт'"
            :aria-expanded="isAltaExpanded"
            aria-controls="register-alta-body"
            data-testid="register-alta-toggle"
            @click="isAltaExpanded = !isAltaExpanded"
          />
        </div>
        <div v-show="isAltaExpanded" id="register-alta-body" class="form-row alta-grid">
          <div class="form-group">
            <label for="altaDatabaseName" class="label">База данных реестра в Альта-Софт:</label>
            <Field
              as="select"
              name="altaDatabaseName"
              id="altaDatabaseName"
              class="form-control input"
              :class="{ 'is-invalid': errors.altaDatabaseName }"
              :disabled="readOnly || isInitializing || registerLoadFailed"
            >
              <option value="">Не выбрана</option>
              <option v-if="unavailableAltaDatabaseName" :value="unavailableAltaDatabaseName" disabled>
                {{ unavailableAltaDatabaseName }} (недоступна)
              </option>
              <option v-for="name in altaDatabaseNames" :key="name" :value="name">
                {{ name }}
              </option>
            </Field>
            <FieldError name="altaDatabaseName" :errors="errors" />
          </div>
        </div>
      </section>

      <!-- actions moved to header -->
      <div class="form-actions" style="display: none">
        <button class="button primary" type="submit" :disabled="isSubmitting || !canSubmit">
          <span v-show="isSubmitting && !actionDialogState.show" class="spinner-border spinner-border-sm mr-1"></span>
          <font-awesome-icon size="1x" icon="fa-solid fa-check-double" class="mr-1" />
          {{ getButton() }}
        </button>
        <button
          class="button secondary"
          type="button"
          @click="cancelEditing"
          :disabled="isSubmitting"
        >
          <font-awesome-icon size="1x" icon="fa-solid fa-xmark" class="mr-1" />
          Отменить
        </button>
      </div>
    </Form>
    <div v-if="item?.loading && !actionDialogState.show" class="text-center m-5">
      <span class="spinner-border spinner-border-lg align-center"></span>
    </div>
    <RegisterSplitDialogs v-if="splitSummary" :state="splitSummary" :open-output="splitSummary.close" @close="splitSummary.close()" />
    <ActionDialog v-else :action-dialog="actionDialogState" />
    <RegisterCurrencySelectionDialog
      :show="currencySelectionDialogState.show"
      :currencies="currencySelectionDialogState.currencies"
      @select="selectCurrency"
      @cancel="cancelCurrencySelection"
    />
    <ErrorDialog
      :show="errorDialogState.show"
      :title="errorDialogState.title"
      :message="errorDialogState.message"
      :missing-headers="errorDialogState.missingHeaders"
      :missing-columns="errorDialogState.missingColumns"
      @close="hideErrorDialog"
    />
  </div>
</template>

<style scoped>
.register-fields-fieldset {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.register-read-only-notice {
  margin-bottom: 1rem;
}

.form-section,
.form-row,
.form-group {
  overflow: visible !important;
}

.weight-section,
.additional-info-section,
.load-report-section {
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid #d7dbe1;
}

.alta-section {
  margin-top: 0.75rem;
}

.weight-section-header,
.additional-info-header,
.load-report-header,
.alta-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.weight-section-title,
.additional-info-title,
.load-report-title,
.alta-title {
  flex: 1;
  margin-bottom: 0;
}

.weight-grid,
.additional-info-grid,
.load-report-grid,
.alta-grid {
  margin-top: 0.75rem;
}

.weight-field,
.additional-info-field,
.load-report-field {
  min-width: 0;
}

.weight-value,
.load-report-value {
  min-height: 2.25rem;
}

/* Product name styling */
.product-name-label {
  width: calc(18.5% - 50px);
  min-width: 140px;
}

/* Override product name row alignment */
.product-name-row {
  display: flex;
  align-items: center;
}

/* Overlay state styling */
.form-disabled .form-control,
.form-disabled button,
.form-disabled select,
.form-disabled textarea,
.form-disabled .v-field,
.form-disabled .v-btn {
  pointer-events: none;
  opacity: 0.5;
  cursor: not-allowed;
}

.form-disabled .feacn-search-wrapper {
  pointer-events: auto;
  opacity: 1;
}

.register-status-input {
  display: inline-flex;
  align-items: center;
  padding: 0;
  overflow: hidden;
}

.register-status-input:focus-within {
  background-color: #fff;
  border: 1px solid var(--primary-color);
  box-shadow: none;
}

.register-status-input :deep(.register-status-input-select) {
  width: 100%;
  height: 100%;
  font-family: inherit;
  font-size: inherit;
  line-height: inherit;
}

.register-status-input :deep(.v-input),
.register-status-input :deep(.v-input__control),
.register-status-input :deep(.v-field),
.register-status-input :deep(.v-field__field),
.register-status-input :deep(.v-field__input) {
  width: 100%;
  height: 100%;
  min-height: 100%;
  font-family: inherit;
  font-size: inherit;
  line-height: inherit;
}

.register-status-input :deep(.v-field) {
  background: transparent;
  box-shadow: none;
}

.register-status-input :deep(.v-field__overlay),
.register-status-input :deep(.v-field__outline) {
  display: none;
}

.register-status-input :deep(.v-field__input) {
  align-items: center;
  padding: 0 0.35rem;
}

.register-status-input :deep(.v-field__append-inner) {
  align-items: center;
  height: 100%;
  padding-top: 0;
}

.register-status-input :deep(.v-select__selection) {
  margin: 0;
}

.custom-checkbox {
  gap: 0.75rem;
  width: 100%;
  line-height: 1.4;
}

.custom-checkbox-box {
  margin-top: 0.2rem;
}

.custom-checkbox-label {
  word-wrap: break-word;
}

.custom-checkbox.disabled {
  opacity: 0.5;
  pointer-events: none;
}

.custom-checkbox-input:disabled + .custom-checkbox-box {
  background-color: #ccc;
}

#fileName.readonly-field {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  display: block;
  max-width: 100%;
}
</style>
