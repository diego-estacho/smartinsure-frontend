<script setup lang="ts">
/**
 * FiltersDrawer — "Filtros avançados" da curadoria de Coberturas Adicionais (RN-043/RN-108):
 * os quatro recortes FECHADOS que atravessam catálogo e pendências — Seguradora, Modalidade
 * importada, Situação da cobertura (disponibilidade derivada, RN-108) e Situação do vínculo
 * (RN-044). Espelha `app/components/quotations/FiltersDrawer.vue` (drawer, rascunho local,
 * rodapé Aplicar/Limpar, bottom sheet de 100% de largura no mobile via `location="bottom"`).
 *
 * Divisão busca × drawer (handoff-coberturas-adicionais §2): a busca (fora deste componente)
 * varre os campos textuais — nome da cobertura, nome de origem, Seguradora e Modalidade. A nota
 * de rodapé deste drawer cita só o que NÃO está aqui dentro, por isso ela não repete Seguradora
 * nem Modalidade.
 *
 * `AdditionalCoverageFilters` é um recorte de `CurationCriteria` (já existente em
 * `useAdditionalCoverageCuration.ts`, consumido pela página) sem o campo `search` — a busca
 * textual vive fora do drawer. Reexportado daqui para não duplicar o formato.
 *
 * `mode` (RN-043): na aba Pendentes uma pendência não tem vínculo nem disponibilidade — os
 * recortes "Situação da cobertura" e "Situação do vínculo" não filtram nada lá (`filterPending`
 * os ignora, ver `useAdditionalCoverageCuration.ts`). Com `mode="pending"` os dois somem do
 * drawer, para o Administrador não aplicar um filtro que não tem efeito algum na aba atual.
 *
 * Breakpoint mobile (Important 2, code review final): `useDisplay().mobile` do Vuetify
 * (< 1280px, `lg`), o MESMO mecanismo de `CatalogTable`/`PendingTable`/`LinkMatrix` — não
 * `useIsMobile()` (matchMedia, < 1024px). Antes deste drawer usava `useIsMobile()` por espelhar
 * `quotations/FiltersDrawer.vue` estruturalmente; mas toda a CSS desta jornada (inclusive o
 * `@media` de `coberturas-adicionais/index.vue`) já está alinhada a 1279.98px — com dois
 * mecanismos de detecção divergentes, a faixa 1024–1279px via o drawer decidir "desktop" (lateral,
 * botões de 36px) enquanto os componentes irmãos já mostravam cards. `quotations/FiltersDrawer.vue`
 * e `useIsMobile()` NÃO mudam — fora de escopo, outras telas dependem deles.
 */
import type { CurationCriteria } from '~/composables/useAdditionalCoverageCuration'
import {
  additionalCoverageAvailabilities,
  getAdditionalCoverageAvailabilityView,
  importedCoverageLinkStatuses,
  getImportedCoverageLinkStatusView,
} from '~/lib/status/additionalCoverages'

export type AdditionalCoverageFilters = Omit<CurationCriteria, 'search'>

const props = withDefaults(defineProps<{
  modelValue: boolean
  filters: AdditionalCoverageFilters
  insurerOptions: { title: string, value: string }[]
  modalityOptions: { title: string, value: string }[]
  mode?: 'catalog' | 'pending'
}>(), {
  mode: 'catalog',
})

const emit = defineEmits<{
  'update:modelValue': [open: boolean]
  'apply': [filters: AdditionalCoverageFilters]
  'clear': []
}>()

const { mobile: isMobile } = useDisplay()

const draft = ref<AdditionalCoverageFilters>({ ...props.filters })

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

const availabilityOptions = Object.values(additionalCoverageAvailabilities).map(value => ({
  title: getAdditionalCoverageAvailabilityView(value).label,
  value,
}))

