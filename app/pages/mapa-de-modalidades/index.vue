<script setup lang="ts">
/**
 * Mapa de Modalidades (RN-109) — somente leitura. A tela responde UMA pergunta: quem oferta o quê,
 * e em qual ramo. A linha fechada dá a leitura de topo (ramos e cobertura); o painel aberto lista as
 * Seguradoras ofertantes com os ramos que cada uma aceita. Substitui a matriz cruzada (Seguradoras
 * como colunas), descartada por não caber na tela e por virar um grid de siglas e contadores.
 *
 * "Agrupar por" oferece os DOIS eixos da mesma pergunta sobre a MESMA base: modo Modalidade (linha =
 * Modalidade, filhos = Seguradoras ofertantes) e modo Seguradora (a inversão do índice). A projeção
 * inteira vive em `useModalityMapCuration`; aqui só se escolhe qual delas alimenta a paginação.
 *
 * Página orquestradora fina (ADR-018): mantém estado de tela, chama os composables de dados e
 * compõe os componentes de domínio. TODO o recorte (busca/filtro/paginação/CSV/opções de filtro)
 * vem pronto de `useModalityMapCuration.ts` e de `~/lib/pagination`. Nenhuma regra de negócio aqui:
 * `offered`, `branches` e `acceptedBranches` chegam derivados do servidor (RN-109); o predicado das
 * abas é recorte de EXIBIÇÃO sobre campo já pronto, não cálculo de negócio.
 *
 * A Fila de Revisão (RN-037) continua na MESMA tela, atrás da feature-flag `modalityReviewQueue`
 * (OPEN-14) — bloco preservado como estava, com os dialogs de Reatribuir/Ignorar/Reativar intactos.
 */
import type { ModalityListItem } from '~/composables/useModalities'
import type { ModalityMapEntry, PendingImportedModality } from '~/composables/useModalityMap'
import type { ModalityMapFilters } from '~/components/modalityMap/FiltersDrawer.vue'
import {
  buildOffersCsv,
  collectOfferingInsurerOptions,
  filterModalities,
  type MapRow,
  type ModalityMapCriteria,
  toInsurerRows,
  toModalityRows,
} from '~/composables/useModalityMapCuration'
import { getModalityStatusView, modalityStatuses } from '~/lib/status/modalities'
import { getSuretyBranchView } from '~/lib/status/suretyBranches'
import { extractApiErrorMessage } from '~/lib/apiError'
import { paginate } from '~/lib/pagination'

definePageMeta({ layout: 'shell' })

const {
  getModalityMap,
  reassignImportedModality,
  ignoreImportedModality,
  restoreImportedModality,
} = useModalityMap()
const { listModalities } = useModalities()

// Feature-flag (OPEN-14): a Fila de Revisão fica OCULTA por padrão. A implementação permanece
// intacta (composables, ações, dialogs); só a exibição é condicionada. Reexibir só quando o
// cadastro manual de Modalidades / tratamento de exceções for decidido — ver open-decisions OPEN-14.
const runtimeConfig = useRuntimeConfig()
const reviewQueueVisible = computed(() => runtimeConfig.public.modalityReviewQueue === true)

// --- Dados: o mapa NÃO filtrado — fonte de verdade dos badges das abas ---
const entries = ref<ModalityMapEntry[]>([])
const pending = ref<PendingImportedModality[]>([])
const modalities = ref<ModalityListItem[]>([])

// `totalActiveInsurers` chega do contrato como `number | string` (é assim que o gerador tipa
// inteiro). Converte UMA vez, aqui, para que `toModalityRows(entries, totalInsurers: number)`
// receba o tipo que declara — nunca editar `app/types/gen/api.ts` para "arrumar" isso.
const totalActiveInsurers = ref(0)

// `listState` cobre só a PRIMEIRA carga (os cinco estados do corpo). Uma falha de refresh depois de
// já ter dado vira aviso (banner), não apaga a tela — mesma regra das telas irmãs.
const listState = ref<'loading' | 'error' | 'data'>('loading')
const loading = ref(false) // refresh (GET) em voo — alimenta o :loading da tabela e do Atualizar
const saving = ref(false) // mutação da Fila em voo — alimenta o :busy da Fila e o :loading dos dialogs
const modalitiesLoading = ref(false)
const modalitiesLoaded = ref(false)
const error = ref<string | null>(null)
const success = ref<string | null>(null)
const toast = ref('')
const toastOpen = ref(false)

function showToast(message: string) {
  toast.value = message
  toastOpen.value = true
}

