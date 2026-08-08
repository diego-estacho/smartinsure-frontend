// @vitest-environment nuxt
import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { VLayout } from 'vuetify/components'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import FiltersDrawer from '~/components/additionalCoverageMap/FiltersDrawer.vue'
import type { AdditionalCoverageFilters } from '~/components/additionalCoverageMap/FiltersDrawer.vue'

const emptyFilters: AdditionalCoverageFilters = {
  insurerId: null,
  modalityName: null,
  availability: null,
  linkStatus: null,
}

const insurerOptions = [{ title: 'AXA Seguros S.A.', value: 'i-1' }]
const modalityOptions = [{ title: 'Executante construtor', value: 'Executante construtor' }]

/**
 * IMPORTANT 2 (code review final): o componente trocou `useIsMobile()` (matchMedia) por
 * `useDisplay()` do Vuetify — o mesmo mecanismo de `CatalogTable`/`PendingTable`/`LinkMatrix`
 * (breakpoint único `lg` = 1280px, ver a nota em `link-matrix.nuxt.spec.ts`). O viewport agora é
 * forçado via `window.innerWidth`, como nos specs irmãos — o mock de `matchMedia` que este spec
 * usava (quando o componente ainda dependia de `useIsMobile()`) foi removido; sem essa troca, o
 * spec continuaria "passando" mesmo que a correção do Important 2 fosse revertida (ele nunca
 * exercitaria o `useDisplay()` real).
 */
function forceMobileViewport() {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
  window.dispatchEvent(new Event('resize'))
}
function forceDesktopViewport() {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 })
  window.dispatchEvent(new Event('resize'))
}

// `VNavigationDrawer` (base do `SiNavigationDrawer`) exige um `VLayout` ancestral (injeção
// `vuetify:layout`) — sem ele o Vuetify lança "Could not find injected layout" mesmo fechado.
// Mesmo wrapper do smoke test (`smoke.nuxt.spec.ts`, "SiAppBar + SiNavigationDrawer montam
// dentro de um layout"). `props` fica num componente real (não uma função anônima) pra
// `wrapper.setProps` continuar funcionando nos testes que reabrem o drawer.
const Harness = defineComponent({
  props: {
    modelValue: { type: Boolean, required: true },
    filters: { type: Object as () => AdditionalCoverageFilters, required: true },
    insurerOptions: { type: Array, required: true },
    modalityOptions: { type: Array, required: true },
    mode: { type: String as () => 'catalog' | 'pending', required: false, default: undefined },
  },
  setup(props) {
    return () => h(VLayout, () => h(FiltersDrawer, { ...props }))
  },
})

async function mountDrawer(props: InstanceType<typeof Harness>['$props']) {
  const wrapper = await mountSuspended(Harness, { props })
  return { wrapper, drawer: () => wrapper.findComponent(FiltersDrawer) }
}

