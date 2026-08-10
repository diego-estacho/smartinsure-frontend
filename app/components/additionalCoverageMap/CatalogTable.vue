<script setup lang="ts">
/**
 * CatalogTable — o catálogo canônico de Coberturas Adicionais em linha expansível (RN-108): a
 * listagem é curta (poucas canônicas, 3 em produção); os vínculos são muitos e vivem dentro da
 * linha expandida (LinkMatrix, Task 10). A linha responde "esta cobertura está disponível e em
 * quantas Seguradoras?"; o painel responde "quais combinações exatamente?" — por isso a tela NÃO
 * é uma listagem plana de vínculos.
 *
 * Apresentacional (ADR-018): recebe tudo por prop, emite intenções (`unlink`, `edit`,
 * `changeStatus`) — nenhuma regra de negócio no cliente. A disponibilidade (pill) é DERIVADA no
 * servidor (RN-108) e só rotulada aqui via `getAdditionalCoverageAvailabilityView`, nunca contada
 * a partir dos vínculos. A contagem de "Vínculos ativos"/"Origens"/"Seguradoras" exibida na linha
 * é agregação apresentacional dos vínculos já recebidos (equivalente ao que LinkMatrix já faz para
 * a contagem de Seguradoras do painel) — não é uma decisão de negócio, é rótulo de dado que já
 * chegou pronto.
 *
 * Estado de expansão é LOCAL a este componente, múltiplas linhas abertas ao mesmo tempo; a
 * primeira cobertura vem aberta na entrada — uma única vez, mesmo que `coverages` chegue vazio e
 * seja preenchido depois (ver o `watch` com a flag `seeded`). A linha inteira é o botão de
 * expandir: `expand-on-click` do VDataTable dispara `toggleExpand` em qualquer clique na `<tr>`, e
 * `row-props` grava `aria-expanded` nela — o skin (`.si-table__chevron`, Task 6) faz o resto (gira
 * o chevron, pinta o fundo da linha aberta). O menu de curadoria fica num wrapper com
 * `@click.stop`: sem isso, abrir o menu também expandiria/recolheria a linha por baixo.
 *
 * `:hover="false"` é deliberado (e é o que o protótipo faz): o Vuetify renderiza o painel expandido
 * como mais uma `<tr>`, então o `tr:hover` do `hover` padrão tingia a matriz inteira — nivelando o
 * cabeçalho de grupo (a Seguradora) com as linhas de modalidade, que é justamente a distinção que o
 * painel existe para mostrar. A afordância de que a linha é clicável fica com o chevron e o link
 * "Ver vínculos"/"Fechar", não com o realce de fundo.
 *
 * Mobile (`useDisplay().mobile`, ADR-017): cards com o mesmo par nome+pill no topo, grid de dois
 * campos (Vínculos ativos/Seguradoras) e um rodapé com as origens + "Ver vínculos"/"Fechar" +
 * chevron — o próprio rodapé é o botão de expandir do card, com o mesmo `aria-expanded`. Alvos de
 * toque ≥ 44px.
 */
import type { CanonicalCoverageItem, LinkedCoverageItem } from '~/composables/useAdditionalCoverageMap'
import { getAdditionalCoverageStatusAction } from '~/lib/status/additionalCoverages'

const props = withDefaults(defineProps<{
  coverages: CanonicalCoverageItem[]
  totalLinksByCoverage: Record<string, number>
  filtered: boolean
  loading?: boolean
  busy?: boolean
}>(), {
  loading: false,
  busy: false,
})

const emit = defineEmits<{
  unlink: [link: LinkedCoverageItem]
  edit: [coverage: CanonicalCoverageItem]
  changeStatus: [coverage: CanonicalCoverageItem]
}>()

const { mobile } = useDisplay()

const headers = [
  { title: '', key: 'chevron', sortable: false, width: 28 },
  { title: 'Cobertura Adicional', key: 'name', sortable: false },
  { title: 'Disponibilidade', key: 'availability', sortable: false, align: 'center' },
  { title: 'Vínculos ativos', key: 'activeLinks', sortable: false, align: 'end' },
  { title: 'Seguradoras', key: 'insurers', sortable: false },
  { title: '', key: 'actions', sortable: false, align: 'end' },
] as const

