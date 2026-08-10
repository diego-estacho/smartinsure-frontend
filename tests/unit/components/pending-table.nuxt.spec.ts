// @vitest-environment nuxt
import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import PendingTable from '~/components/additionalCoverageMap/PendingTable.vue'
import type { PendingCoverageItem } from '~/composables/useAdditionalCoverageMap'

/**
 * `useDisplay()` do Vuetify deriva `mobile` de `window.innerWidth` contra o breakpoint padrão
 * (`lg` = 1280) — o ambiente de teste nasce em 1024 (já mobile por padrão). `window.innerWidth`
 * vaza entre blocos `it()` neste ambiente, então todo teste que depende de um lado força o
 * próprio viewport (padrão de `link-matrix.nuxt.spec.ts`).
 */
function forceDesktopViewport() {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 })
  window.dispatchEvent(new Event('resize'))
}
function forceMobileViewport() {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
  window.dispatchEvent(new Event('resize'))
}

const items: PendingCoverageItem[] = [
  {
    id: 'p-1',
    importedModalityId: 'm-1',
    insurerId: 'i-1',
    insurerName: 'AXA Seguros S.A.',
    insurerTradeName: 'AXA',
    modalityName: 'Executante construtor',
    coverageName: 'Multas e penalidades',
    importedAt: '2026-07-15T10:45:00Z',
  },
  {
    id: 'p-2',
    importedModalityId: 'm-2',
    insurerId: 'i-2',
    insurerName: 'Sombrero Seguros S/A',
    insurerTradeName: 'Sombrero',
    modalityName: 'Judicial',
    coverageName: 'Multa contratual',
    importedAt: '2026-01-02T00:00:00Z',
  },
]

describe('RN-043 — fila de pendências de mapeamento', () => {
  it('formata "Importada em" em pt-BR', async () => {
    const wrapper = await mountSuspended(PendingTable, {
      props: { items },
    })

    expect(wrapper.text()).toContain('15/07/2026')
    expect(wrapper.text()).toContain('02/01/2026')
  })

  it('vazio é de SUCESSO — sem botão de ação (CTA)', async () => {
    const wrapper = await mountSuspended(PendingTable, {
      props: { items: [] },
    })

    expect(wrapper.text()).toContain('Nada pendente de mapeamento')
    expect(wrapper.find('.si-empty-state__action').exists()).toBe(false)
    expect(wrapper.find('button').exists()).toBe(false)
  })

  it('emite link com o item clicado', async () => {
    const wrapper = await mountSuspended(PendingTable, {
      props: { items },
    })

    await wrapper.findAll('[data-test="pending-link"]')[0]!.trigger('click')

    expect(wrapper.emitted('link')?.[0]?.[0]).toMatchObject({ id: 'p-1' })
  })

  it('emite ignore com o item clicado', async () => {
    const wrapper = await mountSuspended(PendingTable, {
      props: { items },
    })

    await wrapper.findAll('[data-test="pending-ignore"]')[1]!.trigger('click')

    expect(wrapper.emitted('ignore')?.[0]?.[0]).toMatchObject({ id: 'p-2' })
  })

  it('desktop: cobertura de origem aparece em chip âmbar (família Atenção)', async () => {
    forceDesktopViewport()
    const wrapper = await mountSuspended(PendingTable, {
      props: { items },
    })

    const chip = wrapper.find('.v-chip')
    expect(chip.exists()).toBe(true)
    expect(chip.text()).toBe('Multas e penalidades')
  })

  it('rodapé: contagem + orientação de resolução', async () => {
    const wrapper = await mountSuspended(PendingTable, {
      props: { items },
    })

    expect(wrapper.text()).toContain('2 coberturas importadas pendentes')
    expect(wrapper.text()).toContain('Resolva cada item vinculando a uma cobertura do catálogo ou ignorando.')
  })

  it('rodapé: singular quando há só uma pendência', async () => {
    const wrapper = await mountSuspended(PendingTable, {
      props: { items: [items[0]!] },
    })

    expect(wrapper.text()).toContain('1 cobertura importada pendente')
  })

  it('mobile: cards com os dois botões lado a lado, alvo de toque ≥ 44px (ADR-017)', async () => {
    forceMobileViewport()
    const wrapper = await mountSuspended(PendingTable, {
      props: { items },
    })

    expect(wrapper.find('.si-pending-cards').exists()).toBe(true)
    expect(wrapper.find('table').exists()).toBe(false)

    // happy-dom não calcula layout real (sem `getBoundingClientRect`) — a garantia dos 44px é
    // travada por CLASSE (a mesma que aplica `min-block-size: 44px` no CSS scoped, padrão já
    // usado em `.si-catalog-cards__curation > *` e em `.si-link-matrix__unlink--mobile`), não
    // por medição.
    const link = wrapper.findAll('[data-test="pending-link"]')[0]!
    const ignore = wrapper.findAll('[data-test="pending-ignore"]')[0]!
    expect(link.classes()).toContain('si-pending-cards__action')
    expect(ignore.classes()).toContain('si-pending-cards__action')
  })

  it('mobile: mostra o mesmo vazio de sucesso', async () => {
    forceMobileViewport()
    const wrapper = await mountSuspended(PendingTable, {
      props: { items: [] },
    })

    expect(wrapper.text()).toContain('Nada pendente de mapeamento')
    expect(wrapper.find('.si-empty-state__action').exists()).toBe(false)
  })

  it('CRITICAL: com mais de 10 pendências, renderiza todas as linhas sem o rodapé default do VDataTable', async () => {
    forceDesktopViewport()
    const many: PendingCoverageItem[] = Array.from({ length: 25 }, (_, i) => ({
      id: `p-${i}`,
      importedModalityId: `m-${i}`,
      insurerId: `i-${i}`,
      insurerName: `Seguradora ${i}`,
      insurerTradeName: `SEG${i}`,
      modalityName: 'Modalidade X',
      coverageName: `Origem ${i}`,
      importedAt: '2026-01-01T00:00:00Z',
    }))

    const wrapper = await mountSuspended(PendingTable, {
      props: { items: many },
    })

    expect(wrapper.findAll('tbody > tr')).toHaveLength(25)
    expect(wrapper.find('.v-data-table-footer').exists()).toBe(false)
  })

  it('desabilita as ações quando busy', async () => {
    forceDesktopViewport()
    const wrapper = await mountSuspended(PendingTable, {
      props: { items, busy: true },
    })

    expect(wrapper.findAll('[data-test="pending-link"]')[0]!.attributes('disabled')).toBeDefined()
    expect(wrapper.findAll('[data-test="pending-ignore"]')[0]!.attributes('disabled')).toBeDefined()
  })
})

