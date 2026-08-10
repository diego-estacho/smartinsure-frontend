// @vitest-environment nuxt
import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { nextTick } from 'vue'
import ModalityTable from '~/components/modalityMap/ModalityTable.vue'
import type { MapRow } from '~/composables/useModalityMapCuration'

/**
 * `useDisplay()` deriva `mobile` de `window.innerWidth` (mesma nota em
 * `catalog-table.nuxt.spec.ts`/`offer-panel.nuxt.spec.ts`) — o ambiente de teste nasce em 1024, já
 * abaixo do breakpoint `lg` (1280). Quem testa a TABELA força 1280; quem testa os CARDS força 390.
 * Nunca confiando na ordem de execução dos blocos `it()`.
 */
function forceDesktopViewport() {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 })
  window.dispatchEvent(new Event('resize'))
}
function forceMobileViewport() {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
  window.dispatchEvent(new Event('resize'))
}

// A tabela recebe o modelo de linha JÁ PROJETADO (`MapRow`, Task 2): `summary`/`hint` chegam
// prontos. Os textos abaixo são deliberadamente reconhecíveis para provar que a tabela os ECOA —
// se ela reformatasse algo, a asserção quebraria.
const modalityRows: MapRow[] = [
  {
    id: 'aaaa',
    title: 'Garantia de Execução',
    status: 'Active',
    branches: ['Private', 'Public'],
    summary: '1 de 7 seguradoras',
    hint: 'XLS',
    children: [
      { id: 'i-1', name: 'Excelsior Seguros S.A.', branches: ['Private', 'Public'] },
    ],
  },
]

const insurerRows: MapRow[] = [
  {
    id: 'i-1',
    title: 'Excelsior Seguros S.A.',
    status: null,
    branches: ['Public'],
    summary: '2 modalidades ofertadas',
    hint: 'Garantia de Execução, Garantia Judicial +1',
    children: [
      { id: 'aaaa', name: 'Garantia de Execução', branches: ['Public'] },
      { id: 'bbbb', name: 'Garantia Judicial', branches: ['Public'] },
    ],
  },
]

const MODALITY_NOTE = 'Os ramos aceitos vêm das Modalidades Importadas Ativas e não Ignoradas de cada Seguradora.'
const INSURER_NOTE = 'Lista das Modalidades que esta Seguradora oferta hoje, com os ramos aceitos em cada uma.'

// Textos de estado vazio (Task 4 v2, achado de revisão): cada um tem DUAS pontas de ternário, uma
// por modo de agrupamento — as constantes abaixo dão nome reconhecível a cada ponta para que as
// asserções provem qual texto saiu, não apenas que "algum" texto saiu.
const MODALITY_PANEL_EMPTY = 'Nenhuma Seguradora oferta esta Modalidade hoje.'
const INSURER_PANEL_EMPTY = 'Esta Seguradora não oferta nenhuma Modalidade no recorte atual.'
const MODALITY_EMPTY_LABEL = 'Nenhuma Modalidade no catálogo.'
const INSURER_EMPTY_LABEL = 'Nenhuma Seguradora no recorte atual.'

// Linha com `children: []`: a Modalidade existe no catálogo, mas nenhuma Seguradora a oferta hoje —
// é o cenário que a v1 cobria ("avisa que nenhuma Seguradora oferta esta Modalidade") e que a
// reescrita da v2 perdeu sem substituto.
const modalityRowNoOffers: MapRow[] = [
  {
    id: 'cccc',
    title: 'Seguro Garantia Judicial',
    status: 'Active',
    branches: ['Public'],
    summary: '0 de 7 seguradoras',
    hint: 'Nenhuma seguradora oferta',
    children: [],
  },
]

// Espelho no modo Seguradora: a Seguradora existe, mas não oferta nenhuma Modalidade no recorte
// atual.
const insurerRowNoOffers: MapRow[] = [
  {
    id: 'i-2',
    title: 'Seguradora Sem Ofertas S.A.',
    status: null,
    branches: [],
    summary: '0 modalidades ofertadas',
    hint: 'Nenhuma modalidade ofertada',
    children: [],
  },
]

function mountTable(props: { rows: MapRow[], groupBy: 'modality' | 'insurer' }) {
  return mountSuspended(ModalityTable, { props })
}

type TableWrapper = Awaited<ReturnType<typeof mountTable>>
type ElementWrapper = ReturnType<TableWrapper['find']>

