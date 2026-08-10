<script setup lang="ts">
/**
 * PendingTable — fila de pendências de mapeamento (RN-043): Coberturas Adicionais Importadas
 * Ativas que ainda não têm vínculo com nenhuma Cobertura Adicional canônica nem foram ignoradas.
 * Substitui `PendingQueue.vue` (Task 12 da atividade de redesign): acrescenta `Importada em` (pt-BR,
 * tabular-nums) e troca o vazio genérico pelo vazio de SUCESSO do DS (`SiEmptyState`,
 * `tone="success"`, SEM CTA — "Nada pendente de mapeamento" é o estado desejável, não um
 * problema a resolver, handoff §6). Apresentacional (ADR-018): emite `link`/`ignore`; a decisão
 * (abrir o seletor de cobertura canônica) e a chamada ao backend ficam na página/composable.
 *
 * A tabela não desenha "Reativar": `PendingCoverageItem` (o contrato gerado) não carrega nenhum
 * campo de "ignorado" — um item aqui é sempre uma pendência genuína (nunca ignorada, RN-043),
 * então não existe estado que justifique o botão nesta lista. O componente antigo
 * (`PendingQueue.vue`) desenhava "Reativar" em toda linha incondicionalmente; a especificação de
 * origem (handoff-coberturas-adicionais §6) só lista Vincular/Ignorar para a aba Pendentes.
 * Divergência sinalizada no relatório da Task 12 — ver `sdd/task-12-report.md`. O evento
 * `restore` correspondente (`restoreImportedCoverage`) continua no composable — plumbing de uma
 * capacidade já registrada como follow-up — mas não faz parte do contrato deste componente.
 *
 * Mobile-first (ADR-017): desktop = tabela densa; mobile = cards com os dois botões lado a
 * lado, cada um ≥ 44px de alvo de toque (`.si-pending-cards__action`).
 *
 * Vazio de sucesso × vazio por filtro (Important 1, code review final): `items` já chega
 * filtrado (Seguradora/Modalidade/busca, `filterPending`) — uma fila vazia por causa de um
 * filtro não pode anunciar o vazio de SUCESSO ("Nada pendente de mapeamento"), porque a fila
 * pode estar cheia por trás do filtro. O componente não sabe se há filtro ativo por conta
 * própria — `filtered` chega por prop da página, mesmo espírito da prop `filtered` que o
 * `LinkMatrix` já recebe (ver `AdditionalCoverageMapLinkMatrix`).
 *
 * `total` (Important 4): o rodapé conta a FILA (o recorte filtrado inteiro), não a fatia
 * paginada em `items` — com `total` omitido, cai para `items.length` (compat de teste/uso
 * avulso), mas a página SEMPRE passa o total real (`pendingPageResult.total`).
 */
import type { PendingCoverageItem } from '~/composables/useAdditionalCoverageMap'
import { toBrDateOnly } from '~/lib/dates'

const props = withDefaults(defineProps<{
  items: PendingCoverageItem[]
  /** Total da fila filtrada (Important 4) — cai para `items.length` quando omitido. */
  total?: number
  /** Há recorte ativo (Seguradora/Modalidade/busca) que pode ter esvaziado a fila (Important 1). */
  filtered?: boolean
  loading?: boolean
  busy?: boolean
}>(), {
  total: undefined,
  filtered: false,
  loading: false,
  busy: false,
})

const emit = defineEmits<{
  link: [item: PendingCoverageItem]
  ignore: [item: PendingCoverageItem]
  clearFilters: []
}>()

const { mobile } = useDisplay()

const effectiveTotal = computed(() => props.total ?? props.items.length)

const headers = [
  { title: 'Cobertura de origem', key: 'coverageName' },
  { title: 'Seguradora', key: 'insurerName' },
  { title: 'Modalidade importada', key: 'modalityName' },
  { title: 'Importada em', key: 'importedAt' },
  { title: '', key: 'actions', sortable: false, align: 'end' },
] as const

function footerLabel(count: number): string {
  return `${count} cobertura${count === 1 ? '' : 's'} importada${count === 1 ? '' : 's'} pendente${count === 1 ? '' : 's'}`
}
</script>

