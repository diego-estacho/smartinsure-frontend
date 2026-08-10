import type { AppIconName } from '~/lib/icons'

export const additionalCoverageStatuses = {
  active: 'Active',
  inactive: 'Inactive',
} as const

export type AdditionalCoverageStatus = typeof additionalCoverageStatuses[keyof typeof additionalCoverageStatuses]

type AdditionalCoverageStatusView = {
  label: string
  color: string
  known: boolean
}

type AdditionalCoverageStatusAction = {
  targetStatus: AdditionalCoverageStatus | null
  label: string
  shortLabel: string
  icon: AppIconName
  color: string
  successMessage: string
  disabled: boolean
}

const additionalCoverageStatusViews = {
  [additionalCoverageStatuses.active]: { label: 'Ativa', color: 'success' },
  [additionalCoverageStatuses.inactive]: { label: 'Inativa', color: 'error' },
} as const satisfies Record<AdditionalCoverageStatus, Omit<AdditionalCoverageStatusView, 'known'>>

const disabledAdditionalCoverageStatusAction: AdditionalCoverageStatusAction = {
  targetStatus: null,
  label: 'Ação indisponível',
  shortLabel: 'Indisponível',
  icon: 'powerOff',
  color: 'secondary',
  successMessage: '',
  disabled: true,
}

// RN-040/RN-044: a Cobertura Adicional canônica nunca é excluída — sai de operação por Inativação;
// o ciclo alterna Ativa ↔ Inativa. A reconciliação da importação nunca a desativa (RN-044).
const additionalCoverageStatusActions = {
  [additionalCoverageStatuses.active]: {
    targetStatus: additionalCoverageStatuses.inactive,
    label: 'Inativar Cobertura Adicional',
    shortLabel: 'Inativar',
    icon: 'powerOff',
    color: 'error',
    successMessage: 'Cobertura Adicional inativada.',
    disabled: false,
  },
  [additionalCoverageStatuses.inactive]: {
    targetStatus: additionalCoverageStatuses.active,
    label: 'Ativar Cobertura Adicional',
    shortLabel: 'Ativar',
    icon: 'power',
    color: 'primary',
    successMessage: 'Cobertura Adicional ativada.',
    disabled: false,
  },
} as const satisfies Record<AdditionalCoverageStatus, AdditionalCoverageStatusAction>

export function isAdditionalCoverageStatus(
  status: string | null | undefined,
): status is AdditionalCoverageStatus {
  return status === additionalCoverageStatuses.active || status === additionalCoverageStatuses.inactive
}

export function getAdditionalCoverageStatusView(
  status: string | null | undefined,
): AdditionalCoverageStatusView {
  if (!isAdditionalCoverageStatus(status)) {
    return { label: 'Desconhecida', color: 'warning', known: false }
  }

  return {
    ...additionalCoverageStatusViews[status],
    known: true,
  }
}

export function getAdditionalCoverageStatusAction(
  status: string | null | undefined,
): AdditionalCoverageStatusAction {
  if (!isAdditionalCoverageStatus(status)) {
    return disabledAdditionalCoverageStatusAction
  }

  return additionalCoverageStatusActions[status]
}

// RN-108: a curadoria apresenta a disponibilidade em três situações que se excluem — a derivação é
// do servidor (ADR-004); aqui só se rotula. `NoActiveLink` e `Inactivated` são motivos diferentes de
// a cobertura não aparecer na cotação e pedem ações opostas do Administrador.
export const additionalCoverageAvailabilities = {
  offered: 'Offered',
  noActiveLink: 'NoActiveLink',
  inactivated: 'Inactivated',
} as const

export type AdditionalCoverageAvailability =
  typeof additionalCoverageAvailabilities[keyof typeof additionalCoverageAvailabilities]

type AdditionalCoverageAvailabilityView = {
  label: string
  color: string
  known: boolean
}

const additionalCoverageAvailabilityViews = {
  [additionalCoverageAvailabilities.offered]: { label: 'Oferecida', color: 'success' },
  [additionalCoverageAvailabilities.noActiveLink]: { label: 'Sem vínculo ativo', color: 'warning' },
  [additionalCoverageAvailabilities.inactivated]: { label: 'Inativada', color: 'error' },
} as const satisfies Record<AdditionalCoverageAvailability, Omit<AdditionalCoverageAvailabilityView, 'known'>>

export function isAdditionalCoverageAvailability(
  value: string | null | undefined,
): value is AdditionalCoverageAvailability {
  return (
    value === additionalCoverageAvailabilities.offered
    || value === additionalCoverageAvailabilities.noActiveLink
    || value === additionalCoverageAvailabilities.inactivated
  )
}

export function getAdditionalCoverageAvailabilityView(
  value: string | null | undefined,
): AdditionalCoverageAvailabilityView {
  if (!isAdditionalCoverageAvailability(value)) {
    return { label: 'Desconhecida', color: 'warning', known: false }
  }

  return {
    ...additionalCoverageAvailabilityViews[value],
    known: true,
  }
}

// RN-044: o vínculo Inativo continua visível na curadoria, com a sua situação — só não sustenta a
// disponibilidade da canônica.
export const importedCoverageLinkStatuses = {
  active: 'Active',
  inactive: 'Inactive',
} as const

export type ImportedCoverageLinkStatus =
  typeof importedCoverageLinkStatuses[keyof typeof importedCoverageLinkStatuses]

type ImportedCoverageLinkStatusView = {
  label: string
  color: string
  known: boolean
}

const importedCoverageLinkStatusViews = {
  [importedCoverageLinkStatuses.active]: { label: 'Ativo', color: 'success' },
  [importedCoverageLinkStatuses.inactive]: { label: 'Inativo', color: 'error' },
} as const satisfies Record<ImportedCoverageLinkStatus, Omit<ImportedCoverageLinkStatusView, 'known'>>

export function isImportedCoverageLinkStatus(
  value: string | null | undefined,
): value is ImportedCoverageLinkStatus {
  return value === importedCoverageLinkStatuses.active || value === importedCoverageLinkStatuses.inactive
}

export function getImportedCoverageLinkStatusView(
  value: string | null | undefined,
): ImportedCoverageLinkStatusView {
  if (!isImportedCoverageLinkStatus(value)) {
    return { label: 'Desconhecida', color: 'warning', known: false }
  }

  return {
    ...importedCoverageLinkStatusViews[value],
    known: true,
  }
}
