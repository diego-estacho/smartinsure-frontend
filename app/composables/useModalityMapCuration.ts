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

/**
 * Modelo de linha único da tabela do Mapa de Modalidades (RN-109). A mecânica da tabela — cabeçalho,
 * linha expansível, painel com filhos — é a MESMA nos dois modos de agrupamento; só a projeção
 * muda. `toModalityRows` é o modo hoje existente (uma linha por Modalidade); `toInsurerRows` é a
 * INVERSÃO desse índice (uma linha por Seguradora), acumulando as Modalidades que ela oferta.
 */
export type MapRowChild = {
  id: string
  name: string
  branches: string[]
}

export type MapRow = {
  id: string
  title: string
  status: string | null
  branches: string[]
  summary: string
  hint: string
  children: MapRowChild[]
}

const MAX_INSURER_HINT = 3
const MAX_MODALITY_HINT = 2

/** Resumo em siglas da linha fechada — só espaço para sigla, não para razão social. */
function insurersHint(insurers: MapInsurer[]): string {
  if (!insurers.length) return 'Nenhuma seguradora oferta'

  const labels = insurers.map(insurer => insurer.insurerTradeName ?? insurer.insurerName)
  return joinWithOverflow(labels, MAX_INSURER_HINT)
}

/** Resumo por nome de Modalidade — o modo Seguradora não tem sigla própria para mostrar. */
function modalitiesHint(names: string[]): string {
  return joinWithOverflow(names, MAX_MODALITY_HINT)
}

function joinWithOverflow(labels: string[], max: number): string {
  const shown = labels.slice(0, max).join(', ')
  const extra = labels.length - max

  return extra > 0 ? `${shown} +${extra}` : shown
}

function modalitiesSummary(count: number): string {
  return count === 1 ? '1 modalidade ofertada' : `${count} modalidades ofertadas`
}

/** Modo Modalidade: uma linha por Modalidade, filhos são as Seguradoras que a ofertam. */
export function toModalityRows(entries: ModalityMapEntry[], totalInsurers: number): MapRow[] {
  return entries.map(entry => ({
    id: entry.modalityId,
    title: entry.name,
    status: entry.status,
    branches: entry.branches,
    summary: `${entry.insurers.length} de ${totalInsurers} seguradoras`,
    hint: insurersHint(entry.insurers),
    children: entry.insurers.map(insurer => ({
      id: insurer.insurerId,
      name: insurer.insurerName,
      branches: insurer.acceptedBranches,
    })),
  }))
}

type InsurerAccumulator = {
  insurerId: string
  insurerName: string
  branches: Set<string>
  children: MapRowChild[]
}

/**
 * Modo Seguradora: INVERSÃO do índice acima — percorre as Modalidades e acumula por Seguradora.
 * Seguradora sem nenhuma oferta no recorte não aparece (o loop só cria acumulador ao encontrar
 * uma oferta dela). `branches` une os ramos aceitos em todas as Modalidades do recorte, ordenados
 * pelo nome estável — nunca pela ordem de inserção no Set, que seguiria a ordem de chegada.
 */
export function toInsurerRows(entries: ModalityMapEntry[], insurerId: string | null): MapRow[] {
  const byInsurer = new Map<string, InsurerAccumulator>()

  for (const entry of entries) {
    for (const insurer of entry.insurers) {
      if (insurerId && insurer.insurerId !== insurerId) continue

      let accumulator = byInsurer.get(insurer.insurerId)
      if (!accumulator) {
        accumulator = {
          insurerId: insurer.insurerId,
          insurerName: insurer.insurerName,
          branches: new Set(),
          children: [],
        }
        byInsurer.set(insurer.insurerId, accumulator)
      }

      insurer.acceptedBranches.forEach(branch => accumulator!.branches.add(branch))
      accumulator.children.push({
        id: entry.modalityId,
        name: entry.name,
        branches: insurer.acceptedBranches,
      })
    }
  }

  return [...byInsurer.values()]
    .sort((a, b) => a.insurerName.localeCompare(b.insurerName, 'pt-BR'))
    .map(accumulator => ({
      id: accumulator.insurerId,
      title: accumulator.insurerName,
      status: null,
      branches: [...accumulator.branches].sort((a, b) => a.localeCompare(b)),
      summary: modalitiesSummary(accumulator.children.length),
      hint: modalitiesHint(accumulator.children.map(child => child.name)),
      children: accumulator.children,
    }))
}

export function collectOfferingInsurerOptions(entries: ModalityMapEntry[]) {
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
