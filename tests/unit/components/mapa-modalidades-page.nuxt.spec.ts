// @vitest-environment nuxt
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { VLayout } from 'vuetify/components'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'
import Page from '~/pages/mapa-de-modalidades/index.vue'
import FiltersDrawer from '~/components/modalityMap/FiltersDrawer.vue'
import ModalityTable from '~/components/modalityMap/ModalityTable.vue'
import SiPagination from '~/components/ui/SiPagination.vue'
import type { ModalityMapEntry, ModalityMapResponse, PendingImportedModality } from '~/composables/useModalityMap'

/**
 * `VNavigationDrawer` (base do `SiNavigationDrawer` que o `FiltersDrawer` usa) exige um `VLayout`
 * ancestral (injeção `vuetify:layout`) — sem ele o Vuetify lança "Could not find injected layout"
 * mesmo com o drawer fechado. Mesmo harness de `additional-coverages-page.nuxt.spec.ts`: a página
 * real ganha o layout do `shell.vue`, que não entra em jogo ao montar a página direto.
 */
const PageHarness = defineComponent({
  setup() {
    return () => h(VLayout, () => h(Page))
  },
})

/**
 * A Fila de Revisão (RN-037) está atrás da feature-flag `modalityReviewQueue` (OPEN-14). O único
 * consumidor de `useRuntimeConfig()` no app é esta página, então o mock cobre a flag sem alcançar
 * nenhum outro comportamento; `app.baseURL` é preservado porque partes do Nuxt leem daí.
 */
const flag = vi.hoisted(() => ({ reviewQueue: false }))

mockNuxtImport('useRuntimeConfig', () => () => ({
  app: { baseURL: '/', buildAssetsDir: '/_nuxt/', cdnURL: '' },
  public: { modalityReviewQueue: flag.reviewQueue },
}))

function mockSession() {
  registerEndpoint('/api/auth/session', { method: 'GET', handler: () => ({ authenticated: true }) })
}

function mockMap(response: ModalityMapResponse) {
  registerEndpoint('/api/modality-map', { method: 'GET', handler: () => response })
}

// A resposta de `registerEndpoint` atravessa várias voltas de promise (h3 → node-mock-http →
// ofetch); um único `flushPromises()` nem sempre drena a cadeia inteira.
async function flushAll(times = 6) {
  for (let i = 0; i < times; i++) {
    await flushPromises()
  }
}

const excelsior = {
  insurerId: 'ins-xls',
  insurerName: 'Excelsior Seguros S.A.',
  insurerTradeName: 'XLS',
  count: 2,
  origins: ['Performance Bond'],
  acceptedBranches: ['Private', 'Public'],
}

const sombrero = {
  insurerId: 'ins-sombrero',
  insurerName: 'Sombrero Seguros S/A',
  insurerTradeName: 'Sombrero',
  count: 1,
  origins: ['Garantia Aduaneira'],
  acceptedBranches: ['Public'],
}

const execucao = {
  modalityId: 'mod-execucao',
  name: 'Garantia de Execução',
  status: 'Active',
  offered: true,
  branches: ['Private', 'Public'],
  insurers: [excelsior],
} as ModalityMapEntry

const judicial = {
  modalityId: 'mod-judicial',
  name: 'Garantia Judicial',
  status: 'Active',
  offered: false,
  branches: [],
  insurers: [],
} as ModalityMapEntry

// O backend deriva `Offered = Ativa && temSeguradora` — uma Modalidade Inativa NUNCA chega com
// `offered: true`, mesmo tendo Seguradora ofertante. Esta fixture reproduz exatamente esse par
// (Inativa + Seguradora + `offered: false`) para que "Ofertadas" só passe lendo o campo pronto —
// com `insurers.length > 0` (recálculo proibido, RN-109) esta Modalidade entraria por engano.
const aduaneira = {
  modalityId: 'mod-aduaneira',
  name: 'Garantia Aduaneira',
  status: 'Inactive',
  offered: false,
  branches: ['Public'],
  insurers: [sombrero],
} as ModalityMapEntry

