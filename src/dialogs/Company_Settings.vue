<script setup>
// Copyright (C) 2025-2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

import FieldError from '@/components/FieldError.vue'
import PageAlertRegion from '@/components/PageAlertRegion.vue'
import { focusFirstInvalidField } from '@/helpers/form.validation.helpers.js'
import { runWithAlert } from '@/helpers/notification.helpers.js'
import { reportFormError } from '@/helpers/error.helpers.js'
import { ref, computed, watch } from 'vue'
import router from '@/router'
import { storeToRefs } from 'pinia'
import { Form, Field } from 'vee-validate'
import * as Yup from 'yup'
import { useCompaniesStore } from '@/stores/companies.store.js'
import { useAlertStore } from '@/stores/alert.store.js'
import { useCountriesStore } from '@/stores/countries.store.js'
import ActionButton from '@/components/ActionButton.vue'
import CompanyRegisterOutputFormatsTable from '@/components/CompanyRegisterOutputFormatsTable.vue'
import { useAuthStore } from '@/stores/auth.store.js'

const props = defineProps({
  mode: {
    type: String,
    required: true,
    validator: (value) => ['create', 'edit'].includes(value)
  },
  companyId: {
    type: Number,
    required: false
  }
})

const companiesStore = useCompaniesStore()
const countriesStore = useCountriesStore()
const authStore = useAuthStore()
const { isSrLogistPlus } = storeToRefs(authStore)
const { countries } = storeToRefs(countriesStore)

// Check if we're in create mode
const isCreate = computed(() => props.mode === 'create')

let company = ref({
  inn: '',
  kpp: '',
  ogrn: '',
  name: '',
  shortName: '',
  countryIsoNumeric: null,
  postalCode: '',
  city: '',
  street: '',
  email: '',
  phone: '',
  code: '',
  wbSync: false,
  titleSignatureStamp: null
})

// store base64 and mime separately. backend expects raw base64 for byte[] binding.
const signatureStampBase64 = ref(null)
const signatureStampMime = ref(null)
const fileInputRef = ref(null)
const alertStore = useAlertStore()
const submitButtonRef = ref(null)
const submitting = ref(false)

function submitCompanyForm() {
  try {
    submitButtonRef.value.click()
  } catch (error) {
    alertStore.error(error, { fallback: 'Не удалось сохранить компанию' })
  }
}

async function cancel() {
  try {
    await router.push('/companies')
  } catch (error) {
    alertStore.error(error, {
      fallback: 'Не удалось вернуться к списку компаний'
    })
  }
}

await runWithAlert(() => countriesStore.ensureLoaded(), {
  fallback: 'Не удалось загрузить страны'
})

function parseStampValue(value) {
  if (!value) return { base64: null, mime: null }
  if (typeof value === 'string' && value.startsWith('data:')) {
    const m = value.match(/^data:([^;]+);base64,(.*)$/)
    if (m) return { base64: m[2], mime: m[1] }
  }
  // assume raw base64 without mime
  if (typeof value === 'string') {
    return { base64: value, mime: null }
  }
  return { base64: null, mime: null }
}

// expose a computed data URI for template/preview use
const signatureStamp = computed(() => {
  if (!signatureStampBase64.value) return null
  const mime = signatureStampMime.value || 'image/png'
  return `data:${mime};base64,${signatureStampBase64.value}`
})

if (!isCreate.value) {
  ;({ company } = storeToRefs(companiesStore))
  await runWithAlert(() => companiesStore.getById(props.companyId), {
    fallback: 'Не удалось загрузить компанию'
  })
  const parsed = parseStampValue(company.value?.titleSignatureStamp)
  signatureStampBase64.value = parsed.base64
  signatureStampMime.value = parsed.mime
  watch(
    () => company.value?.titleSignatureStamp,
    (newValue) => {
      const p = parseStampValue(newValue)
      signatureStampBase64.value = p.base64
      signatureStampMime.value = p.mime
    }
  )
} else {
  const p = parseStampValue(company.value.titleSignatureStamp)
  signatureStampBase64.value = p.base64
  signatureStampMime.value = p.mime
}

