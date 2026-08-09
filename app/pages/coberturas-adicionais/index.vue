<script setup lang="ts">
/**
 * Coberturas adicionais — orquestração fina (ADR-018) da curadoria completa (RN-040..046,
 * RN-108): o catálogo canônico (linha expansível, matriz de vínculos dentro da linha, RN-108) e a
 * fila de pendências de mapeamento (RN-043) convivem na mesma tela, por abas. TODA a lógica de
 * recorte (busca/filtro/paginação/CSV/opções de filtro) vem pronta de
 * `useAdditionalCoverageCuration.ts` — esta página só mantém estado de tela, chama os composables
 * de dados e compõe os componentes de domínio. Nenhuma regra de negócio aqui.
 *
 * `isLastActiveLink` (RN-046) é a única conta feita aqui — de propósito sobre `coverages` (o mapa
 * NÃO filtrado): o recorte da tela (busca/filtros/paginação) não pode mudar a consequência real do
 * desvínculo. Ver `isLastActiveLinkOf`.
 */
import type {
  AdditionalCoverageImportSummaryResponse,
  CanonicalCoverageItem,
  LinkedCoverageItem,
  PendingCoverageItem,
} from '~/composables/useAdditionalCoverageMap'
import type { AdditionalCoverageFilters } from '~/components/additionalCoverageMap/FiltersDrawer.vue'
import {
  buildLinksCsv,
  collectInsurerOptions,
  collectModalityOptions,
  filterCoverages,
  filterPending,
  type CurationCriteria,
} from '~/composables/useAdditionalCoverageCuration'
import {
  additionalCoverageAvailabilities,
  getAdditionalCoverageAvailabilityView,
  getAdditionalCoverageStatusAction,
  getImportedCoverageLinkStatusView,
  importedCoverageLinkStatuses,
} from '~/lib/status/additionalCoverages'
import { extractApiErrorMessage } from '~/lib/apiError'
import { paginate } from '~/lib/pagination'

definePageMeta({ layout: 'shell' })

const {
  getAdditionalCoverageMap,
  linkImportedCoverage,
  unlinkImportedCoverage,
  ignoreImportedCoverage,
  runAdditionalCoverageImport,
} = useAdditionalCoverageMap()
const {
  createAdditionalCoverage,
  updateAdditionalCoverage,
  changeAdditionalCoverageStatus,
} = useAdditionalCoverages()

// --- Dados: o mapa NÃO filtrado — fonte de verdade dos badges e de `isLastActiveLinkOf` ---
const coverages = ref<CanonicalCoverageItem[]>([])
const pending = ref<PendingCoverageItem[]>([])

// `listState` cobre só a PRIMEIRA carga (os 5 estados do corpo). Uma falha de refresh depois de já
// ter dado vira aviso (banner), não apaga a tela — mesma regra de sucesso/erro mutuamente
// exclusivos das telas irmãs (Modalidades/Corretoras).
const listState = ref<'loading' | 'error' | 'data'>('loading')
const loading = ref(false) // refresh (GET) em voo — alimenta o :loading das tabelas
const saving = ref(false) // mutação em voo — alimenta o :busy das tabelas e o :loading dos dialogs
const importing = ref(false) // RN-042: estado de carregamento honesto do botão Atualizar
const error = ref<string | null>(null)
const toast = ref('')
const toastOpen = ref(false)

function showToast(message: string) {
  toast.value = message
  toastOpen.value = true
}

// --- Recorte de tela: aba, busca, filtros avançados, página ---
const tab = ref<'catalog' | 'pending'>('catalog')
const search = ref('')
const drawerOpen = ref(false)
const page = ref(1)
const pageSize = ref(10)

// Mobile (handoff §"Mobile"): as abas viram chips roláveis (carvão quando ativo) — o `VTabs`
// sublinhado truncava "Catálogo" na borda dos 390px e deixava ambíguo qual aba estava ativa (o
// sublinhado verde ficava sob uma aba enquanto o conteúdo exibido era o da outra). Mesmo
// mecanismo de detecção do resto da tela (`useDisplay().mobile`, ADR-017/breakpoint 1279.98px já
// usado por CatalogTable/PendingTable/LinkMatrix) — nunca um `@media` isolado, que já causou o
// descasamento de breakpoint corrigido nesta mesma atividade.
const { mobile } = useDisplay()

type TabOption = { value: 'catalog' | 'pending', text: string, count: number }

const tabOptions = computed<TabOption[]>(() => [
  { value: 'catalog', text: 'Catálogo', count: coverages.value.length },
  { value: 'pending', text: 'Pendentes de mapeamento', count: pending.value.length },
])

function emptyFilters(): AdditionalCoverageFilters {
  return { insurerId: null, modalityName: null, availability: null, linkStatus: null }
}

const filters = ref<AdditionalCoverageFilters>(emptyFilters())

const criteria = computed<CurationCriteria>(() => ({ search: search.value, ...filters.value }))