// Estado de expansão local (múltiplas linhas abertas ao mesmo tempo, RN-108/UX). A primeira
// cobertura vem aberta na entrada — só na primeira vez que a lista deixa de estar vazia, para não
// reabrir sozinha depois que o Administrador já mexeu na expansão (ex.: refresh da página).
const expandedIds = ref<string[]>([])
let seeded = false
watch(
  () => props.coverages,
  (list) => {
    if (!seeded && list.length) {
      expandedIds.value = [list[0]!.id]
      seeded = true
    }
  },
  { immediate: true },
)

function isRowExpanded(id: string): boolean {
  return expandedIds.value.includes(id)
}

function toggleRow(id: string) {
  expandedIds.value = isRowExpanded(id)
    ? expandedIds.value.filter(existing => existing !== id)
    : [...expandedIds.value, id]
}

// `row-props` (VDataTableRows) recebe o `<tr>` real como alvo — attrs desconhecidos do
// componente caem por fallthrough na raiz (o `<tr>` de VDataTableRow). É assim que o skin
// (`tr[aria-expanded="true"]`, Task 6) enxerga o estado sem o componente conhecer CSS nenhum.
function rowProps({ item }: { item: CanonicalCoverageItem }) {
  return {
    'aria-expanded': isRowExpanded(item.id) ? 'true' : 'false',
  }
}

const allExpanded = computed(() =>
  props.coverages.length > 0 && props.coverages.every(coverage => isRowExpanded(coverage.id)))

function toggleAll() {
  expandedIds.value = allExpanded.value ? [] : props.coverages.map(coverage => coverage.id)
}

// Rótulo do botão "Expandir todas"/"Recolher todas" — a ÚNICA coisa genuinamente idêntica entre
// o botão do toolbar desktop (slot `#top` do SiDataTable) e o do toolbar mobile: o resto do
// markup diverge de propósito (o mobile carrega a classe do alvo de toque de 44px, ADR-017), por
// isso os dois botões continuam declarados em cada lugar — só o texto foi deduplicado aqui.
const toggleAllLabel = computed(() => (allExpanded.value ? 'Recolher todas' : 'Expandir todas'))

function originsLabel(coverage: CanonicalCoverageItem): string {
  const origins = [...new Set(coverage.linked.map(link => link.coverageName))]
  return origins.length ? `Origens: ${origins.join(' · ')}` : 'Sem vínculo'
}

function totalLinksFor(coverage: CanonicalCoverageItem): number {
  return props.totalLinksByCoverage[coverage.id] ?? coverage.linked.length
}
</script>

