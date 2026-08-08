// @vitest-environment nuxt
import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { DOMWrapper } from '@vue/test-utils'
import CatalogTable from '~/components/additionalCoverageMap/CatalogTable.vue'

/**
 * O conteúdo do `SiMenu` (VMenu → VOverlay) é montado sob demanda e Teleportado para
 * `document.body`, fora da subárvore da própria tabela — `wrapper.find`/`findAll` (baseados na
 * árvore de vnodes do componente montado) não o alcançam, mesmo depois de aberto. Consultamos o
 * `document` real diretamente (com `DOMWrapper` do Vue Test Utils para manter `.trigger()`).
 */
function findInDocument(selector: string) {
  return [...document.querySelectorAll(selector)].map(el => new DOMWrapper(el))
}

/**
 * `useDisplay()` deriva `mobile` de `window.innerWidth` (ver a mesma nota em
 * `link-matrix.nuxt.spec.ts`) — o ambiente de teste nasce em 1024, já abaixo do breakpoint `lg`
 * (1280), então os testes de desktop forçam a largura explicitamente, sem confiar na ordem de
 * execução dos blocos `it()`.
 */
function forceDesktopViewport() {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 })
  window.dispatchEvent(new Event('resize'))
}
function forceMobileViewport() {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
  window.dispatchEvent(new Event('resize'))
}

const coverageA = {
  id: 'c-1',
  name: 'Multas',
  status: 'Active',
  availability: 'Offered',
  linked: [
    {
      importedCoverageId: 'l-1',
      insurerId: 'i-1',
      insurerName: 'AXA Seguros S.A.',
      insurerTradeName: 'AXA',
      modalityName: 'Executante construtor',
      coverageName: 'Multas e penalidades',
      status: 'Active',
    },
    {
      importedCoverageId: 'l-2',
      insurerId: 'i-2',
      insurerName: 'Sombrero Seguros S/A',
      insurerTradeName: 'Sombrero',
      modalityName: 'Executante construtor',
      coverageName: 'Multa',
      status: 'Inactive',
    },
  ],
}

const coverageB = {
  id: 'c-2',
  name: 'Danos morais',
  status: 'Active',
  availability: 'NoActiveLink',
  linked: [],
}

function coverageWithInsurers(count: number) {
  return {
    id: 'c-many',
    name: 'Cobertura com muitas Seguradoras',
    status: 'Active',
    availability: 'Offered',
    linked: Array.from({ length: count }, (_, index) => ({
      importedCoverageId: `l-${index}`,
      insurerId: `i-${index}`,
      insurerName: `Seguradora ${index}`,
      insurerTradeName: `SEG${index}`,
      modalityName: 'Modalidade X',
      coverageName: 'Origem X',
      status: 'Active',
    })),
  }
}

