// @vitest-environment nuxt
/**
 * Mobile (handoff §"Mobile"): as abas de Coberturas Adicionais viram chips roláveis (carvão
 * sólido quando ativo) no lugar do `VTabs` sublinhado. Motivo (evidência
 * `docs/exec-plans/evidence/coberturas-adicionais-mobile-pendentes.png`, 390×844): o `VTabs`
 * rolava e cortava "Catálogo" na borda ("atálogo"), e o estado ativo ficava ambíguo (sublinhado
 * verde sob uma aba, conteúdo da outra). Suíte isolada da suíte grande de
 * `additional-coverages-page.nuxt.spec.ts` — foco só no comportamento de troca desktop↔mobile.
 *
 * Mesmo mecanismo de viewport de `link-matrix.nuxt.spec.ts`: `useDisplay().mobile` deriva de
 * `window.innerWidth` contra o breakpoint padrão do Vuetify (lg = 1280). `window.innerWidth` VAZA
 * entre blocos `it()` neste ambiente — cada teste força o valor explicitamente, e `afterEach`
 * devolve o valor original.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { VLayout } from 'vuetify/components'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import Page from '~/pages/coberturas-adicionais/index.vue'
import SiPagination from '~/components/ui/SiPagination.vue'
import type { AdditionalCoverageMapResponse, CanonicalCoverageItem, PendingCoverageItem } from '~/composables/useAdditionalCoverageMap'

// Mesmo motivo do harness de `additional-coverages-page.nuxt.spec.ts`: `VNavigationDrawer` (base
// do `SiNavigationDrawer` do `FiltersDrawer`) exige um `VLayout` ancestral.
const PageHarness = defineComponent({
  setup() {
    return () => h(VLayout, () => h(Page))
  },
})

const ORIGINAL_INNER_WIDTH = window.innerWidth

function forceMobileViewport() {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
  window.dispatchEvent(new Event('resize'))
}

function forceDesktopViewport() {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 })
  window.dispatchEvent(new Event('resize'))
}

afterEach(() => {
  document.body.innerHTML = ''
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: ORIGINAL_INNER_WIDTH })
  window.dispatchEvent(new Event('resize'))
})

function mockSession() {
  registerEndpoint('/api/auth/session', { method: 'GET', handler: () => ({ authenticated: true }) })
}

function mockMap(response: AdditionalCoverageMapResponse) {
  registerEndpoint('/api/additional-coverage-map', { method: 'GET', handler: () => response })
}

// Ver `additional-coverages-page.nuxt.spec.ts`: um único `flushPromises()` nem sempre drena a
// cadeia de promises do `registerEndpoint` (h3 → node-mock-http → ofetch).
async function flushAll(times = 6) {
  for (let i = 0; i < times; i++) {
    await flushPromises()
  }
}

function makeCoverage(i: number): CanonicalCoverageItem {
  return {
    id: `c-${i}`,
    name: `Cobertura ${String(i).padStart(2, '0')}`,
    status: 'Active',
    availability: 'NoActiveLink',
    linked: [],
  }
}

const multas: CanonicalCoverageItem = {
  id: 'c-multas',
  name: 'Multas',
  status: 'Active',
  availability: 'Offered',
  linked: [
    {
      importedCoverageId: 'imp-axa',
      insurerId: 'ins-axa',
      insurerName: 'AXA Seguros S.A.',
      insurerTradeName: 'AXA',
      modalityName: 'Executante construtor',
      coverageName: 'Multa Contratual',
      status: 'Active',
    },
  ],
}

const pendingItem: PendingCoverageItem = {
  id: 'p-1',
  importedModalityId: 'im-1',
  insurerId: 'ins-axa',
  insurerName: 'AXA Seguros S.A.',
  insurerTradeName: 'AXA',
  modalityName: 'Fiança locatícia',
  coverageName: 'Multa contratual',
  importedAt: '2026-08-01T00:00:00Z',
}

describe('Mobile — abas viram chips (handoff §"Mobile")', () => {
  it('no mobile, renderiza os chips (role="tab") e NÃO o VTabs sublinhado', async () => {
    forceMobileViewport()
    mockSession()
    mockMap({ coverages: [multas], pending: [pendingItem] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    expect(wrapper.findAllComponents({ name: 'VTab' })).toHaveLength(0)
    expect(wrapper.find('.si-additional-coverages__tab-chips').exists()).toBe(true)

    const tabButtons = wrapper.findAll('[role="tab"]')
    expect(tabButtons).toHaveLength(2)
    expect(tabButtons[0]!.text()).toContain('Catálogo')
    expect(tabButtons[1]!.text()).toContain('Pendentes de mapeamento')
  })

  it('badge de contagem aparece nos dois chips, igual ao VTabs desktop', async () => {
    forceMobileViewport()
    mockSession()
    mockMap({ coverages: [multas], pending: [pendingItem] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    const tabButtons = wrapper.findAll('[role="tab"]')
    expect(tabButtons[0]!.find('.si-additional-coverages__tab-chip-count').text()).toBe('1')
    expect(tabButtons[1]!.find('.si-additional-coverages__tab-chip-count').text()).toBe('1')
  })

  it('o chip ativo carrega a classe/estado de ativo (carvão sólido, aria-selected)', async () => {
    forceMobileViewport()
    mockSession()
    mockMap({ coverages: [multas], pending: [pendingItem] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    const [catalogTab, pendingTab] = wrapper.findAll('[role="tab"]')

    // Catálogo nasce ativo: classe de estado + aria-selected="true"; Pendentes começa inativo.
    expect(catalogTab!.classes()).toContain('si-additional-coverages__tab-chip--active')
    expect(catalogTab!.attributes('aria-selected')).toBe('true')
    expect(pendingTab!.classes()).not.toContain('si-additional-coverages__tab-chip--active')
    expect(pendingTab!.attributes('aria-selected')).toBe('false')
  })

  it('clicar no chip troca a aba, atualiza o estado de ativo e reseta a página para 1', async () => {
    forceMobileViewport()
    mockSession()
    const manyCoverages = Array.from({ length: 12 }, (_, i) => makeCoverage(i + 1))
    mockMap({ coverages: manyCoverages, pending: [pendingItem] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    // Vai pra página 2 do catálogo antes de trocar de aba.
    await wrapper.findComponent(SiPagination).vm.$emit('update:page', 2)
    await flushAll()
    expect(wrapper.text()).toContain('Exibindo 11–12 de 12')

    const pendingTab = wrapper.findAll('[role="tab"]').find(t => t.text().includes('Pendentes'))!
    await pendingTab.trigger('click')
    await flushAll()

    // Tudo que a troca de aba já fazia continua acontecendo: conteúdo da aba Pendentes...
    expect(wrapper.text()).toContain('Multa contratual')
    // ...e a página volta pra 1 (handoff §Comportamento) — sem isso "Exibindo 11–12" vazaria.
    expect(wrapper.text()).not.toContain('Exibindo 11–12')

    // O estado visual de ativo migrou para o chip clicado.
    const [catalogTab, pendingTabAfter] = wrapper.findAll('[role="tab"]')
    expect(catalogTab!.classes()).not.toContain('si-additional-coverages__tab-chip--active')
    expect(pendingTabAfter!.classes()).toContain('si-additional-coverages__tab-chip--active')
    expect(pendingTabAfter!.attributes('aria-selected')).toBe('true')
  })

  it('no desktop, continua exatamente o VTabs sublinhado — sem chips', async () => {
    forceDesktopViewport()
    mockSession()
    mockMap({ coverages: [multas], pending: [pendingItem] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    expect(wrapper.findAllComponents({ name: 'VTab' })).toHaveLength(2)
    expect(wrapper.find('.si-additional-coverages__tab-chips').exists()).toBe(false)
  })
})