describe('IMPORTANT 1 (code review final) — vazio de sucesso × vazio por filtro', () => {
  it('desktop: com filtered=true e fila vazia, mostra o vazio POR FILTRO, não o de sucesso', async () => {
    forceDesktopViewport()
    const wrapper = await mountSuspended(PendingTable, {
      props: { items: [], filtered: true },
    })

    expect(wrapper.find('[data-test="pending-empty-filtered"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="pending-empty-success"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Nada pendente de mapeamento')
    expect(wrapper.text()).toContain('Nenhuma pendência encontrada')
    expect(wrapper.find('button').exists()).toBe(true)
  })

  it('mobile: com filtered=true e fila vazia, mostra o vazio POR FILTRO, não o de sucesso', async () => {
    forceMobileViewport()
    const wrapper = await mountSuspended(PendingTable, {
      props: { items: [], filtered: true },
    })

    expect(wrapper.find('[data-test="pending-empty-filtered"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="pending-empty-success"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Nada pendente de mapeamento')
  })

  it('sem filtro (filtered=false, padrão) e fila vazia, continua mostrando o vazio de SUCESSO', async () => {
    forceDesktopViewport()
    const wrapper = await mountSuspended(PendingTable, {
      props: { items: [] },
    })

    expect(wrapper.find('[data-test="pending-empty-success"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="pending-empty-filtered"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Nada pendente de mapeamento')
  })

  it('"Limpar filtros" do vazio por filtro emite clearFilters', async () => {
    forceDesktopViewport()
    const wrapper = await mountSuspended(PendingTable, {
      props: { items: [], filtered: true },
    })

    await wrapper.find('[data-test="pending-empty-filtered"] button').trigger('click')

    expect(wrapper.emitted('clearFilters')).toHaveLength(1)
  })
})

describe('IMPORTANT 4 (code review final) — o rodapé conta a FILA (filtrada), não a página', () => {
  it('com 25 pendências na fila e só 10 na página atual, o rodapé cita 25, não 10', async () => {
    forceDesktopViewport()
    const page = Array.from({ length: 10 }, (_, i) => ({
      id: `p-${i}`,
      importedModalityId: `m-${i}`,
      insurerId: `i-${i}`,
      insurerName: `Seguradora ${i}`,
      insurerTradeName: `SEG${i}`,
      modalityName: 'Modalidade X',
      coverageName: `Origem ${i}`,
      importedAt: '2026-01-01T00:00:00Z',
    }))

    const wrapper = await mountSuspended(PendingTable, {
      props: { items: page, total: 25 },
    })

    expect(wrapper.text()).toContain('25 coberturas importadas pendentes')
    expect(wrapper.text()).not.toContain('10 coberturas importadas pendentes')
  })

  it('sem `total` explícito, cai para `items.length` (compat)', async () => {
    forceDesktopViewport()
    const wrapper = await mountSuspended(PendingTable, {
      props: { items },
    })

    expect(wrapper.text()).toContain('2 coberturas importadas pendentes')
  })
})
