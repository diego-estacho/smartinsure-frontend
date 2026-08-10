<script setup lang="ts">
/**
 * LinkMatrix — o painel expandido da linha de uma Cobertura Adicional canônica (RN-108): a
 * matriz das Coberturas Adicionais Importadas vinculadas a ela (1 por Seguradora × Modalidade,
 * dezenas por cobertura). Apresentacional puro (ADR-018): recebe tudo por prop, emite `unlink`,
 * não busca dado nem decide negócio — a disponibilidade da canônica é derivada no servidor
 * (RN-108); aqui só se rotula por nome estável (ADR-004), via `getImportedCoverageLinkStatusView`.
 *
 * O agrupamento (por Seguradora ou por Modalidade) é estado LOCAL deste componente, por linha —
 * duas coberturas abertas ao mesmo tempo podem estar agrupadas de formas diferentes. `totalLinks`
 * é a contagem de vínculos ANTES do filtro (cabeçalho "X de N vínculos" quando `filtered`).
 *
 * Desktop: cabeçalho de grupo sticky + corpo com `max-block-size: 380px` e scroll interno — é o
 * que segura ~50 vínculos sem estourar a página. Mobile (`useDisplay().mobile`, ADR-017): sem
 * limite de altura, o card cresce; sem scroll interno; só os BOTÕES de troca de agrupamento
 * (`.si-link-matrix__group-toggle`) são desktop-only — no mobile eles ficariam abaixo do alvo de
 * toque mínimo de 44px, então a matriz só é exibida já agrupada por Seguradora (o padrão). O
 * resumo (`panelSummary`, "X de N vínculos") continua visível nos dois caminhos (Important 3,
 * code review final): é o único sinal de que existem vínculos escondidos pelo filtro quando a
 * matriz encolhe no mobile — escondê-lo junto dos botões apagava esse sinal sem necessidade
 * nenhuma de alvo de toque (o resumo não é clicável).
 *
 * O rodapé de disponibilidade e o texto de vazio são mutuamente exclusivos: o rodapé só
 * aparece quando há vínculos a exibir, porque os dois textos de vazio já parafraseiam a
 * mesma regra.
 */
import type { LinkedCoverageItem } from '~/composables/useAdditionalCoverageMap'
import { getImportedCoverageLinkStatusView } from '~/lib/status/additionalCoverages'

const props = defineProps<{
  links: LinkedCoverageItem[]
  totalLinks: number
  filtered: boolean
  busy?: boolean
}>()

const emit = defineEmits<{
  unlink: [link: LinkedCoverageItem]
}>()

const { mobile } = useDisplay()

type GroupAxis = 'insurer' | 'modality'
const groupAxis = ref<GroupAxis>('insurer')

/**
 * `SiSegmentedControl` fala `string` genérico (v-model + options.value); o v-model exposto aqui
 * estreita de volta pro union `GroupAxis` — o `set` só é alcançado com um dos dois `value` das
 * `groupOptions` abaixo, então o `if` nunca deixa passar outra coisa, mas mantém o tipo do `ref`
 * preciso pro resto do componente (freeAxisLabel, freeAxisValue, groups).
 */
const groupAxisModel = computed<string>({
  get: () => groupAxis.value,
  set: (value) => {
    if (value === 'insurer' || value === 'modality') groupAxis.value = value
  },
})

// `data-test` preservado por opção (ADR-022 — de-para): os testes de Coberturas Adicionais
// dependem de `group-by-insurer`/`group-by-modality` existirem, e a migração para o componente de
// kit não pode quebrá-los.
const groupOptions = [
  { label: 'Agrupar por seguradora', value: 'insurer', dataTest: 'group-by-insurer' },
  { label: 'Agrupar por modalidade', value: 'modality', dataTest: 'group-by-modality' },
]

const insurerCount = computed(() => new Set(props.links.map(link => link.insurerId)).size)

const panelSummary = computed(() => {
  // m1 (code review final): "vínculos" pluraliza pelo TOTAL (o "N" que a frase descreve nos dois
  // formatos — sozinho, ou como denominador de "X de N") — "1 de 1 vínculo" e "1 vínculo", nunca
  // "1 vínculos".
  const linksSuffix = props.totalLinks === 1 ? 'vínculo' : 'vínculos'
  const linksLabel = props.filtered
    ? `${props.links.length} de ${props.totalLinks} ${linksSuffix}`
    : `${props.totalLinks} ${linksSuffix}`
  const insurerLabel = `${insurerCount.value} seguradora${insurerCount.value === 1 ? '' : 's'}`
  return `${linksLabel} · ${insurerLabel}`
})

const emptyText = computed(() =>
  props.filtered
    ? 'Nenhum vínculo desta cobertura atende aos filtros aplicados.'
    : 'Esta cobertura ainda não tem vínculos — ela não é oferecida na cotação até que uma cobertura importada ativa seja vinculada.',
)

