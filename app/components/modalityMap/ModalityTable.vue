<script setup lang="ts">
/**
 * ModalityTable — a listagem do Mapa de Modalidades em linha expansível (RN-109): a tela responde
 * "quem oferta o quê, e em qual ramo". Recebe o MODELO DE LINHA ÚNICO (`MapRow`, projetado em
 * `useModalityMapCuration`) e serve os DOIS modos de agrupamento com a MESMA mecânica — modo
 * Modalidade (linha = Modalidade, filhos = Seguradoras que ofertam) e modo Seguradora (a inversão
 * do índice: linha = Seguradora, filhos = Modalidades que ela oferta). Só a GRADE e os RÓTULOS
 * FIXOS mudam por modo; expansão, "expandir todas", poda e cards são idênticos.
 *
 * Mecânica idêntica a `CatalogTable.vue` (Coberturas Adicionais) — `:hover="false"`,
 * `expand-on-click`, `row-props` com `aria-expanded`, o alvo de toque mobile de 44px. Duas
 * divergências deliberadas: (1) somente leitura — sem menu de curadoria, sem `@click.stop`; (2)
 * nenhuma linha vem aberta na entrada — o catálogo tem dezenas de linhas (não as 3 canônicas de
 * Cobertura Adicional), então abrir a primeira só empurraria as demais para fora da dobra. Por isso
 * não há flag `seeded` aqui — o único `watch` sobre `rows` existe para podar `expandedIds` (nunca
 * para semear expansão), ver comentário junto da declaração.
 *
 * Apresentacional (ADR-018): recebe tudo por prop, não emite nada. NENHUMA formatação de rótulo de
 * linha acontece aqui — `summary` e `hint` chegam prontos de `useModalityMapCuration` e são apenas
 * ecoados; a única tradução que sobrou é a da situação (`getModalityStatusView`), que é do domínio
 * de status, não da projeção da linha.
 */
import type { MapRow } from '~/composables/useModalityMapCuration'
import { getModalityStatusView } from '~/lib/status/modalities'

const props = withDefaults(defineProps<{
  rows: MapRow[]
  groupBy: 'modality' | 'insurer'
  loading?: boolean
}>(), {
  loading: false,
})

const { mobile } = useDisplay()

/**
 * A grade por modo. O modo Seguradora NÃO tem coluna `Situação`: situação é atributo da Modalidade,
 * não da Seguradora — uma Seguradora agrega Modalidades de situações diferentes, e uma pílula única
 * ali mentiria. As chaves (`title`/`branches`/`summary`) são as MESMAS nos dois modos de propósito:
 * é o mesmo modelo de linha, e é o que permite um único conjunto de slots servir os dois.
 */
const MODALITY_HEADERS = [
  { title: '', key: 'chevron', sortable: false, width: 28 },
  { title: 'Modalidade', key: 'title', sortable: false },
  { title: 'Situação', key: 'status', sortable: false, align: 'center' },
  { title: 'Ramos', key: 'branches', sortable: false },
  { title: 'Seguradoras', key: 'summary', sortable: false },
  { title: '', key: 'actions', sortable: false, align: 'end' },
]

const INSURER_HEADERS = [
  { title: '', key: 'chevron', sortable: false, width: 28 },
  { title: 'Seguradora', key: 'title', sortable: false },
  { title: 'Ramos aceitos', key: 'branches', sortable: false },
  { title: 'Modalidades', key: 'summary', sortable: false },
  { title: '', key: 'actions', sortable: false, align: 'end' },
]

const isInsurerMode = computed(() => props.groupBy === 'insurer')

const headers = computed(() => (isInsurerMode.value ? INSURER_HEADERS : MODALITY_HEADERS))

/**
 * Parâmetros de coluna do painel DERIVADOS da própria grade acima (nunca números copiados à mão):
 * a `<td>` do painel cai exatamente onde a coluna homônima da linha-pai cai, e continua caindo se
 * a grade mudar um dia. Números copiados à mão foram justamente o que produzia "Ramos aceitos"
 * desalinhado da coluna de ramos da linha de cima.
 */
