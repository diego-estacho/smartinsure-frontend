// @vitest-environment nuxt
import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import LinkMatrix from '~/components/additionalCoverageMap/LinkMatrix.vue'

/**
 * `useDisplay()` do Vuetify deriva `mobile` de `window.innerWidth` contra o breakpoint padrão
 * (`lg` = 1280, ver `node_modules/vuetify/lib/composables/display.js`) — não há
 * `mobileBreakpoint` customizado neste projeto. O ambiente de teste (`happy-dom`, via
 * `@vitest-environment nuxt`) nasce com `innerWidth: 1024`, ou seja, JÁ é mobile por padrão;
 * por isso os testes que dependem do desktop (a barra de agrupamento) forçam a largura.
 * Padrão replicado de `tests/unit/components/shell.nuxt.spec.ts` /
 * `quotation-group-wizard.nuxt.spec.ts` (nenhum spec vizinho força mobile — não havia
 * precedente para o helper de mobile, então o valor foi escolhido para ficar
 * inequivocamente abaixo do breakpoint).
 */
function forceDesktopViewport() {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 })
  window.dispatchEvent(new Event('resize'))
}
function forceMobileViewport() {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
  window.dispatchEvent(new Event('resize'))
}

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
    forceDesktopViewport()

    // Duas linhas de Cobertura Adicional abertas ao mesmo tempo: o agrupamento é estado
    // local por instância, então reagrupar uma não pode vazar para a outra.
    const wrapperA = await mountSuspended(LinkMatrix, {
      props: { links, totalLinks: 2, filtered: false },
    })
    const wrapperB = await mountSuspended(LinkMatrix, {
      props: { links, totalLinks: 2, filtered: false },
    })

    await wrapperA.find('[data-test="group-by-modality"]').trigger('click')

    // A: as duas seguradoras compartilham a modalidade — um grupo só.
    expect(wrapperA.findAll('.si-link-matrix__group-header')).toHaveLength(1)
    // B: continua no agrupamento padrão (por seguradora) — os dois grupos originais.
    expect(wrapperB.findAll('.si-link-matrix__group-header')).toHaveLength(2)
  })

  it('IMPORTANT 3 (code review final): não renderiza os BOTÕES de agrupamento no mobile (alvo de toque, ADR-017), mas mantém o resumo', async () => {
    forceMobileViewport()

    const wrapper = await mountSuspended(LinkMatrix, {
      props: { links, totalLinks: 2, filtered: false },
    })

    // Só os botões (28px, abaixo do alvo de toque de 44px) somem — a barra em si e o resumo
    // continuam, senão o Administrador perde o único sinal de "X de N vínculos" no mobile.
    expect(wrapper.find('[data-test="group-by-insurer"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="group-by-modality"]').exists()).toBe(false)
    // Resíduo do papel ARIA anterior do SiSegmentedControl (`group`/`aria-pressed`): o componente
    // migrou pra `radiogroup`/`radio` (WAI-ARIA APG, padrão "Radio Group" pra seleção 1-de-N
    // sempre visível — ver SiSegmentedControl.vue), então o seletor antigo nunca casava e a
    // asserção passava sem checar nada. A intenção original — provar que a troca de agrupamento
    // não é renderizada no mobile — persiste com o papel atual.
    expect(wrapper.find('[role="radiogroup"]').exists()).toBe(false)
    expect(wrapper.find('.si-link-matrix__summary').exists()).toBe(true)
    // A matriz continua empilhada e agrupada por seguradora (o padrão), com cabeçalhos de grupo.
    expect(wrapper.find('.si-link-matrix__stacked').exists()).toBe(true)
    expect(wrapper.findAll('.si-link-matrix__group-header')).toHaveLength(2)
  })

  it('IMPORTANT 3 (code review final): no mobile, com filtro ativo, o resumo "X de N vínculos" continua visível', async () => {
    forceMobileViewport()

    const wrapper = await mountSuspended(LinkMatrix, {
      props: { links: [links[0]!], totalLinks: 2, filtered: true },
    })

    expect(wrapper.find('.si-link-matrix__summary').text()).toContain('1 de 2 vínculos')
  })

  it('mostra a situação de cada vínculo, inclusive Inativo', async () => {
    const wrapper = await mountSuspended(LinkMatrix, {
      props: { links, totalLinks: 2, filtered: false },
    })

    expect(wrapper.text()).toContain('Ativo')
    expect(wrapper.text()).toContain('Inativo')
    // Rodapé só existe quando há vínculos a exibir.
    expect(wrapper.text()).toContain('A disponibilidade da cobertura é derivada')
  })

  it('m1 (code review final): pluraliza "vínculo" corretamente quando totalLinks é 1', async () => {
    forceDesktopViewport()

    const wrapper = await mountSuspended(LinkMatrix, {
      props: { links: [links[0]!], totalLinks: 1, filtered: false },
    })

    expect(wrapper.find('.si-link-matrix__summary').text()).toContain('1 vínculo')
    expect(wrapper.find('.si-link-matrix__summary').text()).not.toContain('1 vínculos')
  })

  it('anuncia o recorte quando há filtro', async () => {
    // "X de N vínculos" vive na barra de resumo, que é desktop-only.
    forceDesktopViewport()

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
    // Nos dois vazios, o rodapé (que parafraseia a mesma regra do texto de vazio) não aparece —
    // rodapé e texto de vazio são mutuamente exclusivos.
    expect(semNada.text()).not.toContain('A disponibilidade da cobertura é derivada')
    expect(semFiltro.text()).not.toContain('A disponibilidade da cobertura é derivada')
  })

  it('emite unlink com o vínculo clicado', async () => {
    const wrapper = await mountSuspended(LinkMatrix, {
      props: { links, totalLinks: 2, filtered: false },
    })

    await wrapper.findAll('[data-test="unlink"]')[0]!.trigger('click')

    expect(wrapper.emitted('unlink')?.[0]?.[0]).toMatchObject({ importedCoverageId: 'a' })
  })

  it('a pílula de situação não estica na coluna e o nome de origem carrega o valor inteiro', async () => {
    forceDesktopViewport()
    const wrapper = await mountSuspended(LinkMatrix, {
      props: { links, totalLinks: 2, filtered: false },
    })

    // happy-dom não faz layout, então as duas garantias são travadas por CLASSE/atributo — medidas
    // em navegador real na correção: pílula 50px (era esticada aos 92px da coluna) e nome de origem
    // sem corte. Sem `.si-link-matrix__status` o chip volta a ser um item de grid com
    // `justify-self: stretch`, com o rótulo desalinhado dentro de uma pílula larga demais.
    expect(wrapper.find('.si-link-matrix__status').exists()).toBe(true)

    // O `title` é a rede de segurança do nome que não couber: o valor inteiro fica sempre acessível,
    // e o corte (quando houver) é por reticências, nunca no meio da palavra.
    const origem = wrapper.find('.si-link-matrix__origin')
    expect(origem.attributes('title')).toBe('Multas e penalidades')
  })

  it('mostra só o eixo livre: a coluna do eixo agrupado sai, porque o cabeçalho de grupo já a informa', async () => {
    forceDesktopViewport()
    const wrapper = await mountSuspended(LinkMatrix, {
      props: { links, totalLinks: 2, filtered: false },
    })

    // Agrupado por Seguradora (padrão): sobra a coluna de Modalidade; a de Seguradora sai.
    const cabecalho = () => wrapper.find('.si-link-matrix__head').text()
    expect(cabecalho()).toContain('Modalidade importada')
    expect(cabecalho()).not.toContain('Seguradora')

    // A Seguradora continua visível — no cabeçalho de grupo, e por RAZÃO SOCIAL (a sigla vive nos
    // chips da linha do catálogo; misturar as duas nomearia a mesma Seguradora de dois jeitos).
    const grupos = wrapper.findAll('.si-link-matrix__group-header').map(g => g.text())
    expect(grupos.some(texto => texto.includes('AXA Seguros S.A.'))).toBe(true)

    await wrapper.find('[data-test="group-by-modality"]').trigger('click')

    // Agrupado por Modalidade: inverte — sobra a coluna de Seguradora, some a de Modalidade.
    expect(cabecalho()).toContain('Seguradora')
    expect(cabecalho()).not.toContain('Modalidade importada')

    // E a célula traz a razão social, não a sigla.
    const celulas = wrapper.findAll('.si-link-matrix__cell').map(c => c.text())
    expect(celulas).toContain('AXA Seguros S.A.')
    expect(celulas).not.toContain('AXA')
  })
})