/**
 * A sub-tabela mostra só o EIXO LIVRE — o que não está sendo agrupado. Agrupando por Seguradora, a
 * coluna Seguradora repetiria, linha a linha, o que o cabeçalho de grupo (sticky) já diz; o mesmo
 * vale para Modalidade no outro agrupamento. O espaço liberado vai para o nome de origem, que é a
 * informação que resolve dúvida de mapeamento.
 */
const freeAxisLabel = computed(() => (groupAxis.value === 'insurer' ? 'Modalidade importada' : 'Seguradora'))

function freeAxisValue(link: LinkedCoverageItem): string {
  // Razão social, a mesma forma do cabeçalho de grupo — a sigla (nome fantasia) fica nos chips da
  // linha do catálogo, onde o desenho a pede; misturar as duas nomeia a mesma Seguradora de dois
  // jeitos na mesma tela.
  return groupAxis.value === 'insurer' ? link.modalityName : link.insurerName
}

type LinkGroup = {
  key: string
  label: string
  items: LinkedCoverageItem[]
}

const groups = computed<LinkGroup[]>(() => {
  const order: string[] = []
  const buckets = new Map<string, LinkGroup>()

  for (const link of props.links) {
    const key = groupAxis.value === 'insurer' ? link.insurerId : link.modalityName
    let bucket = buckets.get(key)
    if (!bucket) {
      bucket = {
        key,
        label: groupAxis.value === 'insurer' ? link.insurerName : link.modalityName,
        items: [],
      }
      buckets.set(key, bucket)
      order.push(key)
    }
    bucket.items.push(link)
  }

  return order.map(key => buckets.get(key)!)
})
</script>

<template>
  <div class="si-link-matrix">
    <!-- O resumo (Important 3) fica visível nos dois caminhos — só os BOTÕES de agrupamento são
         desktop-only (ADR-017): no mobile eles ficariam abaixo do alvo de toque mínimo de 44px;
         a matriz mobile já vem agrupada por Seguradora (o padrão), só a troca de eixo não está
         disponível lá. -->
    <div class="si-link-matrix__bar">
      <span class="si-link-matrix__summary">{{ panelSummary }}</span>

      <SiSegmentedControl
        v-if="!mobile"
        v-model="groupAxisModel"
        class="si-link-matrix__group-toggle"
        aria-label="Agrupar vínculos por"
        :options="groupOptions"
      />
    </div>

    <p
      v-if="!links.length"
      class="si-link-matrix__empty"
    >
      {{ emptyText }}
    </p>

    <template v-else>
      <!-- Desktop: sub-tabela em grid, com scroll interno de 380px (segura ~50 vínculos). -->
      <div
        v-if="!mobile"
        class="si-link-matrix__table"
      >
        <div class="si-link-matrix__head">
          <span>{{ freeAxisLabel }}</span>
          <span>Nome de origem</span>
          <span>Situação</span>
          <span />
        </div>

        <div class="si-link-matrix__body">
          <div
            v-for="group in groups"
            :key="group.key"
            class="si-link-matrix__group"
          >
            <div class="si-link-matrix__group-header">
              <span>{{ group.label }}</span>
              <SiChip
                size="x-small"
                variant="tonal"
                color="secondary"
              >
                {{ group.items.length }}
              </SiChip>
            </div>

            <div
              v-for="link in group.items"
              :key="link.importedCoverageId"
              class="si-link-matrix__row"
            >
              <span class="si-link-matrix__cell">{{ freeAxisValue(link) }}</span>
              <SiChip
                size="small"
                variant="tonal"
                color="secondary"
                class="si-link-matrix__origin"
                :title="link.coverageName"
              >
                {{ link.coverageName }}
              </SiChip>
              <SiChip
                size="small"
                class="si-link-matrix__status"
                :color="getImportedCoverageLinkStatusView(link.status).color"
              >
                {{ getImportedCoverageLinkStatusView(link.status).label }}
              </SiChip>
              <SiButton
                data-test="unlink"
                size="x-small"
                variant="outlined"
                color="secondary"
                prepend-icon="close"
                :disabled="busy"
                class="si-link-matrix__unlink"
                @click="emit('unlink', link)"
              >
                Desvincular
              </SiButton>
            </div>
          </div>
        </div>
      </div>

      <!-- Mobile (ADR-017): sem scroll interno — o card cresce; matriz empilhada por vínculo. -->
      <div
        v-else
        class="si-link-matrix__stacked"
      >
        <div
          v-for="group in groups"
          :key="group.key"
          class="si-link-matrix__group"
        >
          <div class="si-link-matrix__group-header">
            <span>{{ group.label }}</span>
            <SiChip
              size="x-small"
              variant="tonal"
              color="secondary"
            >
              {{ group.items.length }}
            </SiChip>
          </div>

          <div
            v-for="link in group.items"
            :key="link.importedCoverageId"
            class="si-link-matrix__stacked-item"
          >
            <div class="si-link-matrix__stacked-line">
              <span class="si-link-matrix__cell">{{ freeAxisValue(link) }}</span>
              <SiChip
                size="small"
                :color="getImportedCoverageLinkStatusView(link.status).color"
              >
                {{ getImportedCoverageLinkStatusView(link.status).label }}
              </SiChip>
            </div>
            <div class="si-link-matrix__stacked-line">
              <SiChip
                size="small"
                variant="tonal"
                color="secondary"
                class="si-link-matrix__origin"
              >
                {{ link.coverageName }}
              </SiChip>
              <SiButton
                data-test="unlink"
                size="small"
                variant="outlined"
                color="secondary"
                prepend-icon="close"
                :disabled="busy"
                class="si-link-matrix__unlink si-link-matrix__unlink--mobile"
                @click="emit('unlink', link)"
              >
                Desvincular
              </SiButton>
            </div>
          </div>
        </div>
      </div>
    </template>

    <p
      v-if="links.length"
      class="si-link-matrix__footer"
    >
      A disponibilidade da cobertura é derivada dos vínculos ativos — ela deixa de ser oferecida quando o último vínculo ativo é removido.
    </p>
  </div>