// Mobile (ADR-017): um único mecanismo de detecção — `useDisplay().mobile`, o mesmo que
// `ModalityTable`/`FiltersDrawer` usam para trocar tabela por cards e drawer por bottom sheet.
// O layout responsivo desta página é dirigido pela classe modificadora abaixo, nunca por um
// `@media` de breakpoint próprio (que já causou descasamento com os componentes filhos na tela
// irmã, onde a página quebrava em 1023.98px enquanto as tabelas trocavam em 1279.98px).
const { mobile } = useDisplay()

// --- Recorte de tela: aba, busca, filtros avançados, página ---
type MapTab = 'all' | 'offered' | 'inactive'

const tab = ref<MapTab>('all')
// `Ref<string | null>`, não `Ref<string>`: o `SiTextField` é `clearable` e grava `null` ao limpar
// — o tipo agora reflete o que o campo de fato escreve nele (o `criteria` abaixo normaliza pra
// string vazia antes de repassar ao recorte puro).
const search = ref<string | null>('')
const drawerOpen = ref(false)
const page = ref(1)
const pageSize = ref(10)

// Eixo de agrupamento. É estado de VISUALIZAÇÃO, não recorte: não estreita nem alarga a base, só
// escolhe por qual lado ela é lida. Por isso trocá-lo não toca busca, filtros nem aba.
type GroupBy = 'modality' | 'insurer'

const groupBy = ref<GroupBy>('modality')

// `SiSegmentedControl` fala `string` genérico (v-model + options.value); este model estreita de
// volta para o union — mesmo padrão do `LinkMatrix`, que já migrou para o componente de kit.
const groupByModel = computed<string>({
  get: () => groupBy.value,
  set: (value) => {
    if (value === 'modality' || value === 'insurer') groupBy.value = value
  },
})

const groupOptions = [
  { label: 'Modalidade', value: 'modality', dataTest: 'group-by-modality' },
  { label: 'Seguradora', value: 'insurer', dataTest: 'group-by-insurer' },
]

// Tamanho de página do endpoint de Modalidades ao paginar o alvo do Reatribuir.
const MODALITY_PAGE_SIZE = 100

function emptyFilters(): ModalityMapFilters {
  return { insurerId: null, branch: null, status: null, minInsurers: null, maxInsurers: null }
}

const filters = ref<ModalityMapFilters>(emptyFilters())

const criteria = computed<ModalityMapCriteria>(() => ({ search: search.value ?? '', ...filters.value }))

/**
 * Aba → predicado. Recorte de EXIBIÇÃO, não decisão de negócio: `offered` e `status` chegam
 * derivados do servidor (RN-109) e aqui só são lidos por nome estável. Não existe aba "Sem
 * seguradora" — a faixa de Nº de seguradoras no drawer já cobre esse recorte.
 */
const tabbedModalities = computed(() => {
  if (tab.value === 'offered') return entries.value.filter(entry => entry.offered)
  if (tab.value === 'inactive') return entries.value.filter(entry => entry.status === modalityStatuses.inactive)

  return entries.value
})

const filteredModalities = computed(() => filterModalities(tabbedModalities.value, criteria.value))

/**
 * FILTRAR → PROJETAR → PAGINAR, nesta ordem. Projetar antes de filtrar faria o modo Seguradora
 * contar Seguradoras que o recorte já eliminou — e o rodapé mentiria sobre o tamanho da lista.
 *
 * No modo Seguradora o `insurerId` do drawer entra na PROJEÇÃO, não no filtro: o filtro recorta
 * Modalidades (uma Modalidade que a Seguradora oferta sobrevive inteira, com todas as suas ofertas
 * — é o que o painel e o CSV mostram). Passá-lo aqui é o que faz "filtrei a Excelsior" render UMA
 * linha no eixo Seguradora, em vez de todas as ofertantes das Modalidades que sobraram.
 */
const visibleRows = computed<MapRow[]>(() =>
  (groupBy.value === 'insurer'
    ? toInsurerRows(filteredModalities.value, filters.value.insurerId)
    : toModalityRows(filteredModalities.value, totalActiveInsurers.value)))

// Os badges das abas contam o conjunto NÃO filtrado (o corpo é que mostra o filtrado): o badge
// existe para dizer quanto há de cada tipo no mapa inteiro — repetir a contagem do corpo o
// tornaria redundante e esconderia o que a busca deixou de fora.
const tabOptions = computed(() => [
  { value: 'all' as const, text: 'Todas', count: entries.value.length },
  { value: 'offered' as const, text: 'Ofertadas', count: entries.value.filter(entry => entry.offered).length },
  {
    value: 'inactive' as const,
    text: 'Inativas',
    count: entries.value.filter(entry => entry.status === modalityStatuses.inactive).length,
  },
])

const insurerOptions = computed(() => collectOfferingInsurerOptions(entries.value))