// Get page title
function getTitle() {
  return isCreate.value ? 'Регистрация компании' : 'Изменить информацию о компании'
}

// Get button text
function getButtonText() {
  return isCreate.value ? 'Создать' : 'Сохранить'
}

// Validation schema
const schema = Yup.object({
  inn: Yup.string().required('ИНН обязателен'),
  kpp: Yup.string(),
  ogrn: Yup.string(),
  name: Yup.string(),
  shortName: Yup.string().required('Краткое название обязательно'),
  countryIsoNumeric: Yup.number().required('Страна обязательна'),
  postalCode: Yup.string(),
  city: Yup.string(),
  street: Yup.string(),
  email: Yup.string().nullable().email('Неверный формат электронной почты'),
  phone: Yup.string().nullable(),
  code: Yup.string().nullable(),
  wbSync: Yup.boolean().default(false),
  titleSignatureStamp: Yup.string().nullable()
})

function normalizeValues(values) {
  if (values && typeof values === 'object' && values.value && typeof values.value === 'object') {
    return values.value
  }
  return values
}

// getStampPreview removed — `signatureStamp` computed already returns a proper data URI or null

function openFileDialog() {
  fileInputRef.value?.click()
}

function onStampSelected(event) {
  const file = event.target?.files?.[0]
  if (!file) {
    return
  }
  if (!file.type.startsWith('image/')) {
    // inform the user why the file was rejected via the global alert store
    alertStore.error('Выбранный файл не является изображением.')
    event.target.value = ''
    return
  }
  const reader = new FileReader()
  const inputEl = event.target
  reader.onload = () => {
    const result = String(reader.result || '')
    if (result.startsWith('data:')) {
      const m = result.match(/^data:([^;]+);base64,(.*)$/)
      if (m) {
        signatureStampMime.value = m[1]
        signatureStampBase64.value = m[2]
        return
      }
    }
    // If the data URI is malformed, inform the user and do not set the values
    alertStore.error('Не удалось обработать изображение. Пожалуйста, выберите другой файл.')
    if (inputEl) inputEl.value = ''
  }
  reader.onerror = () => {
    // FileReader failed (e.g., file read error). Inform user and clear input.
    alertStore.error('Ошибка при чтении файла. Пожалуйста, попробуйте ещё раз.')
    if (inputEl) inputEl.value = ''
  }
  reader.readAsDataURL(file)
}

function removeStamp() {
  signatureStampBase64.value = null
  signatureStampMime.value = null
  if (fileInputRef.value) {
    fileInputRef.value.value = ''
  }
}

// Form submission
async function returnAfterSave() {
  try {
    await router.push('/companies')
    return true
  } catch (error) {
    alertStore.error(error, {
      fallback: 'Компания сохранена, но не удалось вернуться к списку компаний'
    })
    return false
  }
}

function onSubmit(values, { setErrors } = {}) {
  if (submitting.value) return Promise.resolve(false)
  submitting.value = true
  const normalizedValues = normalizeValues(values) || {}
  const payload = {
    ...normalizedValues,
    wbSync: normalizedValues.wbSync === true,
    // send full data URI here; fetch.wrapper will strip the prefix before sending over network
    // keeping data URI preserves MIME for tests and local state
    titleSignatureStamp: signatureStamp.value || null
  }

  if (isCreate.value) {
    return companiesStore
      .create(payload)
      .then(returnAfterSave)
      .catch((error) => {
        if (error.message?.includes('409')) {
          alertStore.error('Компания с таким ИНН уже существует')
        } else {
          reportFormError(error, {
            setErrors,
            alertStore,
            fallback: 'Ошибка при регистрации компании'
          })
        }
      })
      .finally(() => { submitting.value = false })
  } else {
    return companiesStore
      .update(props.companyId, payload)
      .then(returnAfterSave)
      .catch((error) => {
        reportFormError(error, {
          setErrors,
          alertStore,
          fallback: 'Ошибка при сохранении информации о компании'
        })
      })
      .finally(() => { submitting.value = false })
  }
}
</script>

