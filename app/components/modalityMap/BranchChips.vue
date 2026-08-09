<script setup lang="ts">
/**
 * BranchChips — os ramos de seguro garantia escritos POR EXTENSO, em chip (RN-109). Nunca sigla
 * ("Pú"/"Pr") e nunca contador ("2"): decodificar código foi o motivo de a matriz anterior ser
 * descartada. São chips neutros de CATEGORIA, não de status — por isso `variant="tonal"` sem cor
 * de família positiva/negativa.
 *
 * O label vem de `getSuretyBranchView` (nome estável do contrato → rótulo do glossário, ADR-004);
 * ramo desconhecido não quebra a tela, aparece cru com o tom de aviso que a função já devolve.
 */
import { getSuretyBranchView } from '~/lib/status/suretyBranches'

defineProps<{
  branches: string[]
}>()
</script>

<template>
  <span class="si-branch-chips">
    <SiChip
      v-for="branch in branches"
      :key="branch"
      size="small"
      variant="tonal"
      :color="getSuretyBranchView(branch).known ? undefined : 'warning'"
    >
      {{ getSuretyBranchView(branch).label }}
    </SiChip>
  </span>
</template>

<style scoped>
.si-branch-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--si-space-1);
  padding-block: var(--si-space-1);
}
</style>
