<script setup lang="ts">
/**
 * LinksSummary — par "contagem de vínculos ativos" + subtítulo de uma Cobertura Adicional
 * canônica (RN-108). SFC próprio porque o mesmo par aparece idêntico na coluna "Vínculos
 * ativos" da tabela desktop (`CatalogTable`) e no fact correspondente do card mobile — só para
 * não repetir a mesma marcação nos dois caminhos.
 *
 * `totalLinks` chega pronto de fora (mesmo padrão do `total-links` do `LinkMatrix`): a
 * contagem pré-filtro já foi resolvida pelo pai (`totalLinksByCoverage`), este componente só
 * rotula. "N inativos"/"nenhum inativo" no estado normal; com filtro ativo, o subtítulo cede
 * lugar ao total pré-filtro ("de N no total") — o número principal já reflete o recorte
 * filtrado.
 */
import type { CanonicalCoverageItem } from '~/composables/useAdditionalCoverageMap'
import { importedCoverageLinkStatuses } from '~/lib/status/additionalCoverages'

const props = defineProps<{
  coverage: CanonicalCoverageItem
  filtered: boolean
  totalLinks: number
}>()

const activeLinksCount = computed(() =>
  props.coverage.linked.filter(link => link.status === importedCoverageLinkStatuses.active).length)

const inactiveLinksCount = computed(() => props.coverage.linked.length - activeLinksCount.value)

const subtitle = computed(() => {
  if (props.filtered) {
    return `de ${props.totalLinks} no total`
  }
  const inactive = inactiveLinksCount.value
  return inactive === 0 ? 'nenhum inativo' : `${inactive} inativo${inactive === 1 ? '' : 's'}`
})
</script>

<template>
  <span class="si-catalog-table__links-count">{{ activeLinksCount }}</span>
  <span class="si-catalog-table__links-subtitle">{{ subtitle }}</span>
</template>

<style scoped>
.si-catalog-table__links-count {
  font-variant-numeric: tabular-nums;
  font-weight: var(--si-font-weight-semibold);
  font-size: var(--si-fs-small);
}

.si-catalog-table__links-subtitle {
  color: var(--si-cinza);
  font-size: var(--si-fs-caption);
}
</style>