</template>

<style scoped>
.si-link-matrix {
  animation: si-expand 160ms var(--si-ease-out);
  background: rgb(var(--v-theme-surface));
  border-block-start: thin solid var(--si-cinza-claro);
}

.si-link-matrix__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--si-space-3);
  padding: var(--si-space-3) var(--si-space-5);
}

.si-link-matrix__summary {
  font-size: var(--si-fs-caption);
  color: rgba(var(--v-theme-on-surface), 0.6);
}

.si-link-matrix__empty {
  margin: 0;
  padding: var(--si-space-2) var(--si-space-5) var(--si-space-5);
  font-size: var(--si-fs-small);
  color: rgba(var(--v-theme-on-surface), 0.6);
  text-wrap: pretty;
}

.si-link-matrix__table {
  background: rgb(var(--v-theme-surface));
  border-block-end: thin solid var(--si-cinza-claro);
}

.si-link-matrix__head,
.si-link-matrix__row {
  display: grid;
  /* Quatro colunas, não cinco: a do eixo agrupado sai (o cabeçalho de grupo já a informa).
   * O nome de origem é a informação que resolve dúvida de mapeamento — os 190px do desenho foram
   * medidos com "Multas e penalidades" e cortam nomes reais como "Adicional de multas e
   * penalidades". Vira piso, não teto: a coluna herda o espaço da coluna que saiu. */
  grid-template-columns: minmax(0, 1fr) minmax(190px, 1.4fr) 92px 112px;
  align-items: center;
  gap: var(--si-space-4);
  padding-inline: var(--si-space-5);
}

.si-link-matrix__head {
  padding-block: var(--si-space-2);
  text-transform: uppercase;
  letter-spacing: 0.09em;
  font-size: var(--si-fs-caption);
  font-weight: var(--si-font-weight-semibold);
  color: rgba(var(--v-theme-on-surface), 0.6);
}

.si-link-matrix__body {
  max-block-size: 380px;
  overflow-y: auto;
}

.si-link-matrix__group-header {
  position: sticky;
  inset-block-start: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: var(--si-space-2);
  padding: var(--si-space-2) var(--si-space-5);
  background: var(--si-divider);
  border-block-end: thin solid var(--si-cinza-claro);
  font-size: var(--si-fs-caption);
  font-weight: var(--si-font-weight-semibold);
}

.si-link-matrix__row {
  padding-block: var(--si-space-2);
  border-block-end: thin solid var(--si-divider);
}

.si-link-matrix__cell {
  font-size: var(--si-fs-small);
  color: rgb(var(--v-theme-on-surface));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.si-link-matrix__origin {
  justify-self: start;
  max-inline-size: 100%;
}

/* Guarda para o nome que ainda assim não couber: reticências em vez de corte no meio da palavra
 * (o valor inteiro fica no `title`). O `:deep` alcança o conteúdo interno do SiChip. */
.si-link-matrix__origin :deep(.v-chip__content) {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Sem isto o chip é um item de grid com `justify-self: stretch` e ocupa os 92px inteiros da coluna,
 * com o rótulo desalinhado dentro de uma pílula larga demais. */
.si-link-matrix__status {
  justify-self: start;
}

.si-link-matrix__unlink {
  justify-self: end;
}

.si-link-matrix__stacked {
  display: flex;
  flex-direction: column;
}

.si-link-matrix__stacked-item {
  display: flex;
  flex-direction: column;
  gap: var(--si-space-2);
  padding: var(--si-space-3) var(--si-space-5);
  border-block-end: thin solid var(--si-divider);
  background: rgb(var(--v-theme-surface));
}

.si-link-matrix__stacked-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--si-space-2);
}

.si-link-matrix__unlink--mobile {
  min-block-size: 44px;
}

.si-link-matrix__footer {
  margin: 0;
  padding: var(--si-space-3) var(--si-space-5) var(--si-space-4);
  font-size: var(--si-fs-caption);
  color: rgba(var(--v-theme-on-surface), 0.6);
  text-wrap: pretty;
}

@media (prefers-reduced-motion: reduce) {
  .si-link-matrix {
    animation: none;
  }
}
</style>