const filteredCoverages = computed(() => filterCoverages(coverages.value, criteria.value))
const filteredPending = computed(() => filterPending(pending.value, criteria.value))

// Total de vínculos ANTES do filtro, por cobertura — repassado ao `CatalogTable`/`LinkMatrix` para
// o cabeçalho "X de N vínculos" quando há recorte ativo (handoff §2).
const totalLinksByCoverage = computed<Record<string, number>>(() =>
  Object.fromEntries(coverages.value.map(coverage => [coverage.id, coverage.linked.length])))

const insurerOptions = computed(() => collectInsurerOptions(coverages.value, pending.value))
const modalityOptions = computed(() => collectModalityOptions(coverages.value, pending.value))

const hasActiveFilters = computed(() =>
  Boolean(search.value)
  || Boolean(filters.value.insurerId)
  || Boolean(filters.value.modalityName)
  || Boolean(filters.value.availability)
  || Boolean(filters.value.linkStatus))

// Recortes que atuam no nível do VÍNCULO (Seguradora, Modalidade importada, situação do
// vínculo — e a busca, que também estreita vínculos): a ÚNICA leitura de "há filtro" que o
// LinkMatrix/LinksSummary podem receber (prop `filtered`, m2 code review final). `availability`
// fica de fora de propósito — ele filtra no nível da COBERTURA (RN-108), nunca esconde um
// vínculo, então não pode acionar "N de M vínculos"/"de N no total" (afirmaria um recorte que
// não existe daquele lado). `hasActiveFilters` (acima) continua servindo pra decidir o vazio
// do CATÁLOGO (isCatalogEmptyFiltered) e a linha de busca/chips — esses SIM precisam saber de
// `availability`.
const hasActiveLinkFilters = computed(() =>
  Boolean(search.value)
  || Boolean(filters.value.insurerId)
  || Boolean(filters.value.modalityName)
  || Boolean(filters.value.linkStatus))

// Recortes que `filterPending` de fato aplica (Seguradora, Modalidade, busca) — `availability`/
// `linkStatus` não existem pro lado de uma pendência (RN-043, o drawer já os esconde em
// `mode="pending"`). Alimenta a distinção vazio-de-sucesso × vazio-por-filtro do PendingTable
// (Important 1, code review final): sem isso, filtrar por uma Seguradora sem pendências mostraria
// "Nada pendente de mapeamento" — uma afirmação falsa quando a fila real está cheia por trás do
// filtro.
const hasActivePendingFilters = computed(() =>
  Boolean(search.value)
  || Boolean(filters.value.insurerId)
  || Boolean(filters.value.modalityName))

// Na aba Pendentes, `filterPending` IGNORA availability/linkStatus (não fazem sentido pra uma
// Importada ainda sem vínculo) — o drawer já esconde os dois campos nesse modo (`mode="pending"`,
// FiltersDrawer). Chip e contagem precisam contar a MESMA coisa: um filtro que o drawer não deixa
// nem definir na aba Pendentes não pode continuar contado/mostrado se sobrou de quando o
// Administrador estava na aba Catálogo (RN-043).
const activeFilterCount = computed(() => [
  filters.value.insurerId,
  filters.value.modalityName,
  ...(tab.value === 'pending' ? [] : [filters.value.availability, filters.value.linkStatus]),
].filter(Boolean).length)

type FilterChip = { key: keyof AdditionalCoverageFilters, label: string }

const activeFilterChips = computed<FilterChip[]>(() => {
  const chips: FilterChip[] = []
  if (filters.value.insurerId) {
    const label = insurerOptions.value.find(option => option.value === filters.value.insurerId)?.title ?? 'Seguradora'
    chips.push({ key: 'insurerId', label })
  }
  if (filters.value.modalityName) {
    chips.push({ key: 'modalityName', label: filters.value.modalityName })
  }
  if (tab.value !== 'pending' && filters.value.availability) {
    chips.push({ key: 'availability', label: getAdditionalCoverageAvailabilityView(filters.value.availability).label })
  }
  if (tab.value !== 'pending' && filters.value.linkStatus) {
    chips.push({ key: 'linkStatus', label: getImportedCoverageLinkStatusView(filters.value.linkStatus).label })
  }
  return chips
})

// "Base vazia" de verdade — nada em nenhuma das duas abas e nenhum recorte aplicado. Só aí a aba
// (e o resto do card) some (handoff §2): não há nada pra navegar nem pra filtrar em lado nenhum.
const isTrulyEmpty = computed(() => coverages.value.length === 0 && pending.value.length === 0)
const showTabsCard = computed(() => listState.value === 'data' && !(isTrulyEmpty.value && !hasActiveFilters.value))

// Os 5 estados (handoff §"Os quatro estados") são do corpo da aba Catálogo — a aba Pendentes tem o
// próprio vazio de SUCESSO embutido no `PendingTable` (Task 12), não reproduzido aqui.
const isCatalogEmptyFirstUse = computed(() =>
  listState.value === 'data' && coverages.value.length === 0 && !hasActiveFilters.value)