const columnCount = computed(() => headers.value.length)
const nameColumn = computed(() => headers.value.findIndex(header => header.key === 'title'))
const branchesColumn = computed(() => headers.value.findIndex(header => header.key === 'branches'))

const toggleLabel = computed(() => (isInsurerMode.value ? 'Ver modalidades' : 'Ver seguradoras'))

const metricLabel = computed(() => (isInsurerMode.value ? 'Modalidades' : 'Seguradoras'))

const emptyLabel = computed(() =>
  (isInsurerMode.value ? 'Nenhuma Seguradora no recorte atual.' : 'Nenhuma Modalidade no catálogo.'))

const panelHeaders = computed<[string, string]>(() =>
  (isInsurerMode.value ? ['Modalidade', 'Ramos aceitos'] : ['Seguradora', 'Ramos aceitos']))

const panelNote = computed(() => (isInsurerMode.value
  ? 'Lista das Modalidades que esta Seguradora oferta hoje, com os ramos aceitos em cada uma.'
  : 'Os ramos aceitos vêm das Modalidades Importadas Ativas e não Ignoradas de cada Seguradora.'))

const panelEmptyText = computed(() => (isInsurerMode.value
  ? 'Esta Seguradora não oferta nenhuma Modalidade no recorte atual.'
  : 'Nenhuma Seguradora oferta esta Modalidade hoje.'))

// Estado de expansão LOCAL, múltiplas linhas abertas ao mesmo tempo (handoff §Comportamento).
// Nenhuma linha vem aberta na entrada: a lista é longa e abrir a primeira empurraria as demais
// para fora da dobra — divergência deliberada do CatalogTable irmão.
const expandedIds = ref<string[]>([])

// Poda expandedIds quando `rows` muda de conteúdo: "Expandir todas"/"Recolher todas" (via
// allExpanded/toggleAll) age sobre a página atual, então um id que pertencia a outra página — ou
// ao outro modo de agrupamento — não pode sobreviver escondido no estado: a próxima
// paginação/aba/troca de modo traria a linha de volta aberta, contrariando "nenhuma linha vem
// aberta na entrada". Só remove ids que saíram da lista: nunca fecha nem abre linha que continua
// presente.
watch(() => props.rows, (next) => {
  const currentIds = new Set(next.map(row => row.id))
  expandedIds.value = expandedIds.value.filter(id => currentIds.has(id))
})

function isRowExpanded(id: string): boolean {
  return expandedIds.value.includes(id)
}

function toggleRow(id: string) {
  expandedIds.value = isRowExpanded(id)
    ? expandedIds.value.filter(existing => existing !== id)
    : [...expandedIds.value, id]
}

function rowProps({ item }: { item: MapRow }) {
  return { 'aria-expanded': isRowExpanded(item.id) ? 'true' : 'false' }
}

const allExpanded = computed(() =>
  props.rows.length > 0 && props.rows.every(row => isRowExpanded(row.id)))

function toggleAll() {
  expandedIds.value = allExpanded.value ? [] : props.rows.map(row => row.id)
}

const toggleAllLabel = computed(() => (allExpanded.value ? 'Recolher todas' : 'Expandir todas'))
</script>

