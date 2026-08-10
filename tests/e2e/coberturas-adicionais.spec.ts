import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'

// RN-108 (disponibilidade da Cobertura Adicional canônica derivada dos vínculos ativos; catálogo
// curto + matriz de vínculos dentro da linha expandida, agrupamento por linha), RN-043 (vínculo
// MANUAL da Importada à canônica — sem vínculo fica pendente de mapeamento, Vincular/Ignorar
// resolvem a fila) e RN-046 (desvincular o último vínculo Ativo derruba a cobertura a
// "sem vínculo ativo" — ela deixa de ser oferecida na cotação).
// BFF mockado via page.route (ADR-005/projeto `ui`): a página busca o mapa só no cliente
// (`import.meta.client`), então o mock intercepta de verdade — diferente de telas com fetch em
// SSR (TD-007/Corretoras), esta jornada roda inteira contra dados fixos e determinísticos.

test.use({ viewport: { width: 1440, height: 900 } })

const insurerAlfa = { id: '01990000-0000-7000-8000-0000000a1fa0', name: 'Seguradora Alfa', tradeName: null }
const insurerBeta = { id: '01990000-0000-7000-8000-0000000be7a0', name: 'Seguradora Beta', tradeName: null }

const coverageMultaId = '01990000-0000-7000-8000-000000000601'
const coverageRescisaoId = '01990000-0000-7000-8000-000000000602'

function buildCoverages() {
  return [
    {
      id: coverageMultaId,
      name: 'Multa',
      status: 'Active',
      availability: 'Offered',
      linked: [
        {
          importedCoverageId: '01990000-0000-7000-8000-000000000701',
          insurerId: insurerAlfa.id,
          insurerName: insurerAlfa.name,
          insurerTradeName: insurerAlfa.tradeName,
          modalityName: 'Fiança locatícia',
          coverageName: 'Multa Contratual',
          status: 'Active',
        },
        {
          importedCoverageId: '01990000-0000-7000-8000-000000000702',
          insurerId: insurerBeta.id,
          insurerName: insurerBeta.name,
          insurerTradeName: insurerBeta.tradeName,
          modalityName: 'Fiança comercial',
          coverageName: 'Multas e Penalidades',
          status: 'Active',
        },
      ],
    },
    {
      id: coverageRescisaoId,
      name: 'Rescisão contratual',
      status: 'Active',
      availability: 'Offered',
      linked: [
        {
          importedCoverageId: '01990000-0000-7000-8000-000000000703',
          insurerId: insurerBeta.id,
          insurerName: insurerBeta.name,
          insurerTradeName: insurerBeta.tradeName,
          modalityName: 'Fiança comercial',
          coverageName: 'Rescisão Antecipada',
          status: 'Active',
        },
      ],
    },
  ]
}

function buildPending() {
  return [
    {
      id: '01990000-0000-7000-8000-000000000801',
      importedModalityId: '01990000-0000-7000-8000-000000000901',
      insurerId: insurerAlfa.id,
      insurerName: insurerAlfa.name,
      insurerTradeName: insurerAlfa.tradeName,
      modalityName: 'Fiança locatícia',
      coverageName: 'Multa Contratual Adicional',
      importedAt: '2026-08-01T00:00:00Z',
    },
    {
      id: '01990000-0000-7000-8000-000000000802',
      importedModalityId: '01990000-0000-7000-8000-000000000902',
      insurerId: insurerBeta.id,
      insurerName: insurerBeta.name,
      insurerTradeName: insurerBeta.tradeName,
      modalityName: 'Fiança comercial',
      coverageName: 'Multa por Atraso',
      importedAt: '2026-08-02T00:00:00Z',
    },
  ]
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

/** Registra o GET do mapa respondendo sempre com o estado ATUAL dos closures (mutação otimista). */
async function mockMap(page: Page, state: { coverages: unknown[], pending: unknown[] }) {
  await page.route('**/api/additional-coverage-map**', route =>
    route.fulfill({ json: { coverages: state.coverages, pending: state.pending } }))
}

async function gotoCatalog(page: Page) {
  await page.goto('/coberturas-adicionais')
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('heading', { name: 'Coberturas adicionais', exact: true })).toBeVisible()
}

/**
 * Uma linha de dados da tabela (catálogo ou pendências) — nunca a `<tr>` do painel expandido
 * (`si-catalog-table__expanded-row`, sem a classe `v-data-table__tr`). `getByRole('row', { name })`
 * sozinho pega as duas quando o painel aberto também contém o termo buscado.
 */