// Vale sempre que o recorte filtrado ficar vazio com um filtro ativo — independente de o catálogo
// CRU estar vazio ou não: com o catálogo vazio, a fila de pendências cheia e um filtro aplicado, o
// primeiro uso não vale (`hasActiveFilters` é true) e este é o único dos dois vazios que serve.
const isCatalogEmptyFiltered = computed(() =>
  listState.value === 'data' && hasActiveFilters.value && filteredCoverages.value.length === 0)

// A spec é explícita: a linha de busca/filtros avançados/chips some no primeiro uso do catálogo —
// mas as ABAS continuam, senão o Administrador não alcança a aba Pendentes (justamente o que teria
// conteúdo quando o catálogo está vazio). `showTabsCard` já cobre a base vazia de verdade.
const showSearchRow = computed(() => showTabsCard.value && !isCatalogEmptyFirstUse.value)

// Dois `paginate()` tipados (um por aba) em vez de um resultado genérico compartilhado: `T` da
// função pura já vem específico de cada lista, e o template usa cada `.items` no componente certo
// sem cast — só a paginação em si (`from`/`to`/`total`/`pageCount`) é comum às duas abas.
const catalogPageResult = computed(() => paginate(filteredCoverages.value, page.value, pageSize.value))
const pendingPageResult = computed(() => paginate(filteredPending.value, page.value, pageSize.value))
const activePageMeta = computed(() => (tab.value === 'catalog' ? catalogPageResult.value : pendingPageResult.value))

const rangeLabel = computed(() => {
  const { from, to, total } = activePageMeta.value
  return total === 0 ? 'Nenhum resultado' : `Exibindo ${from}–${to} de ${total}`
})

// Disparo NÃO bloqueante de propósito (diferente do `await refresh()` das telas irmãs): o corpo
// tem um estado "carregando" real (skeleton, handoff §"Os quatro estados") que precisa nascer
// visível — bloquear no topo do setup faria o Suspense da página engolir esse estado inteiro
// (o componente só renderizaria depois que os dados já tivessem chegado). Trade-off aceito: sem
// prefetch de SSR (a primeira pintura no servidor sai com o skeleton, não com os dados reais).
//
// `import.meta.client` é INDISPENSÁVEL aqui, não só estético: `setup()` roda no SSR também, e lá
// o `$api` funciona — sem a guarda, todo render dispara um round-trip BFF→backend descartado (a
// resposta chega depois que o HTML já foi enviado) e, pior, o `onResponseError` do `$api` chamaria
// `navigateTo('/login')` em 401 FORA do ciclo de render do servidor. Correção mínima agora — trocar
// para `useAsyncData` resolveria isso E a transferência do payload servidor→cliente, mas mexe na
// superfície de mock dos testes; registrado como dívida (ver relatório da Task 13).
if (import.meta.client) void refresh()

async function refresh() {
  // "Tentar novamente" chama refresh() a partir do estado de erro: volta pro skeleton (loading)
  // em vez de deixar o corpo de erro parado sem feedback nenhum. Fora desse caso (refresh após
  // mutação, já com `listState === 'data'`), NÃO mexe em `listState` — a regra de sucesso/erro
  // mutuamente exclusivos (handoff, mesma das telas irmãs) continua intacta.
  if (listState.value === 'error') listState.value = 'loading'
  loading.value = true
  try {
    const map = await getAdditionalCoverageMap()
    coverages.value = [...map.coverages]
    pending.value = [...map.pending]
    listState.value = 'data'
  }
  catch (err) {
    if (listState.value === 'data') {
      error.value = extractApiErrorMessage(err, 'Não foi possível atualizar as Coberturas Adicionais.')
    }
    else {
      listState.value = 'error'
    }
  }
  finally {
    loading.value = false
  }
}

// Trocar de aba, buscar ou aplicar/limpar filtro volta para a página 1 (handoff §Comportamento).
function resetPage() {
  page.value = 1
}

watch(tab, resetPage)
watch(search, resetPage)

function applyFilters(next: AdditionalCoverageFilters) {
  filters.value = next
  resetPage()
}

function clearDrawerFilters() {
  filters.value = emptyFilters()
  resetPage()
}

function clearAllFilters() {
  filters.value = emptyFilters()
  search.value = ''
  resetPage()
}

function removeFilterChip(key: keyof AdditionalCoverageFilters) {
  filters.value = { ...filters.value, [key]: null }
  resetPage()
}

function goToPage(target: number) {
  page.value = target
}

function changePageSize(size: number) {
  pageSize.value = size
  resetPage()
}