const linkStatusOptions = Object.values(importedCoverageLinkStatuses).map(value => ({
  title: getImportedCoverageLinkStatusView(value).label,
  value,
}))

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
    :class="['si-coverage-filters', { 'si-coverage-filters--sheet': isMobile }]"
    @update:model-value="(v) => emit('update:modelValue', Boolean(v))"
  >
    <div class="si-coverage-filters__header">
      <h2 class="text-subtitle-1">
        Filtros avançados
      </h2>
      <SiIconButton
        icon="close"
        aria-label="Fechar filtros"
        @click="close"
      />
    </div>

    <div class="si-coverage-filters__body">
      <div class="si-coverage-filters__group">
        <span class="si-coverage-filters__group-label">Seguradora</span>
        <SiSelect
          v-model="draft.insurerId"
          :items="[{ title: 'Todas as seguradoras', value: null }, ...insurerOptions]"
          density="compact"
        />
      </div>

      <div class="si-coverage-filters__group">
        <span class="si-coverage-filters__group-label">Modalidade importada</span>
        <SiSelect
          v-model="draft.modalityName"
          :items="[{ title: 'Todas as modalidades', value: null }, ...modalityOptions]"
          density="compact"
        />
      </div>

      <template v-if="mode === 'catalog'">
        <div class="si-coverage-filters__group">
          <span class="si-coverage-filters__group-label">Situação da cobertura</span>
          <SiSelect
            v-model="draft.availability"
            :items="[{ title: 'Todas as situações', value: null }, ...availabilityOptions]"
            density="compact"
          />
        </div>

        <div class="si-coverage-filters__group">
          <span class="si-coverage-filters__group-label">Situação do vínculo</span>
          <SiSelect
            v-model="draft.linkStatus"
            :items="[{ title: 'Todas as situações', value: null }, ...linkStatusOptions]"
            density="compact"
          />
        </div>
      </template>

      <p class="si-coverage-filters__note">
        Para achar por nome da cobertura ou nome de origem, use o campo de busca da listagem — ele procura pelos dois.
      </p>
    </div>

    <div class="si-coverage-filters__footer">
      <SiButton
        variant="outlined"
        color="secondary"
        :class="['si-coverage-filters__clear', { 'si-coverage-filters__clear--mobile': isMobile }]"
        @click="clear"
      >
        Limpar
      </SiButton>
      <SiButton
        :class="['si-coverage-filters__apply', { 'si-coverage-filters__apply--mobile': isMobile }]"
        @click="apply"
      >
        Aplicar filtros
      </SiButton>
    </div>
  </SiNavigationDrawer>
</template>

<style scoped>
.si-coverage-filters__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--si-space-5) var(--si-space-5) var(--si-space-3);
  border-bottom: 1px solid var(--si-cinza-claro);
}

.si-coverage-filters__header h2 {
  margin: 0;
}

.si-coverage-filters__body {
  display: flex;
  flex-direction: column;
  gap: var(--si-space-4);
  padding: var(--si-space-5);
  overflow-y: auto;
}

.si-coverage-filters__group-label {
  display: block;
  margin-bottom: var(--si-space-2);
  text-transform: uppercase;
  letter-spacing: 0.1em;
  font-size: 11px;
  font-weight: var(--si-font-weight-semibold);
  color: var(--si-cinza);
}

.si-coverage-filters__note {
  margin: 0;
  font-size: var(--si-fs-caption);
  color: var(--si-cinza);
}

.si-coverage-filters__footer {
  display: flex;
  gap: var(--si-space-3);
  padding: var(--si-space-4) var(--si-space-5);
  border-top: 1px solid var(--si-cinza-claro);
  margin-top: auto;
}

.si-coverage-filters__clear {
  flex: 1;
}

.si-coverage-filters__apply {
  flex: 1;
}

/* Alvo de toque ≥ 44px no mobile (ADR-017/WCAG 2.5.5) — mesmo padrão de
 * `.si-pending-cards__action` (PendingTable.vue) e `.si-link-matrix__unlink--mobile`
 * (LinkMatrix.vue): `SiButton` sem `size` resolve para `size="default"` (36px), não serve;
 * o desktop mantém o tamanho padrão, só o mobile ganha `min-block-size: 44px` explícito.
 * `quotations/FiltersDrawer.vue` (o espelhado) tem o mesmo problema — fora de escopo aqui,
 * já registrado como dívida técnica. */
.si-coverage-filters__clear--mobile,
.si-coverage-filters__apply--mobile {
  min-block-size: 44px;
}

/* Mobile: bottom sheet (location="bottom") — topo arredondado, altura limitada, corpo
 * rolável, 100% da largura (handoff-coberturas-adicionais §Mobile). */
.si-coverage-filters--sheet {
  border-radius: var(--si-radius-lg) var(--si-radius-lg) 0 0;
  max-height: 85dvh;
}

.si-coverage-filters--sheet :deep(.v-navigation-drawer__content) {
  display: flex;
  flex-direction: column;
}
</style>
