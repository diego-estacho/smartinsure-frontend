import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'

// RN-109 (Mapa de Modalidades: listagem do catálogo INTEIRO — Ativas e Inativas — com linha
// expansível; o painel aberto lista as Seguradoras que OFERTAM, cada uma com os ramos que ELA
// aceita naquela Modalidade, escritos por extenso; `offered` exige Modalidade Ativa E ≥ 1
// Seguradora). Substituiu a matriz cruzada Seguradoras × Modalidades, descartada por virar grid de
// siglas e contadores — por isso este spec afirma o contrário do anterior: nenhuma sigla de ramo,
// nenhuma coluna por Seguradora.
// A Fila de Revisão (RN-037) segue OCULTA por feature-flag (OPEN-14): a implementação permanece
// (composable/BFF/dialogs, cobertos por testes unitários), mas não é exibida por padrão.
// BFF mockado via page.route (ADR-005/projeto `ui`): a página busca o mapa só no cliente
// (`import.meta.client`), então o mock intercepta de verdade e a jornada roda inteira contra dados
// fixos e determinísticos.

test.use({ viewport: { width: 1440, height: 900 } })

const excelsior = {
  insurerId: '01990000-0000-7000-8000-0000000e5c10',
  insurerName: 'Excelsior Seguros S.A.',
  insurerTradeName: 'Excelsior',
}
const pontal = {
  insurerId: '01990000-0000-7000-8000-00000000900a',
  insurerName: 'Pontal Companhia de Seguros',
  insurerTradeName: 'Pontal',
}

// Denominador do "N de M seguradoras" — Seguradoras Ativas do catálogo, vindo do servidor
// (nunca constante no cliente). Maior que as 2 que ofertam de propósito: é o que prova que o M
// não é a contagem local das ofertantes.
const TOTAL_ACTIVE_INSURERS = 4

/**
 * O catálogo do mock cobre os quatro casos que a tela precisa distinguir:
 * - `execucao`: duas Seguradoras que aceitam ramos DIFERENTES na MESMA Modalidade — a pergunta que
 *   a tela existe para responder, e o que a matriz de siglas não conseguia mostrar;
 * - `fianca`: Ativa com uma única ofertante;
 * - `judicial`: INATIVA **com** Seguradora vinculada e `offered: false` — a regra nova da RN-109;
 * - `aduaneira`: Ativa sem nenhuma ofertante (`offered: false`) — o painel honesto.
 *
 * A Excelsior aceita `Public` na `execucao` e `Private` na `judicial` — ramos DIFERENTES em
 * Modalidades diferentes. É o caso que dá sentido ao modo Seguradora (v2): a linha dela une os dois
 * ramos e o painel mostra qual ramo vale em cada Modalidade. Com todas as ofertas de uma Seguradora
 * no mesmo ramo, o modo pareceria uma repetição da linha fechada.
 */
const execucao = {
  modalityId: '01990000-0000-7000-8000-000000000301',
  name: 'Garantia de execução contratual',
  status: 'Active',
  offered: true,
  branches: ['Public', 'Private'],
  insurers: [
    { ...excelsior, count: 2, origins: ['Garantia de Licitação', 'Garantia de Execução'], acceptedBranches: ['Public'] },
    { ...pontal, count: 1, origins: ['Performance Bond'], acceptedBranches: ['Private'] },
  ],
}

const fianca = {
  modalityId: '01990000-0000-7000-8000-000000000302',
  name: 'Fiança locatícia',
  status: 'Active',
  offered: true,
  branches: ['Private'],
  insurers: [
    { ...pontal, count: 1, origins: ['Seguro Fiança Residencial'], acceptedBranches: ['Private'] },
  ],
}

const judicial = {
  modalityId: '01990000-0000-7000-8000-000000000303',
  name: 'Garantia judicial',
  status: 'Inactive',
  offered: false,
  branches: ['Private'],
  insurers: [
    { ...excelsior, count: 1, origins: ['Garantia Judicial'], acceptedBranches: ['Private'] },
  ],
}

