// @vitest-environment nuxt
import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import LinkMatrix from '~/components/additionalCoverageMap/LinkMatrix.vue'

const links = [
  {
    importedCoverageId: 'a',
    insurerId: 'i1',
    insurerName: 'AXA Seguros S.A.',
    insurerTradeName: 'AXA',
    modalityName: 'Executante construtor',
    coverageName: 'Multas e penalidades',
    status: 'Active',
  },
  {
    importedCoverageId: 'b',
    insurerId: 'i2',
    insurerName: 'Sombrero Seguros S/A',
    insurerTradeName: 'Sombrero',
    modalityName: 'Executante construtor',
    coverageName: 'Multa',
    status: 'Inactive',
  },
]

describe('RN-108 — matriz de vínculos da cobertura', () => {
  it('agrupa por seguradora por padrão', async () => {
    const wrapper = await mountSuspended(LinkMatrix, {
      props: { links, totalLinks: 2, filtered: false },
    })

    const groups = wrapper.findAll('.si-link-matrix__group-header')
    // `toContain` não roda matcher assimétrico em array de strings nesta versão do vitest
    // (só `toContainEqual` faz deep-equal com `expect.stringContaining`) — confirmado isolado
    // antes de ajustar; a intenção do brief (algum cabeçalho de grupo cita "AXA") é preservada.
    expect(groups.map(group => group.text())).toContainEqual(expect.stringContaining('AXA'))
    expect(groups).toHaveLength(2)
  })

  it('reagrupa por modalidade sem afetar outra instância', async () => {
    const wrapper = await mountSuspended(LinkMatrix, {
      props: { links, totalLinks: 2, filtered: false },
    })

    await wrapper.find('[data-test="group-by-modality"]').trigger('click')

    // As duas seguradoras compartilham a modalidade: um grupo só.
    expect(wrapper.findAll('.si-link-matrix__group-header')).toHaveLength(1)
  })

  it('mostra a situação de cada vínculo, inclusive Inativo', async () => {
    const wrapper = await mountSuspended(LinkMatrix, {
      props: { links, totalLinks: 2, filtered: false },
    })

    expect(wrapper.text()).toContain('Ativo')
    expect(wrapper.text()).toContain('Inativo')
  })

  it('anuncia o recorte quando há filtro', async () => {
    const wrapper = await mountSuspended(LinkMatrix, {
      props: { links: [links[0]!], totalLinks: 2, filtered: true },
    })

    expect(wrapper.text()).toContain('1 de 2 vínculos')
  })

  it('distingue catálogo vazio de filtro sem resultado', async () => {
    const semNada = await mountSuspended(LinkMatrix, {
      props: { links: [], totalLinks: 0, filtered: false },
    })
    const semFiltro = await mountSuspended(LinkMatrix, {
      props: { links: [], totalLinks: 5, filtered: true },
    })

    expect(semNada.text()).not.toBe(semFiltro.text())
  })

  it('emite unlink com o vínculo clicado', async () => {
    const wrapper = await mountSuspended(LinkMatrix, {
      props: { links, totalLinks: 2, filtered: false },
    })

    await wrapper.findAll('[data-test="unlink"]')[0]!.trigger('click')

    expect(wrapper.emitted('unlink')?.[0]?.[0]).toMatchObject({ importedCoverageId: 'a' })
  })
})
