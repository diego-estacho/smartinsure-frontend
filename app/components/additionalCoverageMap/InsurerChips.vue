<script setup lang="ts">
/**
 * InsurerChips — chips de Seguradora (limite de 4 + "+N" para o restante) com o fallback
 * "Nenhuma Seguradora" de uma Cobertura Adicional canônica. SFC próprio porque a mesma lista
 * aparece idêntica na coluna "Seguradoras" da tabela desktop (`CatalogTable`) e no fact
 * correspondente do card mobile — só para não repetir a mesma marcação nos dois caminhos.
 */
import type { CanonicalCoverageItem, LinkedCoverageItem } from '~/composables/useAdditionalCoverageMap'
import SiChip from '~/components/ui/SiChip.vue'

const props = defineProps<{
  coverage: CanonicalCoverageItem
}>()

const MAX_INSURER_CHIPS = 4

type InsurerSummary = { id: string, label: string }

function insurerLabel(link: LinkedCoverageItem): string {
  return link.insurerTradeName ?? link.insurerName
}

const distinctInsurers = computed<InsurerSummary[]>(() => {
  const seen = new Map<string, InsurerSummary>()
  for (const link of props.coverage.linked) {
    if (!seen.has(link.insurerId)) {
      seen.set(link.insurerId, { id: link.insurerId, label: insurerLabel(link) })
    }
  }
  return [...seen.values()]
})

const shownInsurers = computed(() => distinctInsurers.value.slice(0, MAX_INSURER_CHIPS))

const extraInsurerCount = computed(() => Math.max(0, distinctInsurers.value.length - MAX_INSURER_CHIPS))
</script>

<template>
  <span
    v-if="!distinctInsurers.length"
    class="si-catalog-table__muted"
  >Nenhuma Seguradora</span>
  <template v-else>
    <SiChip
      v-for="insurer in shownInsurers"
      :key="insurer.id"
      size="x-small"
      variant="outlined"
    >
      {{ insurer.label }}
    </SiChip>
    <SiChip
      v-if="extraInsurerCount > 0"
      key="__extra"
      size="x-small"
      variant="outlined"
      color="secondary"
    >
      +{{ extraInsurerCount }}
    </SiChip>
  </template>
</template>

<style scoped>
.si-catalog-table__muted {
  color: var(--si-cinza);
  font-size: var(--si-fs-small);
}
</style>
