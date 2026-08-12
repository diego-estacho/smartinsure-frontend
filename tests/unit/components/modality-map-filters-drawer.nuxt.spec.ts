// @vitest-environment nuxt
import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { VLayout } from 'vuetify/components'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import FiltersDrawer from '~/components/modalityMap/FiltersDrawer.vue'
import type { ModalityMapFilters } from '~/components/modalityMap/FiltersDrawer.vue'

const emptyFilters: ModalityMapFilters = {
  insurerId: null,
  branch: null,
  status: null,
  minInsurers: null,
  maxInsurers: null,
}

const insurerOptions = [{ title: 'AXA Seguros S.A.', value: 'i-1' }]

// `VNavigationDrawer` (base do `SiNavigationDrawer`) exige um `VLayout` ancestral (injeção
// `vuetify:layout`) — sem ele o Vuetify lança "Could not find injected layout" mesmo fechado.
// Mesmo wrapper de `additional-coverage-filters-drawer.nuxt.spec.ts`. `props` fica num
// componente real (não uma função anônima) pra `wrapper.setProps` continuar funcionando.
const Harness = defineComponent({
  props: {
    modelValue: { type: Boolean, required: true },
    filters: { type: Object as () => ModalityMapFilters, required: true },
    insurerOptions: { type: Array, required: true },
  },
  setup(props) {
    return () => h(VLayout, () => h(FiltersDrawer, { ...props }))
  },
})

async function mountDrawer(props: InstanceType<typeof Harness>['$props']) {
  const wrapper = await mountSuspended(Harness, { props })
  return { wrapper, drawer: () => wrapper.findComponent(FiltersDrawer) }
}

describe('RN-109 — drawer de filtros avançados do Mapa de Modalidades', () => {
  it('abre com os valores atuais refletidos, inclusive minInsurers = 0 (0 é um filtro válido, não "sem filtro")', async () => {
    const seeded: ModalityMapFilters = {
      insurerId: 'i-1',
      branch: 'Public',
      status: 'Active',
      minInsurers: 0,
      maxInsurers: 5,
    }
    const { wrapper, drawer } = await mountDrawer({
      modelValue: true,
      filters: seeded,
      insurerOptions,
    })

    // Aplicar sem tocar em nada tem que devolver exatamente o que foi semeado — se a
    // implementação inicializasse o rascunho vazio (ou trocasse o 0 por null num `||`), o
    // objeto emitido divergiria de `seeded`.
    await wrapper.find('.si-modality-filters__apply').trigger('click')

    expect(drawer().emitted('apply')?.[0]?.[0]).toEqual(seeded)
  })

  it('Aplicar emite o objeto completo de filtros e fecha o drawer', async () => {
    const filters: ModalityMapFilters = {
      insurerId: 'i-1',
      branch: 'Private',
      status: 'Inactive',
      minInsurers: 1,
      maxInsurers: 3,
    }
    const { wrapper, drawer } = await mountDrawer({
      modelValue: true,
      filters,
      insurerOptions,
    })

    await wrapper.find('.si-modality-filters__apply').trigger('click')

    expect(drawer().emitted('apply')?.[0]?.[0]).toEqual(filters)
    expect(drawer().emitted('update:modelValue')?.[0]).toEqual([false])
  })

  it('Limpar emite clear sem payload e fecha o drawer', async () => {
    const { wrapper, drawer } = await mountDrawer({
      modelValue: true,
      filters: { ...emptyFilters, insurerId: 'i-1' },
      insurerOptions,
    })

    await wrapper.find('.si-modality-filters__clear').trigger('click')

    expect(drawer().emitted('clear')).toEqual([[]])
    expect(drawer().emitted('update:modelValue')?.[0]).toEqual([false])
  })

  it('a nota de rodapé cita só o que a busca cobre (nome da Modalidade, nome/sigla da Seguradora) — nunca Ramo, Situação nem Nº de seguradoras, que já têm campo no drawer', async () => {
    const { wrapper } = await mountDrawer({
      modelValue: true,
      filters: emptyFilters,
      insurerOptions,
    })

    const note = wrapper.find('.si-modality-filters__note').text()
    expect(note).toContain('Modalidade')
    expect(note).toContain('Seguradora')
    expect(note).not.toContain('Ramo')
    expect(note).not.toContain('Situação')
    expect(note).not.toContain('Nº de seguradoras')
  })

  it('ressincroniza o rascunho com os filtros aplicados sempre que o drawer reabre', async () => {
    const { wrapper, drawer } = await mountDrawer({
      modelValue: false,
      filters: { ...emptyFilters, branch: 'Public' },
      insurerOptions,
    })

    // O pai muda os filtros aplicados enquanto o drawer está fechado (ex.: limpou pelos chips da
    // listagem) — ao reabrir, o rascunho tem que refletir o valor atual, não o da montagem.
    await wrapper.setProps({ filters: { ...emptyFilters, branch: 'Private' } })
    await wrapper.setProps({ modelValue: true })

    await wrapper.find('.si-modality-filters__apply').trigger('click')

    expect(drawer().emitted('apply')?.[0]?.[0]).toMatchObject({ branch: 'Private' })
  })
})
