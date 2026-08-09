<script setup lang="ts">
/**
 * FiltersDrawer — "Filtros avançados" do Mapa de Modalidades (RN-109): a tela é somente leitura,
 * responde "quem oferta o quê, e em qual ramo". Espelha `additionalCoverageMap/FiltersDrawer.vue`
 * (drawer, rascunho local, rodapé Aplicar/Limpar, `useDisplay().mobile` para o bottom sheet — o
 * mesmo mecanismo de `ModalityTable`/`CatalogTable`, não `useIsMobile()`).
 *
 * Divisão busca × drawer: a busca livre (fora deste componente, na página) cobre o nome da
 * Modalidade e o nome ou a sigla da Seguradora — texto livre, sem equivalente estruturado aqui.
 * O drawer cobre o que a busca NÃO alcança: Ramo, Situação e a faixa de Nº de seguradoras, mais um
 * recorte estruturado por Seguradora (ID, não texto — complementar à busca por nome/sigla). A nota
 * de rodapé por isso cita só Modalidade e Seguradora (o que a busca resolve), nunca Ramo/Situação/
 * Nº de seguradoras (que já têm campo aqui dentro).
 *
 * `ModalityMapFilters` é consumido pela página (`useModalityMapCuration.ts`'s `ModalityMapCriteria`
 * sem `search`, que a página junta) — reexportado daqui para não duplicar o formato.
 *
 * Ramo e Situação são nome estável do contrato (`Public`/`Private`, `Active`/`Inactive`, RN-035/
 * RN-036/RN-039) — os rótulos pt-BR vêm de `getSuretyBranchView`/`getModalityStatusView`, nunca
 * escritos aqui (ADR-004 do produto: nunca por posição ordinal ou rótulo hardcoded).
 *
 * `minInsurers`/`maxInsurers` são `number | null` e `0` é valor válido (Modalidade sem nenhuma
 * Seguradora ofertando, RN-109) — a conversão do campo de texto trata `''`/`null` como "sem
 * filtro" e preserva `0` explicitamente (não usa `||` nem `if (value)`, que descartariam o zero).
 */
import { getModalityStatusView, modalityStatuses } from '~/lib/status/modalities'
import { getSuretyBranchView, suretyBranches } from '~/lib/status/suretyBranches'

export type ModalityMapFilters = {
  insurerId: string | null
  branch: string | null
  status: string | null
  minInsurers: number | null
  maxInsurers: number | null
}

const props = defineProps<{
  modelValue: boolean
  filters: ModalityMapFilters
  insurerOptions: { title: string, value: string }[]
}>()

const emit = defineEmits<{
  'update:modelValue': [open: boolean]
  'apply': [filters: ModalityMapFilters]
  'clear': []
}>()

const { mobile: isMobile } = useDisplay()

const draft = ref<ModalityMapFilters>({ ...props.filters })

// Ressincroniza o rascunho a cada abertura e liga o Esc-para-fechar enquanto aberto (a11y —
// o VNavigationDrawer não trata Esc nativamente como o VDialog).
watch(() => props.modelValue, (open) => {
  if (open) {
    draft.value = { ...props.filters }
  }
  if (!import.meta.client) {
    return
  }
  if (open) {
    window.addEventListener('keydown', onKeydown)
  }
  else {
    window.removeEventListener('keydown', onKeydown)
  }
})

onBeforeUnmount(() => {
  if (import.meta.client) {
    window.removeEventListener('keydown', onKeydown)
  }
})

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    close()
  }
}

const branchOptions = Object.values(suretyBranches).map(value => ({
  title: getSuretyBranchView(value).label,
  value,
}))

const statusOptions = Object.values(modalityStatuses).map(value => ({
  title: getModalityStatusView(value).label,
  value,
}))

/**
 * Converte o texto digitado num `number | null`: vazio vira "sem filtro" (`null`); qualquer outro
 * valor não numérico também vira `null` (campo inválido não trava a tela). `0` é preservado —
 * NUNCA usar `||`/`if (value)` aqui, que trocariam `0` por `null`.
 */
function toCount(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null
  }
  const parsed = Number(value)

  return Number.isNaN(parsed) ? null : parsed
}

const minInsurersDraft = computed<number | string | null>({
  get: () => draft.value.minInsurers,
  set: (value) => {
    draft.value.minInsurers = toCount(value)
  },
})

const maxInsurersDraft = computed<number | string | null>({
  get: () => draft.value.maxInsurers,
  set: (value) => {
    draft.value.maxInsurers = toCount(value)
  },
})

function close() {
  emit('update:modelValue', false)
}

function apply() {
  emit('apply', { ...draft.value })
  close()
}

function clear() {
  emit('clear')
  close()
}
</script>

