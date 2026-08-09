// @vitest-environment nuxt
import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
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
        insurerName: 'Essor Seguros S.A.',
        insurerTradeName: 'Essor',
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

    expect(wrapper.text()).toContain('Essor')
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
})