<template>
  <div class="settings form-3">
    <div class="header-with-actions">
      <h1 class="primary-heading">{{ getTitle() }}</h1>
      <div class="header-actions">
        <ActionButton
          :item="null"
          icon="fa-solid fa-check-double"
          icon-size="2x"
          :tooltip-text="getButtonText()"
          :disabled="submitting"
          data-testid="company-save-action"
          @click="submitCompanyForm"
        />
        <ActionButton
          :item="null"
          icon="fa-solid fa-xmark"
          icon-size="2x"
          tooltip-text="Отменить"
          :disabled="submitting"
          data-testid="company-cancel-action"
          @click="cancel"
        />
      </div>
    </div>
    <hr class="hr" />

    <PageAlertRegion />
    <Form
      @invalid-submit="focusFirstInvalidField"
      @submit="onSubmit"
      :initial-values="company"
      :validation-schema="schema"
      v-slot="{ errors }"
    >
      <button ref="submitButtonRef" type="submit" class="sr-only" tabindex="-1" aria-hidden="true">{{ getButtonText() }}</button>
      <div class="form-group">
        <label for="inn" class="label">ИНН:</label>
        <Field
          name="inn"
          id="inn"
          type="text"
          class="form-control input"
          :class="{ 'is-invalid': errors.inn }"
          placeholder="ИНН"
        />
        <FieldError name="inn" :errors="errors" />
      </div>

      <div class="form-group">
        <label for="kpp" class="label">КПП:</label>
        <Field
          name="kpp"
          id="kpp"
          type="text"
          class="form-control input"
          :class="{ 'is-invalid': errors.kpp }"
          placeholder="КПП"
        />
        <FieldError name="kpp" :errors="errors" />
      </div>
      <div class="form-group">
        <label for="ogrn" class="label">ОГРН:</label>
        <Field
          name="ogrn"
          id="ogrn"
          type="text"
          class="form-control input"
          :class="{ 'is-invalid': errors.ogrn }"
          placeholder="ОГРН"
        />
        <FieldError name="ogrn" :errors="errors" />
      </div>

      <div class="form-group">
        <label for="name" class="label">Название:</label>
        <Field
          name="name"
          id="name"
          type="text"
          class="form-control input"
          :class="{ 'is-invalid': errors.name }"
          placeholder="Название"
        />
        <FieldError name="name" :errors="errors" />
      </div>

      <div class="form-group">
        <label for="shortName" class="label">Краткое название:</label>
        <Field
          name="shortName"
          id="shortName"
          type="text"
          class="form-control input"
          :class="{ 'is-invalid': errors.shortName }"
          placeholder="Краткое название"
        />
        <FieldError name="shortName" :errors="errors" />
      </div>

      <div class="form-group">
        <label for="countryIsoNumeric" class="label">Страна:</label>
        <Field
          name="countryIsoNumeric"
          id="countryIsoNumeric"
          as="select"
          class="form-control input"
          :class="{ 'is-invalid': errors.countryIsoNumeric }"
        >
          <option value="">Выберите страну</option>
          <option v-for="country in countries" :key="country.id" :value="country.isoNumeric">
            {{ country.nameRuOfficial }}
          </option>
        </Field>
        <FieldError name="countryIsoNumeric" :errors="errors" />
      </div>

      <div class="form-group">
        <label for="postalCode" class="label">Почтовый индекс:</label>
        <Field
          name="postalCode"
          id="postalCode"
          type="text"
          class="form-control input"
          :class="{ 'is-invalid': errors.postalCode }"
          placeholder="Почтовый индекс"
        />
        <FieldError name="postalCode" :errors="errors" />
      </div>

      <div class="form-group">
        <label for="city" class="label">Город:</label>
        <Field
          name="city"
          id="city"
          type="text"
          class="form-control input"
          :class="{ 'is-invalid': errors.city }"
          placeholder="Город"
        />
        <FieldError name="city" :errors="errors" />
      </div>

      <div class="form-group">
        <label for="street" class="label">Улица:</label>
        <Field
          name="street"
          id="street"
          type="text"
          class="form-control input"
          :class="{ 'is-invalid': errors.street }"
          placeholder="Улица"
        />
        <FieldError name="street" :errors="errors" />
      </div>

      <div class="form-group">
        <label for="email" class="label">Адрес электронной почты:</label>
        <Field
          name="email"
          id="email"
          type="email"
          class="form-control input"
          :class="{ 'is-invalid': errors.email }"
          placeholder="Адрес электронной почты"
        />
        <FieldError name="email" :errors="errors" />
      </div>

      <div class="form-group">
        <label for="phone" class="label">Телефон:</label>
        <Field
          name="phone"
          id="phone"
          type="text"
          class="form-control input"
          :class="{ 'is-invalid': errors.phone }"
          placeholder="Телефон"
        />
        <FieldError name="phone" :errors="errors" />
      </div>

      <div class="form-group">
        <label for="code" class="label">Код:</label>
        <Field
          name="code"
          id="code"
          type="text"
          class="form-control input"
          :class="{ 'is-invalid': errors.code }"
          placeholder="Код"
        />
        <FieldError name="code" :errors="errors" />
      </div>

      <div class="form-group">
        <label for="wbSync" class="label">Синхронизация с ООО "РВБ"</label>
        <div class="checkbox-item company-wb-sync">
          <Field id="wbSync" name="wbSync" type="checkbox" class="checkbox checkbox-styled"
            :value="true" :unchecked-value="false" />
          <label for="wbSync" aria-hidden="true"></label>
        </div>
        <FieldError name="wbSync" :errors="errors" />
      </div>

      <div class="form-group signature-stamp-group">
        <label class="label">Подпись / печать:</label>
        <input
          ref="fileInputRef"
          type="file"
          accept="image/*"
          class="sr-only"
          data-testid="signature-stamp-input"
          @change="onStampSelected"
        />
        <div class="signature-stamp">
          <div class="signature-actions">
            <ActionButton
              :item="company"
              icon="fa-solid fa-file-import"
              :tooltip-text="signatureStamp ? 'Заменить изображение' : 'Загрузить изображение'"
              icon-size="2x"
              @click="openFileDialog"
              data-testid="signature-stamp-upload"
            />
            <ActionButton
              v-if="signatureStamp"
              :item="company"
              icon="fa-solid fa-trash-can"
              tooltip-text="Удалить изображение"
              icon-size="2x"
              @click="removeStamp"
              data-testid="remove-signature-stamp"
            />
          </div>
          <div v-if="signatureStamp" class="signature-preview">
            <img
              :src="signatureStamp"
              alt="Подпись или печать"
              data-testid="signature-stamp-preview"
            />
          </div>
        </div>
      </div>

    </Form>
    <CompanyRegisterOutputFormatsTable
      v-if="!isCreate && isSrLogistPlus"
      :company-id="props.companyId"
    />
  </div>
</template>

<style scoped>
.company-wb-sync { display: flex; align-items: center; }
.company-wb-sync .checkbox-styled + label { margin: 0; padding: 0; width: auto; min-width: 0; }
.company-wb-sync .checkbox-styled + label::after { margin-left: 0; margin-right: 0; }
.company-wb-sync .checkbox-styled + label::before { top: 0; right: 2px; }

.signature-stamp {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.signature-preview {
  max-width: 400px;
  max-height: 240px;
}

.signature-preview img {
  max-width: 100%;
  max-height: 240px;
  border: 1px solid var(--border-color, #ccc);
  border-radius: 4px;
  object-fit: contain;
}

.signature-actions {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

/* Ensure hover scaling of ActionButton icons is not clipped */
.signature-stamp-group {
  /* Provide enough vertical space and allow overflow */
  min-height: 70px; /* accommodates 2x icon scaled to 1.2 */
  overflow: visible;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  border: 0;
}
</style>