// `minInsurers`/`maxInsurers` aceitam `0` (Modalidade sem nenhuma Seguradora ofertante) e `0` é
// falsy em JS: a comparação é com `null`, NUNCA `Boolean(...)`/`.filter(Boolean)` — que engoliriam
// o zero e fariam a tela mentir sobre quantos recortes estão em vigor.
const hasActiveFilters = computed(() =>
  Boolean(search.value)
  || filters.value.insurerId !== null
  || filters.value.branch !== null
  || filters.value.status !== null
  || filters.value.minInsurers !== null
  || filters.value.maxInsurers !== null)

// A ABA também é recorte: entrar em "Inativas" sem nenhuma Modalidade Inativa não é "base vazia".
// Só entra na decisão do VAZIO — nunca no badge de "Filtros avançados" nem nos chips, que falam
// exclusivamente do drawer e da busca.
const hasActiveNarrowing = computed(() => hasActiveFilters.value || tab.value !== 'all')

const activeFilterCount = computed(() => [
  filters.value.insurerId,
  filters.value.branch,
  filters.value.status,
  filters.value.minInsurers,
  filters.value.maxInsurers,
].filter(value => value !== null).length)

type FilterChip = { key: keyof ModalityMapFilters, label: string }

const activeFilterChips = computed<FilterChip[]>(() => {
  const chips: FilterChip[] = []
  const { insurerId, branch, status, minInsurers, maxInsurers } = filters.value

  if (insurerId !== null) {
    const label = insurerOptions.value.find(option => option.value === insurerId)?.title ?? 'Seguradora'
    chips.push({ key: 'insurerId', label })
  }
  if (branch !== null) {
    chips.push({ key: 'branch', label: getSuretyBranchView(branch).label })
  }
  if (status !== null) {
    chips.push({ key: 'status', label: getModalityStatusView(status).label })
  }
  // Mesma armadilha do zero: `if (minInsurers)` esconderia o chip de "Mín. 0 seguradoras" enquanto
  // o filtro continuaria valendo no corpo — o usuário não teria como remover o que não vê.
  if (minInsurers !== null) {
    chips.push({ key: 'minInsurers', label: `Mín. ${minInsurers} seguradoras` })
  }
  if (maxInsurers !== null) {
    chips.push({ key: 'maxInsurers', label: `Máx. ${maxInsurers} seguradoras` })
  }

  return chips
})

// Primeiro uso de verdade: nada importado e nenhum recorte aplicado. Só aí o card de filtros some
// INTEIRO (abas incluídas) — diferente da tela irmã, aqui não há segunda aba a alcançar, e oferecer
// abas/busca sobre o vazio absoluto só daria trabalho sem resultado possível.
const isEmptyFirstUse = computed(() =>
  listState.value === 'data' && entries.value.length === 0 && !hasActiveFilters.value)

// Vale sempre que o recorte (filtros, busca ou aba) fique vazio — inclusive com o mapa CRU vazio:
// afirmar "você ainda não tem Modalidades Importadas" com um filtro ativo seria falso.
//
// Mede a lista do MODO ATIVO, não `filteredModalities`: no modo Seguradora um recorte pode deixar
// Modalidades de pé e ainda assim nenhuma Seguradora (ex.: faixa 0..0, que só sobrevive Modalidade
// sem ofertante). Medir a lista errada mostraria uma listagem vazia sem dizer por quê.
const isEmptyFiltered = computed(() =>
  listState.value === 'data' && hasActiveNarrowing.value && visibleRows.value.length === 0)

// O vazio por filtro nomeia o que a lista NÃO achou — e a lista muda de grão com o modo. Só o
// título muda: o texto explica o recorte, que é o mesmo nos dois eixos.
const emptyFilteredTitle = computed(() =>
  (groupBy.value === 'insurer' ? 'Nenhuma seguradora encontrada' : 'Nenhuma Modalidade encontrada'))

const showFiltersCard = computed(() => listState.value === 'data' && !isEmptyFirstUse.value)

