<script setup lang="ts">
/**
 * OfferPanel — o painel que abre dentro da linha expandida do Mapa de Modalidades (RN-109): lista
 * os itens-filho da linha com os ramos que cada um aceita. Genérico sobre "itens com nome e ramos"
 * (`MapRowChild`) para servir os dois modos de agrupamento — modo Modalidade (filhos =
 * Seguradoras que ofertam) e modo Seguradora (filhos = Modalidades que ela oferta). Quem decide
 * `columnCount`/`nameColumn`/`branchesColumn`/`headers` é quem monta o painel (a linha-pai conhece
 * a própria grade); este componente só honra os números recebidos.
 *
 * Alinhamento: a `SiDataTable` (VDataTable) auto-dimensiona as colunas, então uma grade PRÓPRIA
 * com larguras copiadas à mão nunca coincide com a grade real — foi essa tentativa que produzia
 * "Ramos aceitos" caindo sob "Seguradoras" da linha de cima. A correção é emitir LINHAS REAIS da
 * tabela no desktop: um `<tr>` por item, com `<td>`s vazias nas colunas que o item não usa e o
 * conteúdo exatamente nas colunas informadas — o alinhamento vira o próprio mecanismo da tabela,
 * não uma coincidência de medida. Vue 3 permite componente multi-root: vários `<tr>` (mais a linha
 * de cabeçalho, a de "sem itens" e a de rodapé) como raiz é legítimo.
 *
 * No mobile (`useDisplay().mobile`, nunca breakpoint próprio) a noção de "coluna" não existe: o
 * painel empilha — nome em cima, chips embaixo — e não usa `<td>` nenhuma.
 *
 * Apresentacional (ADR-018): recebe tudo por prop, não emite nada, não decide nada.
 */
import type { MapRowChild } from '~/composables/useModalityMapCuration'

const props = defineProps<{
  items: MapRowChild[]
  note: string
  columnCount: number
  nameColumn: number
  branchesColumn: number
  emptyText: string
  headers: [string, string]
}>()

const { mobile } = useDisplay()

// Índices 0-based das colunas da grade-pai — uma `<td>` por posição, vazia exceto em
// `nameColumn`/`branchesColumn`.
const columnIndexes = computed(() =>
  Array.from({ length: props.columnCount }, (_, index) => index))
</script>

<template>
  <template v-if="!mobile">
    <tr class="si-offer-panel__head-row">
      <td
        v-for="column in columnIndexes"
        :key="`head-${column}`"
        class="si-offer-panel__head-cell"
      >
        <span v-if="column === nameColumn">{{ headers[0] }}</span>
        <span v-else-if="column === branchesColumn">{{ headers[1] }}</span>
      </td>
    </tr>

    <tr
      v-if="!items.length"
      class="si-offer-panel__empty-row"
    >
      <td
        :colspan="columnCount"
        class="si-offer-panel__empty-cell"
      >
        {{ emptyText }}
      </td>
    </tr>

    <tr
      v-for="item in items"
      :key="item.id"
      class="si-offer-panel__row"
    >
      <td
        v-for="column in columnIndexes"
        :key="column"
        class="si-offer-panel__cell"
      >
        <span
          v-if="column === nameColumn"
          class="si-offer-panel__name"
        >{{ item.name }}</span>
        <ModalityMapBranchChips
          v-else-if="column === branchesColumn"
          :branches="item.branches"
        />
      </td>
    </tr>

    <tr class="si-offer-panel__note-row">
      <td
        :colspan="columnCount"
        class="si-offer-panel__source-cell"
      >
        {{ note }}
      </td>
    </tr>
  </template>

  <div
    v-else
    class="si-offer-panel-mobile"
  >
    <p
      v-if="!items.length"
      class="si-offer-panel-mobile__empty"
    >
      {{ emptyText }}
    </p>

    <div
      v-else
      class="si-offer-panel-mobile__list"
    >
      <div
        v-for="item in items"
        :key="item.id"
        class="si-offer-panel-mobile__row"
      >
        <span class="si-offer-panel-mobile__name">{{ item.name }}</span>
        <ModalityMapBranchChips :branches="item.branches" />
      </div>
    </div>

    <p class="si-offer-panel-mobile__source">
      {{ note }}
    </p>
  </div>
</template>

<style scoped>
.si-offer-panel__head-row,
.si-offer-panel__empty-row,
.si-offer-panel__note-row {
  background: rgb(var(--v-theme-background));
}

.si-offer-panel__head-cell {
  padding: var(--si-space-2) var(--si-space-3);
  color: var(--si-cinza);
  font-size: var(--si-fs-caption);
  text-transform: uppercase;
  letter-spacing: 0.09em;
}

.si-offer-panel__empty-cell {
  padding: var(--si-space-3);
  color: var(--si-cinza);
  font-size: var(--si-fs-small);
}

.si-offer-panel__row {
  background: rgb(var(--v-theme-surface));
  border-bottom: 1px solid var(--si-cinza-claro);
}

.si-offer-panel__cell {
  padding: var(--si-space-2) var(--si-space-3);
}

.si-offer-panel__name {
  overflow: hidden;
  font-weight: var(--si-font-weight-semibold);
  font-size: var(--si-fs-small);
  white-space: nowrap;
  text-overflow: ellipsis;
}

.si-offer-panel__source-cell {
  padding: var(--si-space-3);
  color: var(--si-cinza);
  font-size: var(--si-fs-caption);
}

/* Mobile: painel empilha — nome em cima, chips embaixo. Grade de coluna não se aplica. */
.si-offer-panel-mobile {
  background: rgb(var(--v-theme-background));
  padding: var(--si-space-4) var(--si-space-4) var(--si-space-3);
}

.si-offer-panel-mobile__empty {
  margin: 0;
  color: var(--si-cinza);
  font-size: var(--si-fs-small);
}

.si-offer-panel-mobile__row {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--si-space-1);
  background: rgb(var(--v-theme-surface));
  border-bottom: 1px solid var(--si-cinza-claro);
  padding: var(--si-space-2) var(--si-space-3);
}

.si-offer-panel-mobile__name {
  font-weight: var(--si-font-weight-semibold);
  font-size: var(--si-fs-small);
}

.si-offer-panel-mobile__source {
  margin: var(--si-space-3) 0 0;
  color: var(--si-cinza);
  font-size: var(--si-fs-caption);
}
</style>