// --- RN-042/RN-045: Atualizar dispara a importação (varredura de todas as Modalidades Importadas
// das Seguradoras Ativas e habilitadas — demorada por natureza) e só então recarrega o mapa. ---
async function runImport() {
  importing.value = true
  saving.value = true
  error.value = null
  try {
    const summary = await runAdditionalCoverageImport() as AdditionalCoverageImportSummaryResponse
    const failed = Number(summary.modalitiesFailed ?? 0)
    if (failed > 0) {
      error.value = `Importação concluída com ${failed} falha${failed === 1 ? '' : 's'} — ${summary.failures.join('; ')}`
    }
    else {
      showToast('Importação concluída.')
    }
    await refresh()
  }
  catch (err) {
    error.value = extractApiErrorMessage(err, 'Não foi possível concluir a importação.')
  }
  finally {
    importing.value = false
    saving.value = false
  }
}

// Exporta no grão do VÍNCULO (handoff §2/§6), respeitando os filtros aplicados — mas nunca a
// paginação: o CSV é sobre `filteredCoverages`, não sobre `pageResult.items`.
function exportCsv() {
  const csv = buildLinksCsv(filteredCoverages.value)
  // BOM UTF-8 (escapado de propósito como U+FEFF — nunca um caractere invisível literal
  // no fonte, ver \uFEFF abaixo): sem ele, com separador `;` e acentos, o Excel
  // pt-BR abre "Fiança"/"Multas e penalidades" corrompidos (detecta a codificação errada
  // sem o BOM na frente).
  const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'coberturas-adicionais.csv'
  anchor.click()
  URL.revokeObjectURL(url)
}

// --- Catálogo canônico (RN-040) ---

const formOpen = ref(false)
const editingCoverage = ref<CanonicalCoverageItem | null>(null)

function openCreateDialog() {
  editingCoverage.value = null
  formOpen.value = true
}

function openEditDialog(coverage: CanonicalCoverageItem) {
  editingCoverage.value = coverage
  formOpen.value = true
}

async function submitForm(payload: { name: string }) {
  saving.value = true
  error.value = null
  const editing = editingCoverage.value

  try {
    if (editing) {
      await updateAdditionalCoverage(editing.id, payload)
      showToast('Cobertura Adicional atualizada.')
    }
    else {
      await createAdditionalCoverage(payload)
      showToast('Cobertura Adicional cadastrada.')
    }
    formOpen.value = false
    await refresh()
  }
  catch (err) {
    error.value = extractApiErrorMessage(err, editing
      ? 'Não foi possível atualizar a Cobertura Adicional.'
      : 'Não foi possível cadastrar a Cobertura Adicional.')
  }
  finally {
    saving.value = false
  }
}

const statusDialogOpen = ref(false)
const statusTarget = ref<CanonicalCoverageItem | null>(null)

function openStatusDialog(coverage: CanonicalCoverageItem) {
  if (getAdditionalCoverageStatusAction(coverage.status).disabled) return

  statusTarget.value = coverage
  statusDialogOpen.value = true
}

async function confirmStatusChange() {
  const coverage = statusTarget.value
  const action = coverage ? getAdditionalCoverageStatusAction(coverage.status) : null
  if (!coverage || !action?.targetStatus) return

  saving.value = true
  error.value = null
  try {
    await changeAdditionalCoverageStatus(coverage.id, action.targetStatus)
    showToast(action.successMessage)
    statusDialogOpen.value = false
    await refresh()
  }
  catch (err) {
    error.value = extractApiErrorMessage(err, 'Não foi possível alterar a situação da Cobertura Adicional.')
  }
  finally {
    saving.value = false
  }
}

// --- Vínculo manual (RN-043/RN-046) ---

// `isLastActiveLinkOf` é calculada sobre `coverages` — o mapa NÃO filtrado — de propósito: o
// recorte da tela (busca/filtros) não pode mudar a consequência real do desvínculo (RN-046).
function findOwningCoverage(link: LinkedCoverageItem): CanonicalCoverageItem | undefined {
  return coverages.value.find(coverage =>
    coverage.linked.some(candidate => candidate.importedCoverageId === link.importedCoverageId))
}

function isLastActiveLinkOf(link: LinkedCoverageItem): boolean {
  if (link.status !== importedCoverageLinkStatuses.active) return false

  const owner = findOwningCoverage(link)
  if (!owner) return false

  // RN-108 (casos limite): a Inativação vence a ausência de vínculo — uma canônica já Inativada
  // (`availability !== 'Offered'`) já não é oferecida na cotação, então desvincular a última
  // Importada Ativa dela não muda nada. O aviso só faz sentido quando a cobertura está DE FATO
  // sendo oferecida agora — senão o dialog afirmaria uma consequência que já aconteceu antes.
  if (owner.availability !== additionalCoverageAvailabilities.offered) return false

  return owner.linked.filter(candidate => candidate.status === importedCoverageLinkStatuses.active).length === 1
}

const unlinkDialogOpen = ref(false)
const unlinkTarget = ref<LinkedCoverageItem | null>(null)
const unlinkCoverageName = ref('')
const unlinkIsLastActive = ref(false)

