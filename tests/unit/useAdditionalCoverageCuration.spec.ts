import { describe, expect, it } from 'vitest'
import {
  buildLinksCsv,
  collectInsurerOptions,
  collectModalityOptions,
  filterCoverages,
  filterPending,
  paginate,
} from '../../app/composables/useAdditionalCoverageCuration'
import type { CanonicalCoverageItem, LinkedCoverageItem, PendingCoverageItem } from '../../app/composables/useAdditionalCoverageMap'

/**
 * Recorte da curadoria de Coberturas Adicionais (RN-108): funções puras de busca, filtro,
 * paginação e exportação. O filtro atravessa os dois níveis — Seguradora, Modalidade Importada e
 * situação do vínculo filtram os VÍNCULOS, não as canônicas; a canônica some quando fica sem
 * nenhum vínculo correspondente.
 */

const AXA = '11111111-1111-1111-1111-111111111111'
const SOMBRERO = '22222222-2222-2222-2222-222222222222'

function link(overrides: Partial<LinkedCoverageItem> = {}): LinkedCoverageItem {
  return {
    importedCoverageId: crypto.randomUUID(),
    insurerId: AXA,
    insurerName: 'AXA Seguros S.A.',
    insurerTradeName: 'AXA',
    modalityName: 'Executante construtor',
    coverageName: 'Multas e penalidades',
    status: 'Active',
    ...overrides,
  }
}

function coverage(
  name: string,
  linked: LinkedCoverageItem[],
  availability = 'Offered',
): CanonicalCoverageItem {
  return { id: crypto.randomUUID(), name, status: 'Active', availability, linked }
}

function pendingItem(overrides: Partial<PendingCoverageItem> = {}): PendingCoverageItem {
  return {
    id: crypto.randomUUID(),
    importedModalityId: crypto.randomUUID(),
    insurerId: AXA,
    insurerName: 'AXA Seguros S.A.',
    insurerTradeName: 'AXA',
    modalityName: 'Executante construtor',
    coverageName: 'Multas e penalidades',
    importedAt: '2026-08-01T00:00:00Z',
    ...overrides,
  }
}

const emptyCriteria = {
  search: '',
  insurerId: null,
  modalityName: null,
  availability: null,
  linkStatus: null,
}