// "Exportar" só faz sentido havendo alguma linha no recorte do MODO ATIVO: mede `visibleRows`, a
// MESMA lista que alimenta a paginação e o rodapé — nunca `filteredModalities`. No modo Modalidade
// os dois são idênticos byte a byte (`toModalityRows` gera uma linha por Modalidade sobrevivente,
// 1:1 com `filteredModalities`, nunca menos). No modo Seguradora, não: um recorte pode deixar
// Modalidade(s) de pé em `filteredModalities` e ainda assim zerar `visibleRows` (ex.: faixa
// minInsurers/maxInsurers = 0..0, que só sobrevive Modalidade sem ofertante — mesmo cenário de
// `isEmptyFiltered` acima). Medir `filteredModalities` deixava "Exportar" HABILITADO sobre uma tela
// mostrando "Nenhuma seguradora encontrada", baixando um CSV que não corresponde ao que está na
// tela — contradizendo o próprio motivo desta guarda existir (correção de revisão da Task 5 v2;
// essa combinação é NOVA do modo Seguradora, não algo que já existisse no modo Modalidade). O CSV
// em si não muda um byte: `exportCsv` continua chamando `buildOffersCsv(filteredModalities.value)`
// — só a guarda do botão passou a olhar a lista certa. Mesmo critério da tela irmã (Coberturas
// Adicionais desabilita "Exportar" quando a aba ativa não teria CSV correspondente): desabilita
// quando não há o que exportar NA TELA.
const canExport = computed(() => visibleRows.value.length > 0)

const pageResult = computed(() => paginate(visibleRows.value, page.value, pageSize.value))

const rangeLabel = computed(() => {
  const { from, to, total } = pageResult.value

  return total === 0 ? 'Nenhum resultado' : `Exibindo ${from}–${to} de ${total}`
})

// Disparo NÃO bloqueante de propósito (nada de `await refresh()` no topo do setup): o corpo tem um
// estado "carregando" real (skeleton) que precisa NASCER visível — bloquear aqui faria o Suspense
// da página engolir esse estado inteiro (o componente só renderizaria com os dados já em mãos).
// Trade-off aceito: sem prefetch de SSR (a primeira pintura no servidor sai com o skeleton).
//
// `import.meta.client` é INDISPENSÁVEL, não estético: `setup()` roda no SSR também e lá o `$api`
// funciona — sem a guarda, todo render dispara um round-trip BFF→backend descartado e, pior, o
// `onResponseError` do `$api` chamaria `navigateTo('/login')` em 401 FORA do ciclo de render do
// servidor. Mesma dívida registrada na tela irmã (trocar por `useAsyncData` resolveria isso e a
// transferência do payload, mas mexe na superfície de mock dos testes).
if (import.meta.client) void refresh()

async function refresh() {
  // "Tentar novamente" chama refresh() a partir do estado de erro: volta pro skeleton em vez de
  // deixar o corpo de erro parado sem feedback. Fora desse caso, NÃO mexe em `listState`.
  if (listState.value === 'error') listState.value = 'loading'
  loading.value = true
  error.value = null

  try {
    const map = await getModalityMap()
    entries.value = [...map.modalities]
    pending.value = [...map.pending]
    totalActiveInsurers.value = Number(map.totalActiveInsurers ?? 0)
    listState.value = 'data'
  }
  catch (err) {
    // Sucesso e erro são mutuamente exclusivos: uma falha na recarga encerra o sucesso anterior
    // (ação bem-sucedida seguida de refresh com erro não mostra os dois banners juntos).
    success.value = null
    if (listState.value === 'data') {
      error.value = extractApiErrorMessage(err, 'Não foi possível atualizar o Mapa de Modalidades.')
    }
    else {
      listState.value = 'error'
    }
  }
  finally {
    loading.value = false
  }
}

// `Atualizar` do cabeçalho: recarrega e confirma com toast. O toast só sai quando a recarga de fato
// deu certo — `refresh()` não relança, então a checagem é sobre o estado que ele deixou.
async function refreshFromHeader() {
  await refresh()
  if (listState.value === 'data' && !error.value) {
    showToast('Mapa de Modalidades atualizado.')
  }
}

// Trocar de aba, buscar ou aplicar/limpar filtro volta para a página 1.
function resetPage() {
  page.value = 1
}

watch(tab, resetPage)
watch(search, resetPage)
// Trocar o eixo também volta à página 1: a lista nova tem outro tamanho (no modo Seguradora,
// contam-se Seguradoras), e a página 2 do eixo anterior não corresponde a nada no novo.
watch(groupBy, resetPage)

function applyFilters(next: ModalityMapFilters) {
  filters.value = next
  resetPage()
}

function clearDrawerFilters() {
  filters.value = emptyFilters()
  resetPage()
}

// Os dois botões "Limpar filtros" da tela limpam coisas diferentes porque prometem coisas
// diferentes — a divergência é deliberada.
//
// LINHA DE CHIPS: os chips falam exclusivamente do drawer e da busca (a aba nunca vira chip nem
// conta no badge de "Filtros avançados"). Então este botão desfaz só isso e PRESERVA a aba: quem
// está em "Inativas" continua em "Inativas". Zerar a aba aqui seria um efeito que nada na linha
// de chips anuncia.
function clearChipFilters() {
  filters.value = emptyFilters()
  search.value = ''
  resetPage()
}

