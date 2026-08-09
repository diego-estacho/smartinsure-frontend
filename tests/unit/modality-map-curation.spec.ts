import { describe, expect, it } from 'vitest'
import {
  buildOffersCsv,
  collectInsurerOptions,
  filterModalities,
  paginate,
  type ModalityMapCriteria,
} from '~/composables/useModalityMapCuration'
import type { ModalityMapEntry } from '~/composables/useModalityMap'

function criteria(overrides: Partial<ModalityMapCriteria> = {}): ModalityMapCriteria {
  return {
    search: '',
    insurerId: null,
    branch: null,
    status: null,
    minInsurers: null,
    maxInsurers: null,
    ...overrides,
  }
}

const essor = '11111111-1111-1111-1111-111111111111'
const excelsior = '22222222-2222-2222-2222-222222222222'

const execucao: ModalityMapEntry = {
  modalityId: 'aaaa',
  name: 'Garantia de Execução',
  status: 'Active',
  offered: true,
  branches: ['Private', 'Public'],
  insurers: [
    {
      insurerId: essor,
      insurerName: 'Essor Seguros S.A.',
      insurerTradeName: 'Essor',
      count: 2,
      origins: ['Performance', 'Execução PF'],
      acceptedBranches: ['Private', 'Public'],
    },
    {
      insurerId: excelsior,
      insurerName: 'Excelsior Seguros S.A.',
      insurerTradeName: 'Excelsior',
      count: 1,
      origins: ['Exec'],
      acceptedBranches: ['Private'],
    },
  ],
} as ModalityMapEntry

const judicial: ModalityMapEntry = {
  modalityId: 'bbbb',
  name: 'Garantia Judicial',
  status: 'Inactive',
  offered: false,
  branches: [],
  insurers: [],
} as ModalityMapEntry

describe('RN-109 — recorte do Mapa de Modalidades', () => {
  it('filtra pelo nome da Modalidade, ignorando acento e caixa', () => {
    const result = filterModalities([execucao, judicial], criteria({ search: 'EXECUCAO' }))

    expect(result.map(entry => entry.name)).toEqual(['Garantia de Execução'])
  })

  it('filtra pelo nome e pela sigla da Seguradora que oferta', () => {
    expect(filterModalities([execucao, judicial], criteria({ search: 'excelsior' })))
      .toHaveLength(1)
    expect(filterModalities([execucao, judicial], criteria({ search: 'Essor' })))
      .toHaveLength(1)
  })

  it('combina Seguradora e Ramo na MESMA oferta, não no produto cartesiano', () => {
    // A Excelsior só aceita Privado nesta Modalidade: Excelsior + Público não retorna nada,
    // mesmo a Modalidade admitindo Público por causa da Essor.
    const semResultado = filterModalities(
      [execucao],
      criteria({ insurerId: excelsior, branch: 'Public' }),
    )
    expect(semResultado).toHaveLength(0)

    const comResultado = filterModalities(
      [execucao],
      criteria({ insurerId: excelsior, branch: 'Private' }),
    )
    expect(comResultado).toHaveLength(1)
  })

  it('filtra por situação da Modalidade', () => {
    expect(filterModalities([execucao, judicial], criteria({ status: 'Inactive' })))
      .toEqual([judicial])
  })

  it('filtra pela faixa de número de Seguradoras', () => {
    expect(filterModalities([execucao, judicial], criteria({ minInsurers: 1 })))
      .toEqual([execucao])
    expect(filterModalities([execucao, judicial], criteria({ maxInsurers: 0 })))
      .toEqual([judicial])
  })

  it('conta só as ofertas que sobreviveram ao recorte de Seguradora/Ramo na faixa, nunca o total', () => {
    // A Modalidade tem 2 Seguradoras no total, mas filtrando só pela Excelsior sobra 1 oferta.
    // minInsurers: 2 tem que zerar o resultado — uma implementação errada que contasse
    // entry.insurers.length (2, o total) passaria aqui por engano.
    const result = filterModalities(
      [execucao],
      criteria({ insurerId: excelsior, minInsurers: 2 }),
    )
    expect(result).toHaveLength(0)
  })

  it('a busca por Seguradora só considera as ofertas que sobreviveram ao recorte', () => {
    // Seguradora = Excelsior no drawer + "Essor" na busca: a oferta da Essor já foi eliminada pelo
    // recorte, então achar o nome dela na busca não pode trazer a Modalidade de volta.
    const semResultado = filterModalities(
      [execucao],
      criteria({ insurerId: excelsior, search: 'Essor' }),
    )
    expect(semResultado).toHaveLength(0)

    // Já buscar pelo nome da Modalidade continua funcionando, independente do recorte de ofertas.
    const porNomeDaModalidade = filterModalities(
      [execucao],
      criteria({ insurerId: excelsior, search: 'Execução' }),
    )
    expect(porNomeDaModalidade).toHaveLength(1)
  })

  it('pagina preservando a contagem total', () => {
    const result = paginate([execucao, judicial], 2, 1)

    expect(result.items).toEqual([judicial])
    expect(result.from).toBe(2)
    expect(result.to).toBe(2)
    expect(result.total).toBe(2)
    expect(result.pageCount).toBe(2)
  })

  it('coleta as Seguradoras ofertantes como opções ordenadas, sem repetir', () => {
    expect(collectInsurerOptions([execucao, execucao])).toEqual([
      { title: 'Essor Seguros S.A.', value: essor },
      { title: 'Excelsior Seguros S.A.', value: excelsior },
    ])
  })

  it('exporta no grão da oferta — uma linha por Modalidade, Seguradora e ramo aceito', () => {
    const csv = buildOffersCsv([execucao, judicial])
    const lines = csv.split('\n')

    expect(lines[0]).toBe('Modalidade;Situação;Seguradora;Sigla;Ramo aceito')
    // Essor aceita dois ramos (2 linhas) + Excelsior um ramo (1 linha). A Judicial não oferta
    // e não gera linha nenhuma.
    expect(lines).toHaveLength(4)
    expect(lines[1]).toBe('Garantia de Execução;Ativa;Essor Seguros S.A.;Essor;Setor Privado')
    expect(lines[3]).toBe('Garantia de Execução;Ativa;Excelsior Seguros S.A.;Excelsior;Setor Privado')
  })
})