const aduaneira = {
  modalityId: '01990000-0000-7000-8000-000000000304',
  name: 'Garantia aduaneira',
  status: 'Active',
  offered: false,
  branches: [],
  insurers: [],
}

function buildMap() {
  return {
    modalities: [execucao, fianca, judicial, aduaneira],
    pending: [],
    totalActiveInsurers: TOTAL_ACTIVE_INSURERS,
  }
}

/**
 * O `/api/me` (contexto do próprio acesso, RN-064) também precisa ser mockado, embora esta tela não
 * o consuma: o shell o chama, e o BFF o repassa ao backend real (ADR-008). A sessão sintética do
 * dev-auth (ADR-009) NÃO é um token que o backend aceite — com a API de pé, `/api/me` volta 401, o
 * `$api` redireciona para `/login` e a tela nunca renderiza. Sem este mock, a suíte só passa
 * enquanto o backend estiver fora do ar, o que é uma dependência invisível e traiçoeira.
 */
async function mockSession(page: Page) {
  await page.route('**/api/me', route => route.fulfill({
    json: {
      id: '00000000-0000-0000-0000-0000000000aa',
      name: 'Administrador de Dev',
      email: 'dev@smartinsure.local',
      status: 'Active',
      systemProfileName: 'Administrador do Sistema',
      activeBrokerageId: null,
      activePolicyHolderId: null,
      brokerages: [],
      policyHolders: [],
    },
  }))
}

async function mockMap(page: Page, json: unknown = buildMap()) {
  await page.route('**/api/modality-map**', route => route.fulfill({ json }))
}

async function gotoMap(page: Page) {
  await page.goto('/mapa-de-modalidades')
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('heading', { name: 'Mapa de Modalidades' })).toBeVisible()
}

/**
 * Uma linha de dados da tabela — nunca uma `<tr>` do painel expandido (`si-offer-panel__row` e
 * irmãs, todas sem a classe `v-data-table__tr`). `getByRole('row', { name })`
 * sozinho pega as duas quando o painel aberto também contém o termo buscado.
 */
function dataRow(page: Page, name: string | RegExp) {
  return page.locator('tr.v-data-table__tr', { hasText: name })
}

/**
 * A linha do painel aberto referente a um item-filho — Seguradora (razão social) no modo
 * Modalidade, Modalidade no modo Seguradora. O painel é genérico nos dois eixos, e o seletor
 * também.
 */
function offerRow(page: Page, childName: string) {
  return page.locator('.si-offer-panel__row', { hasText: childName })
}

/**
 * Quantos painéis estão abertos. Desde a v2 o painel do desktop NÃO tem elemento-raiz próprio: ele
 * emite `<tr>` REAIS da tabela (é o que faz a coluna de ramos cair sob a coluna de ramos da
 * linha-pai), então não existe mais um `.si-offer-panel` para contar. O cabeçalho do painel sai
 * exatamente uma vez por painel aberto — é ele que serve de âncora.
 */
function openPanels(page: Page) {
  return page.locator('.si-offer-panel__head-row')
}

/** Uma das opções do segmented control "Agrupar por" (`role="radio"`, WAI-ARIA Radio Group). */
function groupOption(page: Page, label: 'Modalidade' | 'Seguradora') {
  return page.getByRole('radio', { name: label, exact: true })
}

/**
 * Os TÍTULOS das linhas de dados, na ordem da tabela. Necessário porque `dataRow(page, nome)` casa
 * por texto em QUALQUER célula: no modo Seguradora a coluna "Modalidades" ecoa os nomes das
 * Modalidades ofertadas, então buscar "Garantia judicial" acharia a linha da Excelsior e não
 * provaria nada sobre o que é linha e o que é resumo.
 */
function rowTitles(page: Page) {
  return page.locator('tr.v-data-table__tr .si-modality-table__name')
}

