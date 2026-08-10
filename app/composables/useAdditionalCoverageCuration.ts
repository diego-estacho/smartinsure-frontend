import type { CanonicalCoverageItem, LinkedCoverageItem, PendingCoverageItem } from '~/composables/useAdditionalCoverageMap'

/**
 * Recorte da curadoria de Coberturas Adicionais — funções puras, sem estado e sem chamada de rede.
 *
 * A tela existe por causa da assimetria de cardinalidade: as canônicas são poucas e os vínculos são
 * muitos. Por isso o filtro **atravessa os dois níveis** — filtrar por Seguradora, Modalidade
 * Importada ou situação do vínculo filtra os vínculos e, por consequência, esconde a cobertura que
 * fica sem nenhum correspondente.
 *
 * Nada aqui decide negócio: `availability` vem derivada do servidor (RN-108) e nunca é recalculada
 * no cliente — o filtro por disponibilidade só compara o nome estável recebido.
 */

export type CurationCriteria = {
  search: string
  insurerId: string | null
  modalityName: string | null
  availability: string | null
  linkStatus: string | null
}

const CSV_SEPARATOR = ';'

function normalize(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
}

function matchesLinkFilters(link: LinkedCoverageItem, criteria: CurationCriteria): boolean {
  if (criteria.insurerId && link.insurerId !== criteria.insurerId) return false
  if (criteria.modalityName && link.modalityName !== criteria.modalityName) return false
  if (criteria.linkStatus && link.status !== criteria.linkStatus) return false

  return true
}

function linkMatchesSearch(link: LinkedCoverageItem, term: string): boolean {
  return [link.coverageName, link.insurerName, link.insurerTradeName, link.modalityName]
    .some(field => normalize(field).includes(term))
}

/** Um filtro de vínculo está ativo quando pode esvaziar a lista de vínculos de uma cobertura. */
function hasLinkFilter(criteria: CurationCriteria): boolean {
  return Boolean(criteria.insurerId || criteria.modalityName || criteria.linkStatus)
}

export function filterCoverages(
  coverages: CanonicalCoverageItem[],
  criteria: CurationCriteria,
): CanonicalCoverageItem[] {
  const term = normalize(criteria.search)

  return coverages
    .filter(coverage => !criteria.availability || coverage.availability === criteria.availability)
    .map((coverage) => {
      const linked = coverage.linked.filter(link => matchesLinkFilters(link, criteria))

      // A busca casa pelo nome da cobertura OU por qualquer campo textual de um vínculo. Quando casa
      // só por vínculo, os vínculos que não casam somem — é o que dá a leitura "onde está esse nome".
      if (!term) return { ...coverage, linked }

      if (normalize(coverage.name).includes(term)) return { ...coverage, linked }

      return { ...coverage, linked: linked.filter(link => linkMatchesSearch(link, term)) }
    })
    .filter((coverage) => {
      // Cobertura sem nenhum vínculo correspondente sai da listagem — mas só quando havia um recorte
      // capaz de esvaziá-la. Sem recorte, a cobertura sem vínculo é justamente o que precisa aparecer.
      // Com filtro de vínculo ativo, a busca por nome nunca ressuscita uma cobertura que ficou sem
      // nenhum vínculo sobrevivente — o `||` abaixo só se aplica quando não há filtro de vínculo.
      if (hasLinkFilter(criteria)) return coverage.linked.length > 0

      if (!term) return true

      return normalize(coverage.name).includes(term) || coverage.linked.length > 0
    })
}

export function filterPending(
  pending: PendingCoverageItem[],
  criteria: CurationCriteria,
): PendingCoverageItem[] {
  const term = normalize(criteria.search)

  return pending.filter((item) => {
    if (criteria.insurerId && item.insurerId !== criteria.insurerId) return false
    if (criteria.modalityName && item.modalityName !== criteria.modalityName) return false
    if (!term) return true

    return [item.coverageName, item.insurerName, item.insurerTradeName, item.modalityName]
      .some(field => normalize(field).includes(term))
  })
}

export function paginate<T>(items: T[], page: number, pageSize: number) {
  const size = Math.max(1, pageSize)
  const total = items.length
  const pageCount = Math.max(1, Math.ceil(total / size))
  const current = Math.min(Math.max(page, 1), pageCount)
  const start = (current - 1) * size

  return {
    items: items.slice(start, start + size),
    from: total === 0 ? 0 : start + 1,
    to: Math.min(start + size, total),
    total,
    pageCount,
  }
}

function escapeCsv(value: string): string {
  return /["\r\n;]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

/** Exporta no grão do VÍNCULO — uma linha por Cobertura Adicional Importada vinculada. */
export function buildLinksCsv(coverages: CanonicalCoverageItem[]): string {
  const header = [
    'Cobertura adicional',
    'Disponibilidade',
    'Seguradora',
    'Modalidade importada',
    'Nome de origem',
    'Situação do vínculo',
  ]

  const rows = coverages.flatMap(coverage => coverage.linked.map(link => [
    coverage.name,
    coverage.availability,
    link.insurerName,
    link.modalityName,
    link.coverageName,
    link.status,
  ]))

  return [header, ...rows]
    .map(row => row.map(cell => escapeCsv(cell ?? '')).join(CSV_SEPARATOR))
    .join('\n')
}

function toOptions(values: { title: string, value: string }[]) {
  return [...new Map(values.map(option => [option.value, option])).values()]
    .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'))
}

export function collectInsurerOptions(
  coverages: CanonicalCoverageItem[],
  pending: PendingCoverageItem[],
) {
  return toOptions([
    ...coverages.flatMap(coverage => coverage.linked.map(link => ({
      title: link.insurerName,
      value: link.insurerId,
    }))),
    ...pending.map(item => ({ title: item.insurerName, value: item.insurerId })),
  ])
}

export function collectModalityOptions(
  coverages: CanonicalCoverageItem[],
  pending: PendingCoverageItem[],
) {
  return toOptions([
    ...coverages.flatMap(coverage => coverage.linked.map(link => ({
      title: link.modalityName,
      value: link.modalityName,
    }))),
    ...pending.map(item => ({ title: item.modalityName, value: item.modalityName })),
  ])
}