function openUnlinkDialog(link: LinkedCoverageItem) {
  unlinkTarget.value = link
  unlinkCoverageName.value = findOwningCoverage(link)?.name ?? link.coverageName
  unlinkIsLastActive.value = isLastActiveLinkOf(link)
  unlinkDialogOpen.value = true
}

async function confirmUnlink() {
  const link = unlinkTarget.value
  if (!link) return

  saving.value = true
  error.value = null
  try {
    await unlinkImportedCoverage(link.importedCoverageId)
    unlinkDialogOpen.value = false
    showToast(`${link.coverageName} desvinculada de ${link.insurerName}.`)
    await refresh()
  }
  catch (err) {
    error.value = extractApiErrorMessage(err, 'Não foi possível desvincular a Cobertura Adicional Importada.')
  }
  finally {
    saving.value = false
  }
}

// --- Pendências de mapeamento (RN-043) ---

const linkDialogOpen = ref(false)
const ignoreDialogOpen = ref(false)
const selectedPending = ref<PendingCoverageItem | null>(null)

function openLinkDialog(item: PendingCoverageItem) {
  selectedPending.value = item
  linkDialogOpen.value = true
}

function openIgnoreDialog(item: PendingCoverageItem) {
  selectedPending.value = item
  ignoreDialogOpen.value = true
}

async function confirmLink(additionalCoverageId: string) {
  const item = selectedPending.value
  if (!item) return

  saving.value = true
  error.value = null
  try {
    await linkImportedCoverage(item.id, additionalCoverageId)
    showToast(`${item.coverageName} vinculada — ${item.insurerName}.`)
    linkDialogOpen.value = false
    await refresh()
  }
  catch (err) {
    error.value = extractApiErrorMessage(err, 'Não foi possível vincular a Cobertura Adicional Importada.')
  }
  finally {
    saving.value = false
  }
}

