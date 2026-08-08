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

  it('a nota de rodapé cita só o que não está no drawer (busca por nome, origem, seguradora ou modalidade)', async () => {
    const { wrapper } = await mountDrawer({
      modelValue: true,
      filters: emptyFilters,
      insurerOptions,
      modalityOptions,
    })

    const note = wrapper.find('.si-coverage-filters__note').text()
    expect(note).toContain('nome da cobertura')
    expect(note).toContain('nome de origem')
    expect(note.toLowerCase()).not.toContain('situação')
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
})