/** Rótulos das colunas do `<thead>`, na ordem real da grade. */
function headerTitles(wrapper: TableWrapper): string[] {
  return wrapper.findAll('thead th').map(cell => cell.text())
}

describe('RN-109 — listagem do Mapa de Modalidades (modelo de linha único)', () => {
  describe('cabeçalhos por modo', () => {
    it('modo Modalidade: 6 colunas, com Situação entre Modalidade e Ramos', async () => {
      forceDesktopViewport()
      const wrapper = await mountTable({ rows: modalityRows, groupBy: 'modality' })

      expect(headerTitles(wrapper)).toEqual(['', 'Modalidade', 'Situação', 'Ramos', 'Seguradoras', ''])
    })

    it('modo Seguradora: 5 colunas, SEM Situação (situação é atributo da Modalidade)', async () => {
      forceDesktopViewport()
      const wrapper = await mountTable({ rows: insurerRows, groupBy: 'insurer' })

      expect(headerTitles(wrapper)).toEqual(['', 'Seguradora', 'Ramos aceitos', 'Modalidades', ''])
      expect(headerTitles(wrapper)).not.toContain('Situação')
    })

    it('modo Seguradora: a linha não tem célula de situação (row.status é null)', async () => {
      forceDesktopViewport()
      const wrapper = await mountTable({ rows: insurerRows, groupBy: 'insurer' })

      const row = wrapper.find('tbody tr.v-data-table__tr')
      expect(row.findAll('td')).toHaveLength(5)
      expect(row.findAll('.si-chip').length).toBe(1) // só o chip do ramo, nenhuma pílula de situação
    })
  })

  describe('a linha ECOA o que veio pronto (nenhuma formatação aqui)', () => {
    it('modo Modalidade: mostra summary e hint da linha', async () => {
      forceDesktopViewport()
      const wrapper = await mountTable({ rows: modalityRows, groupBy: 'modality' })

      expect(wrapper.text()).toContain('1 de 7 seguradoras')
      expect(wrapper.text()).toContain('XLS')
    })

    it('modo Seguradora: mostra summary e hint da linha', async () => {
      forceDesktopViewport()
      const wrapper = await mountTable({ rows: insurerRows, groupBy: 'insurer' })

      expect(wrapper.text()).toContain('2 modalidades ofertadas')
      expect(wrapper.text()).toContain('Garantia de Execução, Garantia Judicial +1')
    })

    it('rotula a situação da Modalidade pelo nome estável', async () => {
      forceDesktopViewport()
      const wrapper = await mountTable({ rows: modalityRows, groupBy: 'modality' })

      expect(wrapper.text()).toContain('Ativa')
    })

    it('não exibe o identificador interno da linha', async () => {
      forceDesktopViewport()
      const wrapper = await mountTable({ rows: modalityRows, groupBy: 'modality' })

      expect(wrapper.text()).not.toContain('aaaa')
    })
  })

  describe('rótulo do link por modo', () => {
    it('modo Modalidade: "Ver seguradoras" fechado, "Fechar" aberto', async () => {
      forceDesktopViewport()
      const wrapper = await mountTable({ rows: modalityRows, groupBy: 'modality' })

      expect(wrapper.text()).toContain('Ver seguradoras')
      await wrapper.find('[data-test="toggle-all"]').trigger('click')
      await nextTick()
      expect(wrapper.text()).toContain('Fechar')
      expect(wrapper.text()).not.toContain('Ver seguradoras')
    })

    it('modo Seguradora: "Ver modalidades" fechado, "Fechar" aberto', async () => {
      forceDesktopViewport()
      const wrapper = await mountTable({ rows: insurerRows, groupBy: 'insurer' })

      expect(wrapper.text()).toContain('Ver modalidades')
      await wrapper.find('[data-test="toggle-all"]').trigger('click')
      await nextTick()
      expect(wrapper.text()).toContain('Fechar')
      expect(wrapper.text()).not.toContain('Ver modalidades')
    })
  })

  describe('nota do painel por modo', () => {
    it('modo Modalidade: fala da origem dos ramos aceitos', async () => {
      forceDesktopViewport()
      const wrapper = await mountTable({ rows: modalityRows, groupBy: 'modality' })

      await wrapper.find('[data-test="toggle-all"]').trigger('click')
      await nextTick()

      expect(wrapper.text()).toContain(MODALITY_NOTE)
      expect(wrapper.text()).not.toContain(INSURER_NOTE)
    })

    it('modo Seguradora: fala das Modalidades que a Seguradora oferta', async () => {
      forceDesktopViewport()
      const wrapper = await mountTable({ rows: insurerRows, groupBy: 'insurer' })

      await wrapper.find('[data-test="toggle-all"]').trigger('click')
      await nextTick()

      expect(wrapper.text()).toContain(INSURER_NOTE)
      expect(wrapper.text()).not.toContain(MODALITY_NOTE)
    })

    it('o cabeçalho do painel nomeia o filho conforme o modo', async () => {
      forceDesktopViewport()
      const modality = await mountTable({ rows: modalityRows, groupBy: 'modality' })
      await modality.find('[data-test="toggle-all"]').trigger('click')
      await nextTick()
      expect(modality.find('.si-offer-panel__head-row').text()).toContain('Seguradora')

      const insurer = await mountTable({ rows: insurerRows, groupBy: 'insurer' })
      await insurer.find('[data-test="toggle-all"]').trigger('click')
      await nextTick()
      expect(insurer.find('.si-offer-panel__head-row').text()).toContain('Modalidade')
    })
  })

  /**
   * `panelEmptyText` é escolhido por um ternário POR MODO (RN-109/Task 4 v2). Sem estas asserções,
   * trocar as duas pontas do ternário passaria a suíte inteira — nenhum outro teste deste arquivo
   * monta uma linha com `children: []`. O caso Modalidade recupera a intenção do teste da v1
   * ("avisa que nenhuma Seguradora oferta esta Modalidade") perdido na reescrita.
   */
  describe('texto de vazio do painel por modo (panelEmptyText)', () => {
    it('modo Modalidade: linha sem nenhuma Seguradora ofertante, ao expandir, avisa que ninguém oferta', async () => {
      forceDesktopViewport()
      const wrapper = await mountTable({ rows: modalityRowNoOffers, groupBy: 'modality' })

      await wrapper.find('[data-test="toggle-all"]').trigger('click')
      await nextTick()

      expect(wrapper.text()).toContain(MODALITY_PANEL_EMPTY)
      expect(wrapper.text()).not.toContain(INSURER_PANEL_EMPTY)
    })

    it('modo Seguradora: linha sem nenhuma Modalidade ofertada, ao expandir, avisa no recorte atual', async () => {
      forceDesktopViewport()
      const wrapper = await mountTable({ rows: insurerRowNoOffers, groupBy: 'insurer' })

      await wrapper.find('[data-test="toggle-all"]').trigger('click')
      await nextTick()

      expect(wrapper.text()).toContain(INSURER_PANEL_EMPTY)
      expect(wrapper.text()).not.toContain(MODALITY_PANEL_EMPTY)
    })
  })

  /**
   * `emptyLabel` também é escolhido por um ternário POR MODO, e serve DOIS pontos de uso: o
   * `#no-data` da tabela (desktop) e o parágrafo de lista vazia (mobile) — ambos precisam do texto
   * certo, não só "algum" texto.
   */
  describe('rótulo de lista vazia por modo (emptyLabel)', () => {
    it('modo Modalidade: tabela vazia (desktop) mostra "Nenhuma Modalidade no catálogo."', async () => {
      forceDesktopViewport()
      const wrapper = await mountTable({ rows: [], groupBy: 'modality' })

      expect(wrapper.text()).toContain(MODALITY_EMPTY_LABEL)
      expect(wrapper.text()).not.toContain(INSURER_EMPTY_LABEL)
    })

    it('modo Seguradora: tabela vazia (desktop) mostra "Nenhuma Seguradora no recorte atual."', async () => {
      forceDesktopViewport()
      const wrapper = await mountTable({ rows: [], groupBy: 'insurer' })

      expect(wrapper.text()).toContain(INSURER_EMPTY_LABEL)
      expect(wrapper.text()).not.toContain(MODALITY_EMPTY_LABEL)
    })

    it('mobile: o parágrafo de lista vazia usa o mesmo rótulo por modo (segundo ponto de uso)', async () => {
      forceMobileViewport()
      const modality = await mountTable({ rows: [], groupBy: 'modality' })
      expect(modality.find('.si-modality-cards__empty').text()).toBe(MODALITY_EMPTY_LABEL)

      const insurer = await mountTable({ rows: [], groupBy: 'insurer' })
      expect(insurer.find('.si-modality-cards__empty').text()).toBe(INSURER_EMPTY_LABEL)
    })
  })

  /**
   * O ponto ALTO desta task. O painel emite `<tr>` reais; se a tabela os embrulhasse num
   * `<tr><td colspan>` (como fazia a v1), teríamos `<tr>` dentro de `<tr>` — HTML inválido, e a
   * coluna de ramos do painel deixaria de coincidir com a da linha-pai. As asserções abaixo medem a
   * POSIÇÃO real da célula nos dois modos, não a mera presença do painel.
   */
  describe('alinhamento do painel com a grade da linha-pai', () => {
    function chipsCellIndex(row: ElementWrapper): number {
      return row.findAll('td').findIndex(cell => cell.find('.si-branch-chips').exists())
    }

    it('modo Modalidade: a <td> de chips do painel cai no MESMO índice da <td> de ramos da linha-pai', async () => {
      forceDesktopViewport()
      const wrapper = await mountTable({ rows: modalityRows, groupBy: 'modality' })
      await wrapper.find('[data-test="toggle-all"]').trigger('click')
      await nextTick()

      const parentRow = wrapper.find('tbody tr.v-data-table__tr')
      const panelRow = wrapper.find('tbody tr.si-offer-panel__row')

      // A coluna de ramos existe de fato nas duas linhas...
      expect(chipsCellIndex(parentRow)).toBeGreaterThanOrEqual(0)
      // ...e é a MESMA coluna — é isso que o alinhamento vertical significa.
      expect(chipsCellIndex(panelRow)).toBe(chipsCellIndex(parentRow))
      expect(parentRow.findAll('td')).toHaveLength(panelRow.findAll('td').length)
    })

    it('modo Seguradora: idem, na grade de 5 colunas', async () => {
      forceDesktopViewport()
      const wrapper = await mountTable({ rows: insurerRows, groupBy: 'insurer' })
      await wrapper.find('[data-test="toggle-all"]').trigger('click')
      await nextTick()

      const parentRow = wrapper.find('tbody tr.v-data-table__tr')
      const panelRow = wrapper.find('tbody tr.si-offer-panel__row')

      expect(chipsCellIndex(parentRow)).toBeGreaterThanOrEqual(0)
      expect(chipsCellIndex(panelRow)).toBe(chipsCellIndex(parentRow))
      expect(parentRow.findAll('td')).toHaveLength(5)
      expect(panelRow.findAll('td')).toHaveLength(5)
    })

    it('o cabeçalho do painel cai sob as MESMAS colunas de nome e de ramos do <thead>', async () => {
      forceDesktopViewport()
      const wrapper = await mountTable({ rows: modalityRows, groupBy: 'modality' })
      await wrapper.find('[data-test="toggle-all"]').trigger('click')
      await nextTick()

      const titles = headerTitles(wrapper)
      const headCells = wrapper.find('.si-offer-panel__head-row').findAll('td')

      expect(headCells[titles.indexOf('Modalidade')]!.text()).toBe('Seguradora')
      expect(headCells[titles.indexOf('Ramos')]!.text()).toBe('Ramos aceitos')
    })

    // Simétrico ao teste acima (achado de revisão: o modo Seguradora só tinha `.toContain('Modalidade')`,
    // uma checagem vazia na prática — a grade também traz a coluna "Modalidades" (plural, key
    // `summary`), então a substring 'Modalidade' está SEMPRE presente no <thead> independentemente
    // do que o cabeçalho do painel mostre. Só a checagem POSICIONAL contra o índice real das colunas
    // do <thead> prova que o nome caiu na coluna certa.
    it('o cabeçalho do painel (modo Seguradora) cai sob as MESMAS colunas de nome e de ramos aceitos do <thead>', async () => {
      forceDesktopViewport()
      const wrapper = await mountTable({ rows: insurerRows, groupBy: 'insurer' })
      await wrapper.find('[data-test="toggle-all"]').trigger('click')
      await nextTick()

      const titles = headerTitles(wrapper)
      const headCells = wrapper.find('.si-offer-panel__head-row').findAll('td')

      expect(headCells[titles.indexOf('Seguradora')]!.text()).toBe('Modalidade')
      expect(headCells[titles.indexOf('Ramos aceitos')]!.text()).toBe('Ramos aceitos')
    })

    it('as <tr> do painel são IRMÃS da linha-pai no <tbody>, nunca aninhadas dentro dela', async () => {
      forceDesktopViewport()
      const wrapper = await mountTable({ rows: modalityRows, groupBy: 'modality' })
      await wrapper.find('[data-test="toggle-all"]').trigger('click')
      await nextTick()

      // Nenhuma <tr> (nem <td>) do painel mora dentro da <tr> da linha-pai.
      const parentRow = wrapper.find('tbody tr.v-data-table__tr')
      expect(parentRow.findAll('tr')).toHaveLength(0)
      expect(parentRow.findAll('.si-offer-panel__row')).toHaveLength(0)

      // Filhas DIRETAS do <tbody>: a linha-pai + cabeçalho, item e nota do painel.
      const directRows = wrapper.findAll('tbody > tr')
      expect(directRows.length).toBe(4)
      expect(wrapper.findAll('tbody > tr.si-offer-panel__row')).toHaveLength(1)
      expect(wrapper.findAll('tbody > tr.si-offer-panel__head-row')).toHaveLength(1)
      expect(wrapper.findAll('tbody > tr.si-offer-panel__note-row')).toHaveLength(1)
    })
  })

  describe('mecânica de expansão', () => {
    it('expande e recolhe todas as linhas da página', async () => {
      forceMobileViewport()
      const wrapper = await mountTable({ rows: modalityRows, groupBy: 'modality' })

      expect(wrapper.text()).toContain('Expandir todas')
      await wrapper.find('[data-test="toggle-all"]').trigger('click')
      expect(wrapper.text()).toContain('Recolher todas')
    })

    it('poda expandedIds quando `rows` muda (ids de outra página não sobrevivem)', async () => {
      forceMobileViewport()
      const wrapper = await mountTable({ rows: modalityRows, groupBy: 'modality' })

      // Expande a única linha ('aaaa') da lista A. Viewport mobile: o card com
      // `data-test="mobile-toggle"` é o alvo estável — mesmo elemento cujo `aria-expanded` a
      // implementação deriva de `isRowExpanded`.
      await wrapper.find('[data-test="toggle-all"]').trigger('click')
      await nextTick()
      expect(wrapper.find('[data-test="mobile-toggle"]').attributes('aria-expanded')).toBe('true')

      const otherPage: MapRow[] = [
        {
          id: 'bbbb',
          title: 'Seguro Garantia Judicial',
          status: 'Active',
          branches: ['Public'],
          summary: '0 de 7 seguradoras',
          hint: 'Nenhuma seguradora oferta',
          children: [],
        },
      ]

      // Troca para a lista B (id diferente) — se a poda funcionar, 'aaaa' sai de expandedIds aqui.
      await wrapper.setProps({ rows: otherPage })
      await nextTick()

      // Fecha o ciclo voltando para a lista A. Sem a poda, 'aaaa' teria sobrevivido escondido em
      // expandedIds (a troca para B nunca o teria removido) e a linha voltaria marcada como
      // expandida só por reaparecer na lista — a asserção abaixo não passaria nesse cenário.
      await wrapper.setProps({ rows: modalityRows })
      await nextTick()

      expect(wrapper.find('[data-test="mobile-toggle"]').attributes('aria-expanded')).toBe('false')
    })
  })

  describe('mobile: cards (ADR-017)', () => {
    it('modo Modalidade: o card traz a pílula de situação', async () => {
      forceMobileViewport()
      const wrapper = await mountTable({ rows: modalityRows, groupBy: 'modality' })

      expect(wrapper.find('.si-modality-cards__head .si-chip').exists()).toBe(true)
      expect(wrapper.text()).toContain('Ativa')
    })

    it('modo Seguradora: o card NÃO traz pílula de situação', async () => {
      forceMobileViewport()
      const wrapper = await mountTable({ rows: insurerRows, groupBy: 'insurer' })

      expect(wrapper.find('.si-modality-cards__head .si-chip').exists()).toBe(false)
      expect(wrapper.text()).not.toContain('Ativa')
    })

    it('modo Seguradora: o card rotula a métrica como Modalidades e abre o painel de Modalidades', async () => {
      forceMobileViewport()
      const wrapper = await mountTable({ rows: insurerRows, groupBy: 'insurer' })

      expect(wrapper.text()).toContain('Modalidades')
      expect(wrapper.text()).toContain('2 modalidades ofertadas')

      await wrapper.find('[data-test="mobile-toggle"]').trigger('click')
      await nextTick()

      expect(wrapper.text()).toContain('Garantia Judicial')
      expect(wrapper.text()).toContain(INSURER_NOTE)
    })

    it('preserva os data-test de expansão (toggle-all e mobile-toggle)', async () => {
      forceMobileViewport()
      const wrapper = await mountTable({ rows: modalityRows, groupBy: 'modality' })

      expect(wrapper.find('[data-test="toggle-all"]').exists()).toBe(true)
      expect(wrapper.find('[data-test="mobile-toggle"]').exists()).toBe(true)
    })
  })
})