async function confirmIgnore() {
  const item = selectedPending.value
  if (!item) return

  saving.value = true
  error.value = null
  try {
    await ignoreImportedCoverage(item.id)
    showToast(`${item.coverageName} ignorada — ${item.insurerName}.`)
    ignoreDialogOpen.value = false
    await refresh()
  }
  catch (err) {
    error.value = extractApiErrorMessage(err, 'Não foi possível ignorar a Cobertura Adicional Importada.')
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <VContainer class="si-additional-coverages">
    <div class="si-additional-coverages__header">
      <div class="si-additional-coverages__intro">
        <span class="si-additional-coverages__eyebrow">Plataforma · Operação</span>
        <h1 class="si-additional-coverages__title">
          Coberturas adicionais
        </h1>
      </div>

      <div class="si-additional-coverages__actions">
        <SiButton
          variant="outlined"
          color="secondary"
          prepend-icon="refresh"
          :loading="importing"
          @click="runImport"
        >
          Atualizar
        </SiButton>
        <SiButton
          variant="outlined"
          color="secondary"
          prepend-icon="download"
          :disabled="tab === 'pending'"
          :title="tab === 'pending' ? 'O CSV é só do catálogo de vínculos — mude para a aba Catálogo para exportar.' : undefined"
          @click="exportCsv"
        >
          Exportar
        </SiButton>
        <SiButton
          prepend-icon="plus"
          @click="openCreateDialog"
        >
          Nova cobertura adicional
        </SiButton>
      </div>
    </div>

    <SiAlert
      v-if="error"
      type="error"
      class="mb-4"
      :text="error"
      closable
      @click:close="error = null"
    />

    <!-- Card de abas: some só na base vazia de verdade (handoff §2) -->
    <SiCard
      v-if="showTabsCard"
      variant="flat"
      class="si-additional-coverages__filters"
    >
      <SiTabs
        v-if="!mobile"
        v-model="tab"
        class="si-additional-coverages__tabs"
      >
        <SiTab
          value="catalog"
          text="Catálogo"
          :count="coverages.length"
        />
        <SiTab
          value="pending"
          text="Pendentes de mapeamento"
          :count="pending.length"
        />
      </SiTabs>

      <!-- Mobile: chips roláveis no lugar do `VTabs` sublinhado (handoff §"Mobile"). O chip ativo
           é carvão sólido (mesmo par variant="flat"/color="charcoal" dos botões de agrupamento do
           LinkMatrix) — preenchimento sólido não deixa dúvida sobre qual aba está ativa, e a
           rolagem horizontal com respiro nas bordas evita o truncamento de palavra. -->
      <div
        v-else
        class="si-additional-coverages__tabs si-additional-coverages__tab-chips"
        role="tablist"
        aria-label="Abas de Coberturas Adicionais"
      >
        <SiButton
          v-for="option in tabOptions"
          :key="option.value"
          role="tab"
          size="small"
          :aria-selected="tab === option.value"
          :variant="tab === option.value ? 'flat' : 'outlined'"
          :color="tab === option.value ? 'charcoal' : 'secondary'"
          class="si-additional-coverages__tab-chip"
          :class="{ 'si-additional-coverages__tab-chip--active': tab === option.value }"
          @click="tab = option.value"
        >
          {{ option.text }}
          <span class="si-additional-coverages__tab-chip-count">{{ option.count }}</span>
        </SiButton>
      </div>

      <!-- Busca/filtros avançados/chips: somem no primeiro uso do catálogo, mas as abas acima
           continuam (handoff §2) — sem elas não dá pra alcançar a aba Pendentes. -->
      <template v-if="showSearchRow">
        <div class="si-additional-coverages__search-row">
          <div class="si-additional-coverages__search">
            <SiTextField
              v-model="search"
              placeholder="Buscar por cobertura, seguradora, modalidade ou nome de origem"
              :prepend-inner-icon="'search'"
              clearable
              hide-details
              class="si-field--search"
            />
          </div>
          <SiButton
            variant="outlined"
            color="secondary"
            :prepend-icon="'sliders'"
            class="si-additional-coverages__filters-btn"
            @click="drawerOpen = true"
          >
            Filtros avançados
            <SiChip
              v-if="activeFilterCount"
              size="x-small"
              color="success"
              class="ml-2"
            >
              {{ activeFilterCount }}
            </SiChip>
          </SiButton>
        </div>

        <div
          v-if="activeFilterChips.length"
          class="si-additional-coverages__chips"
        >
          <SiChip
            v-for="chip in activeFilterChips"
            :key="chip.key"
            size="small"
            closable
            @click:close="removeFilterChip(chip.key)"
          >
            {{ chip.label }}
          </SiChip>
          <SiButton
            variant="text"
            size="small"
            @click="clearAllFilters"
          >
            Limpar filtros
          </SiButton>
        </div>
      </template>
    </SiCard>

    <!-- Corpo: os 5 estados (Catálogo) + Pendentes (vazio de sucesso próprio do PendingTable) -->
    <SiCard
      variant="flat"
      class="si-additional-coverages__body"
    >
      <!-- Carregando: skeleton com as mesmas colunas -->
      <div
        v-if="listState === 'loading'"
        class="si-additional-coverages__skeleton"
        data-test="state-loading"
      >
        <SiSkeleton
          v-for="i in 5"
          :key="i"
          height="52px"
        />
      </div>

      <!-- Erro -->
      <SiEmptyState
        v-else-if="listState === 'error'"
        icon="alertTriangle"
        tone="danger"
        title="Não foi possível carregar o catálogo"
        text="A leitura das Coberturas Adicionais Importadas expirou, ou a integração está instável. Tente novamente em instantes."
        data-test="state-error"
      >
        <SiButton
          :prepend-icon="'refresh'"
          :loading="loading"
          @click="refresh"
        >
          Tentar novamente
        </SiButton>
      </SiEmptyState>

      <template v-else-if="tab === 'catalog'">
        <!-- Vazio — primeiro uso -->
        <SiEmptyState
          v-if="isCatalogEmptyFirstUse"
          icon="shieldCheck"
          title="Você ainda não tem Coberturas Adicionais"
          text="Cadastre a primeira Cobertura Adicional canônica para começar a vincular as Coberturas Adicionais Importadas das Seguradoras."
          data-test="state-empty-first-use"
        >
          <SiButton
            :prepend-icon="'plus'"
            @click="openCreateDialog"
          >
            Nova cobertura adicional
          </SiButton>
        </SiEmptyState>

        <!-- Vazio — filtro sem resultado -->
        <SiEmptyState
          v-else-if="isCatalogEmptyFiltered"
          icon="search"
          title="Nenhuma Cobertura Adicional encontrada"
          :text="search ? `Nada corresponde a &quot;${search}&quot;. Revise o termo ou remova os filtros aplicados.` : 'Nenhuma Cobertura Adicional atende aos filtros aplicados. Remova algum deles para ampliar o resultado.'"
          data-test="state-empty-filtered"
        >
          <SiButton
            variant="outlined"
            color="secondary"
            @click="clearAllFilters"
          >
            Limpar filtros
          </SiButton>
        </SiEmptyState>

        <!-- Com dados -->
        <template v-else>
          <AdditionalCoverageMapCatalogTable
            :coverages="catalogPageResult.items"
            :total-links-by-coverage="totalLinksByCoverage"
            :filtered="hasActiveLinkFilters"
            :loading="loading"
            :busy="saving"
            data-test="state-data"
            @unlink="openUnlinkDialog"
            @edit="openEditDialog"
            @change-status="openStatusDialog"
          />

          <div class="si-additional-coverages__footer">
            <span class="si-additional-coverages__range">{{ rangeLabel }}</span>
            <SiPagination
              :page="page"
              :items-per-page="pageSize"
              :total="activePageMeta.total"
              :per-page-options="[10, 20, 40]"
              hide-summary
              @update:page="goToPage"
              @update:items-per-page="changePageSize"
            />
          </div>
        </template>
      </template>

      <!-- Pendentes de mapeamento: vazio de sucesso é embutido no PendingTable (Task 12) -->
      <template v-else>
        <AdditionalCoverageMapPendingTable
          :items="pendingPageResult.items"
          :total="pendingPageResult.total"
          :filtered="hasActivePendingFilters"
          :loading="loading"
          :busy="saving"
          data-test="state-data"
          @link="openLinkDialog"
          @ignore="openIgnoreDialog"
          @clear-filters="clearAllFilters"
        />

        <div
          v-if="activePageMeta.total > 0"
          class="si-additional-coverages__footer"
        >
          <span class="si-additional-coverages__range">{{ rangeLabel }}</span>
          <SiPagination
            :page="page"
            :items-per-page="pageSize"
            :total="activePageMeta.total"
            :per-page-options="[10, 20, 40]"
            hide-summary
            @update:page="goToPage"
            @update:items-per-page="changePageSize"
          />
        </div>
      </template>
    </SiCard>

    <!-- ClientOnly: o drawer temporário não é renderizado no SSR (mesmo padrão de cotações). -->
    <ClientOnly>
      <AdditionalCoverageMapFiltersDrawer
        v-model="drawerOpen"
        :filters="filters"
        :insurer-options="insurerOptions"
        :modality-options="modalityOptions"
        :mode="tab"
        @apply="applyFilters"
        @clear="clearDrawerFilters"
      />
    </ClientOnly>

    <AdditionalCoveragesFormDialog
      v-model="formOpen"
      :coverage="editingCoverage"
      :saving="saving"
      @submit="submitForm"
    />

    <AdditionalCoveragesStatusChangeDialog
      v-model="statusDialogOpen"
      :coverage="statusTarget"
      :loading="saving"
      @confirm="confirmStatusChange"
    />

    <AdditionalCoverageMapLinkDialog
      v-model="linkDialogOpen"
      :pending="selectedPending"
      :coverages="coverages"
      :saving="saving"
      @confirm="confirmLink"
    />

    <AdditionalCoverageMapIgnoreDialog
      v-model="ignoreDialogOpen"
      :pending="selectedPending"
      :loading="saving"
      @confirm="confirmIgnore"
    />

    <AdditionalCoverageMapUnlinkDialog
      v-model="unlinkDialogOpen"
      :link="unlinkTarget"
      :is-last-active-link="unlinkIsLastActive"
      :coverage-name="unlinkCoverageName"
      :loading="saving"
      @confirm="confirmUnlink"
    />

    <SiSnackbar v-model="toastOpen">
      {{ toast }}
    </SiSnackbar>
  </VContainer>
</template>

<style scoped>
.si-additional-coverages {
  max-width: var(--si-container-wide);
  display: flex;
  flex-direction: column;
  gap: var(--si-space-5);
}

.si-additional-coverages__header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--si-space-4);
  margin-top: var(--si-space-6);
}