function dataRow(page: Page, name: string | RegExp) {
  return page.locator('tr.v-data-table__tr', { hasText: name })
}

/** Vuetify: o `.v-field__input` intercepta o clique — clicar direto no `.v-select` abre a lista. */
async function selectDrawerFilter(page: Page, groupLabel: string, optionName: string) {
  const group = page.locator('.si-coverage-filters__group', { hasText: groupLabel })
  await group.locator('.v-select').click()
  await page.getByRole('option', { name: optionName, exact: true }).click()
}

test.describe('RN-108/RN-043/RN-046 Coberturas Adicionais — curadoria da matriz de vínculos', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.request.post('/api/auth/dev-login')
    await mockSession(page)
  })

  test('abre com a primeira cobertura expandida; expandir outra linha agrupa por linha, não globalmente (RN-108)', async ({ page }) => {
    await mockMap(page, { coverages: buildCoverages(), pending: [] })
    await gotoCatalog(page)

    // A primeira cobertura (Multa) já vem expandida — sua matriz mostra as duas seguradoras.
    const multaPanel = page.locator('.si-link-matrix').filter({ hasText: 'Multa Contratual' })
    await expect(multaPanel).toBeVisible()
    await expect(multaPanel.locator('.si-link-matrix__group-header').getByText('Seguradora Alfa')).toBeVisible()
    await expect(multaPanel.locator('.si-link-matrix__group-header').getByText('Seguradora Beta')).toBeVisible()

    // Rescisão contratual ainda está fechada.
    await expect(page.locator('.si-link-matrix').filter({ hasText: 'Rescisão Antecipada' })).toBeHidden()

    // Expande a segunda linha: sua própria matriz aparece, sem afetar a de Multa.
    await page.getByText('Rescisão contratual', { exact: true }).click()
    const rescisaoPanel = page.locator('.si-link-matrix').filter({ hasText: 'Rescisão Antecipada' })
    await expect(rescisaoPanel).toBeVisible()
    await expect(rescisaoPanel.locator('.si-link-matrix__group-header').getByText('Seguradora Beta')).toBeVisible()
    await expect(multaPanel).toBeVisible()

    // Reagrupa SÓ a linha de Rescisão para modalidade — vira o cabeçalho de grupo por Modalidade.
    // `role="radio"`, não `button`: os dois `SiButton` soltos que faziam esse toggle viraram um
    // `SiSegmentedControl` do kit (radiogroup do WAI-ARIA — seleção única entre opções sempre
    // visíveis), e o papel semântico mudou junto.
    await rescisaoPanel.getByRole('radio', { name: 'Agrupar por modalidade' }).click()
    await expect(rescisaoPanel.locator('.si-link-matrix__group-header').getByText('Fiança comercial')).toBeVisible()

    // A de Multa continua agrupada por seguradora — a troca é por linha, não global.
    await expect(multaPanel.locator('.si-link-matrix__group-header').getByText('Seguradora Alfa')).toBeVisible()
    await expect(multaPanel.locator('.si-link-matrix__group-header').getByText('Seguradora Beta')).toBeVisible()
  })

  test('filtra por Seguradora e some a cobertura que fica sem nenhum vínculo correspondente', async ({ page }) => {
    await mockMap(page, { coverages: buildCoverages(), pending: [] })
    await gotoCatalog(page)

    await expect(dataRow(page, /Multa/)).toBeVisible()
    await expect(dataRow(page, /Rescisão contratual/)).toBeVisible()

    await page.getByRole('button', { name: 'Filtros avançados' }).click()
    await selectDrawerFilter(page, 'Seguradora', insurerAlfa.name)
    await page.getByRole('button', { name: 'Aplicar filtros' }).click()

    // Rescisão só tem vínculo com a Beta — some por completo. Multa tem vínculo com a Alfa — fica.
    await expect(dataRow(page, /Rescisão contratual/)).toHaveCount(0)
    await expect(dataRow(page, /Multa/)).toBeVisible()

    // Com filtro ativo: subtítulo da linha vira "de N no total" e o cabeçalho do painel mostra "X de N".
    await expect(page.getByText('de 2 no total')).toBeVisible()
    const multaPanel = page.locator('.si-link-matrix').filter({ hasText: 'Multa Contratual' })
    await expect(multaPanel.getByText('1 de 2 vínculos')).toBeVisible()

    // O chip do filtro ativo aparece com "Limpar filtros" ao lado.
    await expect(page.getByText(insurerAlfa.name).first()).toBeVisible()
    await page.getByRole('button', { name: 'Limpar filtros' }).click()
    await expect(dataRow(page, /Rescisão contratual/)).toBeVisible()
  })

  test('desvincula um vínculo que NÃO é o último ativo — o dialog confirma sem avisar consequência (RN-046)', async ({ page }) => {
    const state = { coverages: buildCoverages(), pending: [] as unknown[] }
    await mockMap(page, state)

    let unlinked = false
    await page.route('**/api/imported-additional-coverages/*/unlink', async (route) => {
      unlinked = true
      state.coverages = [
        { ...buildCoverages()[0]!, linked: [buildCoverages()[0]!.linked[1]!] },
        buildCoverages()[1]!,
      ]
      await route.fulfill({ json: { importedCoverageId: '01990000-0000-7000-8000-000000000701' } })
    })

    await gotoCatalog(page)

    const multaPanel = page.locator('.si-link-matrix').filter({ hasText: 'Multa Contratual' })
    await multaPanel.locator('.si-link-matrix__row', { hasText: 'Multa Contratual' })
      .getByRole('button', { name: 'Desvincular' })
      .click()

    const dialog = page.locator('.v-dialog')
    await expect(dialog.getByText('Desvincular Cobertura Adicional Importada')).toBeVisible()
    await expect(dialog.getByText('A Cobertura Adicional Importada volta a ficar pendente de mapeamento')).toBeVisible()
    await expect(dialog.getByText('deixa de ser oferecida na cotação')).toHaveCount(0)

    await dialog.getByRole('button', { name: 'Confirmar' }).click()

    await expect(page.getByText('Multa Contratual desvinculada de Seguradora Alfa.')).toBeVisible()
    expect(unlinked).toBe(true)
  })

  test('desvincula o ÚLTIMO vínculo ativo de uma cobertura Oferecida — o dialog avisa que ela deixa de ser oferecida (RN-046)', async ({ page }) => {
    const state = { coverages: buildCoverages(), pending: [] as unknown[] }
    await mockMap(page, state)

    let unlinked = false
    await page.route('**/api/imported-additional-coverages/*/unlink', async (route) => {
      unlinked = true
      state.coverages = [
        buildCoverages()[0]!,
        { ...buildCoverages()[1]!, availability: 'NoActiveLink', linked: [] },
      ]
      await route.fulfill({ json: { importedCoverageId: '01990000-0000-7000-8000-000000000703' } })
    })

    await gotoCatalog(page)

    // Expande Rescisão contratual — único vínculo ativo dela.
    await page.getByText('Rescisão contratual', { exact: true }).click()
    const rescisaoPanel = page.locator('.si-link-matrix').filter({ hasText: 'Rescisão Antecipada' })
    await rescisaoPanel.getByRole('button', { name: 'Desvincular' }).click()

    const dialog = page.locator('.v-dialog')
    await expect(dialog.getByText('Desvincular Cobertura Adicional Importada')).toBeVisible()
    await expect(dialog.getByText(/última Cobertura Adicional Importada Ativa vinculada a/)).toBeVisible()
    await expect(dialog.getByText('deixa de ser oferecida na cotação')).toBeVisible()

    await dialog.getByRole('button', { name: 'Confirmar' }).click()

    await expect(page.getByText('Rescisão Antecipada desvinculada de Seguradora Beta.')).toBeVisible()
    expect(unlinked).toBe(true)
  })

  test('aba Pendentes de mapeamento: resolve um item Vinculando e outro Ignorando (RN-043)', async ({ page }) => {
    const state = { coverages: buildCoverages(), pending: buildPending() }
    await mockMap(page, state)

    let linkedBody: Record<string, unknown> | null = null
    await page.route('**/api/imported-additional-coverages/*/link', async (route) => {
      linkedBody = route.request().postDataJSON() as Record<string, unknown>
      state.pending = state.pending.filter(item => item.id !== '01990000-0000-7000-8000-000000000801')
      await route.fulfill({ json: { importedCoverageId: '01990000-0000-7000-8000-000000000801', additionalCoverageId: coverageMultaId } })
    })

    let ignored = false
    await page.route('**/api/imported-additional-coverages/*/ignore', async (route) => {
      ignored = true
      state.pending = state.pending.filter(item => item.id !== '01990000-0000-7000-8000-000000000802')
      await route.fulfill({ json: { importedCoverageId: '01990000-0000-7000-8000-000000000802' } })
    })

    await gotoCatalog(page)

    await page.getByRole('tab', { name: /Pendentes de mapeamento/ }).click()
    await expect(page.getByText('Multa Contratual Adicional')).toBeVisible()
    await expect(page.getByText('Multa por Atraso')).toBeVisible()

    // Vincular: escolhe a canônica "Multa" no seletor do dialog.
    const linkRow = dataRow(page, /Multa Contratual Adicional/)
    await expect(async () => {
      await linkRow.getByRole('button', { name: 'Vincular' }).click()
      await expect(page.locator('.v-dialog')).toBeVisible({ timeout: 1500 })
    }).toPass({ timeout: 15_000 })

    const linkDialog = page.locator('.v-dialog')
    await expect(linkDialog.getByText('Vincular Cobertura Adicional Importada')).toBeVisible()
    await linkDialog.locator('.v-select').click()
    await page.getByRole('option', { name: 'Multa', exact: true }).click()
    await linkDialog.getByRole('button', { name: 'Confirmar vínculo' }).click()

    await expect(page.getByText('Multa Contratual Adicional vinculada — Seguradora Alfa.')).toBeVisible()
    expect(linkedBody).toEqual({ additionalCoverageId: coverageMultaId })
    await expect(page.getByText('Multa Contratual Adicional')).toHaveCount(0)

    // Ignorar o item restante.
    const ignoreRow = dataRow(page, /Multa por Atraso/)
    await ignoreRow.getByRole('button', { name: 'Ignorar' }).click()

    const ignoreDialog = page.locator('.v-dialog')
    await expect(ignoreDialog.getByText('Ignorar Cobertura Adicional Importada')).toBeVisible()
    await ignoreDialog.getByRole('button', { name: 'Confirmar' }).click()

    await expect(page.getByText('Multa por Atraso ignorada — Seguradora Beta.')).toBeVisible()
    expect(ignored).toBe(true)

    // Fila vazia: vazio de SUCESSO, sem CTA.
    await expect(page.getByText('Nada pendente de mapeamento')).toBeVisible()
  })

  test('vazio por filtro sem resultado mostra "Limpar filtros" e restaura o catálogo ao clicar', async ({ page }) => {
    await mockMap(page, { coverages: buildCoverages(), pending: [] })
    await gotoCatalog(page)

    await page.getByPlaceholder('Buscar por cobertura, seguradora, modalidade ou nome de origem').fill('zzz-nao-existe')

    await expect(page.getByRole('heading', { name: 'Nenhuma Cobertura Adicional encontrada' })).toBeVisible()
    await expect(page.getByText('zzz-nao-existe')).toBeVisible()

    await page.getByRole('button', { name: 'Limpar filtros' }).click()

    await expect(dataRow(page, /Multa/)).toBeVisible()
    await expect(dataRow(page, /Rescisão contratual/)).toBeVisible()
  })

  test('erro ao carregar o catálogo mostra "Tentar novamente" e recupera ao tentar de novo', async ({ page }) => {
    // ofetch tenta de novo automaticamente 1x em GET com 5xx (retry embutido) — falhar só na
    // primeira tentativa seria mascarado pelo retry transparente antes do catch da página rodar.
    // Falhar nas duas primeiras força o estado de erro a aparecer de verdade.
    let attempt = 0
    await page.route('**/api/additional-coverage-map**', async (route) => {
      attempt += 1
      if (attempt <= 2) {
        await route.fulfill({ status: 500, json: { message: 'falha simulada' } })
        return
      }
      await route.fulfill({ json: { coverages: buildCoverages(), pending: [] } })
    })

    await page.goto('/coberturas-adicionais')
    await page.waitForLoadState('networkidle')

    await expect(page.getByRole('heading', { name: 'Não foi possível carregar o catálogo' })).toBeVisible()
    await expect(page.getByText(/integração está instável/)).toBeVisible()

    await page.getByRole('button', { name: 'Tentar novamente' }).click()

    await expect(dataRow(page, /Multa/)).toBeVisible()
    expect(attempt).toBeGreaterThanOrEqual(3)
  })
})
