<script setup lang="ts">
/**
 * OfferPanel — o painel que abre dentro da linha de uma Modalidade: quem oferta e em qual ramo
 * (RN-109). Só entram as Seguradoras que OFERTAM; quem não oferta não vira linha vazia nem traço —
 * era o ruído que a matriz anterior produzia.
 *
 * A Seguradora aparece pelo NOME COMPLETO (razão social), nunca pela sigla: a sigla serve ao resumo
 * da linha fechada, onde falta espaço; aqui há espaço e o nome completo é o que desambigua.
 *
 * Apresentacional (ADR-018): recebe tudo por prop, não emite nada, não decide nada. Os ramos
 * aceitos chegam derivados do servidor.
 */
import type { MapInsurer } from '~/composables/useModalityMap'

defineProps<{
  insurers: MapInsurer[]
}>()
</script>

<template>
  <div class="si-offer-panel">
    <p
      v-if="!insurers.length"
      class="si-offer-panel__empty"
    >
      Nenhuma Seguradora oferta esta Modalidade hoje.
    </p>

    <div
      v-else
      class="si-offer-panel__list"
    >
      <div class="si-offer-panel__head">
        <span>Seguradora</span>
        <span>Ramos aceitos</span>
      </div>

      <div
        v-for="insurer in insurers"
        :key="insurer.insurerId"
        class="si-offer-panel__row"
      >
        <span class="si-offer-panel__insurer">{{ insurer.insurerName }}</span>
        <ModalityMapBranchChips :branches="insurer.acceptedBranches" />
      </div>
    </div>

    <p class="si-offer-panel__source">
      Os ramos aceitos vêm das Modalidades Importadas Ativas e não Ignoradas de cada Seguradora.
    </p>
  </div>
</template>

<style scoped>
.si-offer-panel {
  background: rgb(var(--v-theme-background));
  padding: var(--si-space-4) var(--si-space-4) var(--si-space-3);
  padding-inline-start: var(--si-space-12);
}

.si-offer-panel__empty {
  margin: 0;
  color: var(--si-cinza);
  font-size: var(--si-fs-small);
}

.si-offer-panel__head,
.si-offer-panel__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 360px;
  align-items: center;
  gap: var(--si-space-4);
}

.si-offer-panel__head {
  padding-block-end: var(--si-space-2);
  color: var(--si-cinza);
  font-size: var(--si-fs-caption);
  text-transform: uppercase;
  letter-spacing: 0.09em;
}

.si-offer-panel__row {
  background: rgb(var(--v-theme-surface));
  border-bottom: 1px solid var(--si-cinza-claro);
  padding: var(--si-space-2) var(--si-space-3);
}

.si-offer-panel__insurer {
  overflow: hidden;
  font-weight: var(--si-font-weight-semibold);
  font-size: var(--si-fs-small);
  white-space: nowrap;
  text-overflow: ellipsis;
}

.si-offer-panel__source {
  margin: var(--si-space-3) 0 0;
  color: var(--si-cinza);
  font-size: var(--si-fs-caption);
}

/* Mobile (ADR-017): a sub-tabela empilha — nome em cima, chips embaixo. */
@media (max-width: 1279.98px) {
  .si-offer-panel {
    padding-inline-start: var(--si-space-4);
  }

  .si-offer-panel__head {
    display: none;
  }

  .si-offer-panel__row {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--si-space-1);
  }
}
</style>