describe('RN-043 — drawer de filtros avançados da curadoria de Coberturas Adicionais', () => {
  it('mostra os quatro recortes fechados: Seguradora, Modalidade importada, Situação da cobertura, Situação do vínculo', async () => {
    const { wrapper } = await mountDrawer({
      modelValue: true,
      filters: emptyFilters,
      insurerOptions,
      modalityOptions,
    })

    const text = wrapper.text()
    expect(text).toContain('Seguradora')
    expect(text).toContain('Modalidade importada')
    expect(text).toContain('Situação da cobertura')
    expect(text).toContain('Situação do vínculo')
  })

  it('a nota de rodapé cita só o que a busca cobre sem filtro próprio (nome da cobertura, nome de origem) — Seguradora e Modalidade JÁ estão no drawer, não repete', async () => {
    const { wrapper } = await mountDrawer({
      modelValue: true,
      filters: emptyFilters,
      insurerOptions,
      modalityOptions,
    })

    const note = wrapper.find('.si-coverage-filters__note').text()
    expect(note).toContain('nome da cobertura')
    expect(note).toContain('nome de origem')
    expect(note).not.toContain('Seguradora')
    expect(note).not.toContain('Modalidade')
  })

  it('Aplicar emite apply com o rascunho (semeado a partir de `filters`) e fecha o drawer', async () => {
    const { wrapper, drawer } = await mountDrawer({
      modelValue: true,
      filters: { ...emptyFilters, insurerId: 'i-1', linkStatus: 'Active' },
      insurerOptions,
      modalityOptions,
    })

    await wrapper.find('.si-coverage-filters__apply').trigger('click')

    expect(drawer().emitted('apply')?.[0]?.[0]).toEqual({ ...emptyFilters, insurerId: 'i-1', linkStatus: 'Active' })
    expect(drawer().emitted('update:modelValue')?.[0]).toEqual([false])
  })

  it('Limpar emite clear e fecha o drawer', async () => {
    const { wrapper, drawer } = await mountDrawer({
      modelValue: true,
      filters: { ...emptyFilters, insurerId: 'i-1' },
      insurerOptions,
      modalityOptions,
    })

    await wrapper.find('.si-coverage-filters__clear').trigger('click')

    expect(drawer().emitted('clear')).toHaveLength(1)
    expect(drawer().emitted('update:modelValue')?.[0]).toEqual([false])
  })

  it('ressincroniza o rascunho com os filtros aplicados sempre que o drawer reabre', async () => {
    const { wrapper, drawer } = await mountDrawer({
      modelValue: false,
      filters: { ...emptyFilters, modalityName: 'Judicial' },
      insurerOptions,
      modalityOptions,
    })

    // O pai muda os filtros aplicados enquanto o drawer está fechado (ex.: limpou pelos chips da
    // listagem) — ao reabrir, o rascunho tem que refletir o valor atual, não o da montagem.
    await wrapper.setProps({ filters: { ...emptyFilters, modalityName: 'Executante construtor' } })
    await wrapper.setProps({ modelValue: true })

    await wrapper.find('.si-coverage-filters__apply').trigger('click')

    expect(drawer().emitted('apply')?.[0]?.[0]).toMatchObject({ modalityName: 'Executante construtor' })
  })

  it('no mobile, vira bottom sheet de largura total (location="bottom", classe de folha)', async () => {
    forceMobileViewport()

    const { wrapper } = await mountDrawer({
      modelValue: true,
      filters: emptyFilters,
      insurerOptions,
      modalityOptions,
    })

    expect(wrapper.find('.si-coverage-filters--sheet').exists()).toBe(true)
  })

  it('no desktop, não carrega a classe de bottom sheet (drawer lateral)', async () => {
    forceDesktopViewport()

    const { wrapper } = await mountDrawer({
      modelValue: true,
      filters: emptyFilters,
      insurerOptions,
      modalityOptions,
    })

    expect(wrapper.find('.si-coverage-filters--sheet').exists()).toBe(false)
  })

  it('no mobile, os botões do rodapé carregam a classe que garante os 44px de alvo de toque (ADR-017)', async () => {
    forceMobileViewport()

    const { wrapper } = await mountDrawer({
      modelValue: true,
      filters: emptyFilters,
      insurerOptions,
      modalityOptions,
    })

    expect(wrapper.find('.si-coverage-filters__clear--mobile').exists()).toBe(true)
    expect(wrapper.find('.si-coverage-filters__apply--mobile').exists()).toBe(true)
  })

  it('no desktop, os botões do rodapé não carregam a classe de alvo de toque mobile', async () => {
    forceDesktopViewport()

    const { wrapper } = await mountDrawer({
      modelValue: true,
      filters: emptyFilters,
      insurerOptions,
      modalityOptions,
    })

    expect(wrapper.find('.si-coverage-filters__clear--mobile').exists()).toBe(false)
    expect(wrapper.find('.si-coverage-filters__apply--mobile').exists()).toBe(false)
  })

  it('mode="pending" (RN-043): esconde Situação da cobertura e Situação do vínculo — não se aplicam a uma pendência', async () => {
    const { wrapper } = await mountDrawer({
      modelValue: true,
      filters: emptyFilters,
      insurerOptions,
      modalityOptions,
      mode: 'pending',
    })

    const text = wrapper.text()
    expect(text).toContain('Seguradora')
    expect(text).toContain('Modalidade importada')
    expect(text).not.toContain('Situação da cobertura')
    expect(text).not.toContain('Situação do vínculo')
  })

  it('mode="catalog" (padrão): mostra os quatro recortes', async () => {
    const { wrapper } = await mountDrawer({
      modelValue: true,
      filters: emptyFilters,
      insurerOptions,
      modalityOptions,
    })

    const text = wrapper.text()
    expect(text).toContain('Situação da cobertura')
    expect(text).toContain('Situação do vínculo')
  })
})
