<script setup>
// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks UI application

defineProps({
  view: { type: String, required: true }
})

const messages = {
  editor: 'Изменения посылки и выгрузка накладных запрещены.',
  list: 'Изменения реестра или посылок, а также выгрузка накладных запрещены.'
}
</script>

<template>
  <div class="alert alert-warning read-only-notice">{{ messages[view] }}</div>
</template>