const threeModalities = [execucao, judicial, aduaneira]

// Duas Seguradoras na MESMA Modalidade — usada para provar que o filtro de Seguradora recorta
// MODALIDADES, não ofertas: o painel (e o CSV que o espelha) mostram TODAS as Seguradoras que
// ofertam a Modalidade, mesmo sob filtro de uma delas.
const fiancaLocaticia = {
  modalityId: 'mod-fianca-locaticia',
  name: 'Fiança Locatícia',
  status: 'Active',
  offered: true,
  branches: ['Private', 'Public'],
  insurers: [excelsior, sombrero],
} as ModalityMapEntry

const pendingItem: PendingImportedModality = {
  importedModalityId: 'imp-1',
  insurerId: 'ins-xls',
  insurerName: 'Excelsior Seguros S.A.',
  originName: 'Seguro Garantia Aduaneira Especial',
  branch: 'Public',
  engineModalityName: 'ADUANEIRA',
  groupName: 'Aduaneiro',
}

function makeModality(i: number): ModalityMapEntry {
  return {
    modalityId: `mod-${i}`,
    name: `Modalidade ${String(i).padStart(2, '0')}`,
    status: 'Active',
    offered: true,
    branches: ['Private'],
    insurers: [excelsior],
  } as ModalityMapEntry
}

const twelveModalities = Array.from({ length: 12 }, (_, i) => makeModality(i + 1))

function mapOf(modalities: ModalityMapEntry[], pending: PendingImportedModality[] = []): ModalityMapResponse {
  return { modalities, pending, totalActiveInsurers: 7 } as ModalityMapResponse
}

function findButton(wrapper: { findAll: (selector: string) => { text: () => string }[] }, label: string) {
  return wrapper.findAll('button').find(button => button.text().includes(label))
}

