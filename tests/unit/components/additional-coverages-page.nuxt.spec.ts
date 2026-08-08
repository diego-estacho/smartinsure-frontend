// @vitest-environment nuxt
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { VLayout } from 'vuetify/components'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import Page from '~/pages/coberturas-adicionais/index.vue'
import FiltersDrawer from '~/components/additionalCoverageMap/FiltersDrawer.vue'
import SiPagination from '~/components/ui/SiPagination.vue'
import type { AdditionalCoverageMapResponse, CanonicalCoverageItem, PendingCoverageItem } from '~/composables/useAdditionalCoverageMap'

// `VNavigationDrawer` (base do `SiNavigationDrawer`, usado pelo `FiltersDrawer`) exige um
// `VLayout` ancestral (injeção `vuetify:layout`) — sem ele o Vuetify lança "Could not find
// injected layout" mesmo com o drawer fechado. Mesmo padrão de
// `additional-coverage-filters-drawer.nuxt.spec.ts` (a página real ganha isso do `shell.vue`,
// que não entra em jogo ao montar a página diretamente, fora do layout).
const PageHarness = defineComponent({
  setup() {
    return () => h(VLayout, () => h(Page))
  },
})

/**
 * `useDisplay()` do Vuetify (CatalogTable/PendingTable, e agora as abas desta página também —
 * handoff §"Mobile") deriva `mobile` de `window.innerWidth` contra o breakpoint padrão (lg =
 * 1280) — o ambiente de teste nasce com 1024, já mobile por padrão (mesmo motivo documentado em
 * `link-matrix.nuxt.spec.ts`). Força desktop para ter o markup de tabela (linha expansível por
 * clique) em vez de cards — e, desde a troca de aba por chips no mobile, também o `VTabs`
 * sublinhado em vez dos chips carvão. Os testes que só trocam de aba (sem depender de tabela vs.
 * card) usam `[role="tab"]` em vez de `VTab` — cobre as duas variantes sem se importar com qual
 * está ativa no viewport padrão (ver `additional-coverages-mobile-tabs.nuxt.spec.ts` para o
 * comportamento específico do chip mobile).
 *
 * `window.innerWidth` VAZA entre blocos `it()` neste ambiente — sem restaurar no teardown, a
 * suíte passa a depender da ORDEM de execução (um teste que roda depois de `forceDesktopViewport`
 * herdaria 1280 mesmo sem pedir). Guarda o valor original (o "nasce em 1024" do parágrafo acima)
 * uma única vez, e `afterEach` devolve exatamente esse valor (m4, code review Task 13).
 */
const ORIGINAL_INNER_WIDTH = window.innerWidth

function forceDesktopViewport() {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 })
  window.dispatchEvent(new Event('resize'))
}

function mockSession() {
  registerEndpoint('/api/auth/session', { method: 'GET', handler: () => ({ authenticated: true }) })
}

function mockMap(response: AdditionalCoverageMapResponse) {
  registerEndpoint('/api/additional-coverage-map', { method: 'GET', handler: () => response })
}

// A resposta mockada de `registerEndpoint` atravessa várias voltas de promise (h3 → node-mock-http
// → ofetch) — um único `flushPromises()` (um `setTimeout(0)`) nem sempre drena a cadeia inteira.
// Várias voltas em sequência resolvem sem depender de timing exato.
async function flushAll(times = 6) {
  for (let i = 0; i < times; i++) {
    await flushPromises()
  }
}

function makeCoverage(i: number, overrides: Partial<CanonicalCoverageItem> = {}): CanonicalCoverageItem {
  return {
    id: `c-${i}`,
    name: `Cobertura ${String(i).padStart(2, '0')}`,
    status: 'Active',
    availability: 'NoActiveLink',
    linked: [],
    ...overrides,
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
    {
      importedCoverageId: 'imp-sombrero',
      insurerId: 'ins-sombrero',
      insurerName: 'Sombrero Seguros S/A',
      insurerTradeName: 'Sombrero',
      modalityName: 'Executante construtor',
      coverageName: 'Multa',
      status: 'Active',
    },
  ],
}

