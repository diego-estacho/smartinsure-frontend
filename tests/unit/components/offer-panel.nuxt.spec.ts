// @vitest-environment nuxt
import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import OfferPanel from '~/components/modalityMap/OfferPanel.vue'
import type { MapRowChild } from '~/composables/useModalityMapCuration'

/**
 * `useDisplay()` deriva `mobile` de `window.innerWidth` (mesma nota em
 * `catalog-table.nuxt.spec.ts`) — o ambiente de teste nasce em 1024, já abaixo do breakpoint `lg`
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

type OfferPanelProps = {
  items: MapRowChild[]
  note: string
  columnCount: number
  nameColumn: number
  branchesColumn: number
  emptyText: string
  headers: [string, string]
}

const NOTE = 'Os ramos aceitos vêm das Modalidades Importadas Ativas e não Ignoradas de cada Seguradora.'
const EMPTY_TEXT = 'Nenhuma Seguradora oferta esta Modalidade hoje.'
const HEADERS: [string, string] = ['Seguradora', 'Ramos aceitos']

// Grade do modo Modalidade (handoff): 6 colunas, nome na 2 e ramos na 4 — números arbitrários do
// ponto de vista deste componente, ele só precisa honrá-los.
const COLUMN_COUNT = 6
const NAME_COLUMN = 2
const BRANCHES_COLUMN = 4

const items: MapRowChild[] = [
  { id: '1', name: 'Essor Seguros S.A.', branches: ['Private', 'Public'] },
]

function baseProps(overrides: Partial<OfferPanelProps> = {}): OfferPanelProps {
  return {
    items,
    note: NOTE,
    columnCount: COLUMN_COUNT,
    nameColumn: NAME_COLUMN,
    branchesColumn: BRANCHES_COLUMN,
    emptyText: EMPTY_TEXT,
    headers: HEADERS,
    ...overrides,
  }
}

/**
 * O painel emite `<tr>` reais no desktop — o teste precisa montá-lo dentro de um
 * `<table><tbody>` real para refletir o contexto de uso de verdade (o slot `#expanded-row` do
 * `VDataTable` que o `ModalityTable` usa), não um `<div>` qualquer que mascararia a posição real
 * da `<td>`.
 */
function mountInTable(props: OfferPanelProps) {
  return mountSuspended(defineComponent({
    setup() {
      return () => h('table', [h('tbody', [h(OfferPanel, props)])])
    },
  }))
}

describe('RN-109 — painel de ofertas do Mapa de Modalidades (v2, genérico)', () => {
  it('desktop: a célula do nome cai exatamente na posição de nameColumn dentro da <tr>, o resto vazio', async () => {
    forceDesktopViewport()
    const wrapper = await mountInTable(baseProps())

    const row = wrapper.findAll('.si-offer-panel__row')[0]!
    const cells = row.findAll('td')

    expect(cells).toHaveLength(COLUMN_COUNT)
    expect(cells[NAME_COLUMN]!.text()).toBe('Essor Seguros S.A.')
    // Nenhuma outra coluna carrega o nome — não é "existe uma td com o nome", é a POSIÇÃO real.
    cells.forEach((cell, index) => {
      if (index === NAME_COLUMN || index === BRANCHES_COLUMN) return
      expect(cell.text()).toBe('')
    })
  })

  it('desktop: os chips de ramo caem exatamente na posição de branchesColumn dentro da <tr>', async () => {
    forceDesktopViewport()
    const wrapper = await mountInTable(baseProps())

    const row = wrapper.findAll('.si-offer-panel__row')[0]!
    const cells = row.findAll('td')

    expect(cells[BRANCHES_COLUMN]!.find('.si-branch-chips').exists()).toBe(true)
    expect(cells[BRANCHES_COLUMN]!.findAll('.si-chip')).toHaveLength(2)
    // A célula do nome não carrega chip nenhum.
    expect(cells[NAME_COLUMN]!.find('.si-branch-chips').exists()).toBe(false)
  })

  it('desktop: cada <tr> de item tem exatamente columnCount células, mesmo com vários itens', async () => {
    forceDesktopViewport()
    const many: MapRowChild[] = [
      { id: '1', name: 'Essor Seguros S.A.', branches: ['Private'] },
      { id: '2', name: 'Excelsior Seguros S.A.', branches: ['Public'] },
    ]
    const wrapper = await mountInTable(baseProps({ items: many }))

    const rows = wrapper.findAll('.si-offer-panel__row')
    expect(rows).toHaveLength(2)
    rows.forEach((row) => {
      expect(row.findAll('td')).toHaveLength(COLUMN_COUNT)
    })
  })

  it('desktop: os rótulos de headers caem nas mesmas colunas de nome e ramos', async () => {
    forceDesktopViewport()
    const wrapper = await mountInTable(baseProps())

    const headRow = wrapper.find('.si-offer-panel__head-row')
    const cells = headRow.findAll('td')

    expect(cells).toHaveLength(COLUMN_COUNT)
    expect(cells[NAME_COLUMN]!.text()).toBe(HEADERS[0])
    expect(cells[BRANCHES_COLUMN]!.text()).toBe(HEADERS[1])
    cells.forEach((cell, index) => {
      if (index === NAME_COLUMN || index === BRANCHES_COLUMN) return
      expect(cell.text()).toBe('')
    })
  })

  it('desktop: com items vazio, aparece o emptyText numa linha própria', async () => {
    forceDesktopViewport()
    const wrapper = await mountInTable(baseProps({ items: [] }))

    expect(wrapper.text()).toContain(EMPTY_TEXT)
    expect(wrapper.findAll('.si-offer-panel__row')).toHaveLength(0)
  })

  it('a nota de rodapé aparece', async () => {
    forceDesktopViewport()
    const wrapper = await mountInTable(baseProps())

    expect(wrapper.text()).toContain(NOTE)
  })

  it('não pinta o chip de ramo com a cor de status positivo (verde)', async () => {
    forceDesktopViewport()
    const wrapper = await mountInTable(baseProps())

    const chips = wrapper.findAll('.si-chip')
    expect(chips).toHaveLength(2)
    for (const chip of chips) {
      expect(chip.classes()).not.toContain('text-primary')
      expect(chip.classes()).not.toContain('text-success')
    }
    expect(chips[0]!.classes()).toContain('text-secondary')
    expect(chips[1]!.classes()).toContain('text-info')
  })

  it('mobile: o layout empilha (nome em cima, chips embaixo) e não usa <td>', async () => {
    forceMobileViewport()
    const wrapper = await mountInTable(baseProps())

    expect(wrapper.findAll('td')).toHaveLength(0)
    expect(wrapper.findAll('tr')).toHaveLength(0)

    const text = wrapper.text()
    expect(text).toContain('Essor Seguros S.A.')
    expect(text).toContain('Setor Privado')
    expect(text).toContain('Setor Público')
    expect(text).toContain(NOTE)
  })

  it('mobile: com items vazio, aparece o emptyText', async () => {
    forceMobileViewport()
    const wrapper = await mountInTable(baseProps({ items: [] }))

    expect(wrapper.text()).toContain(EMPTY_TEXT)
    expect(wrapper.findAll('td')).toHaveLength(0)
  })
})