<template>
  <div class="si-catalog-table">
    <!-- Desktop: tabela em linha expansível (RN-108) -->
    <SiDataTable
      v-if="!mobile"
      v-model:expanded="expandedIds"
      :headers="headers"
      :items="coverages"
      :loading="loading"
      item-value="id"
      expand-on-click
      :row-props="rowProps"
      density="compact"
      :hover="false"
      :items-per-page="-1"
      hide-default-footer
      class="si-catalog-table__table"
    >
      <template #top>
        <div class="si-catalog-table__toolbar">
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
        <div class="si-catalog-table__name-cell">
          <span class="si-catalog-table__name">{{ item.name }}</span>
          <span class="si-catalog-table__origins">{{ originsLabel(item) }}</span>
        </div>
      </template>

      <template #[`item.availability`]="{ item }">
        <div class="si-catalog-table__center">
          <AdditionalCoverageMapAvailabilityPill :coverage="item" />
        </div>
      </template>

      <template #[`item.activeLinks`]="{ item }">
        <div class="si-catalog-table__links-cell">
          <AdditionalCoverageMapLinksSummary
            :coverage="item"
            :filtered="filtered"
            :total-links="totalLinksFor(item)"
          />
        </div>
      </template>

      <template #[`item.insurers`]="{ item }">
        <div class="si-catalog-table__insurer-chips">
          <AdditionalCoverageMapInsurerChips :coverage="item" />
        </div>
      </template>

      <template #[`item.actions`]="{ item }">
        <div class="si-catalog-table__actions">
          <span class="si-catalog-table__toggle-link">
            {{ isRowExpanded(item.id) ? 'Fechar' : 'Ver vínculos' }}
          </span>

          <!-- @click.stop: o menu não pode expandir/recolher a linha por baixo dele. -->
          <div
            class="si-catalog-table__menu"
            @click.stop
          >
            <SiMenu location="bottom end">
              <template #activator="{ props: activatorProps }">
                <SiIconButton
                  v-bind="activatorProps"
                  icon="dotsHorizontal"
                  aria-label="Mais ações"
                  data-test="row-menu-activator"
                />
              </template>
              <SiList
                density="compact"
                class="si-rowmenu"
              >
                <SiListItem
                  title="Editar"
                  data-test="menu-edit"
                  @click="emit('edit', item)"
                />
                <SiListItem
                  :title="getAdditionalCoverageStatusAction(item.status).shortLabel"
                  :disabled="getAdditionalCoverageStatusAction(item.status).disabled"
                  data-test="menu-status"
                  @click="emit('changeStatus', item)"
                />
              </SiList>
            </SiMenu>
          </div>
        </div>
      </template>

      <template #expanded-row="{ item, columns }">
        <tr class="si-catalog-table__expanded-row">
          <td :colspan="columns.length">
            <AdditionalCoverageMapLinkMatrix
              :links="item.linked"
              :total-links="totalLinksFor(item)"
              :filtered="filtered"
              :busy="busy"
              @unlink="emit('unlink', $event)"
            />
          </td>
        </tr>
      </template>

      <template #no-data>
        Nenhuma Cobertura Adicional no catálogo.
      </template>
    </SiDataTable>

    <!-- Mobile (ADR-017): cards, cada um com o próprio botão de expandir -->
    <div
      v-else
      class="si-catalog-cards"
    >
      <SiProgressLinear
        v-if="loading"
        indeterminate
      />

      <div class="si-catalog-cards__toolbar">
        <SiButton
          variant="text"
          color="primary"
          size="small"
          class="si-catalog-cards__toggle-all"
          data-test="toggle-all"
          @click="toggleAll"
        >
          {{ toggleAllLabel }}
        </SiButton>
      </div>

      <p
        v-if="!coverages.length && !loading"
        class="si-catalog-cards__empty"
      >
        Nenhuma Cobertura Adicional no catálogo.
      </p>

      <SiCard
        v-for="item in coverages"
        :key="item.id"
        variant="outlined"
        class="si-catalog-cards__item"
      >
        <div class="si-catalog-cards__head">
          <span class="si-catalog-cards__name">{{ item.name }}</span>
          <AdditionalCoverageMapAvailabilityPill :coverage="item" />
        </div>

        <dl class="si-catalog-cards__facts">
          <div class="si-catalog-cards__fact">
            <dt>Vínculos ativos</dt>
            <dd>
              <AdditionalCoverageMapLinksSummary
                :coverage="item"
                :filtered="filtered"
                :total-links="totalLinksFor(item)"
              />
            </dd>
          </div>
          <div class="si-catalog-cards__fact">
            <dt>Seguradoras</dt>
            <dd class="si-catalog-table__insurer-chips">
              <AdditionalCoverageMapInsurerChips :coverage="item" />
            </dd>
          </div>
        </dl>

        <div class="si-catalog-cards__curation">
          <SiButton
            variant="tonal"
            color="info"
            size="small"
            prepend-icon="pencil"
            data-test="menu-edit"
            @click="emit('edit', item)"
          >
            Editar
          </SiButton>
          <SiButton
            variant="tonal"
            :color="getAdditionalCoverageStatusAction(item.status).color"
            :disabled="getAdditionalCoverageStatusAction(item.status).disabled"
            size="small"
            :prepend-icon="getAdditionalCoverageStatusAction(item.status).icon"
            data-test="menu-status"
            @click="emit('changeStatus', item)"
          >
            {{ getAdditionalCoverageStatusAction(item.status).shortLabel }}
          </SiButton>
        </div>

        <button
          type="button"
          class="si-catalog-cards__toggle"
          :aria-expanded="isRowExpanded(item.id) ? 'true' : 'false'"
          data-test="mobile-toggle"
          @click="toggleRow(item.id)"
        >
          <span class="si-catalog-cards__origins">{{ originsLabel(item) }}</span>
          <span class="si-catalog-cards__toggle-right">
            {{ isRowExpanded(item.id) ? 'Fechar' : 'Ver vínculos' }}
            <SiIcon
              icon="chevronDown"
              :size="18"
              class="si-catalog-cards__chevron"
              :class="{ 'si-catalog-cards__chevron--open': isRowExpanded(item.id) }"
            />
          </span>
        </button>

        <AdditionalCoverageMapLinkMatrix
          v-if="isRowExpanded(item.id)"
          :links="item.linked"
          :total-links="totalLinksFor(item)"
          :filtered="filtered"
          :busy="busy"
          @unlink="emit('unlink', $event)"
        />
      </SiCard>
    </div>
  </div>