const fianca: CanonicalCoverageItem = {
  id: 'c-fianca',
  name: 'Fiança',
  status: 'Active',
  availability: 'Offered',
  linked: [
    {
      importedCoverageId: 'imp-fianca-axa',
      insurerId: 'ins-axa',
      insurerName: 'AXA Seguros S.A.',
      insurerTradeName: 'AXA',
      modalityName: 'Fiança locatícia',
      coverageName: 'Fiança Judicial',
      status: 'Active',
    },
  ],
}

// RN-108 (casos limite): canônica INATIVADA (availability='Inactivated') já não é oferecida na
// cotação, mesmo tendo um vínculo Ativo — a Inativação vence a ausência de vínculo.
const inactivatedCoverage: CanonicalCoverageItem = {
  id: 'c-inactivated',
  name: 'Cobertura inativada',
  status: 'Inactive',
  availability: 'Inactivated',
  linked: [
    {
      importedCoverageId: 'imp-inactivated-axa',
      insurerId: 'ins-axa',
      insurerName: 'AXA Seguros S.A.',
      insurerTradeName: 'AXA',
      modalityName: 'Fiança locatícia',
      coverageName: 'Fiança Judicial',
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

afterEach(() => {
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  // `forceDesktopViewport` muda `window.innerWidth` e NADA o restaurava — sem isso, a suíte
  // dependia da ordem de execução dos blocos `it()` (m4, code review Task 13).
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: ORIGINAL_INNER_WIDTH })
  window.dispatchEvent(new Event('resize'))
})

describe('RN-108 — os cinco estados do corpo (aba Catálogo)', () => {
  it('carregando: mostra o skeleton antes do mapa responder, e os dados depois', async () => {
    mockSession()
    let resolveMap: (value: AdditionalCoverageMapResponse) => void = () => {}
    const deferred = new Promise<AdditionalCoverageMapResponse>((resolve) => { resolveMap = resolve })
    registerEndpoint('/api/additional-coverage-map', { method: 'GET', handler: () => deferred })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })

    expect(wrapper.find('[data-test="state-loading"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="state-data"]').exists()).toBe(false)

    resolveMap({ coverages: [multas], pending: [] })
    await flushAll()

    expect(wrapper.find('[data-test="state-loading"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="state-data"]').exists()).toBe(true)
  })

  it('erro: mostra o estado de erro com "Tentar novamente", que refaz a carga', async () => {
    mockSession()
    registerEndpoint('/api/additional-coverage-map', {
      method: 'GET',
      handler: () => {
        throw new Error('falha de rede')
      },
    })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    expect(wrapper.find('[data-test="state-error"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Não foi possível carregar o catálogo')

    mockMap({ coverages: [multas], pending: [] })
    const retryButton = wrapper.findAll('button').find(b => b.text().includes('Tentar novamente'))
    await retryButton!.trigger('click')
    await flushAll()

    expect(wrapper.find('[data-test="state-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="state-data"]').exists()).toBe(true)
  })

  it('MINOR (m1): "Tentar novamente" dá feedback — volta ao skeleton e o botão fica :loading', async () => {
    mockSession()
    registerEndpoint('/api/additional-coverage-map', {
      method: 'GET',
      handler: () => {
        throw new Error('falha de rede')
      },
    })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    expect(wrapper.find('[data-test="state-error"]').exists()).toBe(true)

    let resolveRetry: (value: AdditionalCoverageMapResponse) => void = () => {}
    const deferred = new Promise<AdditionalCoverageMapResponse>((resolve) => { resolveRetry = resolve })
    registerEndpoint('/api/additional-coverage-map', { method: 'GET', handler: () => deferred })

    const retryButton = wrapper.findAll('button').find(b => b.text().includes('Tentar novamente'))
    await retryButton!.trigger('click')
    await flushAll()

    // Antes de a chamada resolver: o corpo já não é mais o card de erro parado — volta ao skeleton
    // (feedback real de que algo está acontecendo), e não pula direto pra tabela vazia/com dados.
    expect(wrapper.find('[data-test="state-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="state-loading"]').exists()).toBe(true)

    resolveRetry({ coverages: [multas], pending: [] })
    await flushAll()

    expect(wrapper.find('[data-test="state-loading"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="state-data"]').exists()).toBe(true)
  })

  it('vazio — primeiro uso: catálogo e pendências vazios escondem o card de filtros e mostram o CTA', async () => {
    mockSession()
    mockMap({ coverages: [], pending: [] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    expect(wrapper.find('[data-test="state-empty-first-use"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Você ainda não tem Coberturas Adicionais')
    // O card de filtros (abas/busca/"Filtros avançados") some inteiro — sem ele, não há como abrir
    // o drawer, então o teste bate no botão que o abre, não no componente (que continua montado,
    // só inalcançável, ver `AdditionalCoverageMapFiltersDrawer` sempre presente no template).
    expect(wrapper.find('input[placeholder="Buscar por cobertura, seguradora, modalidade ou nome de origem"]').exists()).toBe(false)
    expect(wrapper.findAll('button').find(b => b.text().includes('Filtros avançados'))).toBeUndefined()
  })

  it('vazio — por filtro: busca sem correspondência cita o termo e "Limpar filtros" volta aos dados', async () => {
    mockSession()
    mockMap({ coverages: [multas], pending: [] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    const search = wrapper.find('input[placeholder="Buscar por cobertura, seguradora, modalidade ou nome de origem"]')
    await search.setValue('zzz-nao-existe')
    await flushAll()

    expect(wrapper.find('[data-test="state-empty-filtered"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('zzz-nao-existe')

    const clearButton = wrapper.findAll('button').find(b => b.text().includes('Limpar filtros'))
    await clearButton!.trigger('click')
    await flushAll()

    expect(wrapper.find('[data-test="state-empty-filtered"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="state-data"]').exists()).toBe(true)
  })

  it('com dados: mostra a CatalogTable e o rodapé de paginação', async () => {
    mockSession()
    mockMap({ coverages: [multas], pending: [] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    expect(wrapper.find('[data-test="state-data"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Multas')
    expect(wrapper.text()).toContain('Exibindo 1–1 de 1')
  })
})

describe('IMPORTANT — catálogo vazio com filtro ativo cai no vazio-por-filtro (não na tabela vazia)', () => {
  it('catálogo vazio, pendências cheias e um filtro aplicado: mostra o vazio-por-filtro com "Limpar filtros"', async () => {
    mockSession()
    mockMap({ coverages: [], pending: [pendingItem] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    // Primeiro uso genuíno: sem filtro, o CTA de primeiro uso aparece.
    expect(wrapper.find('[data-test="state-empty-first-use"]').exists()).toBe(true)

    // A linha de busca some no primeiro uso (item 3) — aplica o filtro direto no drawer, mesmo
    // recurso usado pelos demais testes desta suíte para não depender do teleport/animação dele.
    await wrapper.findComponent(FiltersDrawer).vm.$emit('apply', {
      insurerId: 'ins-inexistente',
      modalityName: null,
      availability: null,
      linkStatus: null,
    })
    await flushAll()

    // Com o filtro aplicado, nem primeiro-uso nem a tabela vazia — o vazio-por-filtro, com o botão
    // de limpar (a tabela crua NUNCA aparece sem esse botão, ver v-else do template).
    expect(wrapper.find('[data-test="state-empty-first-use"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="state-empty-filtered"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="state-data"]').exists()).toBe(false)
    expect(wrapper.findAll('button').find(b => b.text().includes('Limpar filtros'))).toBeDefined()
  })
})

describe('IMPORTANT — o card de filtros some no primeiro uso, mas as abas continuam', () => {
  it('catálogo vazio com 1 pendência: esconde busca/filtros avançados, mantém as abas navegáveis', async () => {
    mockSession()
    mockMap({ coverages: [], pending: [pendingItem] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    expect(wrapper.find('[data-test="state-empty-first-use"]').exists()).toBe(true)

    // Busca e "Filtros avançados" somem...
    expect(wrapper.find('input[placeholder="Buscar por cobertura, seguradora, modalidade ou nome de origem"]').exists()).toBe(false)
    expect(wrapper.findAll('button').find(b => b.text().includes('Filtros avançados'))).toBeUndefined()

    // ...mas as abas continuam, e a aba Pendentes leva ao conteúdo que só ela tem. `[role="tab"]`
    // (não `VTab`) cobre as duas variantes de aba desta página — o `VTabs` sublinhado no desktop e
    // os chips carvão no mobile (handoff §"Mobile") — sem acoplar o teste a qual delas está ativa
    // no viewport padrão do ambiente de teste.
    const tabs = wrapper.findAll('[role="tab"]')
    expect(tabs.some(t => t.text().includes('Catálogo'))).toBe(true)
    const pendingTab = tabs.find(t => t.text().includes('Pendentes'))
    expect(pendingTab).toBeDefined()

    await pendingTab!.trigger('click')
    await flushAll()

    expect(wrapper.text()).toContain('Multa contratual')
  })
})

describe('Trocar de aba, buscar ou aplicar filtro volta a página para 1', () => {
  const manyCoverages = Array.from({ length: 12 }, (_, i) => makeCoverage(i + 1))
  const manyPending = Array.from({ length: 12 }, (_, i) => ({
    ...pendingItem,
    id: `p-${i + 1}`,
    coverageName: `Pendente ${i + 1}`,
  }))

  it('ao buscar', async () => {
    mockSession()
    mockMap({ coverages: manyCoverages, pending: [] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    await wrapper.findComponent(SiPagination).vm.$emit('update:page', 2)
    await flushAll()
    expect(wrapper.text()).toContain('Exibindo 11–12 de 12')

    const search = wrapper.find('input[placeholder="Buscar por cobertura, seguradora, modalidade ou nome de origem"]')
    await search.setValue('Cobertura')
    await flushAll()

    expect(wrapper.text()).toContain('Exibindo 1–10 de 12')
  })

  it('ao trocar de aba', async () => {
    mockSession()
    mockMap({ coverages: manyCoverages, pending: manyPending })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    await wrapper.findComponent(SiPagination).vm.$emit('update:page', 2)
    await flushAll()
    expect(wrapper.text()).toContain('Exibindo 11–12 de 12')

    const pendingTab = wrapper.findAll('[role="tab"]').find(t => t.text().includes('Pendentes'))
    await pendingTab!.trigger('click')
    await flushAll()

    expect(wrapper.text()).toContain('Exibindo 1–10 de 12')
  })

  it('ao aplicar filtro pelo drawer', async () => {
    mockSession()
    mockMap({ coverages: manyCoverages, pending: [] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    await wrapper.findComponent(SiPagination).vm.$emit('update:page', 2)
    await flushAll()
    expect(wrapper.text()).toContain('Exibindo 11–12 de 12')

    // Emite `apply` direto no componente do drawer — evita depender do teleport/animação do
    // `SiNavigationDrawer` só para chegar ao clique do botão (o comportamento do drawer em si já
    // está coberto por `additional-coverage-filters-drawer.nuxt.spec.ts`).
    await wrapper.findComponent(FiltersDrawer).vm.$emit('apply', {
      insurerId: null,
      modalityName: null,
      availability: null,
      linkStatus: null,
    })
    await flushAll()

    expect(wrapper.text()).toContain('Exibindo 1–10 de 12')
  })
})

describe('RN-043 — na aba Pendentes, os recortes "Situação da cobertura"/"Situação do vínculo" somem do drawer', () => {
  it('drawer nasce em mode="catalog" e vira mode="pending" ao trocar de aba', async () => {
    mockSession()
    mockMap({ coverages: [multas], pending: [pendingItem] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    expect(wrapper.findComponent(FiltersDrawer).props('mode')).toBe('catalog')

    const pendingTab = wrapper.findAll('[role="tab"]').find(t => t.text().includes('Pendentes'))
    await pendingTab!.trigger('click')
    await flushAll()

    expect(wrapper.findComponent(FiltersDrawer).props('mode')).toBe('pending')
  })

  it('MINOR (m3): trocar pra Pendentes some com os chips/contagem de availability e linkStatus, que filterPending ignora', async () => {
    mockSession()
    mockMap({ coverages: [multas], pending: [pendingItem] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    // Na aba Catálogo, aplica availability + linkStatus (junto com insurerId, que filterPending
    // TAMBÉM usa) — os três geram chip e entram na contagem.
    await wrapper.findComponent(FiltersDrawer).vm.$emit('apply', {
      insurerId: 'ins-axa',
      modalityName: null,
      availability: 'Offered',
      linkStatus: 'Active',
    })
    await flushAll()

    expect(wrapper.text()).toContain('Oferecida')
    expect(wrapper.text()).toContain('Ativo')
    const filtersButtonBefore = wrapper.findAll('button').find(b => b.text().includes('Filtros avançados'))
    expect(filtersButtonBefore!.text()).toContain('3')

    const pendingTab = wrapper.findAll('[role="tab"]').find(t => t.text().includes('Pendentes'))
    await pendingTab!.trigger('click')
    await flushAll()

    // Na aba Pendentes, o drawer já esconde availability/linkStatus (mode="pending") — os chips e
    // a contagem do badge não podem continuar prometendo um recorte que `filterPending` ignora.
    expect(wrapper.text()).not.toContain('Oferecida')
    expect(wrapper.text()).not.toContain('Ativo')

    const filtersButton = wrapper.findAll('button').find(b => b.text().includes('Filtros avançados'))
    // Só sobra o filtro de Seguradora (que filterPending também respeita) — contagem 1, não 3.
    expect(filtersButton!.text()).toContain('1')
    expect(filtersButton!.text()).not.toContain('3')
  })
})

describe('IMPORTANT — alvo de toque ≥ 44px no mobile: chips de filtro ativo (ADR-017)', () => {
  it('a chip de filtro ativo renderiza dentro do container que o @media de mobile mira', async () => {
    mockSession()
    mockMap({ coverages: [multas], pending: [] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    await wrapper.findComponent(FiltersDrawer).vm.$emit('apply', {
      insurerId: 'ins-axa',
      modalityName: null,
      availability: null,
      linkStatus: null,
    })
    await flushAll()

    // happy-dom não computa `@media`/layout real — a garantia dos 44px em mobile é travada pela
    // CSS `@media (max-width: 1279.98px) { .si-additional-coverages__chips .v-chip {...} }`; este
    // teste trava que o SELETOR bate em um nó real: se a marcação mudar, a CSS de touch-target
    // vira código morto sem que nenhum teste avise (mesmo espírito das suítes de CatalogTable/
    // PendingTable).
    const chip = wrapper.find('.si-additional-coverages__chips .v-chip')
    expect(chip.exists()).toBe(true)

    const clearButton = wrapper.find('.si-additional-coverages__chips .v-btn')
    expect(clearButton.exists()).toBe(true)
    expect(clearButton.text()).toBe('Limpar filtros')
  })
})

describe('RN-046 — Desvincular: isLastActiveLink calculado sobre o mapa NÃO filtrado', () => {
  it('vínculo único ativo (sem filtro): avisa que a cobertura deixa de ser oferecida', async () => {
    forceDesktopViewport()
    mockSession()
    mockMap({ coverages: [fianca], pending: [] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    // A primeira cobertura nasce expandida (CatalogTable, Task 9) — o botão de desvincular já
    // está no DOM sem precisar clicar para abrir a linha.
    const unlinkButton = wrapper.find('[data-test="unlink"]')
    await unlinkButton.trigger('click')
    await flushAll()

    // Escopado ao hint do dialog, não ao `document.body` inteiro: o rodapé do `LinkMatrix`
    // (Task 10) sempre cita "...deixa de ser oferecida..." como explicação geral da RN-046,
    // independente do vínculo — bater no body inteiro daria falso positivo mesmo com a
    // lógica de `isLastActiveLinkOf` quebrada.
    expect(document.body.querySelector('.si-coverage-unlink-dialog__hint')?.textContent)
      .toContain('deixa de ser oferecida')
  })

  it('IMPORTANT: canônica já INATIVADA — desvincular a última Importada Ativa NÃO avisa (RN-108, a Inativação já venceu)', async () => {
    forceDesktopViewport()
    mockSession()
    mockMap({ coverages: [inactivatedCoverage], pending: [] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    const unlinkButton = wrapper.find('[data-test="unlink"]')
    await unlinkButton.trigger('click')
    await flushAll()

    // A canônica já não é oferecida (Inativada) — desvincular a última Importada Ativa não muda
    // nada; o dialog não pode afirmar uma consequência que já aconteceu antes.
    expect(document.body.querySelector('.si-coverage-unlink-dialog__hint')?.textContent)
      .not.toContain('deixa de ser oferecida')
  })

  it('dois vínculos ativos, mas o FILTRO só mostra um: NÃO avisa — a conta é sobre o mapa inteiro', async () => {
    forceDesktopViewport()
    mockSession()
    mockMap({ coverages: [multas], pending: [] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    // Filtra por Sombrero: a matriz expandida passa a mostrar só o vínculo da Sombrero (1 de 2),
    // mas o vínculo da AXA continua Ativo no mapa não filtrado.
    await wrapper.findComponent(FiltersDrawer).vm.$emit('apply', {
      insurerId: 'ins-sombrero',
      modalityName: null,
      availability: null,
      linkStatus: null,
    })
    await flushAll()

    expect(wrapper.text()).toContain('1 de 2 vínculos')

    const unlinkButton = wrapper.find('[data-test="unlink"]')
    await unlinkButton.trigger('click')
    await flushAll()

    expect(document.body.querySelector('.si-coverage-unlink-dialog__hint')?.textContent)
      .not.toContain('deixa de ser oferecida')
    // Confirma que é mesmo o vínculo da Sombrero que está no dialog.
    expect(document.body.querySelector('.si-coverage-unlink-dialog__origin')?.textContent)
      .toContain('Sombrero Seguros S/A')
  })

  it('confirmar desvincula, mostra o toast e recarrega o mapa', async () => {
    forceDesktopViewport()
    mockSession()
    mockMap({ coverages: [fianca], pending: [] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    let unlinkCalled = false
    registerEndpoint('/api/imported-additional-coverages/imp-fianca-axa/unlink', {
      method: 'POST',
      handler: () => {
        unlinkCalled = true
        return { importedCoverageId: 'imp-fianca-axa' }
      },
    })
    mockMap({ coverages: [], pending: [] })

    await wrapper.find('[data-test="unlink"]').trigger('click')
    await flushAll()

    const confirmButton = [...document.body.querySelectorAll('button')].find(b => b.textContent?.includes('Confirmar'))
    confirmButton!.dispatchEvent(new Event('click', { bubbles: true }))
    await flushAll()

    expect(unlinkCalled).toBe(true)
    expect(document.body.textContent).toContain('Fiança Judicial desvinculada de AXA Seguros S.A.')
  })
})

describe('Exportar respeita os filtros aplicados (CSV no grão do vínculo)', () => {
  it('gera o CSV só com os vínculos que sobrevivem ao filtro', async () => {
    mockSession()
    mockMap({ coverages: [multas, fianca], pending: [] })

    let capturedBlob: Blob | null = null
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      capturedBlob = blob as Blob
      return 'blob:mock'
    })
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    await wrapper.findComponent(FiltersDrawer).vm.$emit('apply', {
      insurerId: 'ins-sombrero',
      modalityName: null,
      availability: null,
      linkStatus: null,
    })
    await flushAll()

    const exportButton = wrapper.findAll('button').find(b => b.text().includes('Exportar'))
    await exportButton!.trigger('click')

    expect(capturedBlob).not.toBeNull()
    const csv = await capturedBlob!.text()
    expect(csv).toContain('Sombrero Seguros S/A')
    expect(csv).not.toContain('AXA Seguros S.A.')
    expect(csv).not.toContain('Fiança Judicial')
  })

  it('MINOR (m2): sai com BOM UTF-8 — sem ele, o Excel pt-BR corrompe acentos com separador ";"', async () => {
    mockSession()
    mockMap({ coverages: [fianca], pending: [] })

    let capturedBlob: Blob | null = null
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      capturedBlob = blob as Blob
      return 'blob:mock'
    })
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    const exportButton = wrapper.findAll('button').find(b => b.text().includes('Exportar'))
    await exportButton!.trigger('click')

    expect(capturedBlob).not.toBeNull()
    const csv = await capturedBlob!.text()
    expect(csv.charCodeAt(0)).toBe(0xFEFF)
    expect(csv).toContain('Fiança Judicial')
  })
})

describe('RN-042/RN-045 — Atualizar dispara a importação e recarrega', () => {
  it('estado de carregamento honesto no botão, e recarrega o mapa ao concluir sem falhas', async () => {
    mockSession()
    mockMap({ coverages: [], pending: [] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    let resolveImport: (value: unknown) => void = () => {}
    const deferred = new Promise((resolve) => { resolveImport = resolve })
    registerEndpoint('/api/additional-coverage-imports/run', { method: 'POST', handler: () => deferred })
    mockMap({ coverages: [multas], pending: [] })

    const updateButton = wrapper.findAll('button').find(b => b.text().includes('Atualizar'))
    await updateButton!.trigger('click')
    await flushAll()

    expect(updateButton!.classes()).toContain('v-btn--loading')

    resolveImport({ modalitiesProcessed: 3, modalitiesSucceeded: 3, modalitiesFailed: 0, failures: [] })
    await flushAll()

    expect(wrapper.text()).toContain('Multas')
    expect(document.body.textContent).toContain('Importação concluída.')
  })

  it('falha parcial (RN-045) vira aviso, sem derrubar a tela para o estado de erro', async () => {
    mockSession()
    mockMap({ coverages: [multas], pending: [] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    registerEndpoint('/api/additional-coverage-imports/run', {
      method: 'POST',
      handler: () => ({
        modalitiesProcessed: 5,
        modalitiesSucceeded: 4,
        modalitiesFailed: 1,
        failures: ['Sombrero Seguros S/A — Executante construtor: tempo de resposta excedido'],
      }),
    })

    const updateButton = wrapper.findAll('button').find(b => b.text().includes('Atualizar'))
    await updateButton!.trigger('click')
    await flushAll()

    // Falha parcial não é o estado de erro do corpo (a tela continua mostrando o catálogo).
    expect(wrapper.find('[data-test="state-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="state-data"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('1 falha')
    expect(wrapper.text()).toContain('tempo de resposta excedido')
  })
})

describe('IMPORTANT 1 (code review final) — aba Pendentes: vazio de sucesso × vazio por filtro', () => {
  it('filtra por uma Seguradora sem pendências: mostra o vazio POR FILTRO, não "Nada pendente de mapeamento"', async () => {
    mockSession()
    mockMap({ coverages: [multas], pending: [pendingItem] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    const pendingTab = wrapper.findAll('[role="tab"]').find(t => t.text().includes('Pendentes'))
    await pendingTab!.trigger('click')
    await flushAll()

    expect(wrapper.text()).toContain('Multa contratual')

    // Filtra por uma Seguradora que não tem NENHUMA pendência (a única pendência é da AXA) — a
    // fila real (pending.value) continua com 1 item, só o RECORTE da tela é que fica vazio.
    await wrapper.findComponent(FiltersDrawer).vm.$emit('apply', {
      insurerId: 'ins-sombrero',
      modalityName: null,
      availability: null,
      linkStatus: null,
    })
    await flushAll()

    // A mentira que o Important 1 corrige: sem a correção, isto mostraria o vazio de SUCESSO
    // ("Nada pendente de mapeamento") mesmo com a fila cheia atrás do filtro.
    expect(wrapper.text()).not.toContain('Nada pendente de mapeamento')
    expect(wrapper.text()).toContain('Nenhuma pendência encontrada')

    const clearButton = wrapper.findAll('button').find(b => b.text().includes('Limpar filtros'))
    expect(clearButton).toBeDefined()
    await clearButton!.trigger('click')
    await flushAll()

    // Limpar o filtro (pelo botão do próprio vazio-por-filtro) devolve a pendência real.
    expect(wrapper.text()).toContain('Multa contratual')
  })

  it('sem filtro algum e fila vazia, continua mostrando o vazio de SUCESSO', async () => {
    mockSession()
    mockMap({ coverages: [multas], pending: [] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    const pendingTab = wrapper.findAll('[role="tab"]').find(t => t.text().includes('Pendentes'))
    await pendingTab!.trigger('click')
    await flushAll()

    expect(wrapper.text()).toContain('Nada pendente de mapeamento')
  })

  it('MINOR (m2): um filtro de availability/linkStatus sozinho (que filterPending ignora) NÃO conta como filtro ativo pra aba Pendentes', async () => {
    mockSession()
    mockMap({ coverages: [multas], pending: [pendingItem] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    await wrapper.findComponent(FiltersDrawer).vm.$emit('apply', {
      insurerId: null,
      modalityName: null,
      availability: 'Offered',
      linkStatus: null,
    })
    await flushAll()

    const pendingTab = wrapper.findAll('[role="tab"]').find(t => t.text().includes('Pendentes'))
    await pendingTab!.trigger('click')
    await flushAll()

    // `filterPending` ignora availability — a pendência continua aparecendo, e o vazio (se a
    // fila estivesse vazia) teria que ser o de sucesso, não o de filtro.
    expect(wrapper.text()).toContain('Multa contratual')
    expect(wrapper.text()).not.toContain('Nenhuma pendência encontrada')
  })
})

describe('IMPORTANT 4 (code review final) — o rodapé da fila conta o TOTAL filtrado, não a página', () => {
  it('25 pendências, página com 10: o rodapé cita 25, não 10', async () => {
    mockSession()
    const manyPending = Array.from({ length: 25 }, (_, i) => ({
      ...pendingItem,
      id: `p-${i + 1}`,
      coverageName: `Pendente ${i + 1}`,
    }))
    mockMap({ coverages: [], pending: manyPending })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    const pendingTab = wrapper.findAll('[role="tab"]').find(t => t.text().includes('Pendentes'))
    await pendingTab!.trigger('click')
    await flushAll()

    expect(wrapper.text()).toContain('Exibindo 1–10 de 25')
    // A mentira que o Important 4 corrige: sem a correção, o rodapé de cima citaria a fatia
    // paginada ("10 coberturas..."), não a fila inteira.
    expect(wrapper.text()).toContain('25 coberturas importadas pendentes')
    expect(wrapper.text()).not.toContain('10 coberturas importadas pendentes')
  })
})

describe('MINOR (m3, code review final) — Exportar não gera CSV de pendências', () => {
  it('desabilita "Exportar" na aba Pendentes, com rótulo honesto', async () => {
    mockSession()
    mockMap({ coverages: [multas], pending: [pendingItem] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    const exportButtonCatalog = wrapper.findAll('button').find(b => b.text().includes('Exportar'))
    expect(exportButtonCatalog!.attributes('disabled')).toBeUndefined()

    const pendingTab = wrapper.findAll('[role="tab"]').find(t => t.text().includes('Pendentes'))
    await pendingTab!.trigger('click')
    await flushAll()

    const exportButtonPending = wrapper.findAll('button').find(b => b.text().includes('Exportar'))
    expect(exportButtonPending!.attributes('disabled')).toBeDefined()
    expect(exportButtonPending!.attributes('title')).toBeTruthy()
  })
})

describe('MINOR (m2, code review final) — `filtered` do CatalogTable/LinkMatrix exclui o filtro de disponibilidade', () => {
  it('filtrar só por disponibilidade não vira "de N no total" — não é um recorte de VÍNCULO', async () => {
    forceDesktopViewport()
    mockSession()
    mockMap({ coverages: [multas], pending: [] })

    const wrapper = await mountSuspended(PageHarness, { route: '/coberturas-adicionais', attachTo: document.body })
    await flushAll()

    // `multas` tem 2 vínculos, ambos Ativos — sem filtro, o subtítulo é "nenhum inativo".
    expect(wrapper.text()).toContain('nenhum inativo')

    await wrapper.findComponent(FiltersDrawer).vm.$emit('apply', {
      insurerId: null,
      modalityName: null,
      availability: 'Offered',
      linkStatus: null,
    })
    await flushAll()

    // A mentira que o m2 corrige: sem a correção, um filtro que não esconde vínculo nenhum já
    // faria o painel afirmar "de 2 no total" — como se o filtro tivesse recortado vínculos.
    expect(wrapper.text()).toContain('nenhum inativo')
    expect(wrapper.text()).not.toContain('no total')
  })
})