describe('RN-108 — o filtro atravessa os dois níveis', () => {
  it('filtra os vínculos e esconde a cobertura que fica sem nenhum', () => {
    const multas = coverage('Multas', [link()])
    const trabalhista = coverage('Trabalhista', [link({ insurerId: SOMBRERO })])

    const result = filterCoverages([multas, trabalhista], { ...emptyCriteria, insurerId: AXA })

    expect(result).toHaveLength(1)
    expect(result[0]!.name).toBe('Multas')
    expect(result[0]!.linked).toHaveLength(1)
  })

  it('mantém a cobertura cujos vínculos sobrevivem, com só os que atendem', () => {
    const multas = coverage('Multas', [link(), link({ insurerId: SOMBRERO })])

    const [result] = filterCoverages([multas], { ...emptyCriteria, insurerId: AXA })

    expect(result!.linked).toHaveLength(1)
    expect(result!.linked[0]!.insurerId).toBe(AXA)
  })

  it('filtra por Modalidade Importada sem apagar os vínculos de outra modalidade na mesma cobertura', () => {
    const multas = coverage('Multas', [
      link({ modalityName: 'Executante construtor' }),
      link({ modalityName: 'Empreiteiro global', insurerId: SOMBRERO }),
    ])

    const [result] = filterCoverages([multas], { ...emptyCriteria, modalityName: 'Empreiteiro global' })

    expect(result!.linked).toHaveLength(1)
    expect(result!.linked[0]!.modalityName).toBe('Empreiteiro global')
  })

  it('filtra por situação do vínculo sem apagar a disponibilidade derivada', () => {
    const multas = coverage('Multas', [link(), link({ status: 'Inactive' })])

    const [result] = filterCoverages([multas], { ...emptyCriteria, linkStatus: 'Inactive' })

    expect(result!.linked).toHaveLength(1)
    // A disponibilidade vem do servidor e não é recalculada no cliente (ADR-004).
    expect(result!.availability).toBe('Offered')
  })

  it('a busca varre nome da cobertura, nome de origem, seguradora e modalidade', () => {
    const multas = coverage('Multas', [link()])

    expect(filterCoverages([multas], { ...emptyCriteria, search: 'penalidades' })).toHaveLength(1)
    expect(filterCoverages([multas], { ...emptyCriteria, search: 'sombrero' })).toHaveLength(0)
    expect(filterCoverages([multas], { ...emptyCriteria, search: 'construtor' })).toHaveLength(1)
    expect(filterCoverages([multas], { ...emptyCriteria, search: 'MULTAS' })).toHaveLength(1)
  })

  it('a busca ignora acentuação (nome de origem casa mesmo sem digitar o acento)', () => {
    const multas = coverage('Multas', [link({ coverageName: 'Manutenção predial' })])

    expect(filterCoverages([multas], { ...emptyCriteria, search: 'manutencao' })).toHaveLength(1)
  })

  it('busca por nome de vínculo esconde os vínculos que não casam, mas mantém a cobertura', () => {
    const multas = coverage('Multas', [link(), link({ insurerId: SOMBRERO, insurerName: 'Sombrero Cia' })])

    const [result] = filterCoverages([multas], { ...emptyCriteria, search: 'sombrero' })

    expect(result!.linked).toHaveLength(1)
    expect(result!.linked[0]!.insurerId).toBe(SOMBRERO)
  })

  it('busca que casa pelo nome da cobertura preserva todos os vínculos', () => {
    const multas = coverage('Multas', [link(), link({ insurerId: SOMBRERO })])

    const [result] = filterCoverages([multas], { ...emptyCriteria, search: 'multas' })

    expect(result!.linked).toHaveLength(2)
  })

  it('busca por nome não ressuscita cobertura que o filtro de vínculo esvaziou', () => {
    const multas = coverage('Multas', [link()]) // só tem vínculo da AXA

    const result = filterCoverages([multas], { ...emptyCriteria, insurerId: SOMBRERO, search: 'multas' })

    expect(result).toHaveLength(0)
  })

  it('busca por nome com filtro de vínculo mantém a cobertura só com os vínculos que passaram', () => {
    const multas = coverage('Multas', [link(), link({ insurerId: SOMBRERO })])

    const [result] = filterCoverages([multas], { ...emptyCriteria, insurerId: AXA, search: 'multas' })

    expect(result).toBeDefined()
    expect(result!.linked).toHaveLength(1)
    expect(result!.linked[0]!.insurerId).toBe(AXA)
  })

  it('filtra a cobertura pela disponibilidade sem tocar nos vínculos', () => {
    const multas = coverage('Multas', [link()], 'Offered')
    const orfa = coverage('Órfã', [link({ status: 'Inactive' })], 'NoActiveLink')

    const result = filterCoverages([multas, orfa], { ...emptyCriteria, availability: 'NoActiveLink' })

    expect(result.map(item => item.name)).toEqual(['Órfã'])
    expect(result[0]!.linked).toHaveLength(1)
  })

  it('sem nenhum recorte, devolve tudo — inclusive a canônica sem nenhum vínculo', () => {
    const orfa = coverage('Órfã', [], 'NoActiveLink')

    expect(filterCoverages([orfa], emptyCriteria)).toHaveLength(1)
  })
})

describe('filterPending (RN-108)', () => {
  it('filtra pendências por Seguradora e por Modalidade Importada', () => {
    const axaItem = pendingItem()
    const sombreroItem = pendingItem({ insurerId: SOMBRERO, modalityName: 'Empreiteiro global' })

    expect(filterPending([axaItem, sombreroItem], { ...emptyCriteria, insurerId: AXA })).toEqual([axaItem])
    expect(filterPending([axaItem, sombreroItem], { ...emptyCriteria, modalityName: 'Empreiteiro global' })).toEqual([sombreroItem])
  })

  it('busca varre nome de origem, seguradora e modalidade, sem diferenciar caixa', () => {
    const item = pendingItem({ coverageName: 'Manutenção predial' })

    expect(filterPending([item], { ...emptyCriteria, search: 'MANUTENÇÃO' })).toEqual([item])
    expect(filterPending([item], { ...emptyCriteria, search: 'ausente' })).toEqual([])
  })
})

