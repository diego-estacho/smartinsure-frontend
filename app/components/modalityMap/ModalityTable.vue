<script setup lang="ts">
/**
 * ModalityTable — a listagem do Mapa de Modalidades em linha expansível (RN-109): a tela responde
 * "quem oferta o quê, e em qual ramo". A linha fechada dá a leitura de topo (ramos que a
 * Modalidade admite + quantas Seguradoras ofertam); o painel aberto (`ModalityMapOfferPanel`)
 * lista as Seguradoras ofertantes com os ramos que cada uma aceita. Ela substitui uma matriz
 * cruzada descartada por virar grid de siglas e contadores.
 *
 * Mecânica idêntica a `CatalogTable.vue` (Coberturas Adicionais) — `:hover="false"`,
 * `expand-on-click`, `row-props` com `aria-expanded`, o alvo de toque mobile de 44px. Duas
 * divergências deliberadas: (1) somente leitura — sem menu de curadoria, sem `@click.stop`; (2)
 * nenhuma linha vem aberta na entrada — o catálogo de Modalidades tem dezenas de linhas (não as 3
 * canônicas de Cobertura Adicional), então abrir a primeira só empurraria as demais para fora da
 * dobra. Por isso não há flag `seeded` aqui — o único `watch` sobre `modalities` existe para
 * podar `expandedIds` (nunca para semear expansão), ver comentário junto da declaração.
 *
 * Apresentacional (ADR-018): recebe tudo por prop, não emite nada. `offered`/`branches`/
 * `insurers` chegam derivados do servidor (RN-109); aqui só rotulamos (`getModalityStatusView`)
 * e agregamos apresentacionalmente o resumo de siglas da linha fechada.
 */
import type { ModalityMapEntry } from '~/composables/useModalityMap'
import { getModalityStatusView } from '~/lib/status/modalities'

const props = withDefaults(defineProps<{
  modalities: ModalityMapEntry[]
  totalInsurers: number
  loading?: boolean
}>(), {
  loading: false,
})

const { mobile } = useDisplay()

const headers = [
  { title: '', key: 'chevron', sortable: false, width: 28 },
  { title: 'Modalidade', key: 'name', sortable: false },
  { title: 'Situação', key: 'status', sortable: false, align: 'center' },
  { title: 'Ramos', key: 'branches', sortable: false },
  { title: 'Seguradoras', key: 'insurers', sortable: false },
  { title: '', key: 'actions', sortable: false, align: 'end' },
] as const

// Estado de expansão LOCAL, múltiplas linhas abertas ao mesmo tempo (handoff §Comportamento).
// Nenhuma linha vem aberta na entrada: o catálogo é longo e abrir a primeira empurraria as
// demais para fora da dobra — divergência deliberada do CatalogTable irmão.
const expandedIds = ref<string[]>([])

