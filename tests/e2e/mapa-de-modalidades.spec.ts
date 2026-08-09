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
  branches: ['Public'],
  insurers: [
    { ...excelsior, count: 1, origins: ['Garantia Judicial'], acceptedBranches: ['Public'] },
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
 * Uma linha de dados da tabela — nunca a `<tr>` do painel expandido
 * (`si-modality-table__expanded-row`, sem a classe `v-data-table__tr`). `getByRole('row', { name })`
 * sozinho pega as duas quando o painel aberto também contém o termo buscado.
 */
function dataRow(page: Page, name: string | RegExp) {
  return page.locator('tr.v-data-table__tr', { hasText: name })
}

/** A linha do painel aberto referente a uma Seguradora (razão social). */
function offerRow(page: Page, insurerName: string) {
  return page.locator('.si-offer-panel__row', { hasText: insurerName })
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
    await expect(page.locator('.si-offer-panel')).toHaveCount(0)

    await page.getByText('Garantia de execução contratual', { exact: true }).click()

    const panel = page.locator('.si-offer-panel')
    await expect(panel).toHaveCount(1)
    await expect(panel.locator('.si-offer-panel__row')).toHaveCount(2)

    // O NÚCLEO da tela: as duas Seguradoras ofertam a mesma Modalidade em ramos DIFERENTES, e cada
    // uma mostra só o ramo que aceita — por extenso, jamais sigla ou contador.
    await expect(offerRow(page, 'Excelsior Seguros S.A.')).toContainText('Setor Público')
    await expect(offerRow(page, 'Excelsior Seguros S.A.')).not.toContainText('Setor Privado')
    await expect(offerRow(page, 'Pontal Companhia de Seguros')).toContainText('Setor Privado')
    await expect(offerRow(page, 'Pontal Companhia de Seguros')).not.toContainText('Setor Público')

    // Razão social no painel (a sigla serve ao resumo da linha fechada, onde falta espaço).
    await expect(panel.getByText('Excelsior Seguros S.A.')).toBeVisible()
    await expect(panel.getByText('Pontal Companhia de Seguros')).toBeVisible()

    // O rodapé que explica de onde vem o dado.
    await expect(panel.getByText(/Os ramos aceitos vêm das Modalidades Importadas/)).toBeVisible()

    // Fechar devolve a linha ao estado de leitura de topo.
    await page.getByText('Garantia de execução contratual', { exact: true }).click()
    await expect(page.locator('.si-offer-panel')).toHaveCount(0)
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
    await expect(offerRow(page, 'Excelsior Seguros S.A.')).toContainText('Setor Público')
  })

  test('painel de Modalidade sem nenhuma ofertante diz que ninguém oferta, em vez de listar linha vazia (RN-109)', async ({ page }) => {
    await mockMap(page)
    await gotoMap(page)

    const aduaneiraRow = dataRow(page, 'Garantia aduaneira')
    await expect(aduaneiraRow).toContainText('Nenhuma seguradora oferta')
    await expect(aduaneiraRow).toContainText(`0 de ${TOTAL_ACTIVE_INSURERS} seguradoras`)

    await page.getByText('Garantia aduaneira', { exact: true }).click()

    const panel = page.locator('.si-offer-panel')
    await expect(panel.getByText('Nenhuma Seguradora oferta esta Modalidade hoje.')).toBeVisible()
    await expect(panel.locator('.si-offer-panel__row')).toHaveCount(0)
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
    expect(lines).toContain('Garantia judicial;Inativa;Excelsior Seguros S.A.;Excelsior;Setor Público')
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
})