test.describe('RN-109 Mapa de Modalidades — quem oferta o quê, e em qual ramo', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.request.post('/api/auth/dev-login')
    await mockSession(page)
  })

  test('lista o catálogo inteiro e, ao abrir a Modalidade, mostra cada Seguradora com os ramos que ELA aceita (RN-109)', async ({ page }) => {
    await mockMap(page)
    await gotoMap(page)

    // Catálogo inteiro na aba Todas: as quatro Modalidades, Ativas e Inativa.
    await expect(dataRow(page, 'Garantia de execução contratual')).toBeVisible()
    await expect(dataRow(page, 'Fiança locatícia')).toBeVisible()
    await expect(dataRow(page, 'Garantia judicial')).toBeVisible()
    await expect(dataRow(page, 'Garantia aduaneira')).toBeVisible()

    // Linha fechada: leitura de topo — sigla das ofertantes e a cobertura sobre o denominador do
    // servidor (2 de 4, não 2 de 2).
    const execucaoRow = dataRow(page, 'Garantia de execução contratual')
    await expect(execucaoRow).toContainText('Excelsior, Pontal')
    await expect(execucaoRow).toContainText(`2 de ${TOTAL_ACTIVE_INSURERS} seguradoras`)

    // Nenhum painel aberto na entrada — o catálogo é longo e abrir a primeira empurraria o resto
    // para fora da dobra.
    await expect(openPanels(page)).toHaveCount(0)

    await page.getByText('Garantia de execução contratual', { exact: true }).click()

    await expect(openPanels(page)).toHaveCount(1)
    await expect(page.locator('.si-offer-panel__row')).toHaveCount(2)

    // O NÚCLEO da tela: as duas Seguradoras ofertam a mesma Modalidade em ramos DIFERENTES, e cada
    // uma mostra só o ramo que aceita — por extenso, jamais sigla ou contador.
    await expect(offerRow(page, 'Excelsior Seguros S.A.')).toContainText('Setor Público')
    await expect(offerRow(page, 'Excelsior Seguros S.A.')).not.toContainText('Setor Privado')
    await expect(offerRow(page, 'Pontal Companhia de Seguros')).toContainText('Setor Privado')
    await expect(offerRow(page, 'Pontal Companhia de Seguros')).not.toContainText('Setor Público')

    // Razão social no painel (a sigla serve ao resumo da linha fechada, onde falta espaço — a
    // linha diz "Excelsior, Pontal", só o painel diz "Excelsior Seguros S.A.").
    await expect(page.getByText('Excelsior Seguros S.A.', { exact: true })).toBeVisible()
    await expect(page.getByText('Pontal Companhia de Seguros', { exact: true })).toBeVisible()

    // O rodapé que explica de onde vem o dado.
    await expect(page.getByText(/Os ramos aceitos vêm das Modalidades Importadas/)).toBeVisible()

    // Fechar devolve a linha ao estado de leitura de topo.
    await page.getByText('Garantia de execução contratual', { exact: true }).click()
    await expect(openPanels(page)).toHaveCount(0)
  })

  test('Modalidade Inativa COM Seguradora aparece no mapa, fica fora de Ofertadas e sozinha em Inativas (RN-109)', async ({ page }) => {
    await mockMap(page)
    await gotoMap(page)

    // Na aba Todas ela aparece com a situação Inativa — o Mapa mostra o catálogo inteiro.
    await expect(dataRow(page, 'Garantia judicial')).toContainText('Inativa')

    // Os badges das abas contam o conjunto NÃO filtrado: 4 no total, 2 ofertadas, 1 inativa.
    await expect(page.getByRole('tab', { name: /Todas/ })).toContainText('4')
    await expect(page.getByRole('tab', { name: /Ofertadas/ })).toContainText('2')
    await expect(page.getByRole('tab', { name: /Inativas/ })).toContainText('1')

    // Ofertadas = Ativa E ≥ 1 Seguradora. A Inativa tem Seguradora e mesmo assim fica de fora; a
    // Ativa sem nenhuma ofertante também.
    await page.getByRole('tab', { name: /Ofertadas/ }).click()
    await expect(dataRow(page, 'Garantia de execução contratual')).toBeVisible()
    await expect(dataRow(page, 'Fiança locatícia')).toBeVisible()
    await expect(dataRow(page, 'Garantia judicial')).toHaveCount(0)
    await expect(dataRow(page, 'Garantia aduaneira')).toHaveCount(0)

    // Inativas traz exatamente a Inativa — e ela continua tendo Seguradora ofertante para ler.
    await page.getByRole('tab', { name: /Inativas/ }).click()
    await expect(dataRow(page, 'Garantia judicial')).toBeVisible()
    await expect(dataRow(page, 'Garantia de execução contratual')).toHaveCount(0)
    await expect(page.getByText('Exibindo 1–1 de 1')).toBeVisible()

    await page.getByText('Garantia judicial', { exact: true }).click()
    await expect(offerRow(page, 'Excelsior Seguros S.A.')).toContainText('Setor Privado')
  })

  test('painel de Modalidade sem nenhuma ofertante diz que ninguém oferta, em vez de listar linha vazia (RN-109)', async ({ page }) => {
    await mockMap(page)
    await gotoMap(page)

    const aduaneiraRow = dataRow(page, 'Garantia aduaneira')
    await expect(aduaneiraRow).toContainText('Nenhuma seguradora oferta')
    await expect(aduaneiraRow).toContainText(`0 de ${TOTAL_ACTIVE_INSURERS} seguradoras`)

    await page.getByText('Garantia aduaneira', { exact: true }).click()

    await expect(openPanels(page)).toHaveCount(1)
    await expect(page.getByText('Nenhuma Seguradora oferta esta Modalidade hoje.')).toBeVisible()
    await expect(page.locator('.si-offer-panel__row')).toHaveCount(0)
  })

  test('busca por nome de Seguradora recorta o catálogo para as Modalidades que ela oferta', async ({ page }) => {
    await mockMap(page)
    await gotoMap(page)

    await page.getByPlaceholder('Buscar por modalidade ou seguradora').fill('Excelsior')

    // A Excelsior oferta Execução e Judicial; a Fiança é só da Pontal e a Aduaneira não tem ninguém.
    await expect(dataRow(page, 'Garantia de execução contratual')).toBeVisible()
    await expect(dataRow(page, 'Garantia judicial')).toBeVisible()
    await expect(dataRow(page, 'Fiança locatícia')).toHaveCount(0)
    await expect(dataRow(page, 'Garantia aduaneira')).toHaveCount(0)

    // A busca também alcança o nome da Modalidade, sem acento e sem caixa.
    await page.getByPlaceholder('Buscar por modalidade ou seguradora').fill('fianca')
    await expect(dataRow(page, 'Fiança locatícia')).toBeVisible()
    await expect(dataRow(page, 'Garantia judicial')).toHaveCount(0)
  })

  test('Exportar baixa o CSV no grão da oferta e fica desabilitado quando não há o que exportar', async ({ page }) => {
    await mockMap(page)
    await gotoMap(page)

    const exportButton = page.getByRole('button', { name: 'Exportar' })
    await expect(exportButton).toBeEnabled()

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      exportButton.click(),
    ])

    expect(download.suggestedFilename()).toBe('mapa-de-modalidades.csv')

    // Grão da OFERTA: uma linha por (Modalidade, Seguradora, ramo aceito). A Aduaneira, sem
    // ofertante, não gera linha nenhuma; a Inativa gera, com a situação escrita por extenso.
    const stream = await download.createReadStream()
    const chunks: Buffer[] = []
    for await (const chunk of stream) chunks.push(Buffer.from(chunk))
    const csv = Buffer.concat(chunks).toString('utf8')

    const lines = csv.split('\n').map(line => line.trim()).filter(Boolean)
    expect(lines[0]).toBe('Modalidade;Situação;Seguradora;Sigla;Ramo aceito')
    expect(lines).toContain('Garantia de execução contratual;Ativa;Excelsior Seguros S.A.;Excelsior;Setor Público')
    expect(lines).toContain('Garantia de execução contratual;Ativa;Pontal Companhia de Seguros;Pontal;Setor Privado')
    expect(lines).toContain('Garantia judicial;Inativa;Excelsior Seguros S.A.;Excelsior;Setor Privado')
    expect(lines.some(line => line.startsWith('Garantia aduaneira'))).toBe(false)
    expect(lines).toHaveLength(5) // cabeçalho + 2 (Execução) + 1 (Fiança) + 1 (Judicial)

    // Sem nada no recorte, "Exportar" não baixa um CSV só de cabeçalho: ele desabilita.
    await page.getByPlaceholder('Buscar por modalidade ou seguradora').fill('zzz-nao-existe')
    await expect(exportButton).toBeDisabled()
  })

  test('vazio por filtro cita o termo buscado e "Limpar filtros" devolve o catálogo', async ({ page }) => {
    await mockMap(page)
    await gotoMap(page)

    await page.getByPlaceholder('Buscar por modalidade ou seguradora').fill('zzz-nao-existe')

    await expect(page.getByRole('heading', { name: 'Nenhuma Modalidade encontrada' })).toBeVisible()
    await expect(page.getByText('zzz-nao-existe')).toBeVisible()

    await page.getByRole('button', { name: 'Limpar filtros' }).click()

    await expect(dataRow(page, 'Garantia de execução contratual')).toBeVisible()
    await expect(dataRow(page, 'Garantia aduaneira')).toBeVisible()
  })

  test('erro na primeira carga mostra "Tentar novamente" e recupera ao tentar de novo', async ({ page }) => {
    // ofetch tenta de novo automaticamente 1x em GET com 5xx (retry embutido) — falhar só na
    // primeira tentativa seria mascarado pelo retry transparente antes do catch da página rodar.
    // Falhar nas duas primeiras força o estado de erro a aparecer de verdade.
    let attempt = 0
    await page.route('**/api/modality-map**', async (route) => {
      attempt += 1
      if (attempt <= 2) {
        await route.fulfill({ status: 500, json: { message: 'falha simulada' } })

        return
      }
      await route.fulfill({ json: buildMap() })
    })

    await page.goto('/mapa-de-modalidades')
    await page.waitForLoadState('networkidle')

    await expect(page.getByRole('heading', { name: 'Não foi possível carregar o mapa' })).toBeVisible()
    await expect(page.getByText(/integração está instável/)).toBeVisible()

    await page.getByRole('button', { name: 'Tentar novamente' }).click()

    await expect(dataRow(page, 'Garantia de execução contratual')).toBeVisible()
    expect(attempt).toBeGreaterThanOrEqual(3)
  })

  test('vazio de primeiro uso esconde o card de filtros inteiro e oferece Atualizar', async ({ page }) => {
    await mockMap(page, { modalities: [], pending: [], totalActiveInsurers: TOTAL_ACTIVE_INSURERS })
    await gotoMap(page)

    await expect(page.getByRole('heading', { name: 'Você ainda não tem Modalidades Importadas' })).toBeVisible()

    // Sem card de filtros: não há aba a alcançar nem termo que possa achar algo.
    await expect(page.getByRole('tab', { name: /Todas/ })).toHaveCount(0)
    await expect(page.getByPlaceholder('Buscar por modalidade ou seguradora')).toHaveCount(0)

    await expect(page.getByRole('button', { name: 'Atualizar agora' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Exportar' })).toBeDisabled()
  })

  test('a Fila de Revisão continua oculta por padrão (OPEN-14), mesmo havendo pendência no payload', async ({ page }) => {
    await mockMap(page, {
      ...buildMap(),
      pending: [{
        importedModalityId: '01990000-0000-7000-8000-000000000401',
        insurerId: excelsior.insurerId,
        insurerName: excelsior.insurerName,
        originName: 'Seguro Garantia Judicial',
        branch: 'Public',
        engineModalityName: 'GAR_JUD',
        groupName: 'Garantias',
      }],
    })
    await gotoMap(page)

    await expect(page.getByRole('heading', { name: 'Fila de Revisão' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Reatribuir' })).toHaveCount(0)
  })

  // --- v2: agrupamento alternável -------------------------------------------------------------

  test('"Agrupar por: Seguradora" inverte o índice — linha por Seguradora, sem Situação, e o painel diz o ramo aceito em CADA Modalidade', async ({ page }) => {
    await mockMap(page)
    await gotoMap(page)

    // Estado padrão: Modalidade. O controle é um radiogroup — o estado vive em `aria-checked`.
    await expect(groupOption(page, 'Modalidade')).toBeChecked()
    await expect(groupOption(page, 'Seguradora')).not.toBeChecked()
    await expect(rowTitles(page)).toHaveText([
      'Garantia de execução contratual',
      'Fiança locatícia',
      'Garantia judicial',
      'Garantia aduaneira',
    ])

    await groupOption(page, 'Seguradora').click()
    await expect(groupOption(page, 'Seguradora')).toBeChecked()

    // Linha = Seguradora, em ordem de razão social. A Aduaneira não tem ofertante e a Seguradora
    // que não oferta nada não vira linha vazia: só as 2 que ofertam entram.
    await expect(rowTitles(page)).toHaveText([
      'Excelsior Seguros S.A.',
      'Pontal Companhia de Seguros',
    ])

    // A grade do modo Seguradora perde `Situação` (atributo da Modalidade, não da Seguradora) e
    // ganha os rótulos do eixo novo.
    await expect(page.getByRole('columnheader', { name: 'Situação', exact: true })).toHaveCount(0)
    await expect(page.getByRole('columnheader', { name: 'Seguradora', exact: true })).toBeVisible()
    await expect(page.getByRole('columnheader', { name: 'Ramos aceitos', exact: true })).toBeVisible()
    await expect(page.getByRole('columnheader', { name: 'Modalidades', exact: true })).toBeVisible()

    // Linha fechada da Excelsior: UNIÃO dos ramos aceitos nas Modalidades do recorte (ela aceita
    // Público na Execução e Privado na Judicial), contagem de Modalidades e os nomes no resumo.
    const excelsiorRow = dataRow(page, 'Excelsior Seguros S.A.')
    await expect(excelsiorRow).toContainText('Setor Privado')
    await expect(excelsiorRow).toContainText('Setor Público')
    await expect(excelsiorRow).toContainText('2 modalidades ofertadas')
    await expect(excelsiorRow).toContainText('Garantia de execução contratual, Garantia judicial')

    // A Pontal oferta 2 Modalidades, as duas só em Privado — a união NÃO inventa o ramo da outra.
    const pontalRow = dataRow(page, 'Pontal Companhia de Seguros')
    await expect(pontalRow).toContainText('Setor Privado')
    await expect(pontalRow).not.toContainText('Setor Público')
    await expect(pontalRow).toContainText('2 modalidades ofertadas')

    // Rodapé conta SEGURADORAS neste modo (4 Modalidades → 2 Seguradoras).
    await expect(page.getByText('Exibindo 1–2 de 2')).toBeVisible()

    // O NÚCLEO do modo: aberto o painel da Excelsior, cada Modalidade mostra o ramo que ELA aceita
    // ALI — e são ramos diferentes entre as duas linhas do mesmo painel.
    await page.getByText('Excelsior Seguros S.A.', { exact: true }).click()

    await expect(openPanels(page)).toHaveCount(1)
    await expect(page.locator('.si-offer-panel__row')).toHaveCount(2)
    await expect(offerRow(page, 'Garantia de execução contratual')).toContainText('Setor Público')
    await expect(offerRow(page, 'Garantia de execução contratual')).not.toContainText('Setor Privado')
    await expect(offerRow(page, 'Garantia judicial')).toContainText('Setor Privado')
    await expect(offerRow(page, 'Garantia judicial')).not.toContainText('Setor Público')

    // Cabeçalho e nota do painel falam do eixo ativo — no eixo Seguradora o painel lista
    // Modalidades, então o rótulo da primeira coluna dele é "Modalidade".
    await expect(openPanels(page)).toContainText('Modalidade')
    await expect(openPanels(page)).toContainText('Ramos aceitos')
    await expect(page.getByText(/Lista das Modalidades que esta Seguradora oferta hoje/)).toBeVisible()

    // Voltar para Modalidade devolve o eixo original e RECOLHE o painel que estava aberto.
    await groupOption(page, 'Modalidade').click()

    await expect(groupOption(page, 'Modalidade')).toBeChecked()
    await expect(openPanels(page)).toHaveCount(0)
    await expect(page.getByRole('columnheader', { name: 'Situação', exact: true })).toBeVisible()
    await expect(rowTitles(page)).toHaveText([
      'Garantia de execução contratual',
      'Fiança locatícia',
      'Garantia judicial',
      'Garantia aduaneira',
    ])
    await expect(page.getByText('Exibindo 1–4 de 4')).toBeVisible()
  })

  test('trocar o agrupamento preserva a busca e a aba, e só descarta a expansão', async ({ page }) => {
    await mockMap(page)
    await gotoMap(page)

    const searchField = page.getByPlaceholder('Buscar por modalidade ou seguradora')
    const inactiveTab = page.getByRole('tab', { name: /Inativas/ })

    // Recorte de partida: aba Inativas + busca por Seguradora. Sobra só a Judicial.
    await inactiveTab.click()
    await searchField.fill('Excelsior')
    await expect(rowTitles(page)).toHaveText(['Garantia judicial'])

    // Uma linha aberta antes da troca — é o que precisa ser descartado (e só isso).
    await page.getByText('Garantia judicial', { exact: true }).click()
    await expect(openPanels(page)).toHaveCount(1)

    await groupOption(page, 'Seguradora').click()

    // O recorte sobrevive à troca de eixo: mesma busca, mesma aba. O agrupamento é estado de
    // VISUALIZAÇÃO — reprojeta o resultado, não o estreita nem o alarga.
    await expect(searchField).toHaveValue('Excelsior')
    await expect(inactiveTab).toHaveAttribute('aria-selected', 'true')

    // A expansão, ao contrário, é descartada: nenhuma linha nasce aberta no eixo novo.
    await expect(openPanels(page)).toHaveCount(0)

    // O recorte (aba Inativas) atravessa a projeção: a Excelsior aparece com APENAS a Modalidade
    // Inativa — singular no rótulo — e o rodapé conta 1 Seguradora.
    await expect(rowTitles(page)).toHaveText(['Excelsior Seguros S.A.'])
    await expect(dataRow(page, 'Excelsior Seguros S.A.')).toContainText('1 modalidade ofertada')
    await expect(page.getByText('Exibindo 1–1 de 1')).toBeVisible()

    await page.getByText('Excelsior Seguros S.A.', { exact: true }).click()
    await expect(page.locator('.si-offer-panel__row')).toHaveCount(1)
    await expect(offerRow(page, 'Garantia judicial')).toContainText('Setor Privado')

    // E de volta: o recorte continua intacto e a expansão do eixo Seguradora também é descartada.
    await groupOption(page, 'Modalidade').click()

    await expect(searchField).toHaveValue('Excelsior')
    await expect(inactiveTab).toHaveAttribute('aria-selected', 'true')
    await expect(openPanels(page)).toHaveCount(0)
    await expect(rowTitles(page)).toHaveText(['Garantia judicial'])
  })
})