<template>
  <div class="si-modality-table">
    <!-- Desktop: tabela em linha expansível (RN-109) -->
    <SiDataTable
      v-if="!mobile"
      v-model:expanded="expandedIds"
      :headers="headers"
      :items="rows"
      :loading="loading"
      item-value="id"
      expand-on-click
      :row-props="rowProps"
      density="compact"
      :hover="false"
      :items-per-page="-1"
      hide-default-footer
      class="si-modality-table__table"
    >
      <template #top>
        <div class="si-modality-table__toolbar">
          <SiButton
            variant="text"
            color="primary"
            size="small"
            data-test="toggle-all"
            @click="toggleAll"
          >
            {{ toggleAllLabel }}
          </SiButton>
        </div>
      </template>

      <template #[`item.chevron`]>
        <SiIcon
          icon="chevronDown"
          :size="18"
          class="si-table__chevron"
        />
      </template>

      <template #[`item.title`]="{ item }">
        <div class="si-modality-table__name-cell">
          <span class="si-modality-table__name">{{ item.title }}</span>
        </div>
      </template>

      <!-- Só existe no modo Modalidade: a grade do modo Seguradora não declara esta coluna, então
           este slot simplesmente não é usado lá (e `item.status` é `null` naquele modo). -->
      <template #[`item.status`]="{ item }">
        <div class="si-modality-table__center">
          <SiChip
            :color="getModalityStatusView(item.status).color"
            size="small"
          >
            {{ getModalityStatusView(item.status).label }}
          </SiChip>
        </div>
      </template>

      <template #[`item.branches`]="{ item }">
        <ModalityMapBranchChips :branches="item.branches" />
      </template>

      <template #[`item.summary`]="{ item }">
        <div class="si-modality-table__summary-cell">
          <span class="si-modality-table__summary-hint">{{ item.hint }}</span>
          <span class="si-modality-table__summary-count">{{ item.summary }}</span>
        </div>
      </template>

      <template #[`item.actions`]="{ item }">
        <div class="si-modality-table__actions">
          <span class="si-modality-table__toggle-link">
            {{ isRowExpanded(item.id) ? 'Fechar' : toggleLabel }}
          </span>
        </div>
      </template>

      <!--
        O painel entra DIRETO no slot, sem `<tr><td :colspan>` em volta (como a v1 fazia). O
        `VDataTable` NÃO embrulha este slot: ele renderiza o resultado como irmão da linha do item,
        dentro do mesmo `<tbody>` (`VDataTableRows`: `[slots.item(...), isExpanded && slots
        ['expanded-row'](...)]` num Fragment). Como o `OfferPanel` agora emite `<tr>` REAIS, mantê-lo
        dentro de uma `<td>` produziria `<tr>` aninhada em `<tr>` — HTML inválido, e o alinhamento
        de coluna (a razão de existir da v2) morreria exatamente onde deveria nascer. Sem o embrulho,
        as `<tr>` do painel são irmãs da linha-pai e caem na MESMA grade da tabela.
      -->
      <template #expanded-row="{ item }">
        <ModalityMapOfferPanel
          :items="item.children"
          :note="panelNote"
          :column-count="columnCount"
          :name-column="nameColumn"
          :branches-column="branchesColumn"
          :empty-text="panelEmptyText"
          :headers="panelHeaders"
        />
      </template>

      <template #no-data>
        {{ emptyLabel }}
      </template>
    </SiDataTable>

    <!-- Mobile (ADR-017): cards, cada um com o próprio botão de expandir -->
    <div
      v-else
      class="si-modality-cards"
    >
      <SiProgressLinear
        v-if="loading"
        indeterminate
      />

      <div class="si-modality-cards__toolbar">
        <SiButton
          variant="text"
          color="primary"
          size="small"
          class="si-modality-cards__toggle-all"
          data-test="toggle-all"
          @click="toggleAll"
        >
          {{ toggleAllLabel }}
        </SiButton>
      </div>

      <p
        v-if="!rows.length && !loading"
        class="si-modality-cards__empty"
      >
        {{ emptyLabel }}
      </p>

      <SiCard
        v-for="item in rows"
        :key="item.id"
        variant="outlined"
        class="si-modality-cards__item"
      >
        <div class="si-modality-cards__head">
          <span class="si-modality-cards__name">{{ item.title }}</span>
          <!-- Sem pílula de situação no modo Seguradora — `status` vem `null` de lá. -->
          <SiChip
            v-if="item.status"
            :color="getModalityStatusView(item.status).color"
            size="small"
          >
            {{ getModalityStatusView(item.status).label }}
          </SiChip>
        </div>

        <ModalityMapBranchChips :branches="item.branches" />

        <dl class="si-modality-cards__facts">
          <div class="si-modality-cards__fact">
            <dt>{{ metricLabel }}</dt>
            <dd>{{ item.summary }}</dd>
          </div>
        </dl>

        <button
          type="button"
          class="si-modality-cards__toggle"
          :aria-expanded="isRowExpanded(item.id) ? 'true' : 'false'"
          data-test="mobile-toggle"
          @click="toggleRow(item.id)"
        >
          <span class="si-modality-cards__hint">{{ item.hint }}</span>
          <span class="si-modality-cards__toggle-right">
            {{ isRowExpanded(item.id) ? 'Fechar' : toggleLabel }}
            <SiIcon
              icon="chevronDown"
              :size="18"
              class="si-modality-cards__chevron"
              :class="{ 'si-modality-cards__chevron--open': isRowExpanded(item.id) }"
            />
          </span>
        </button>

        <ModalityMapOfferPanel
          v-if="isRowExpanded(item.id)"
          :items="item.children"
          :note="panelNote"
          :column-count="columnCount"
          :name-column="nameColumn"
          :branches-column="branchesColumn"
          :empty-text="panelEmptyText"
          :headers="panelHeaders"
        />
      </SiCard>
    </div>
  </div>