<template>
  <SiNavigationDrawer
    :model-value="modelValue"
    :location="isMobile ? 'bottom' : 'right'"
    temporary
    :width="isMobile ? undefined : 400"
    :height="isMobile ? 'auto' : undefined"
    :class="['si-modality-filters', { 'si-modality-filters--sheet': isMobile }]"
    @update:model-value="(v) => emit('update:modelValue', Boolean(v))"
  >
    <div class="si-modality-filters__header">
      <h2 class="text-subtitle-1">
        Filtros avançados
      </h2>
      <SiIconButton
        icon="close"
        aria-label="Fechar filtros"
        @click="close"
      />
    </div>

    <div class="si-modality-filters__body">
      <div class="si-modality-filters__group">
        <span class="si-modality-filters__group-label">Seguradora</span>
        <SiSelect
          v-model="draft.insurerId"
          :items="[{ title: 'Todas as seguradoras', value: null }, ...insurerOptions]"
          density="compact"
        />
      </div>

      <div class="si-modality-filters__group">
        <span class="si-modality-filters__group-label">Ramo</span>
        <SiSelect
          v-model="draft.branch"
          :items="[{ title: 'Todos os ramos', value: null }, ...branchOptions]"
          density="compact"
        />
      </div>

      <div class="si-modality-filters__group">
        <span class="si-modality-filters__group-label">Situação</span>
        <SiSelect
          v-model="draft.status"
          :items="[{ title: 'Todas as situações', value: null }, ...statusOptions]"
          density="compact"
        />
      </div>

      <div class="si-modality-filters__group">
        <span class="si-modality-filters__group-label">Nº de seguradoras</span>
        <div class="si-modality-filters__range-fields">
          <SiTextField
            v-model="minInsurersDraft"
            type="number"
            placeholder="Mín."
            density="compact"
          />
          <SiTextField
            v-model="maxInsurersDraft"
            type="number"
            placeholder="Máx."
            density="compact"
          />
        </div>
      </div>

      <p class="si-modality-filters__note">
        A busca cobre o nome da Modalidade e o nome ou a sigla da Seguradora.
      </p>
    </div>

    <div class="si-modality-filters__footer">
      <SiButton
        variant="outlined"
        color="secondary"
        :class="['si-modality-filters__clear', { 'si-modality-filters__clear--mobile': isMobile }]"
        @click="clear"
      >
        Limpar
      </SiButton>
      <SiButton
        :class="['si-modality-filters__apply', { 'si-modality-filters__apply--mobile': isMobile }]"
        @click="apply"
      >
        Aplicar filtros
      </SiButton>
    </div>
  </SiNavigationDrawer>
</template>

<style scoped>
.si-modality-filters__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--si-space-5) var(--si-space-5) var(--si-space-3);
  border-bottom: 1px solid var(--si-cinza-claro);
}

.si-modality-filters__header h2 {
  margin: 0;
}

.si-modality-filters__body {
  display: flex;
  flex-direction: column;
  gap: var(--si-space-4);
  padding: var(--si-space-5);
  overflow-y: auto;
}

.si-modality-filters__group-label {
  display: block;
  margin-bottom: var(--si-space-2);
  text-transform: uppercase;
  letter-spacing: 0.1em;
  font-size: 11px;
  font-weight: var(--si-font-weight-semibold);
  color: var(--si-cinza);
}

.si-modality-filters__range-fields {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--si-space-3);
}

.si-modality-filters__note {
  margin: 0;
  font-size: var(--si-fs-caption);
  color: var(--si-cinza);
}

.si-modality-filters__footer {
  display: flex;
  gap: var(--si-space-3);
  padding: var(--si-space-4) var(--si-space-5);
  border-top: 1px solid var(--si-cinza-claro);
  margin-top: auto;
}

.si-modality-filters__clear {
  flex: 1;
}

.si-modality-filters__apply {
  flex: 1;
}

/* Alvo de toque ≥ 44px no mobile (ADR-017/WCAG 2.5.5) — mesmo padrão do drawer irmão
 * (`additionalCoverageMap/FiltersDrawer.vue`): `SiButton` sem `size` resolve para
 * `size="default"` (36px), não serve; o desktop mantém o tamanho padrão. */
.si-modality-filters__clear--mobile,
.si-modality-filters__apply--mobile {
  min-block-size: 44px;
}

/* Mobile: bottom sheet (location="bottom") — topo arredondado, altura limitada, corpo
 * rolável, 100% da largura. */
.si-modality-filters--sheet {
  border-radius: var(--si-radius-lg) var(--si-radius-lg) 0 0;
  max-height: 85dvh;
}

.si-modality-filters--sheet :deep(.v-navigation-drawer__content) {
  display: flex;
  flex-direction: column;
}
</style>