// VAZIO POR FILTRO: este botão promete devolver conteúdo à tela, e a aba é um dos caminhos até o
// vazio (entrar em "Inativas" sem nenhuma Modalidade Inativa). Por isso limpa TUDO que estreita a
// listagem, inclusive a aba — com a aba já em "Todas" a redefinição é inócua.
function clearAllFilters() {
  clearChipFilters()
  tab.value = 'all'
}

function removeFilterChip(key: keyof ModalityMapFilters) {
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

/**
 * Exporta no grão da OFERTA (uma linha por Modalidade × Seguradora × ramo aceito) sobre o conjunto
 * FILTRADO — nunca sobre a página atual: o CSV é de `filteredModalities`, não de `pageResult.items`.
 *
 * O filtro recorta MODALIDADES, não ofertas: `buildOffersCsv` emite TODAS as ofertas de cada
 * Modalidade que sobrevive ao recorte, nunca só a que casou com o filtro. É deliberado — o painel
 * da tela também mostra TODAS as Seguradoras que ofertam a Modalidade mesmo sob filtro de uma
 * delas (o eixo de comparação da tela é a Modalidade); estreitar o CSV para uma única Seguradora
 * destruiria justamente a comparação que a tela existe para dar. O CSV espelha o painel.
 */
function exportCsv() {
  const csv = buildOffersCsv(filteredModalities.value)
  // BOM UTF-8 (escapado de propósito como U+FEFF — nunca um caractere invisível literal no fonte):
  // sem ele, com separador `;` e acentos, o Excel pt-BR abre "Fiança"/"Execução" corrompidos
  // (detecta a codificação errada sem o BOM na frente).
  const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'mapa-de-modalidades.csv'
  anchor.click()
  URL.revokeObjectURL(url)
}

// --- Fila de Revisão (RN-037): bloco preservado (OPEN-14) ---------------------------------------
// Ações: Reatribuir (define manualmente a Modalidade da Importada → /reassign), Ignorar (→ /ignore)
// e Reativar (desfaz o Ignorar → /restore).

const reassignDialogOpen = ref(false)
const ignoreDialogOpen = ref(false)
const selectedPending = ref<PendingImportedModality | null>(null)

/**
 * Alvo do Reatribuir (RN-037): busca TODAS as Modalidades para que nenhuma fique inalcançável.
 * O endpoint não expõe filtro por nome, então percorre todas as páginas (loop) até o totalCount.
 * Lazy: só dispara quando a Fila abre o dialog (não corre com a Fila oculta — OPEN-14).
 */
async function loadReassignModalities(force = false): Promise<void> {
  if (modalitiesLoading.value) return
  if (modalitiesLoaded.value && !force) return

  modalitiesLoading.value = true
  try {
    const all: ModalityListItem[] = []
    let modalityPage = 1
    let total = Infinity
    while (all.length < total) {
      const response = await listModalities({ page: modalityPage, pageSize: MODALITY_PAGE_SIZE })
      all.push(...response.items)
      total = Number(response.totalCount)
      if (!response.items.length) break
      modalityPage++
    }
    modalities.value = all
    modalitiesLoaded.value = true
  }
  catch (err) {
    success.value = null
    error.value = extractApiErrorMessage(err, 'Não foi possível carregar as Modalidades para reatribuição.')
  }
  finally {
    modalitiesLoading.value = false
  }
}

function openReassignDialog(item: PendingImportedModality) {
  selectedPending.value = item
  success.value = null
  reassignDialogOpen.value = true
  // Carrega o alvo sob demanda ao abrir o dialog (nada é buscado com a Fila oculta).
  loadReassignModalities()
}

function openIgnoreDialog(item: PendingImportedModality) {
  selectedPending.value = item
  success.value = null
  ignoreDialogOpen.value = true
}

async function confirmReassign(modalityId: string) {
  const item = selectedPending.value
  if (!item) return

  saving.value = true
  error.value = null
  success.value = null

  try {
    await reassignImportedModality(item.importedModalityId, modalityId)
    success.value = 'Modalidade Importada reatribuída.'
    reassignDialogOpen.value = false
    await refresh()
  }
  catch (err) {
    error.value = extractApiErrorMessage(err, 'Não foi possível reatribuir a Modalidade Importada.')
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
  success.value = null

  try {
    await ignoreImportedModality(item.importedModalityId)
    success.value = 'Modalidade Importada ignorada.'
    ignoreDialogOpen.value = false
    await refresh()
  }
  catch (err) {
    error.value = extractApiErrorMessage(err, 'Não foi possível ignorar a Modalidade Importada.')
  }
  finally {
    saving.value = false
  }
}

// Reativar (RN-037): desfaz o Ignorar direto, sem dialog de confirmação.
async function restore(item: PendingImportedModality) {
  saving.value = true
  error.value = null
  success.value = null

  try {
    await restoreImportedModality(item.importedModalityId)
    success.value = 'Modalidade Importada reativada.'
    await refresh()
  }
  catch (err) {
    error.value = extractApiErrorMessage(err, 'Não foi possível reativar a Modalidade Importada.')
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <VContainer
    class="si-modality-map"
    :class="{ 'si-modality-map--mobile': mobile }"
  >
    <div class="si-modality-map__header">
      <div class="si-modality-map__intro">
        <span class="si-modality-map__eyebrow">Plataforma · Operação</span>
        <h1 class="si-modality-map__title">
          Mapa de Modalidades
        </h1>
      </div>

      <!-- Somente leitura: nenhum CTA verde de criar Modalidade. O mapa é DERIVADO das Modalidades
           Importadas — o cadastro canônico mora na tela de Modalidades. -->
      <div class="si-modality-map__actions">
        <SiButton
          variant="outlined"
          color="secondary"
          prepend-icon="refresh"
          :loading="loading"
          @click="refreshFromHeader"
        >
          Atualizar
        </SiButton>
        <SiButton
          variant="outlined"
          color="secondary"
          prepend-icon="download"
          :disabled="!canExport"
          :title="!canExport ? 'Não há Modalidades para exportar.' : undefined"
          @click="exportCsv"
        >
          Exportar
        </SiButton>
      </div>
    </div>

    <SiAlert
      v-if="error"
      type="error"
      :text="error"
      closable
      @click:close="error = null"
    />

    <SiAlert
      v-if="success"
      type="success"
      :text="success"
    />

    <!-- Fila de Revisão (RN-037) na MESMA tela. Oculta por feature-flag (OPEN-14); implementação
         intacta — este bloco não foi refatorado pelo redesenho da listagem. -->
    <SiCard
      v-if="reviewQueueVisible"
      class="si-modality-map__card si-modality-map__card--queue"
      variant="outlined"
    >
      <div class="si-modality-map__section">
        <div class="si-modality-map__section-title">
          <SiIcon icon="sitemap" />
          <h2 class="text-h6">
            Fila de Revisão
          </h2>
          <SiChip
            v-if="pending.length"
            color="warning"
            size="small"
          >
            {{ pending.length }} pendente{{ pending.length === 1 ? '' : 's' }}
          </SiChip>
        </div>
        <p class="si-modality-map__section-hint">
          Exceções da importação: Modalidades Importadas sem uma Modalidade vinculada. Resolva cada
          uma: Reatribuir para uma Modalidade, Ignorar ou Reativar.
        </p>
      </div>

      <ModalityMapReviewQueue
        :items="pending"
        :loading="loading"
        :busy="saving"
        @reassign="openReassignDialog"
        @ignore="openIgnoreDialog"
        @restore="restore"
      />
    </SiCard>

    <!-- Card de filtros: some INTEIRO no vazio de primeiro uso (nada a navegar nem a filtrar). -->
    <SiCard
      v-if="showFiltersCard"
      variant="flat"
      class="si-modality-map__filters"
    >
      <SiTabs
        v-model="tab"
        class="si-modality-map__tabs"
      >
        <SiTab
          v-for="option in tabOptions"
          :key="option.value"
          :value="option.value"
          :text="option.text"
          :count="option.count"
        />
      </SiTabs>

      <div class="si-modality-map__search-row">
        <div class="si-modality-map__search">
          <SiTextField
            v-model="search"
            placeholder="Buscar por modalidade ou seguradora"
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
          class="si-modality-map__filters-btn"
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

        <!-- "Agrupar por" fecha a MESMA linha da busca, à direita (a busca é `flex: 1 1 auto` e
             empurra o resto para o fim). No mobile a linha inteira vira coluna pela classe
             modificadora `--mobile`, e o controle cai em linha própria abaixo de "Filtros
             avançados" — sem `@media` de breakpoint próprio (ADR-017). O rótulo é visível E o
             `radiogroup` carrega `aria-label`: a div não é elemento rotulável, então `<label>`
             não o alcançaria. -->
        <div class="si-modality-map__group">
          <span class="si-modality-map__group-label">Agrupar por</span>
          <SiSegmentedControl
            v-model="groupByModel"
            aria-label="Agrupar por"
            :options="groupOptions"
          />
        </div>
      </div>

      <div
        v-if="activeFilterChips.length"
        class="si-modality-map__chips"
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
        <!-- Preserva a aba: os chips falam do drawer e da busca, não da aba (ver clearChipFilters). -->
        <SiButton
          variant="text"
          size="small"
          data-test="clear-chip-filters"
          @click="clearChipFilters"
        >
          Limpar filtros
        </SiButton>
      </div>
    </SiCard>

    <!-- Corpo: os cinco estados (carregando, erro, vazio de primeiro uso, vazio por filtro, dados) -->
    <SiCard
      variant="flat"
      class="si-modality-map__body"
    >
      <div
        v-if="listState === 'loading'"
        class="si-modality-map__skeleton"
        data-test="state-loading"
      >
        <SiSkeleton
          v-for="i in 5"
          :key="i"
          height="52px"
        />
      </div>

      <SiEmptyState
        v-else-if="listState === 'error'"
        icon="alertTriangle"
        tone="danger"
        title="Não foi possível carregar o mapa"
        text="A leitura das Modalidades Importadas expirou, ou a integração está instável. Tente novamente em instantes."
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

      <!-- Vazio — primeiro uso: base vazia e nenhum recorte. A ação é Atualizar (o mapa é derivado
           da importação), nunca cadastrar Modalidade. -->
      <SiEmptyState
        v-else-if="isEmptyFirstUse"
        icon="sitemap"
        title="Você ainda não tem Modalidades Importadas"
        text="O Mapa de Modalidades é montado a partir das Modalidades Importadas das Seguradoras Ativas. Atualize para buscar o que já foi importado."
        data-test="state-empty-first-use"
      >
        <SiButton
          :prepend-icon="'refresh'"
          :loading="loading"
          @click="refreshFromHeader"
        >
          Atualizar agora
        </SiButton>
      </SiEmptyState>

      <!-- Vazio — recorte sem resultado (filtro, busca ou aba). Só o título segue o modo. -->
      <SiEmptyState
        v-else-if="isEmptyFiltered"
        icon="search"
        :title="emptyFilteredTitle"
        :text="search ? `Nada corresponde a &quot;${search}&quot;. Revise o termo ou remova os filtros aplicados.` : 'Nenhuma Modalidade atende ao recorte atual. Remova algum filtro ou volte para a aba Todas.'"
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
        <!--
          `:key="groupBy"` REMONTA a tabela ao trocar o eixo, e é o que garante o recolhimento das
          linhas abertas. A poda interna de `expandedIds` (o `watch` sobre `rows` do
          `ModalityTable`) só descarta id AUSENTE da lista nova: ela resolve paginação e aba, onde
          os ids são do mesmo grão, mas não é garantia aqui — id de Modalidade e id de Seguradora
          são strings de tabelas diferentes, e uma coincidência entre elas devolveria a linha
          ABERTA no outro eixo. Remontar não depende de nenhuma hipótese sobre os identificadores;
          e não há estado a preservar na tabela além da própria expansão, que é o que se quer
          zerar.
        -->
        <ModalityMapModalityTable
          :key="groupBy"
          :rows="pageResult.items"
          :group-by="groupBy"
          :loading="loading"
          data-test="state-data"
        />

        <div class="si-modality-map__footer">
          <span class="si-modality-map__range">{{ rangeLabel }}</span>
          <SiPagination
            :page="page"
            :items-per-page="pageSize"
            :total="pageResult.total"
            :per-page-options="[10, 20, 40]"
            hide-summary
            @update:page="goToPage"
            @update:items-per-page="changePageSize"
          />
        </div>
      </template>
    </SiCard>

    <!-- ClientOnly: o drawer temporário não é renderizado no SSR (mesmo padrão da tela irmã). -->
    <ClientOnly>
      <ModalityMapFiltersDrawer
        v-model="drawerOpen"
        :filters="filters"
        :insurer-options="insurerOptions"
        @apply="applyFilters"
        @clear="clearDrawerFilters"
      />
    </ClientOnly>

    <ModalityMapReassignDialog
      v-model="reassignDialogOpen"
      :pending="selectedPending"
      :modalities="modalities"
      :modalities-loading="modalitiesLoading"
      :saving="saving"
      @confirm="confirmReassign"
    />

    <ModalityMapIgnoreDialog
      v-model="ignoreDialogOpen"
      :pending="selectedPending"
      :loading="saving"
      @confirm="confirmIgnore"
    />

    <SiSnackbar v-model="toastOpen">
      {{ toast }}
    </SiSnackbar>
  </VContainer>
</template>

<style scoped>
.si-modality-map {
  max-width: var(--si-container-wide);
  display: flex;
  flex-direction: column;
  gap: var(--si-space-5);
}

.si-modality-map__header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--si-space-4);
  margin-top: var(--si-space-6);
}

.si-modality-map__intro {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--si-space-1);
}

.si-modality-map__eyebrow {
  font-size: var(--si-fs-eyebrow);
  line-height: var(--si-lh-eyebrow);
  letter-spacing: var(--si-ls-eyebrow);
  text-transform: uppercase;
  font-weight: var(--si-font-weight-semibold);
  color: var(--si-cinza);
}

.si-modality-map__title {
  margin: 0;
  font-size: var(--si-fs-h2);
  line-height: var(--si-lh-h2);
  letter-spacing: var(--si-ls-h2);
  font-weight: var(--si-font-weight-semibold);
}

.si-modality-map__actions {
  display: flex;
  align-items: center;
  gap: var(--si-space-2);
  flex-shrink: 0;
}

.si-modality-map__card {
  overflow: hidden;
}

.si-modality-map__card--queue {
  border-color: rgb(var(--v-theme-warning));
}

.si-modality-map__section {
  padding: var(--si-space-4) var(--si-space-4) 0;
}

.si-modality-map__section-title {
  display: flex;
  align-items: center;
  gap: var(--si-space-2);
}

.si-modality-map__section-title h2 {
  margin: 0;
}

.si-modality-map__section-hint {
  margin: var(--si-space-2) 0 0;
  font-size: var(--si-fs-small);
  color: var(--si-cinza);
}

/* Abas: rótulos curtos ("Todas"/"Ofertadas"/"Inativas") cabem no `SiTabs` sublinhado mesmo a
 * 390px — por isso, diferente da tela irmã (que trocou por chips roláveis por causa de
 * "Pendentes de mapeamento"), aqui a mesma marcação serve aos dois viewports. */
.si-modality-map__tabs {
  padding: 0 var(--si-space-5);
}

.si-modality-map__search-row {
  display: flex;
  align-items: flex-start;
  gap: var(--si-space-3);
  padding: var(--si-space-4) var(--si-space-5);
  flex-wrap: wrap;
}

.si-modality-map__search {
  flex: 1 1 auto;
  min-width: 280px;
}

/* Rótulo + controle andam juntos: no desktop fecham a linha da busca; no mobile ocupam a linha
 * própria que a coluna do `--mobile` cria. O `flex-shrink: 0` evita que o rótulo quebre no meio
 * quando a busca cresce. */
.si-modality-map__group {
  display: flex;
  align-items: center;
  gap: var(--si-space-2);
  flex-shrink: 0;
}

.si-modality-map__group-label {
  color: var(--si-cinza);
  font-size: var(--si-fs-small);
  white-space: nowrap;
}

.si-modality-map__chips {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--si-space-2);
  padding: 0 var(--si-space-5) var(--si-space-4);
}