.si-additional-coverages__intro {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--si-space-1);
}

.si-additional-coverages__eyebrow {
  font-size: var(--si-fs-eyebrow);
  line-height: var(--si-lh-eyebrow);
  letter-spacing: var(--si-ls-eyebrow);
  text-transform: uppercase;
  font-weight: var(--si-font-weight-semibold);
  color: var(--si-cinza);
}

.si-additional-coverages__title {
  margin: 0;
  font-size: 28px;
  line-height: 1.2;
  letter-spacing: -0.02em;
  font-weight: var(--si-font-weight-semibold);
}

.si-additional-coverages__actions {
  display: flex;
  align-items: center;
  gap: var(--si-space-2);
  flex-shrink: 0;
}

.si-additional-coverages__tabs {
  padding: 0 var(--si-space-5);
}

/* Mobile: as abas viram chips roláveis (handoff §"Mobile") — substitui de vez o remendo antigo de
 * padding em 600px que tentava salvar o `VTabs` sublinhado da borda dos 390px (a causa raiz do
 * truncamento era o próprio `VTabs`; com chips o texto nunca fica preso na borda, cada um tem o
 * próprio respiro). `.si-additional-coverages__tabs` (comum às duas variantes) já dá o respiro
 * vertical; aqui o inline é sobrescrito de propósito (ver abaixo). Nunca aparece com `!mobile` —
 * não precisa de `@media`, o `v-else` do template já é o guard.
 *
 * `padding-inline`/`gap` calibrados (medido via `boundingBox()`/`scrollWidth` em 390×844, ver
 * `sdd/abas-chips-mobile.md`) para os dois rótulos de hoje ("Catálogo"/"Pendentes de
 * mapeamento" + badge) caberem os DOIS por inteiro a 390px sem precisar rolar — `overflow-x`
 * continua como rede de segurança (rótulo futuro maior, contagem de 3+ dígitos), nunca como
 * único mecanismo: rolar SEMPRE corre o risco do vizinho espiar cortado no meio da palavra (era
 * exatamente o defeito do `VTabs`) — o encaixe exato é a garantia real pros dois rótulos atuais. */
