import { describe, expect, it } from 'vitest'
import {
  getAdditionalCoverageAvailabilityView,
  getAdditionalCoverageStatusAction,
  getAdditionalCoverageStatusView,
  getImportedCoverageLinkStatusView,
  isAdditionalCoverageStatus,
} from '~/lib/status/additionalCoverages'

/**
 * Lógica de apresentação da disponibilidade e do vínculo da Cobertura Adicional na curadoria
 * (RN-108, RN-044). O status é renderizado pelo nome estável do contrato (nunca por posição
 * ordinal); estes testes blindam esse mapa contra regressão silenciosa (troca de rótulo ou cor).
 */

describe('RN-108 — disponibilidade da Cobertura Adicional na curadoria', () => {
  it('rotula as três situações por nome estável', () => {
    expect(getAdditionalCoverageAvailabilityView('Offered').label).toBe('Oferecida')
    expect(getAdditionalCoverageAvailabilityView('NoActiveLink').label).toBe('Sem vínculo ativo')
    expect(getAdditionalCoverageAvailabilityView('Inactivated').label).toBe('Inativada')
  })

  it('marca como desconhecida uma situação fora do contrato, sem quebrar', () => {
    const view = getAdditionalCoverageAvailabilityView('Whatever')

    expect(view.known).toBe(false)
    expect(view.label).toBe('Desconhecida')
  })

  it('valores ausentes também degradam com segurança', () => {
    expect(getAdditionalCoverageAvailabilityView(null).known).toBe(false)
    expect(getAdditionalCoverageAvailabilityView(undefined).known).toBe(false)
  })

  it.each(['constructor', 'toString', '__proto__'])(
    'degrada para Desconhecida em vez de herdar de Object.prototype (%s)',
    (value) => {
      const view = getAdditionalCoverageAvailabilityView(value)

      expect(view.known).toBe(false)
      expect(view.label).toBe('Desconhecida')
    },
  )
})

describe('RN-044 — situação do vínculo na curadoria', () => {
  it('rotula Ativo e Inativo', () => {
    expect(getImportedCoverageLinkStatusView('Active').label).toBe('Ativo')
    expect(getImportedCoverageLinkStatusView('Inactive').label).toBe('Inativo')
  })

  it('marca como desconhecida uma situação fora do contrato, sem quebrar', () => {
    const view = getImportedCoverageLinkStatusView('Whatever')

    expect(view.known).toBe(false)
    expect(view.label).toBe('Desconhecida')
  })

  it.each(['constructor', 'toString', '__proto__'])(
    'degrada para Desconhecida em vez de herdar de Object.prototype (%s)',
    (value) => {
      const view = getImportedCoverageLinkStatusView(value)

      expect(view.known).toBe(false)
      expect(view.label).toBe('Desconhecida')
    },
  )
})

describe('mapas existentes — status da Cobertura Adicional canônica (regressão)', () => {
  it('permanecem intactos após o acréscimo dos mapas de disponibilidade e vínculo', () => {
    expect(isAdditionalCoverageStatus('Active')).toBe(true)
    expect(getAdditionalCoverageStatusView('Active')).toMatchObject({ label: 'Ativa', known: true })
    expect(getAdditionalCoverageStatusAction('Active').targetStatus).toBe('Inactive')
  })
})