.si-modality-map__body {
  overflow: hidden;
}

.si-modality-map__skeleton {
  display: flex;
  flex-direction: column;
  gap: var(--si-space-3);
  padding: var(--si-space-5);
}

.si-modality-map__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--si-space-3);
  padding: var(--si-space-3) var(--si-space-5);
  background: rgb(var(--v-theme-background));
  flex-wrap: wrap;
}

.si-modality-map__range {
  color: var(--si-cinza);
  font-size: var(--si-fs-small);
}

/* Mobile (ADR-017): a classe vem de `useDisplay().mobile` — o MESMO breakpoint que
 * `ModalityTable` usa para trocar tabela por cards e que o `FiltersDrawer` usa para virar bottom
 * sheet. Sem `@media` próprio, não há como os dois descasarem. */
.si-modality-map--mobile .si-modality-map__title {
  font-size: var(--si-fs-h3);
  line-height: var(--si-lh-h3);
  letter-spacing: var(--si-ls-h3);
}

.si-modality-map--mobile .si-modality-map__header,
.si-modality-map--mobile .si-modality-map__actions,
.si-modality-map--mobile .si-modality-map__search-row {
  flex-direction: column;
  align-items: stretch;
}

/* Alvo de toque ≥ 44px (ADR-017/WCAG 2.5.5) em TODO botão/chip do caminho mobile desta página:
 * cabeçalho, busca/"Filtros avançados", chips de filtro ativo + "Limpar filtros", e os botões dos
 * cinco estados (passados como slot ao `SiEmptyState`, então herdam este escopo). Não alcança os
 * botões DENTRO do `ModalityTable`/`FiltersDrawer` — esses já têm as próprias regras de 44px. */
.si-modality-map--mobile .si-modality-map__actions .v-btn,
.si-modality-map--mobile .si-modality-map__search :deep(.v-field),
.si-modality-map--mobile .si-modality-map__filters-btn.v-btn,
.si-modality-map--mobile .si-modality-map__chips .v-btn,
.si-modality-map--mobile .si-modality-map__chips .v-chip,
.si-modality-map--mobile .si-empty-state .v-btn {
  min-block-size: 44px;
}
</style>