afterEach(() => {
  document.body.innerHTML = ''
  flag.reviewQueue = false
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('RN-109 — os cinco estados do corpo do Mapa de Modalidades', () => {
  it('carregando: mostra o skeleton antes da resposta e a listagem depois', async () => {
    mockSession()
    let resolveMap: (value: ModalityMapResponse) => void = () => {}
    const deferred = new Promise<ModalityMapResponse>((resolve) => { resolveMap = resolve })
    registerEndpoint('/api/modality-map', { method: 'GET', handler: () => deferred })

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })

    // O disparo do refresh é NÃO bloqueante de propósito: se o setup esperasse a resposta, o
    // Suspense da página engoliria o estado "carregando" inteiro e este teste não veria skeleton.
    expect(wrapper.find('[data-test="state-loading"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="state-data"]').exists()).toBe(false)

    resolveMap(mapOf([execucao]))
    await flushAll()

    expect(wrapper.find('[data-test="state-loading"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="state-data"]').exists()).toBe(true)
  })

  it('erro: falha na primeira carga mostra o estado de erro e "Tentar novamente" refaz a carga', async () => {
    mockSession()
    registerEndpoint('/api/modality-map', {
      method: 'GET',
      handler: () => {
        throw new Error('falha de rede')
      },
    })

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    expect(wrapper.find('[data-test="state-error"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Não foi possível carregar o mapa')

    mockMap(mapOf([execucao]))
    await findButton(wrapper, 'Tentar novamente')!.trigger('click')
    await flushAll()

    expect(wrapper.find('[data-test="state-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="state-data"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Garantia de Execução')
  })

  it('vazio de primeiro uso: sem base e sem filtro, o card de filtros NÃO é renderizado', async () => {
    mockSession()
    mockMap(mapOf([]))

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    expect(wrapper.find('[data-test="state-empty-first-use"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Você ainda não tem Modalidades Importadas')
    expect(findButton(wrapper, 'Atualizar agora')).toBeDefined()

    // O card de filtros some INTEIRO — abas, busca e "Filtros avançados". Não há segunda aba a
    // alcançar (divergência deliberada da tela irmã, que preserva as abas por causa de Pendentes).
    expect(wrapper.find('input[placeholder="Buscar por modalidade ou seguradora"]').exists()).toBe(false)
    expect(findButton(wrapper, 'Filtros avançados')).toBeUndefined()
    expect(wrapper.findAll('[role="tab"]').length).toBe(0)
  })

  it('vazio por filtro: cita o termo buscado e "Limpar filtros" devolve a listagem', async () => {
    mockSession()
    mockMap(mapOf(threeModalities))

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    const search = wrapper.find('input[placeholder="Buscar por modalidade ou seguradora"]')
    await search.setValue('zzz-nao-existe')
    await flushAll()

    expect(wrapper.find('[data-test="state-empty-filtered"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Nenhuma Modalidade encontrada')
    expect(wrapper.text()).toContain('zzz-nao-existe')

    await findButton(wrapper, 'Limpar filtros')!.trigger('click')
    await flushAll()

    expect(wrapper.find('[data-test="state-empty-filtered"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="state-data"]').exists()).toBe(true)
  })

  it('com dados: as linhas aparecem e o rodapé mostra "Exibindo 1–N de N"', async () => {
    mockSession()
    mockMap(mapOf(threeModalities))

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    expect(wrapper.find('[data-test="state-data"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Garantia de Execução')
    expect(wrapper.text()).toContain('Exibindo 1–3 de 3')
  })
})

describe('RN-109 — base vazia COM filtro ativo cai no vazio por filtro, nunca no primeiro uso', () => {
  it('mapa vazio e um filtro aplicado: a tela não afirma "Você ainda não tem Modalidades Importadas"', async () => {
    mockSession()
    mockMap(mapOf([]))

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    expect(wrapper.find('[data-test="state-empty-first-use"]').exists()).toBe(true)

    // O card de filtros some no primeiro uso, então o filtro entra pelo próprio drawer (que segue
    // montado, só inalcançável) — mesmo recurso da suíte da tela irmã.
    await wrapper.findComponent(FiltersDrawer).vm.$emit('apply', {
      insurerId: 'ins-inexistente',
      branch: null,
      status: null,
      minInsurers: null,
      maxInsurers: null,
    })
    await flushAll()

    expect(wrapper.find('[data-test="state-empty-first-use"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Você ainda não tem Modalidades Importadas')
    expect(wrapper.find('[data-test="state-empty-filtered"]').exists()).toBe(true)
    expect(findButton(wrapper, 'Limpar filtros')).toBeDefined()
  })
})

describe('RN-109 — abas recortam a exibição; os badges contam o conjunto NÃO filtrado', () => {
  it('"Ofertadas" mostra só as com offered === true', async () => {
    mockSession()
    mockMap(mapOf(threeModalities))

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    const offeredTab = wrapper.findAll('[role="tab"]').find(tab => tab.text().includes('Ofertadas'))
    await offeredTab!.trigger('click')
    await flushAll()

    expect(wrapper.text()).toContain('Garantia de Execução')
    // Garantia Aduaneira tem Seguradora (Sombrero) mas é Inativa: `offered` chega `false` pronto
    // do servidor. Uma implementação que recalculasse por `insurers.length > 0` a incluiria aqui
    // por engano — é exatamente o que este teste precisa rejeitar (RN-109).
    expect(wrapper.text()).not.toContain('Garantia Aduaneira')
    expect(wrapper.text()).not.toContain('Garantia Judicial')
  })

  it('"Inativas" mostra só as com status Inactive', async () => {
    mockSession()
    mockMap(mapOf(threeModalities))

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    const inactiveTab = wrapper.findAll('[role="tab"]').find(tab => tab.text().includes('Inativas'))
    await inactiveTab!.trigger('click')
    await flushAll()

    expect(wrapper.text()).toContain('Garantia Aduaneira')
    expect(wrapper.text()).not.toContain('Garantia de Execução')
    expect(wrapper.text()).not.toContain('Garantia Judicial')
  })

  it('os badges das abas seguem contando o conjunto inteiro enquanto a busca recorta o corpo', async () => {
    mockSession()
    mockMap(mapOf(threeModalities))

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    const badgeOf = (label: string) =>
      wrapper.findAll('[role="tab"]').find(tab => tab.text().includes(label))!.text()

    // Só Garantia de Execução tem `offered: true` — Garantia Aduaneira é Inativa (offered: false
    // pronto do servidor, mesmo com Sombrero ofertando) e Garantia Judicial não tem Seguradora.
    expect(badgeOf('Todas')).toContain('3')
    expect(badgeOf('Ofertadas')).toContain('1')
    expect(badgeOf('Inativas')).toContain('1')

    const search = wrapper.find('input[placeholder="Buscar por modalidade ou seguradora"]')
    await search.setValue('Aduaneira')
    await flushAll()

    // O corpo encolheu para 1 linha...
    expect(wrapper.text()).toContain('Exibindo 1–1 de 1')
    // ...mas os badges contam o conjunto NÃO filtrado: contar o filtrado mostraria 0/0/1 aqui.
    expect(badgeOf('Todas')).toContain('3')
    expect(badgeOf('Ofertadas')).toContain('1')
    expect(badgeOf('Inativas')).toContain('1')
  })
})

describe('RN-109 — os dois "Limpar filtros" limpam recortes diferentes', () => {
  const tabOf = (wrapper: { findAll: (s: string) => { text: () => string, classes: () => string[] }[] }, label: string) =>
    wrapper.findAll('[role="tab"]').find(tab => tab.text().includes(label))!

  it('o botão da LINHA DE CHIPS limpa drawer e busca, mas PRESERVA a aba', async () => {
    mockSession()
    mockMap(mapOf(threeModalities))

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    await tabOf(wrapper, 'Inativas').trigger('click')
    await flushAll()

    // Filtro que a única Inativa (Garantia Aduaneira, ofertada pela Sombrero) atende — assim a
    // tela fica com conteúdo e a linha de chips aparece, em vez de cair no vazio por filtro.
    await wrapper.findComponent(FiltersDrawer).vm.$emit('apply', {
      insurerId: 'ins-sombrero',
      branch: null,
      status: null,
      minInsurers: null,
      maxInsurers: null,
    })
    await flushAll()

    const clearChips = wrapper.find('[data-test="clear-chip-filters"]')
    expect(clearChips.exists()).toBe(true)

    await clearChips.trigger('click')
    await flushAll()

    // O chip sumiu (o filtro do drawer foi desfeito)...
    expect(wrapper.find('[data-test="clear-chip-filters"]').exists()).toBe(false)
    // ...e a aba continua em "Inativas": só Garantia Aduaneira segue na tela. Zerar a aba aqui
    // (o que a implementação anterior fazia) traria as duas Ativas de volta sem ninguém pedir.
    expect(wrapper.text()).toContain('Garantia Aduaneira')
    expect(wrapper.text()).not.toContain('Garantia de Execução')
    expect(wrapper.text()).not.toContain('Garantia Judicial')
  })

  it('o botão do VAZIO POR FILTRO limpa também a aba — é o que devolve conteúdo à tela', async () => {
    mockSession()
    // Sem nenhuma Modalidade Inativa: a aba "Inativas" é, sozinha, o recorte que esvazia a tela.
    mockMap(mapOf([execucao, judicial]))

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    await tabOf(wrapper, 'Inativas').trigger('click')
    await flushAll()

    expect(wrapper.find('[data-test="state-empty-filtered"]').exists()).toBe(true)

    await findButton(wrapper, 'Limpar filtros')!.trigger('click')
    await flushAll()

    expect(wrapper.find('[data-test="state-empty-filtered"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Garantia de Execução')
    expect(wrapper.text()).toContain('Garantia Judicial')
  })
})

describe('RN-109 — Modalidade Inativa com Seguradoras nunca conta como ofertada (offered vem pronto do servidor)', () => {
  it('Garantia Aduaneira aparece na listagem como Inativa, mas fica fora de "Ofertadas" e do seu badge', async () => {
    mockSession()
    mockMap(mapOf(threeModalities))

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    // Aba "Todas": a Modalidade Inativa continua na listagem, com a situação "Inativa" — o mapa
    // nunca esconde Inativa, só não a conta como ofertada.
    expect(wrapper.text()).toContain('Garantia Aduaneira')
    expect(wrapper.text()).toContain('Inativa')

    const offeredTab = wrapper.findAll('[role="tab"]').find(tab => tab.text().includes('Ofertadas'))
    await offeredTab!.trigger('click')
    await flushAll()

    // Tem Seguradora (Sombrero) e ainda assim fica fora de "Ofertadas": `offered` já chegou
    // `false` do servidor porque a Modalidade está Inativa — não é o cliente que decide isso.
    expect(wrapper.text()).not.toContain('Garantia Aduaneira')

    const badgeOf = (label: string) =>
      wrapper.findAll('[role="tab"]').find(tab => tab.text().includes(label))!.text()
    expect(badgeOf('Ofertadas')).toContain('1')
  })
})

describe('RN-109 — trocar de aba, buscar ou aplicar filtro volta para a página 1', () => {
  it('ao buscar', async () => {
    mockSession()
    mockMap(mapOf(twelveModalities))

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    await wrapper.findComponent(SiPagination).vm.$emit('update:page', 2)
    await flushAll()
    expect(wrapper.text()).toContain('Exibindo 11–12 de 12')

    await wrapper.find('input[placeholder="Buscar por modalidade ou seguradora"]').setValue('Modalidade')
    await flushAll()

    expect(wrapper.text()).toContain('Exibindo 1–10 de 12')
  })

  it('ao trocar de aba', async () => {
    mockSession()
    mockMap(mapOf(twelveModalities))

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    await wrapper.findComponent(SiPagination).vm.$emit('update:page', 2)
    await flushAll()
    expect(wrapper.text()).toContain('Exibindo 11–12 de 12')

    const offeredTab = wrapper.findAll('[role="tab"]').find(tab => tab.text().includes('Ofertadas'))
    await offeredTab!.trigger('click')
    await flushAll()

    expect(wrapper.text()).toContain('Exibindo 1–10 de 12')
  })

  it('ao aplicar filtro pelo drawer', async () => {
    mockSession()
    mockMap(mapOf(twelveModalities))

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    await wrapper.findComponent(SiPagination).vm.$emit('update:page', 2)
    await flushAll()
    expect(wrapper.text()).toContain('Exibindo 11–12 de 12')

    await wrapper.findComponent(FiltersDrawer).vm.$emit('apply', {
      insurerId: null,
      branch: null,
      status: null,
      minInsurers: null,
      maxInsurers: null,
    })
    await flushAll()

    expect(wrapper.text()).toContain('Exibindo 1–10 de 12')
  })
})

describe('RN-109 — o cabeçalho é somente leitura: Atualizar e Exportar, sem CTA verde', () => {
  it('não existe botão de criar Modalidade e as duas ações do cabeçalho são secundárias', async () => {
    mockSession()
    mockMap(mapOf(threeModalities))

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    const headerButtons = wrapper.findAll('.si-modality-map__actions .v-btn')
    expect(headerButtons.map(button => button.text())).toEqual(['Atualizar', 'Exportar'])
    // O CTA verde do DS é `variant="flat"`; as duas ações do mapa são `outlined` — o mapa é
    // derivado das importações, não há nada a cadastrar aqui.
    headerButtons.forEach((button) => {
      expect(button.classes()).toContain('v-btn--variant-outlined')
    })

    expect(findButton(wrapper, 'Nova Modalidade')).toBeUndefined()
    expect(findButton(wrapper, 'Novo')).toBeUndefined()
    expect(findButton(wrapper, 'Cadastrar')).toBeUndefined()
  })

  it('"Atualizar" recarrega o mapa e avisa com toast', async () => {
    mockSession()
    mockMap(mapOf([execucao]))

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    expect(wrapper.text()).not.toContain('Garantia Aduaneira')

    mockMap(mapOf(threeModalities))
    await findButton(wrapper, 'Atualizar')!.trigger('click')
    await flushAll()

    expect(wrapper.text()).toContain('Garantia Aduaneira')
    expect(document.body.textContent).toContain('Mapa de Modalidades atualizado.')
  })

  it('repassa o total de Seguradoras Ativas como number, mesmo vindo string do contrato', async () => {
    mockSession()
    // O gerador de types tipa inteiro como `number | string`, e o BFF pode entregar a string.
    registerEndpoint('/api/modality-map', {
      method: 'GET',
      handler: () => ({ modalities: [execucao], pending: [], totalActiveInsurers: '7' }),
    })

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    // Sem a conversão explícita, a prop chegaria como '7' (string) e o `:total-insurers` do
    // `ModalityTable` mentiria o tipo declarado — a asserção é estrita de propósito.
    expect(wrapper.findComponent(ModalityTable).props('totalInsurers')).toBe(7)
  })
})

describe('RN-109 — Exportar roda sobre o conjunto filtrado, nunca sobre a página atual', () => {
  function captureBlob() {
    const captured: { blob: Blob | null } = { blob: null }
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      captured.blob = blob as Blob
      return 'blob:mock'
    })
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    return captured
  }

  it('12 Modalidades com página de 10: o CSV traz as 12', async () => {
    mockSession()
    mockMap(mapOf(twelveModalities))
    const captured = captureBlob()

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    expect(wrapper.text()).toContain('Exibindo 1–10 de 12')

    await findButton(wrapper, 'Exportar')!.trigger('click')

    expect(captured.blob).not.toBeNull()
    const csv = await captured.blob!.text()
    // A 12ª Modalidade está fora da página exibida: exportar a página atual a deixaria de fora.
    expect(csv).toContain('Modalidade 12')
    expect(csv).toContain('Modalidade 01')
  })

  // O filtro de Seguradora recorta MODALIDADES, não ofertas: `buildOffersCsv` emite TODAS as
  // ofertas de cada Modalidade que sobrevive ao filtro — igual ao painel, que também mostra todas
  // as Seguradoras ofertantes mesmo sob filtro de uma delas (o eixo de comparação da tela é a
  // Modalidade). Uma Modalidade que o filtro exclui não gera linha nenhuma; uma que sobrevive
  // leva TODAS as suas ofertas, não só a que casou com o filtro.
  it('com filtro de Seguradora: a Modalidade que sobrevive ao recorte leva TODAS as suas ofertas ao CSV; a excluída não gera linha', async () => {
    mockSession()
    mockMap(mapOf([fiancaLocaticia, execucao]))
    const captured = captureBlob()

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    await wrapper.findComponent(FiltersDrawer).vm.$emit('apply', {
      insurerId: 'ins-sombrero',
      branch: null,
      status: null,
      minInsurers: null,
      maxInsurers: null,
    })
    await flushAll()

    await findButton(wrapper, 'Exportar')!.trigger('click')

    const csv = await captured.blob!.text()
    // Fiança Locatícia aceita Sombrero e sobrevive ao filtro — o CSV traz TANTO Sombrero QUANTO
    // Excelsior para ela, porque o recorte não estreita as ofertas dentro da Modalidade.
    expect(csv).toContain('Fiança Locatícia')
    expect(csv).toContain('Sombrero Seguros S/A')
    expect(csv).toContain('Excelsior Seguros S.A.')
    // Garantia de Execução não aceita Sombrero: o filtro a exclui inteira, sem linha nenhuma.
    expect(csv).not.toContain('Garantia de Execução')
  })

  it('sai com BOM UTF-8 — sem ele o Excel pt-BR corrompe acentos com separador ";"', async () => {
    mockSession()
    mockMap(mapOf([execucao]))
    const captured = captureBlob()

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    await findButton(wrapper, 'Exportar')!.trigger('click')

    const csv = await captured.blob!.text()
    expect(csv.charCodeAt(0)).toBe(0xFEFF)
    expect(csv).toContain('Garantia de Execução')
  })
})

describe('RN-109 — "Exportar" desabilita quando não há o que exportar (mesmo critério da tela irmã)', () => {
  it('desabilitado durante o carregamento e habilita assim que os dados chegam', async () => {
    mockSession()
    let resolveMap: (value: ModalityMapResponse) => void = () => {}
    const deferred = new Promise<ModalityMapResponse>((resolve) => { resolveMap = resolve })
    registerEndpoint('/api/modality-map', { method: 'GET', handler: () => deferred })

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })

    expect(findButton(wrapper, 'Exportar')!.attributes('disabled')).toBeDefined()

    resolveMap(mapOf(threeModalities))
    await flushAll()

    expect(findButton(wrapper, 'Exportar')!.attributes('disabled')).toBeUndefined()
  })

  it('desabilitado no vazio de primeiro uso (nada importado ainda)', async () => {
    mockSession()
    mockMap(mapOf([]))

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    expect(findButton(wrapper, 'Exportar')!.attributes('disabled')).toBeDefined()
  })

  it('desabilitado no estado de erro da primeira carga', async () => {
    mockSession()
    registerEndpoint('/api/modality-map', {
      method: 'GET',
      handler: () => {
        throw new Error('falha de rede')
      },
    })

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    expect(findButton(wrapper, 'Exportar')!.attributes('disabled')).toBeDefined()
  })

  it('desabilitado no vazio por filtro (busca sem resultado) e habilita ao limpar', async () => {
    mockSession()
    mockMap(mapOf(threeModalities))

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    await wrapper.find('input[placeholder="Buscar por modalidade ou seguradora"]').setValue('zzz-nao-existe')
    await flushAll()

    expect(findButton(wrapper, 'Exportar')!.attributes('disabled')).toBeDefined()

    await findButton(wrapper, 'Limpar filtros')!.trigger('click')
    await flushAll()

    expect(findButton(wrapper, 'Exportar')!.attributes('disabled')).toBeUndefined()
  })
})

describe('RN-109 — a faixa de Nº de seguradoras aceita zero (que é falsy em JS)', () => {
  it('minInsurers/maxInsurers = 0 contam como filtro ativo e viram chip', async () => {
    mockSession()
    mockMap(mapOf(threeModalities))

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    await wrapper.findComponent(FiltersDrawer).vm.$emit('apply', {
      insurerId: null,
      branch: null,
      status: null,
      minInsurers: 0,
      maxInsurers: 0,
    })
    await flushAll()

    // `.filter(Boolean)`/`if (value)` engoliriam os dois zeros e o badge sumiria — a tela mentiria
    // sobre quantos recortes estão em vigor enquanto o corpo já mostra só as sem Seguradora.
    expect(findButton(wrapper, 'Filtros avançados')!.text()).toContain('2')
    expect(wrapper.find('.si-modality-map__chips').text()).toContain('0')

    // A faixa 0..0 deixa só a Modalidade sem nenhuma Seguradora ofertante.
    expect(wrapper.text()).toContain('Garantia Judicial')
    expect(wrapper.text()).not.toContain('Garantia de Execução')
  })
})

describe('RN-109 — a Fila de Revisão (RN-037) segue preservada atrás da feature-flag', () => {
  beforeEach(() => {
    mockSession()
    mockMap(mapOf(threeModalities, [pendingItem]))
  })

  it('oculta por padrão, mesmo havendo pendência no payload', async () => {
    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    expect(wrapper.text()).not.toContain('Fila de Revisão')
    expect(wrapper.text()).not.toContain('Seguro Garantia Aduaneira Especial')
    expect(findButton(wrapper, 'Reatribuir')).toBeUndefined()
  })

  it('visível com a flag ligada, com a pendência e as ações de curadoria intactas', async () => {
    flag.reviewQueue = true

    const wrapper = await mountSuspended(PageHarness, { route: '/mapa-de-modalidades', attachTo: document.body })
    await flushAll()

    expect(wrapper.text()).toContain('Fila de Revisão')
    expect(wrapper.text()).toContain('Seguro Garantia Aduaneira Especial')
    expect(findButton(wrapper, 'Reatribuir')).toBeDefined()
    expect(findButton(wrapper, 'Ignorar')).toBeDefined()
  })
})
