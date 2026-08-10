<script setup lang="ts">
/**
 * SiEmptyState — estado de listagem sem dados (ADR-013/ADR-022): ícone em círculo, título, texto de
 * apoio e um slot para a ação. Cobre os cinco estados do DS: vazio de primeiro uso (com CTA), vazio
 * por filtro (com "Limpar filtros"), erro (tom `danger`, com "Tentar novamente") e vazio de sucesso
 * (tom `success`, sem ação). Sem tom, é neutro. Extraído do markup solto de `cotacoes/index.vue`
 * (`.si-quotations__state*`) — aquela página não migra neste PR (decidido), mas nenhuma tela nova
 * repete o acabamento one-off.
 */
import type { AppIconName } from '~/lib/icons'

withDefaults(defineProps<{
  icon: AppIconName
  title: string
  text?: string
  tone?: 'neutral' | 'danger' | 'success'
}>(), {
  text: undefined,
  tone: 'neutral',
})
</script>

<template>
  <div class="si-empty-state">
    <div
      class="si-empty-state__icon"
      :class="`si-empty-state__icon--${tone}`"
    >
      <SiIcon :icon="icon" />
    </div>

    <h2 class="si-empty-state__title">
      {{ title }}
    </h2>

    <p
      v-if="text"
      class="si-empty-state__text"
    >
      {{ text }}
    </p>

    <div
      v-if="$slots.default"
      class="si-empty-state__action"
    >
      <slot />
    </div>
  </div>
</template>

<style scoped>
.si-empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: var(--si-space-8) var(--si-space-4);
}

.si-empty-state__icon {
  display: grid;
  place-items: center;
  inline-size: 56px;
  block-size: 56px;
  border-radius: var(--si-radius-pill);
  margin-block-end: var(--si-space-4);
}

.si-empty-state__icon--neutral {
  background: var(--si-cinza-claro);
  color: var(--si-cinza);
}

.si-empty-state__icon--danger {
  background: rgba(var(--v-theme-error), 0.1);
  color: rgb(var(--v-theme-error));
}

.si-empty-state__icon--success {
  background: rgba(var(--v-theme-primary), 0.1);
  color: rgb(var(--v-theme-primary));
}

.si-empty-state__title {
  margin: 0;
  font-size: var(--si-fs-h4);
  font-weight: var(--si-font-weight-semibold);
}

.si-empty-state__text {
  margin: var(--si-space-2) 0 0;
  max-inline-size: 46ch;
  font-size: var(--si-fs-small);
  color: var(--si-cinza);
}

.si-empty-state__action {
  margin-block-start: var(--si-space-5);
}
</style>
