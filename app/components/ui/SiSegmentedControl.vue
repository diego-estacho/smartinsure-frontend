<script setup lang="ts">
/**
 * SiSegmentedControl — alternância entre um pequeno conjunto de opções mutuamente exclusivas em
 * exibição simultânea (ADR-013/ADR-022), ex.: "Agrupar por: Modalidade | Seguradora". Extraído dos
 * dois `SiButton` soltos que `additionalCoverageMap/LinkMatrix.vue` usava pra isso (toggle
 * `charcoal`/`outlined`, sem o trilho do protótipo) — decidido com o Thiago: entra no kit e o
 * `LinkMatrix` migra, pra não ficarem dois jeitos de agrupar no repo.
 *
 * Papel semântico: `radiogroup`/`radio` (WAI-ARIA APG, padrão "Radio Group"), não `group` +
 * `aria-pressed` — é o mais honesto pra seleção ÚNICA entre opções sempre visíveis (o padrão de
 * "pressed" é pra toggles independentes, não pra escolher 1 de N). Cada opção comunica o estado via
 * `aria-checked`; a navegação por seta move foco E seleção juntos (roving tabindex: só a opção ativa
 * está no fluxo de tab), como um grupo de rádio nativo.
 */
const props = withDefaults(defineProps<{
  modelValue: string
  options: { label: string, value: string, dataTest?: string }[]
  ariaLabel?: string
}>(), {
  ariaLabel: undefined,
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const { mobile } = useDisplay()

// Refs dos botões, na ordem do `v-for` — é o alvo do `.focus()` real que a correção do
// achado CRITICAL precisa (o roving tabindex sozinho só diz quem é focável por Tab, não move
// o foco físico de quem já está com ele).
const optionRefs = ref<(HTMLButtonElement | null)[]>([])

function setOptionRef(el: Element | null, index: number) {
  optionRefs.value[index] = el as HTMLButtonElement | null
}

function select(value: string) {
  if (value !== props.modelValue) emit('update:modelValue', value)
}

/** Índice da opção ativa a partir do `modelValue` ATUAL — nunca do índice fechado no `v-for`,
 * senão a segunda seta recalcula o mesmo destino de quem recebeu o primeiro foco (achado CRITICAL). */
function currentIndex(): number {
  const index = props.options.findIndex(option => option.value === props.modelValue)
  return index === -1 ? 0 : index
}

/** Foco e seleção andam juntos, como um radiogroup nativo (achado CRITICAL): depois de mudar o
 * valor, o foco do DOM precisa ir pro botão que passou a ser o selecionado — só trocar
 * `tabindex` não tira o foco físico de quem já o tinha. `nextTick` espera o DOM refletir o
 * `tabindex="0"` novo antes do `.focus()`. */
function selectAndFocus(index: number) {
  const option = props.options[index]
  if (!option) return
  select(option.value)
  nextTick(() => optionRefs.value[index]?.focus())
}

/** Setas movem a seleção (não só o foco) — é assim que um radiogroup nativo se comporta. */
function onKeydown(event: KeyboardEvent) {
  const { key } = event

  if (key === 'Home') {
    event.preventDefault()
    selectAndFocus(0)
    return
  }
  if (key === 'End') {
    event.preventDefault()
    selectAndFocus(props.options.length - 1)
    return
  }
  if (key !== 'ArrowRight' && key !== 'ArrowDown' && key !== 'ArrowLeft' && key !== 'ArrowUp') return
  event.preventDefault()

  const delta = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1
  const nextIndex = (currentIndex() + delta + props.options.length) % props.options.length
  selectAndFocus(nextIndex)
}
</script>

<template>
  <div
    class="si-segmented-control"
    :class="{ 'si-segmented-control--mobile': mobile }"
    role="radiogroup"
    :aria-label="ariaLabel"
  >
    <button
      v-for="(option, index) in options"
      :key="option.value"
      :ref="(el) => setOptionRef(el as Element | null, index)"
      type="button"
      role="radio"
      class="si-segmented-control__option"
      :class="{ 'si-segmented-control__option--active': option.value === modelValue }"
      :aria-checked="option.value === modelValue"
      :tabindex="option.value === modelValue ? 0 : -1"
      :data-test="option.dataTest"
      @click="select(option.value)"
      @keydown="onKeydown($event)"
    >
      {{ option.label }}
    </button>
  </div>
</template>

<style scoped>
/* Trilho — de-para (docs/design-system-map.md): --si-fundo (DS) não existe aqui, vira
 * rgb(var(--v-theme-background)); a hairline é --si-cinza-claro, já usada pelos cards do repo. */
.si-segmented-control {
  display: inline-flex;
  align-items: center;
  gap: var(--si-space-1);
  padding: 3px;
  background: rgb(var(--v-theme-background));
  border: thin solid var(--si-cinza-claro);
  border-radius: var(--si-radius-md);
}

.si-segmented-control__option {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-block-size: 30px;
  padding-inline: var(--si-space-3);
  border: none;
  border-radius: var(--si-radius-sm);
  background: transparent;
  color: rgba(var(--v-theme-on-surface), 0.6);
  font-family: inherit;
  font-size: var(--si-fs-small);
  font-weight: var(--si-font-weight-medium);
  cursor: pointer;
  transition:
    background-color var(--si-dur-fast) var(--si-ease-out),
    color var(--si-dur-fast) var(--si-ease-out);
}

/* Ativo: fundo branco (superfície), sombra 1, texto carvão (on-surface é o mesmo #0F172A do
 * "carvão" do DS, tokens.ts). Inativo: transparente, texto esmaecido — mesma opacidade 0.6 que o
 * resto do kit usa pra texto secundário (SiEmptyState, LinkMatrix). */
.si-segmented-control__option--active {
  background: rgb(var(--v-theme-surface));
  box-shadow: var(--si-shadow-1);
  color: rgb(var(--v-theme-on-surface));
}

/* Alvo de toque ≥ 44px no mobile (ADR-017: useDisplay().mobile, nunca @media com breakpoint
 * próprio) — só a altura clicável cresce, o trilho e a tipografia não mudam de tamanho. */
.si-segmented-control--mobile .si-segmented-control__option {
  min-block-size: 44px;
}
</style>
