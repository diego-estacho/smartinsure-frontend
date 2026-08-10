<script setup lang="ts">
/**
 * AvailabilityPill — pill de disponibilidade de uma Cobertura Adicional canônica (RN-108): a
 * disponibilidade é DERIVADA no servidor, aqui só se rotula via
 * `getAdditionalCoverageAvailabilityView`. SFC próprio porque o mesmo par cor+rótulo aparece
 * idêntico na coluna "Disponibilidade" da tabela desktop (`CatalogTable`) e no cabeçalho do
 * card mobile — só para não repetir a mesma marcação nos dois caminhos.
 */
import type { CanonicalCoverageItem } from '~/composables/useAdditionalCoverageMap'
import { getAdditionalCoverageAvailabilityView } from '~/lib/status/additionalCoverages'
import SiChip from '~/components/ui/SiChip.vue'

const props = defineProps<{
  coverage: CanonicalCoverageItem
}>()

const view = computed(() => getAdditionalCoverageAvailabilityView(props.coverage.availability))
</script>

<template>
  <SiChip
    :color="view.color"
    size="small"
  >
    {{ view.label }}
  </SiChip>
</template>