<template>
  <div class="si-pending-table">
    <!-- Desktop: tabela densa -->
    <SiDataTable
      v-if="!mobile"
      :headers="headers"
      :items="items"
      :loading="loading"
      :items-per-page="-1"
      hide-default-footer
      density="compact"
      class="si-pending-table__table"
    >
      <template #[`item.coverageName`]="{ item }">
        <SiChip
          color="warning"
          variant="tonal"
        >
          {{ item.coverageName }}
        </SiChip>
      </template>

      <template #[`item.importedAt`]="{ item }">
        <span class="si-pending-table__date">{{ toBrDateOnly(item.importedAt) }}</span>
      </template>

      <template #[`item.actions`]="{ item }">
        <div class="si-pending-table__actions">
          <SiButton
            variant="flat"
            color="primary"
            size="small"
            :disabled="busy"
            data-test="pending-link"
            @click="emit('link', item)"
          >
            Vincular
          </SiButton>
          <SiButton
            variant="outlined"
            color="secondary"
            size="small"
            :disabled="busy"
            data-test="pending-ignore"
            @click="emit('ignore', item)"
          >
            Ignorar
          </SiButton>
        </div>
      </template>

      <template #no-data>
        <SiEmptyState
          v-if="filtered"
          icon="search"
          title="Nenhuma pendência encontrada"
          text="Nenhuma pendência atende aos filtros aplicados. Remova algum deles para ampliar o resultado."
          data-test="pending-empty-filtered"
        >
          <SiButton
            variant="outlined"
            color="secondary"
            @click="emit('clearFilters')"
          >
            Limpar filtros
          </SiButton>
        </SiEmptyState>
        <SiEmptyState
          v-else
          icon="check"
          title="Nada pendente de mapeamento"
          text="Toda Cobertura Adicional Importada Ativa já está vinculada a uma cobertura do catálogo ou foi ignorada."
          tone="success"
          data-test="pending-empty-success"
        />
      </template>
    </SiDataTable>

    <!-- Mobile (ADR-017): cards, ações lado a lado, alvo de toque ≥ 44px -->
    <div
      v-else
      class="si-pending-cards"
    >
      <SiProgressLinear
        v-if="loading"
        indeterminate
      />

      <SiEmptyState
        v-if="!items.length && !loading && filtered"
        icon="search"
        title="Nenhuma pendência encontrada"
        text="Nenhuma pendência atende aos filtros aplicados. Remova algum deles para ampliar o resultado."
        data-test="pending-empty-filtered"
      >
        <SiButton
          variant="outlined"
          color="secondary"
          class="si-pending-cards__clear-filters"
          @click="emit('clearFilters')"
        >
          Limpar filtros
        </SiButton>
      </SiEmptyState>

      <SiEmptyState
        v-else-if="!items.length && !loading"
        icon="check"
        title="Nada pendente de mapeamento"
        text="Toda Cobertura Adicional Importada Ativa já está vinculada a uma cobertura do catálogo ou foi ignorada."
        tone="success"
        data-test="pending-empty-success"
      />

      <SiCard
        v-for="item in items"
        :key="item.id"
        variant="outlined"
        class="si-pending-cards__item"
      >
        <SiChip
          color="warning"
          variant="tonal"
          class="si-pending-cards__origin"
        >
          {{ item.coverageName }}
        </SiChip>

        <dl class="si-pending-cards__facts">
          <div class="si-pending-cards__fact">
            <dt>Seguradora</dt>
            <dd>{{ item.insurerName }}</dd>
          </div>
          <div class="si-pending-cards__fact">
            <dt>Modalidade importada</dt>
            <dd>{{ item.modalityName }}</dd>
          </div>
          <div class="si-pending-cards__fact">
            <dt>Importada em</dt>
            <dd class="si-pending-table__date">
              {{ toBrDateOnly(item.importedAt) }}
            </dd>
          </div>
        </dl>

        <div class="si-pending-cards__actions">
          <SiButton
            variant="flat"
            color="primary"
            :disabled="busy"
            class="si-pending-cards__action"
            data-test="pending-link"
            @click="emit('link', item)"
          >
            Vincular
          </SiButton>
          <SiButton
            variant="outlined"
            color="secondary"
            :disabled="busy"
            class="si-pending-cards__action"
            data-test="pending-ignore"
            @click="emit('ignore', item)"
          >
            Ignorar
          </SiButton>
        </div>
      </SiCard>
    </div>

    <div
      v-if="effectiveTotal"
      class="si-pending-table__footer"
    >
      <span>{{ footerLabel(effectiveTotal) }}</span>
      <span>Resolva cada item vinculando a uma cobertura do catálogo ou ignorando.</span>
    </div>
  </div>
</template>

<style scoped>
.si-pending-table__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--si-space-2);
}

.si-pending-table__date {
  font-variant-numeric: tabular-nums;
  color: var(--si-cinza);
}

.si-pending-table__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--si-space-3);
  padding: var(--si-space-3) var(--si-space-4);
  flex-wrap: wrap;
  font-size: var(--si-fs-caption);
  color: var(--si-cinza);
}

.si-pending-cards {
  display: flex;
  flex-direction: column;
  gap: var(--si-space-3);
  padding: var(--si-space-3);
}

.si-pending-cards__item {
  padding: var(--si-space-4);
  display: flex;
  flex-direction: column;
  gap: var(--si-space-3);
}

.si-pending-cards__origin {
  align-self: flex-start;
}

.si-pending-cards__facts {
  display: flex;
  flex-direction: column;
  gap: var(--si-space-2);
  margin: 0;
}

.si-pending-cards__fact {
  display: flex;
  justify-content: space-between;
  gap: var(--si-space-3);
  font-size: var(--si-fs-small);
}

.si-pending-cards__fact dt {
  color: var(--si-cinza);
}

.si-pending-cards__fact dd {
  margin: 0;
  text-align: right;
}

.si-pending-cards__actions {
  display: flex;
  gap: var(--si-space-2);
}

/* Alvo de toque ≥ 44px (ADR-017/WCAG 2.5.5) — mesmo padrão de
 * `.si-catalog-cards__curation > *` (CatalogTable.vue) e `.si-link-matrix__unlink--mobile`
 * (LinkMatrix.vue): `SiButton size="small"` resolve para 28px, não serve; o tamanho padrão do
 * botão some com `min-block-size: 44px` explícito na classe do caminho mobile. */
.si-pending-cards__action {
  flex: 1 1 0;
  min-block-size: 44px;
}

/* Vazio por filtro (Important 1): "Limpar filtros" só existe no caminho mobile deste bloco
 * (o `v-else` de `mobile`), então o alvo de toque de 44px pode ser incondicional — mesmo
 * padrão de `.si-pending-cards__action` acima. */
.si-pending-cards__clear-filters {
  min-block-size: 44px;
}
</style>