</template>

<style scoped>
.si-modality-table__toolbar {
  display: flex;
  justify-content: flex-end;
  padding: var(--si-space-2) var(--si-space-4);
}

.si-modality-table__name-cell {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding-block: var(--si-space-1);
}

.si-modality-table__name {
  font-weight: var(--si-font-weight-semibold);
  font-size: var(--si-fs-small);
}

.si-modality-table__center {
  display: flex;
  align-items: center;
  justify-content: center;
}

.si-modality-table__summary-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-block: var(--si-space-1);
}

.si-modality-table__summary-hint {
  font-size: var(--si-fs-small);
}

.si-modality-table__summary-count {
  color: var(--si-cinza);
  font-size: var(--si-fs-caption);
}

.si-modality-table__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
}

.si-modality-table__toggle-link {
  color: rgb(var(--v-theme-primary));
  font-weight: var(--si-font-weight-semibold);
  font-size: var(--si-fs-small);
  white-space: nowrap;
}

/* ─── Mobile: cards (ADR-017) ─────────────────────────────────────────────── */
.si-modality-cards {
  display: flex;
  flex-direction: column;
  gap: var(--si-space-3);
  padding: var(--si-space-3);
}

.si-modality-cards__toolbar {
  display: flex;
  justify-content: flex-end;
}

.si-modality-cards__toggle-all {
  min-block-size: 44px;
}

.si-modality-cards__empty {
  text-align: center;
  color: var(--si-cinza);
  padding: var(--si-space-6) 0;
}

.si-modality-cards__item {
  padding: var(--si-space-4);
  display: flex;
  flex-direction: column;
  gap: var(--si-space-3);
}

.si-modality-cards__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--si-space-2);
}

.si-modality-cards__name {
  font-weight: var(--si-font-weight-semibold);
}

.si-modality-cards__facts {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--si-space-3);
  margin: 0;
}

.si-modality-cards__fact dt {
  color: var(--si-cinza);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: var(--si-fs-caption);
  margin-bottom: var(--si-space-1);
}

.si-modality-cards__fact dd {
  margin: 0;
}

.si-modality-cards__toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--si-space-2);
  min-block-size: 44px;
  padding-block: var(--si-space-1);
  background: none;
  border: none;
  border-top: 1px solid var(--si-cinza-claro);
  color: inherit;
  cursor: pointer;
  text-align: left;
}

.si-modality-cards__hint {
  overflow: hidden;
  color: var(--si-cinza);
  font-size: var(--si-fs-caption);
  white-space: nowrap;
  text-overflow: ellipsis;
}

.si-modality-cards__toggle-right {
  display: flex;
  align-items: center;
  gap: var(--si-space-1);
  flex-shrink: 0;
  color: rgb(var(--v-theme-primary));
  font-weight: var(--si-font-weight-semibold);
  font-size: var(--si-fs-small);
}

.si-modality-cards__chevron {
  color: var(--si-cinza);
  transition: transform var(--si-dur-fast) var(--si-ease-out), color var(--si-dur-fast) var(--si-ease-out);
}

.si-modality-cards__chevron--open {
  transform: rotate(180deg);
  color: rgb(var(--v-theme-primary));
}

@media (prefers-reduced-motion: reduce) {
  .si-modality-cards__chevron {
    transition: none;
  }
}
</style>