// Poda expandedIds quando `modalities` muda de conteúdo: "Expandir todas"/"Recolher todas" (via
// allExpanded/toggleAll) age sobre a página atual, então um id que pertencia a outra página não
// pode sobreviver escondido no estado — a próxima paginação/abas traria a linha de volta aberta,
// contrariando "nenhuma linha vem aberta na entrada". Só remove ids que saíram da lista: nunca
// fecha nem abre linha que continua presente.
watch(() => props.modalities, (next) => {
  const currentIds = new Set(next.map(entry => entry.modalityId))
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

function rowProps({ item }: { item: ModalityMapEntry }) {
  return { 'aria-expanded': isRowExpanded(item.modalityId) ? 'true' : 'false' }
}

const allExpanded = computed(() =>
  props.modalities.length > 0 && props.modalities.every(entry => isRowExpanded(entry.modalityId)))

function toggleAll() {
  expandedIds.value = allExpanded.value ? [] : props.modalities.map(entry => entry.modalityId)
}

const toggleAllLabel = computed(() => (allExpanded.value ? 'Recolher todas' : 'Expandir todas'))

const MAX_INSURER_SUMMARY = 3

/** Resumo da linha fechada: siglas, porque a linha não tem espaço para razão social. */
function insurersSummary(entry: ModalityMapEntry): string {
  if (!entry.insurers.length) return 'Nenhuma seguradora oferta'

  const labels = entry.insurers.map(insurer => insurer.insurerTradeName ?? insurer.insurerName)
  const shown = labels.slice(0, MAX_INSURER_SUMMARY).join(', ')
  const extra = labels.length - MAX_INSURER_SUMMARY

  return extra > 0 ? `${shown} +${extra}` : shown
}

function coverageLabel(entry: ModalityMapEntry): string {
  return `${entry.insurers.length} de ${props.totalInsurers} seguradoras`
}
</script>

<template>
  <div class="si-modality-table">
    <!-- Desktop: tabela em linha expansível (RN-109) -->
    <SiDataTable
      v-if="!mobile"
      v-model:expanded="expandedIds"
      :headers="headers"
      :items="modalities"
      :loading="loading"
      item-value="modalityId"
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

      <template #[`item.name`]="{ item }">
        <div class="si-modality-table__name-cell">
          <span class="si-modality-table__name">{{ item.name }}</span>
        </div>
      </template>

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

      <template #[`item.insurers`]="{ item }">
        <div class="si-modality-table__insurers-cell">
          <span class="si-modality-table__insurers-summary">{{ insurersSummary(item) }}</span>
          <span class="si-modality-table__insurers-count">{{ coverageLabel(item) }}</span>
        </div>
      </template>

      <template #[`item.actions`]="{ item }">
        <div class="si-modality-table__actions">
          <span class="si-modality-table__toggle-link">
            {{ isRowExpanded(item.modalityId) ? 'Fechar' : 'Ver seguradoras' }}
          </span>
        </div>
      </template>

      <template #expanded-row="{ item, columns }">
        <tr class="si-modality-table__expanded-row">
          <td :colspan="columns.length">
            <ModalityMapOfferPanel :insurers="item.insurers" />
          </td>
        </tr>
      </template>

      <template #no-data>
        Nenhuma Modalidade no catálogo.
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
        v-if="!modalities.length && !loading"
        class="si-modality-cards__empty"
      >
        Nenhuma Modalidade no catálogo.
      </p>

      <SiCard
        v-for="item in modalities"
        :key="item.modalityId"
        variant="outlined"
        class="si-modality-cards__item"
      >
        <div class="si-modality-cards__head">
          <span class="si-modality-cards__name">{{ item.name }}</span>
          <SiChip
            :color="getModalityStatusView(item.status).color"
            size="small"
          >
            {{ getModalityStatusView(item.status).label }}
          </SiChip>
        </div>

        <ModalityMapBranchChips :branches="item.branches" />

        <dl class="si-modality-cards__facts">
          <div class="si-modality-cards__fact">
            <dt>Seguradoras</dt>
            <dd>{{ coverageLabel(item) }}</dd>
          </div>
        </dl>

        <button
          type="button"
          class="si-modality-cards__toggle"
          :aria-expanded="isRowExpanded(item.modalityId) ? 'true' : 'false'"
          data-test="mobile-toggle"
          @click="toggleRow(item.modalityId)"
        >
          <span class="si-modality-cards__insurers-summary">{{ insurersSummary(item) }}</span>
          <span class="si-modality-cards__toggle-right">
            {{ isRowExpanded(item.modalityId) ? 'Fechar' : 'Ver seguradoras' }}
            <SiIcon
              icon="chevronDown"
              :size="18"
              class="si-modality-cards__chevron"
              :class="{ 'si-modality-cards__chevron--open': isRowExpanded(item.modalityId) }"
            />
          </span>
        </button>

        <ModalityMapOfferPanel
          v-if="isRowExpanded(item.modalityId)"
          :insurers="item.insurers"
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

.si-modality-table__insurers-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-block: var(--si-space-1);
}

.si-modality-table__insurers-summary {
  font-size: var(--si-fs-small);
}

.si-modality-table__insurers-count {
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

.si-modality-table__expanded-row > td {
  padding: 0 !important;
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
  font-size: 11px;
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

.si-modality-cards__insurers-summary {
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