</template>

<style scoped>
.si-catalog-table__toolbar {
  display: flex;
  justify-content: flex-end;
  padding: var(--si-space-2) var(--si-space-4);
}

.si-catalog-table__name-cell {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding-block: var(--si-space-1);
}

.si-catalog-table__name {
  font-weight: var(--si-font-weight-semibold);
  font-size: var(--si-fs-small);
}

.si-catalog-table__origins {
  overflow: hidden;
  color: var(--si-cinza);
  font-size: var(--si-fs-caption);
  white-space: nowrap;
  text-overflow: ellipsis;
}

.si-catalog-table__center {
  display: flex;
  align-items: center;
  justify-content: center;
}

.si-catalog-table__links-cell {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}

.si-catalog-table__insurer-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--si-space-1);
  padding-block: var(--si-space-1);
}

.si-catalog-table__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--si-space-3);
}

.si-catalog-table__toggle-link {
  color: rgb(var(--v-theme-primary));
  font-weight: var(--si-font-weight-semibold);
  font-size: var(--si-fs-small);
  white-space: nowrap;
}

.si-catalog-table__expanded-row > td {
  padding: 0 !important;
}

/* ─── Mobile: cards (ADR-017) ─────────────────────────────────────────────── */
.si-catalog-cards {
  display: flex;
  flex-direction: column;
  gap: var(--si-space-3);
  padding: var(--si-space-3);
}

.si-catalog-cards__toolbar {
  display: flex;
  justify-content: flex-end;
}

.si-catalog-cards__toggle-all {
  min-block-size: 44px;
}

.si-catalog-cards__empty {
  text-align: center;
  color: var(--si-cinza);
  padding: var(--si-space-6) 0;
}

.si-catalog-cards__item {
  padding: var(--si-space-4);
  display: flex;
  flex-direction: column;
  gap: var(--si-space-3);
}

.si-catalog-cards__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--si-space-2);
}

.si-catalog-cards__name {
  font-weight: var(--si-font-weight-semibold);
}

.si-catalog-cards__facts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--si-space-3);
  margin: 0;
}

.si-catalog-cards__fact dt {
  color: var(--si-cinza);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: 11px;
  margin-bottom: var(--si-space-1);
}

.si-catalog-cards__fact dd {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.si-catalog-cards__curation {
  display: flex;
  gap: var(--si-space-2);
}

.si-catalog-cards__curation > * {
  flex: 1 1 0;
  min-block-size: 44px;
}

.si-catalog-cards__toggle {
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

.si-catalog-cards__origins {
  overflow: hidden;
  color: var(--si-cinza);
  font-size: var(--si-fs-caption);
  white-space: nowrap;
  text-overflow: ellipsis;
}

.si-catalog-cards__toggle-right {
  display: flex;
  align-items: center;
  gap: var(--si-space-1);
  flex-shrink: 0;
  color: rgb(var(--v-theme-primary));
  font-weight: var(--si-font-weight-semibold);
  font-size: var(--si-fs-small);
}

.si-catalog-cards__chevron {
  color: var(--si-cinza);
  transition: transform var(--si-dur-fast) var(--si-ease-out), color var(--si-dur-fast) var(--si-ease-out);
}

.si-catalog-cards__chevron--open {
  transform: rotate(180deg);
  color: rgb(var(--v-theme-primary));
}

@media (prefers-reduced-motion: reduce) {
  .si-catalog-cards__chevron {
    transition: none;
  }
}
</style>
