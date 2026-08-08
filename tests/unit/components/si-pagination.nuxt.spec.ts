// @vitest-environment nuxt
import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import SiPagination from '~/components/ui/SiPagination.vue'

/**
 * SiPagination é peça de KIT compartilhada (várias telas consomem) — o alvo de toque ≥ 44px no
 * mobile (ADR-017/WCAG 2.5.5) fica preso a um `@media (max-width: 1279.98px)` pra não alterar o
 * desktop de nenhuma tela, mesmo padrão de `.si-catalog-cards__toggle-all`/`.si-pending-cards__action`.
 * happy-dom não computa `@media`/layout real (sem `getBoundingClientRect`), então a garantia dos
 * 44px é travada por SELETOR (as classes que a regra `@media` mira continuam batendo em nós reais),
 * não por medição — mesmo espírito das suítes de `CatalogTable`/`PendingTable`.
 */
describe('RN-108/handoff — SiPagination: alvo de toque ≥ 44px no mobile (ADR-017)', () => {
  it('setas e números navegáveis carregam as classes que o @media de mobile mira', async () => {
    const wrapper = await mountSuspended(SiPagination, {
      props: { page: 2, itemsPerPage: 10, total: 42 },
    })

    const arrows = wrapper.findAll('.si-pagination__arrow')
    expect(arrows).toHaveLength(2)
    expect(arrows[0]?.attributes('aria-label')).toBe('Página anterior')
    expect(arrows[1]?.attributes('aria-label')).toBe('Próxima página')

    const pages = wrapper.findAll('.si-pagination__page')
    expect(pages.length).toBeGreaterThan(0)
  })
})
