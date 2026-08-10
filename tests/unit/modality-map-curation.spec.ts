import { describe, expect, it } from 'vitest'
import {
  buildOffersCsv,
  collectOfferingInsurerOptions,
  filterModalities,
  toInsurerRows,
  toModalityRows,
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

  it('coleta as Seguradoras ofertantes como opções ordenadas, sem repetir', () => {
    expect(collectOfferingInsurerOptions([execucao, execucao])).toEqual([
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

describe('RN-109 — MapRow: modo Modalidade (toModalityRows)', () => {
  it('projeta título, situação, ramos, cobertura e os filhos por Seguradora ofertante', () => {
    const [row] = toModalityRows([execucao], 5)

    expect(row).toMatchObject({
      id: 'aaaa',
      title: 'Garantia de Execução',
      status: 'Active',
      branches: ['Private', 'Public'],
      summary: '2 de 5 seguradoras',
      hint: 'Essor, Excelsior',
    })
    expect(row!.children).toEqual([
      { id: essor, name: 'Essor Seguros S.A.', branches: ['Private', 'Public'] },
      { id: excelsior, name: 'Excelsior Seguros S.A.', branches: ['Private'] },
    ])
  })

  it('sem nenhuma Seguradora ofertante: hint de ausência, cobertura zerada, sem filhos', () => {
    const [row] = toModalityRows([judicial], 5)

    expect(row).toMatchObject({
      summary: '0 de 5 seguradoras',
      hint: 'Nenhuma seguradora oferta',
    })
    expect(row!.children).toEqual([])
  })

  it('hint usa a sigla, no máximo 3, com "+X" no resto', () => {
    const quatroSeguradoras: ModalityMapEntry = {
      modalityId: 'gggg',
      name: 'Garantia Aduaneira',
      status: 'Active',
      offered: true,
      branches: ['Private'],
      insurers: [
        { insurerId: 'i1', insurerName: 'Alfa Seguros S.A.', insurerTradeName: 'Alfa', count: 1, origins: [], acceptedBranches: ['Private'] },
        { insurerId: 'i2', insurerName: 'Beta Seguros S.A.', insurerTradeName: 'Beta', count: 1, origins: [], acceptedBranches: ['Private'] },
        { insurerId: 'i3', insurerName: 'Gama Seguros S.A.', insurerTradeName: 'Gama', count: 1, origins: [], acceptedBranches: ['Private'] },
        { insurerId: 'i4', insurerName: 'Delta Seguros S.A.', insurerTradeName: 'Delta', count: 1, origins: [], acceptedBranches: ['Private'] },
      ],
    } as ModalityMapEntry

    const [row] = toModalityRows([quatroSeguradoras], 4)

    expect(row!.hint).toBe('Alfa, Beta, Gama +1')
  })

  it('hint cai para a razão social quando a Seguradora não tem sigla (insurerTradeName null)', () => {
    const semSigla: ModalityMapEntry = {
      modalityId: 'hhhh',
      name: 'Garantia Ambiental',
      status: 'Active',
      offered: true,
      branches: ['Public'],
      insurers: [
        { insurerId: 'i5', insurerName: 'Semnome Seguros S.A.', insurerTradeName: null, count: 1, origins: [], acceptedBranches: ['Public'] },
      ],
    } as ModalityMapEntry

    const [row] = toModalityRows([semSigla], 1)

    expect(row!.hint).toBe('Semnome Seguros S.A.')
  })
})

describe('RN-109 — MapRow: modo Seguradora (toInsurerRows)', () => {
  const rodoviaria: ModalityMapEntry = {
    modalityId: 'dddd',
    name: 'Garantia Rodoviária',
    status: 'Active',
    offered: true,
    branches: ['Private'],
    insurers: [
      { insurerId: essor, insurerName: 'Essor Seguros S.A.', insurerTradeName: 'Essor', count: 1, origins: ['Rod'], acceptedBranches: ['Private'] },
    ],
  } as ModalityMapEntry

  const portuaria: ModalityMapEntry = {
    modalityId: 'eeee',
    name: 'Garantia Portuária',
    status: 'Active',
    offered: true,
    branches: ['Public'],
    insurers: [
      { insurerId: essor, insurerName: 'Essor Seguros S.A.', insurerTradeName: 'Essor', count: 1, origins: ['Port'], acceptedBranches: ['Public'] },
    ],
  } as ModalityMapEntry

  const ambiental: ModalityMapEntry = {
    modalityId: 'ffff',
    name: 'Garantia Ambiental',
    status: 'Active',
    offered: true,
    branches: ['Public'],
    insurers: [
      { insurerId: essor, insurerName: 'Essor Seguros S.A.', insurerTradeName: 'Essor', count: 1, origins: ['Amb'], acceptedBranches: ['Public'] },
    ],
  } as ModalityMapEntry

  it('uma linha por Seguradora ofertante; status é sempre null — atributo é da Modalidade', () => {
    const [row] = toInsurerRows([execucao], null)

    expect(row!.status).toBeNull()
  })

  it('Seguradora sem nenhuma Modalidade ofertada no recorte não vira linha', () => {
    expect(toInsurerRows([judicial], null)).toEqual([])
  })

  it('branches é a UNIÃO dos ramos aceitos nas Modalidades do recorte, sem repetir e em ordem estável', () => {
    // A Essor aceita ramos DIFERENTES em cada Modalidade — a união tem que combinar os dois, e a
    // ordem não pode depender de qual Modalidade chegou primeiro (aqui, Público antes de Privado).
    const [row] = toInsurerRows([portuaria, rodoviaria], null)

    expect(row!.branches).toEqual(['Private', 'Public'])
  })

  it('summary no singular quando N = 1 Modalidade ofertada', () => {
    const [row] = toInsurerRows([rodoviaria], null)

    expect(row!.summary).toBe('1 modalidade ofertada')
  })

  it('summary no plural quando N > 1 Modalidades ofertadas', () => {
    const [row] = toInsurerRows([rodoviaria, portuaria], null)

    expect(row!.summary).toBe('2 modalidades ofertadas')
  })

  it('hint traz os 2 primeiros nomes de Modalidade e "+X" no resto', () => {
    const [row] = toInsurerRows([rodoviaria, portuaria, ambiental], null)

    expect(row!.hint).toBe('Garantia Rodoviária, Garantia Portuária +1')
  })

  it('children tem uma entrada por Modalidade ofertada, com os ramos QUE ELA aceita NAQUELA Modalidade', () => {
    const [row] = toInsurerRows([rodoviaria, portuaria], null)

    expect(row!.children).toEqual([
      { id: 'dddd', name: 'Garantia Rodoviária', branches: ['Private'] },
      { id: 'eeee', name: 'Garantia Portuária', branches: ['Public'] },
    ])
  })

  it('com insurerId não nulo, só aquela Seguradora vira linha', () => {
    const rows = toInsurerRows([execucao], excelsior)

    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ id: excelsior, title: 'Excelsior Seguros S.A.' })
  })

  it('ordem alfabética por razão social (localeCompare pt-BR), independente da ordem de chegada', () => {
    const pontal: ModalityMapEntry = {
      modalityId: 'iiii',
      name: 'Garantia Pontal',
      status: 'Active',
      offered: true,
      branches: ['Private'],
      insurers: [
        { insurerId: 'p1', insurerName: 'Pontal Seguros S.A.', insurerTradeName: 'Pontal', count: 1, origins: [], acceptedBranches: ['Private'] },
      ],
    } as ModalityMapEntry

    const amazonia: ModalityMapEntry = {
      modalityId: 'jjjj',
      name: 'Garantia Amazônia',
      status: 'Active',
      offered: true,
      branches: ['Private'],
      insurers: [
        { insurerId: 'a1', insurerName: 'Amazônia Seguros S.A.', insurerTradeName: 'Amazônia', count: 1, origins: [], acceptedBranches: ['Private'] },
      ],
    } as ModalityMapEntry

    // Pontal chega primeiro na lista, mas Amazônia tem que aparecer antes na ordenação alfabética.
    const rows = toInsurerRows([pontal, amazonia], null)

    expect(rows.map(row => row.title)).toEqual(['Amazônia Seguros S.A.', 'Pontal Seguros S.A.'])
  })
})