describe('RN-108 CatalogTable — catálogo de Coberturas Adicionais em linha expansível', () => {
  it('abre a primeira cobertura na entrada', async () => {
    forceDesktopViewport()
    const wrapper = await mountSuspended(CatalogTable, {
      props: {
        coverages: [coverageA, coverageB],
        totalLinksByCoverage: { 'c-1': 2, 'c-2': 0 },
        filtered: false,
      },
    })

    const rows = wrapper.findAll('tr[aria-expanded]')
    expect(rows).toHaveLength(2)
    expect(rows[0]?.attributes('aria-expanded')).toBe('true')
    expect(rows[1]?.attributes('aria-expanded')).toBe('false')
  })

  it('alterna aria-expanded ao clicar na linha', async () => {
    forceDesktopViewport()
    const wrapper = await mountSuspended(CatalogTable, {
      props: {
        coverages: [coverageA, coverageB],
        totalLinksByCoverage: { 'c-1': 2, 'c-2': 0 },
        filtered: false,
      },
    })

    expect(wrapper.findAll('tr[aria-expanded]')[1]?.attributes('aria-expanded')).toBe('false')

    await wrapper.findAll('tr[aria-expanded]')[1]!.trigger('click')

    expect(wrapper.findAll('tr[aria-expanded]')[1]?.attributes('aria-expanded')).toBe('true')

    // Clicar de novo recolhe — a linha inteira é o botão, nos dois sentidos.
    await wrapper.findAll('tr[aria-expanded]')[1]!.trigger('click')

    expect(wrapper.findAll('tr[aria-expanded]')[1]?.attributes('aria-expanded')).toBe('false')
  })

  it('limita os chips de sigla de Seguradora a 4, com +N para o restante', async () => {
    forceDesktopViewport()
    const many = coverageWithInsurers(6)
    const wrapper = await mountSuspended(CatalogTable, {
      props: {
        coverages: [many],
        totalLinksByCoverage: { 'c-many': 6 },
        filtered: false,
      },
    })

    const chipsCell = wrapper.find('.si-catalog-table__insurer-chips')
    const chips = chipsCell.findAll('.si-chip')
    // 4 chips de sigla (SEG0..SEG3) + a chip "+2" do restante — a coluna da LINHA fechada, não
    // o painel expandido (que lista todas as Seguradoras sem limite).
    expect(chips).toHaveLength(5)
    expect(chipsCell.text()).toContain('+2')
    expect(chipsCell.text()).toContain('SEG0')
    expect(chipsCell.text()).not.toContain('SEG4')
  })

  it('mostra o subtítulo de vínculos inativos, e "nenhum inativo" quando não há', async () => {
    forceDesktopViewport()
    const onlyActive = { ...coverageA, id: 'c-3', linked: [coverageA.linked[0]!] }

    const withInactive = await mountSuspended(CatalogTable, {
      props: { coverages: [coverageA], totalLinksByCoverage: { 'c-1': 2 }, filtered: false },
    })
    expect(withInactive.text()).toContain('1 inativo')

    const withoutInactive = await mountSuspended(CatalogTable, {
      props: { coverages: [onlyActive], totalLinksByCoverage: { 'c-3': 1 }, filtered: false },
    })
    expect(withoutInactive.text()).toContain('nenhum inativo')
  })

  it('com filtro ativo, o subtítulo vira "de N no total"', async () => {
    forceDesktopViewport()
    const wrapper = await mountSuspended(CatalogTable, {
      props: { coverages: [coverageA], totalLinksByCoverage: { 'c-1': 5 }, filtered: true },
    })

    expect(wrapper.text()).toContain('de 5 no total')
    expect(wrapper.text()).not.toContain('1 inativo')
  })

  it('o menu de curadoria emite edit/changeStatus sem expandir a linha', async () => {
    forceDesktopViewport()
    const wrapper = await mountSuspended(CatalogTable, {
      props: {
        coverages: [coverageA, coverageB],
        totalLinksByCoverage: { 'c-1': 2, 'c-2': 0 },
        filtered: false,
      },
    })

    // coverageB é a segunda linha, começa fechada.
    expect(wrapper.findAll('tr[aria-expanded]')[1]?.attributes('aria-expanded')).toBe('false')

    const activators = wrapper.findAll('[data-test="row-menu-activator"]')
    await activators[1]!.trigger('click')
    await nextTick()

    const editItems = findInDocument('[data-test="menu-edit"]')
    expect(editItems).toHaveLength(1)
    await editItems[0]!.trigger('click')

    expect(wrapper.emitted('edit')?.[0]).toEqual([coverageB])
    // a linha continua fechada — o clique no menu não propagou pro expand da linha.
    expect(wrapper.findAll('tr[aria-expanded]')[1]?.attributes('aria-expanded')).toBe('false')

    await wrapper.findAll('[data-test="row-menu-activator"]')[1]!.trigger('click')
    await nextTick()

    const statusItems = findInDocument('[data-test="menu-status"]')
    expect(statusItems).toHaveLength(1)
    await statusItems[0]!.trigger('click')

    expect(wrapper.emitted('changeStatus')?.[0]).toEqual([coverageB])
    expect(wrapper.findAll('tr[aria-expanded]')[1]?.attributes('aria-expanded')).toBe('false')
  })

  it('mobile: cards em vez de tabela, com o próprio botão de expandir', async () => {
    forceMobileViewport()
    const wrapper = await mountSuspended(CatalogTable, {
      props: {
        coverages: [coverageA],
        totalLinksByCoverage: { 'c-1': 2 },
        filtered: false,
      },
    })

    expect(wrapper.find('.si-catalog-cards').exists()).toBe(true)
    expect(wrapper.find('table').exists()).toBe(false)

    const toggle = wrapper.find('[data-test="mobile-toggle"]')
    expect(toggle.attributes('aria-expanded')).toBe('true')

    await toggle.trigger('click')
    expect(wrapper.find('[data-test="mobile-toggle"]').attributes('aria-expanded')).toBe('false')
  })

  it('CRITICAL: com mais de 10 coberturas, renderiza todas as linhas sem o rodapé default do VDataTable', async () => {
    forceDesktopViewport()
    const many = Array.from({ length: 25 }, (_, i) => ({
      id: `c-${i}`,
      name: `Cobertura ${i}`,
      status: 'Active',
      availability: 'NoActiveLink',
      linked: [],
    }))
    const wrapper = await mountSuspended(CatalogTable, {
      props: {
        coverages: many,
        totalLinksByCoverage: Object.fromEntries(many.map(c => [c.id, 0])),
        filtered: false,
      },
    })

    // A página já pagina e passa só a fatia — o VDataTable não pode paginar de novo nem desenhar
    // o próprio rodapé (default `itemsPerPage` é 10 e desenharia uma segunda paginação). Conta por
    // `tr[aria-expanded]` (só as linhas de dado, não a linha expandida extra da primeira cobertura).
    expect(wrapper.findAll('tr[aria-expanded]')).toHaveLength(25)
    expect(wrapper.find('.v-data-table-footer').exists()).toBe(false)
  })

  it('mobile: o botão "Expandir todas/Recolher todas" atinge o alvo de toque mínimo de 44px (ADR-017)', async () => {
    forceMobileViewport()
    const wrapper = await mountSuspended(CatalogTable, {
      props: {
        coverages: [coverageA, coverageB],
        totalLinksByCoverage: { 'c-1': 2, 'c-2': 0 },
        filtered: false,
      },
    })

    // happy-dom não faz layout (sem `getBoundingClientRect`/altura computada real), então a
    // garantia dos 44px é travada por CLASSE — a mesma que aplica `min-block-size: 44px` no CSS
    // scoped (padrão já usado em `.si-catalog-cards__curation > *` e em
    // `.si-link-matrix__unlink--mobile`) — não por medição.
    const toggleAll = wrapper.find('.v-btn[data-test="toggle-all"]')
    expect(toggleAll.exists()).toBe(true)
    expect(toggleAll.classes()).toContain('si-catalog-cards__toggle-all')
  })

  it('a tabela não tem hover — o painel expandido é uma <tr> e o realce nivelaria grupo e linha', async () => {
    forceDesktopViewport()
    const wrapper = await mountSuspended(CatalogTable, {
      props: {
        coverages: [coverageA, coverageB],
        totalLinksByCoverage: { 'c-1': 2, 'c-2': 0 },
        filtered: false,
      },
    })

    // O Vuetify marca a tabela com `v-table--hover` quando `hover` está ligado, e é essa classe que
    // habilita o `tr:hover`. Como o painel de vínculos é renderizado como mais uma `<tr>`, o realce
    // pegava a matriz inteira e igualava o cabeçalho de grupo (a Seguradora) às linhas de
    // modalidade — a distinção que o painel existe para mostrar. O protótipo também não tem hover.
    expect(wrapper.find('.si-catalog-table__table').classes()).not.toContain('v-table--hover')
  })
})
