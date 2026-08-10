<script setup lang="ts">
/**
 * Dialog de Desvincular (RN-043/RN-046): decidido que o dialog CONFIRMA SEMPRE — desvincular é
 * reversível (a Importada volta a ficar pendente e pode ser revinculada) — mas quando o vínculo é
 * o ÚLTIMO vínculo Ativo da Cobertura Adicional, o corpo acrescenta a consequência real: a
 * canônica deixa de ser oferecida na cotação (RN-046) até que outra Importada Ativa seja
 * vinculada. O gatilho (o botão "Confirmar" e o evento que ele emite) NUNCA muda — só o texto do
 * corpo. `isLastActiveLink` chega calculado pela página sobre o mapa NÃO filtrado: o recorte da
 * tela (busca/filtros) não pode mudar a consequência real do desvínculo.
 *
 * Apresentacional (ADR-018): recebe o vínculo e o veredito já prontos, emite `confirm` — não
 * decide nada, só avisa.
 */
import type { LinkedCoverageItem } from '~/composables/useAdditionalCoverageMap'

const open = defineModel<boolean>({ required: true })

defineProps<{
  link: LinkedCoverageItem | null
  isLastActiveLink: boolean
  coverageName: string
  loading?: boolean
}>()

const emit = defineEmits<{ confirm: [] }>()
</script>

<template>
  <SiDialog v-model="open">
    <SiCard class="si-coverage-unlink-dialog">
      <h2 class="text-h6 mb-3">
        Desvincular Cobertura Adicional Importada
      </h2>

      <p
        v-if="link"
        class="si-coverage-unlink-dialog__origin mb-2"
      >
        <strong>{{ link.coverageName }}</strong>
        — {{ link.insurerName }} · {{ link.modalityName }}
      </p>

      <p class="si-coverage-unlink-dialog__hint mb-5">
        <template v-if="isLastActiveLink">
          Esta é a última Cobertura Adicional Importada Ativa vinculada a <strong>{{ coverageName }}</strong> —
          ao confirmar, ela deixa de ser oferecida na cotação até que outra Importada Ativa seja vinculada.
        </template>
        <template v-else>
          A Cobertura Adicional Importada volta a ficar pendente de mapeamento e pode ser vinculada novamente
          depois.
        </template>
      </p>

      <div class="si-coverage-unlink-dialog__actions">
        <SiButton
          variant="text"
          size="small"
          @click="open = false"
        >
          Cancelar
        </SiButton>

        <SiButton
          color="secondary"
          size="small"
          :loading="loading"
          @click="emit('confirm')"
        >
          Confirmar
        </SiButton>
      </div>
    </SiCard>
  </SiDialog>
</template>

<style scoped>
.si-coverage-unlink-dialog {
  padding: var(--si-space-5);
}

.si-coverage-unlink-dialog__origin {
  font-size: var(--si-fs-small);
  color: rgba(var(--v-theme-on-surface), 0.8);
}

.si-coverage-unlink-dialog__hint {
  font-size: var(--si-fs-small);
  color: rgba(var(--v-theme-on-surface), 0.7);
}

.si-coverage-unlink-dialog__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--si-space-2);
}

/* Alvo de toque ≥ 44px no mobile (ADR-017/WCAG 2.5.5) — `SiDialog` não muda de apresentação por
 * viewport (`SiDialog.vue`, sem `fullscreen` automático), então os botões continuam pequenos por
 * padrão a menos que o mobile ganhe a classe explícita, mesmo padrão de
 * `.si-coverage-filters__clear--mobile` (FiltersDrawer.vue) e `.si-pending-cards__action`
 * (PendingTable.vue). 1279.98px alinha ao breakpoint REAL de `useDisplay().mobile` do Vuetify — o
 * caminho mobile desta jornada começa aí, não em 1024px. */
@media (max-width: 1279.98px) {
  .si-coverage-unlink-dialog__actions .v-btn {
    min-block-size: 44px;
  }
}
</style>
