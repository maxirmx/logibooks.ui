// Copyright (C) 2026 Maxim [maxirmx] Samsonov (www.sw.consulting)
// All rights reserved.
// This file is a part of Logibooks ui application

export function wbSyncSummary(result) {
  const prefix = result.simulation ? 'Имитация передачи статусов' : 'Передача статусов в ООО "РВБ"'
  const simulationHistoryFailed = result.issues?.some(issue => issue.kind === 'SimulationHistoryNotSaved')
  const simulated = simulationHistoryFailed ? `имитаций сохранено в истории: ${result.simulated}` : `имитировано: ${result.simulated}`
  const delivered = result.simulation ? simulated : `передано: ${result.reported}, уже передано: ${result.duplicates}`
  return `${prefix}. Обработано: ${result.processed} из ${result.total}; ${delivered}; пропущено: ${result.skipped}; отклонено: ${result.rejected}; конфликтов: ${result.conflicts}`
}

export function wbSyncIssueText(issue) {
  const labels = {
    MissingIdentifiers: 'Не указан ШК или трек-номер',
    SourceConflict: 'Данные посылки изменились или посылка удалена',
    Rejected: 'Статус отклонён РВБ',
    HistoryNotSaved: 'Ответ РВБ получен, история не сохранена',
    SimulationHistoryNotSaved: 'Имитация выполнена, история не сохранена',
    OutcomeUnknown: 'Результат передачи не подтверждён'
  }
  return (labels[issue.kind] || 'Не удалось обработать посылку') + (issue.wbCode == null ? '' : ` (код ошибки: ${issue.wbCode})`) +
    (issue.remoteAccepted ? '. РВБ подтвердил статус; не повторяйте передачу без проверки' : '')
}

// Accept only typed WB failures or the standard authorization-filter envelope.
export function isWbSyncServerError(error) {
  const data = error?.data
  return typeof data?.msg === 'string' && data.msg.length > 0 && data.errors != null && typeof data.errors === 'object' &&
    !Array.isArray(data.errors) && (typeof data.code === 'string' && data.code.startsWith('WbSync') || [401, 403].includes(error.status))
}