describe('paginate', () => {
  it('devolve a faixa exibida e o total de páginas', () => {
    const result = paginate(Array.from({ length: 23 }, (_, i) => i), 3, 10)

    expect(result.items).toEqual([20, 21, 22])
    expect(result.from).toBe(21)
    expect(result.to).toBe(23)
    expect(result.total).toBe(23)
    expect(result.pageCount).toBe(3)
  })

  it('não estoura quando a lista está vazia', () => {
    const result = paginate([], 1, 10)

    expect(result.items).toEqual([])
    expect(result.from).toBe(0)
    expect(result.to).toBe(0)
    expect(result.pageCount).toBe(1)
  })

  it('não estoura quando a página pedida é maior que o total de páginas', () => {
    const result = paginate([1, 2, 3], 99, 10)

    expect(result.items).toEqual([1, 2, 3])
    expect(result.pageCount).toBe(1)
  })

  it('trata pageSize inválido (0 ou negativo) como 1 em vez de estourar pageCount para Infinity', () => {
    const zero = paginate([1, 2, 3], 1, 0)

    expect(zero.pageCount).toBe(3)
    expect(zero.items).toEqual([1])
    expect(zero.from).toBe(1)
    expect(zero.to).toBe(1)

    const negative = paginate([1, 2, 3], 1, -5)

    expect(negative.pageCount).toBe(3)
    expect(negative.items).toEqual([1])
  })
})

describe('buildLinksCsv (RN-108)', () => {
  it('exporta no grão do vínculo, não no da cobertura', () => {
    const multas = coverage('Multas', [link(), link({ insurerTradeName: 'SOM', insurerId: SOMBRERO })])

    const csv = buildLinksCsv([multas])
    const lines = csv.trim().split('\n')

    expect(lines).toHaveLength(3) // cabeçalho + 2 vínculos
    expect(lines[0]).toContain('Cobertura adicional')
    expect(lines[1]).toContain('Multas')
  })

  it('usa ; como separador', () => {
    const multas = coverage('Multas', [link()])

    const [, row] = buildLinksCsv([multas]).trim().split('\n')

    expect(row!.split(';')).toHaveLength(6)
  })

  it('escapa o separador (;) dentro do valor', () => {
    const multas = coverage('Multas', [link({ coverageName: 'Multa; juros e correção' })])

    expect(buildLinksCsv([multas])).toContain('"Multa; juros e correção"')
  })

  it('escapa aspas duplicando-as dentro do valor entre aspas', () => {
    const multas = coverage('Multas', [link({ coverageName: 'Cobertura "especial"' })])

    expect(buildLinksCsv([multas])).toContain('"Cobertura ""especial"""')
  })

  it('escapa quebra de linha dentro do valor', () => {
    const multas = coverage('Multas', [link({ insurerName: 'AXA\nSeguros' })])

    const csv = buildLinksCsv([multas])

    expect(csv).toContain('"AXA\nSeguros"')
    // A quebra de linha embutida não pode ser confundida com fim de linha do CSV.
    expect(csv.trim().split('\n')).toHaveLength(3)
  })

  it('cobertura sem nenhum vínculo não gera linha', () => {
    const orfa = coverage('Órfã', [], 'NoActiveLink')

    expect(buildLinksCsv([orfa]).trim().split('\n')).toHaveLength(1) // só cabeçalho
  })
})

describe('collectInsurerOptions (RN-108)', () => {
  it('junta as seguradoras dos vínculos e das pendências, sem repetir', () => {
    const multas = coverage('Multas', [link()])
    const pending = [pendingItem(), pendingItem({ insurerId: SOMBRERO, insurerName: 'Sombrero Cia' })]

    const options = collectInsurerOptions([multas], pending)

    // Ordem esperada por título ('AXA Seguros S.A.' antes de 'Sombrero Cia'), não por UUID.
    expect(options.map(o => o.value)).toEqual([AXA, SOMBRERO])
  })

  it('ordena as opções por título', () => {
    const multas = coverage('Multas', [link({ insurerId: SOMBRERO, insurerName: 'Sombrero Cia' }), link()])

    const options = collectInsurerOptions([multas], [])

    expect(options.map(o => o.title)).toEqual(['AXA Seguros S.A.', 'Sombrero Cia'])
  })
})

describe('collectModalityOptions (RN-108)', () => {
  it('junta as modalidades dos vínculos e das pendências, sem repetir', () => {
    const multas = coverage('Multas', [link({ modalityName: 'Executante construtor' })])
    const pending = [pendingItem({ modalityName: 'Executante construtor' }), pendingItem({ modalityName: 'Empreiteiro global' })]

    const options = collectModalityOptions([multas], pending)

    expect(options.map(o => o.value)).toEqual(['Empreiteiro global', 'Executante construtor'])
  })
})