.si-additional-coverages__tab-chips {
  display: flex;
  align-items: center;
  gap: var(--si-space-1);
  padding-inline: var(--si-space-2);
  padding-block: var(--si-space-3);
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: thin;
}

/* Alvo de toque ≥ 44px (ADR-017) e forma de chip (pill) sobre o `SiButton` — variant/color já
 * fazem o carvão sólido do ativo vs. hairline do inativo (mesmo par usado pelos botões de
 * agrupamento do LinkMatrix); aqui só o que falta pra virar "chip": raio pill, não encolher no
 * carrossel, texto sem quebra (a rolagem resolve o excesso, nunca a quebra de linha). */
.si-additional-coverages__tab-chip.v-btn {
  flex: 0 0 auto;
  min-block-size: 44px;
  border-radius: var(--si-radius-pill);
  white-space: nowrap;
}

.si-additional-coverages__tab-chip-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-inline-size: 20px;
  block-size: 20px;
  margin-inline-start: var(--si-space-2);
  padding-inline: var(--si-space-2);
  border-radius: var(--si-radius-pill);
  background: rgb(var(--v-theme-background));
  color: var(--si-cinza);
  font-size: var(--si-fs-caption);
  font-weight: var(--si-font-weight-semibold);
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

/* Badge sobre o carvão: tint translúcido do texto-sobre-carvão (o par verde-100/verde-800 do
 * `.si-tab__count` ativo não existe em superfície escura). */
.si-additional-coverages__tab-chip--active .si-additional-coverages__tab-chip-count {
  background: rgba(var(--v-theme-on-charcoal), 0.18);
  color: rgb(var(--v-theme-on-charcoal));
}

.si-additional-coverages__search-row {
  display: flex;
  align-items: flex-start;
  gap: var(--si-space-3);
  padding: var(--si-space-4) var(--si-space-5);
  flex-wrap: wrap;
}

.si-additional-coverages__search {
  flex: 1 1 auto;
  min-width: 280px;
}

.si-additional-coverages__chips {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--si-space-2);
  padding: 0 var(--si-space-5) var(--si-space-4);
}

.si-additional-coverages__body {
  overflow: hidden;
}

.si-additional-coverages__skeleton {
  display: flex;
  flex-direction: column;
  gap: var(--si-space-3);
  padding: var(--si-space-5);
}

.si-additional-coverages__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--si-space-3);
  padding: var(--si-space-3) var(--si-space-5);
  background: rgb(var(--v-theme-background));
  flex-wrap: wrap;
}

.si-additional-coverages__range {
  color: var(--si-cinza);
  font-size: var(--si-fs-small);
}

/* Mobile (< 1280px, alinhado ao breakpoint REAL de `useDisplay().mobile` do Vuetify — o mesmo que
 * `CatalogTable`/`PendingTable` usam pra trocar tabela por cards, ver Task 9/12): header/CTA de
 * largura total, busca/filtros empilham. Alvos de toque ≥ 44px nos botões que não passam pelo
 * skin.css globalmente (SiButton size default é 36px — mesmo padrão de
 * `.si-catalog-cards__toggle-all`/`.si-pending-cards__action`). Antes este bloco usava 1023.98px
 * (breakpoint `md` do Vuetify) — descasado do breakpoint que os componentes filhos REALMENTE usam;
 * entre 1024px e 1279px (tablet em retrato) a tela já mostrava cards, sem nenhuma regra de 44px. */
@media (max-width: 1279.98px) {
  .si-additional-coverages__title {
    font-size: 24px;
  }

  .si-additional-coverages__header,
  .si-additional-coverages__actions,
  .si-additional-coverages__search-row {
    flex-direction: column;
    align-items: stretch;
  }

  /* Alvo de toque ≥ 44px (ADR-017/WCAG 2.5.5) em TODO botão/chip do caminho mobile desta página:
   * header, busca/filtros avançados, chips de filtro ativo + "Limpar filtros" da linha de chips e
   * os botões dos 5 estados (CTA de primeiro uso, "Tentar novamente", "Limpar filtros" do vazio por
   * filtro — conteúdo passado como slot ao `SiEmptyState`, então herda o escopo desta página). Não
   * alcança os botões DENTRO de `CatalogTable`/`PendingTable`/`LinkMatrix` (componentes filhos com
   * escopo próprio) — esses já têm as próprias classes de 44px (`.si-catalog-cards__toggle-all`
   * etc., Tasks 9/10/12). */
  .si-additional-coverages__actions .v-btn,
  .si-additional-coverages__search :deep(.v-field),
  .si-additional-coverages__filters-btn.v-btn,
  .si-additional-coverages__chips .v-btn,
  .si-additional-coverages__chips .v-chip,
  .si-empty-state .v-btn {
    min-block-size: 44px;
  }
}
</style>
