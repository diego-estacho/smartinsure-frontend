import type { MapInsurer, ModalityMapEntry } from '~/composables/useModalityMap'
import { getModalityStatusView } from '~/lib/status/modalities'
import { getSuretyBranchView } from '~/lib/status/suretyBranches'

/**
 * Recorte do Mapa de Modalidades — funções puras, sem estado e sem chamada de rede.
 *
 * Nada aqui decide negócio (RN-109): `offered`, `branches` e `acceptedBranches` chegam derivados do
 * servidor e nunca são recalculados no cliente. O filtro só compara nome estável e conta o que já
 * veio pronto.
 *
 * Seguradora e Ramo combinam na MESMA oferta, nunca no produto cartesiano: filtrar
 * `Seguradora = Excelsior` + `Ramo = Setor Público` devolve as Modalidades em que a Excelsior aceita
 * Público — não as Modalidades que a Excelsior oferta E que alguém oferta em Público.
 */

export type ModalityMapCriteria = {
  search: string
  insurerId: string | null
  branch: string | null
  status: string | null
  minInsurers: number | null
  maxInsurers: number | null
}

const CSV_SEPARATOR = ';'

function normalize(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
}

/** A oferta atende ao recorte de Seguradora × Ramo — os dois avaliados na MESMA entrada. */
function offerMatches(insurer: MapInsurer, criteria: ModalityMapCriteria): boolean {
  if (criteria.insurerId && insurer.insurerId !== criteria.insurerId) return false
  if (criteria.branch && !insurer.acceptedBranches.includes(criteria.branch)) return false

  return true
}

/**
 * Casamento pelo nome da Modalidade independe do recorte — buscar o nome sempre pode achar.
 * Já o casamento por Seguradora só olha as ofertas que sobreviveram ao recorte de Seguradora/Ramo
 * (`offerMatches`): é decisão de leitura da tela — se o usuário acabou de filtrar `Seguradora =
 * Excelsior` no drawer, digitar "Essor" na busca não pode trazer de volta uma oferta que o próprio
 * recorte já eliminou. Os dois filtros valem ao mesmo tempo.
 */
function matchesSearch(entry: ModalityMapEntry, term: string, criteria: ModalityMapCriteria): boolean {
  if (!term) return true
  if (normalize(entry.name).includes(term)) return true

  return entry.insurers
    .filter(insurer => offerMatches(insurer, criteria))
    .some(insurer =>
      normalize(insurer.insurerName).includes(term)
      || normalize(insurer.insurerTradeName).includes(term))
}

export function filterModalities(
  entries: ModalityMapEntry[],
  criteria: ModalityMapCriteria,
): ModalityMapEntry[] {
  const term = normalize(criteria.search)

  return entries.filter((entry) => {
    if (criteria.status && entry.status !== criteria.status) return false
    if (!matchesSearch(entry, term, criteria)) return false

    // Só as ofertas que atendem ao recorte contam para a faixa — filtrar por Seguradora e exigir
    // "≥ 2 Seguradoras" tem que contar o que sobrou do recorte, não o total original.
    const matching = entry.insurers.filter(insurer => offerMatches(insurer, criteria))
    if ((criteria.insurerId || criteria.branch) && matching.length === 0) return false
    if (criteria.minInsurers !== null && matching.length < criteria.minInsurers) return false
    if (criteria.maxInsurers !== null && matching.length > criteria.maxInsurers) return false

    return true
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

export function collectInsurerOptions(entries: ModalityMapEntry[]) {
  const options = entries.flatMap(entry => entry.insurers.map(insurer => ({
    title: insurer.insurerName,
    value: insurer.insurerId,
  })))

  return [...new Map(options.map(option => [option.value, option])).values()]
    .sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'))
}

function escapeCsv(value: string): string {
  return /["\r\n;]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

/**
 * Exporta no grão da OFERTA — uma linha por (Modalidade, Seguradora, ramo aceito). Modalidade sem
 * nenhuma Seguradora não gera linha, coerente com "quem não oferta não aparece" (RN-109).
 */
export function buildOffersCsv(entries: ModalityMapEntry[]): string {
  const header = ['Modalidade', 'Situação', 'Seguradora', 'Sigla', 'Ramo aceito']

  const rows = entries.flatMap(entry =>
    entry.insurers.flatMap(insurer =>
      insurer.acceptedBranches.map(branch => [
        entry.name,
        getModalityStatusView(entry.status).label,
        insurer.insurerName,
        insurer.insurerTradeName ?? '',
        getSuretyBranchView(branch).label,
      ])))

  return [header, ...rows]
    .map(row => row.map(cell => escapeCsv(cell ?? '')).join(CSV_SEPARATOR))
    .join('\n')
}
