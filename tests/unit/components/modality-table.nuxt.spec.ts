// @vitest-environment nuxt
import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { nextTick } from 'vue'
import ModalityTable from '~/components/modalityMap/ModalityTable.vue'
import type { ModalityMapEntry } from '~/composables/useModalityMap'

const modalities: ModalityMapEntry[] = [
  {
    modalityId: 'aaaa',
    name: 'Garantia de Execução',
    status: 'Active',
    offered: true,
    branches: ['Private', 'Public'],
    insurers: [
      {
        insurerId: '1',
        insurerName: 'Excelsior Seguros S.A.',
        insurerTradeName: 'XLS',
        count: 2,
        origins: ['Performance'],
        acceptedBranches: ['Private', 'Public'],
      },
    ],
  },
] as ModalityMapEntry[]

describe('RN-109 — listagem do Mapa de Modalidades', () => {
  it('mostra a cobertura contra o total de Seguradoras Ativas', async () => {
    const wrapper = await mountSuspended(ModalityTable, {
      props: { modalities, totalInsurers: 7 },
    })

    expect(wrapper.text()).toContain('1 de 7 seguradoras')
  })

  it('não exibe o código interno da Modalidade', async () => {
    const wrapper = await mountSuspended(ModalityTable, {
      props: { modalities, totalInsurers: 7 },
    })

    expect(wrapper.text()).not.toContain('aaaa')
  })

  it('resume as Seguradoras pela sigla na linha fechada', async () => {
    const wrapper = await mountSuspended(ModalityTable, {
      props: { modalities, totalInsurers: 7 },
    })

    // A sigla ('XLS') não é substring da razão social ('Excelsior Seguros S.A.'): a asserção
    // só passa se a implementação de fato preferir `insurerTradeName`.
    expect(wrapper.text()).toContain('XLS')
    expect(wrapper.text()).not.toContain('Excelsior Seguros S.A.')
  })

  it('rotula a situação da Modalidade pelo nome estável', async () => {
    const wrapper = await mountSuspended(ModalityTable, {
      props: { modalities, totalInsurers: 7 },
    })

    expect(wrapper.text()).toContain('Ativa')
  })

  it('expande e recolhe todas as linhas da página', async () => {
    const wrapper = await mountSuspended(ModalityTable, {
      props: { modalities, totalInsurers: 7 },
    })

    expect(wrapper.text()).toContain('Expandir todas')
    await wrapper.find('[data-test="toggle-all"]').trigger('click')
    expect(wrapper.text()).toContain('Recolher todas')
  })

  it('poda expandedIds quando a lista de Modalidades muda (ids de outra página não sobrevivem)', async () => {
    const wrapper = await mountSuspended(ModalityTable, {
      props: { modalities, totalInsurers: 7 },
    })

    // Expande a única linha ('aaaa') da lista A. Ambiente de teste nasce em viewport mobile
    // (< breakpoint `lg`), então o card com `data-test="mobile-toggle"` é o alvo estável — mesmo
    // elemento cujo `aria-expanded` a implementação deriva de `isRowExpanded`.
    await wrapper.find('[data-test="toggle-all"]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-test="mobile-toggle"]').attributes('aria-expanded')).toBe('true')

    const otherPage: ModalityMapEntry[] = [
      {
        modalityId: 'bbbb',
        name: 'Seguro Garantia Judicial',
        status: 'Active',
        offered: true,
        branches: ['Public'],
        insurers: [],
      },
    ] as ModalityMapEntry[]

    // Troca para a lista B (id diferente) — se a poda funcionar, 'aaaa' sai de expandedIds aqui.
    await wrapper.setProps({ modalities: otherPage, totalInsurers: 7 })
    await nextTick()

    // Fecha o ciclo voltando para a lista A. Sem a poda, 'aaaa' teria sobrevivido escondido em
    // expandedIds (a troca para B nunca o teria removido) e a linha voltaria marcada como
    // expandida só por reaparecer na lista — a asserção abaixo não passaria nesse cenário.
    await wrapper.setProps({ modalities, totalInsurers: 7 })
    await nextTick()

    expect(wrapper.find('[data-test="mobile-toggle"]').attributes('aria-expanded')).toBe('false')
  })

  it('cai na razão social quando a Seguradora não tem sigla', async () => {
    const noTradeName: ModalityMapEntry[] = [
      {
        modalityId: 'cccc',
        name: 'Garantia Aduaneira',
        status: 'Active',
        offered: true,
        branches: ['Public'],
        insurers: [
          {
            insurerId: '2',
            insurerName: 'Excelsior Seguros S.A.',
            insurerTradeName: null,
            count: 1,
            origins: ['Performance'],
            acceptedBranches: ['Public'],
          },
        ],
      },
    ] as ModalityMapEntry[]

    const wrapper = await mountSuspended(ModalityTable, {
      props: { modalities: noTradeName, totalInsurers: 7 },
    })

    expect(wrapper.text()).toContain('Excelsior Seguros S.A.')
  })

  it('avisa que nenhuma Seguradora oferta quando a lista de Seguradoras vem vazia', async () => {
    const noInsurers: ModalityMapEntry[] = [
      {
        modalityId: 'dddd',
        name: 'Garantia de Manutenção',
        status: 'Active',
        offered: false,
        branches: ['Private'],
        insurers: [],
      },
    ] as ModalityMapEntry[]

    const wrapper = await mountSuspended(ModalityTable, {
      props: { modalities: noInsurers, totalInsurers: 7 },
    })

    expect(wrapper.text()).toContain('Nenhuma seguradora oferta')
  })

  it('não quebra o rótulo de cobertura quando totalInsurers é zero', async () => {
    const wrapper = await mountSuspended(ModalityTable, {
      props: { modalities, totalInsurers: 0 },
    })

    expect(wrapper.text()).toContain('1 de 0 seguradoras')
  })
})
