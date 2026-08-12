<script setup lang="ts">
/**
 * Vitrine do design system (ADR-013 §7). Rota só de desenvolvimento (removida do build
 * de produção — ver nuxt.config.ts). Consumidor vivo que valida os wrappers `Si` e serve
 * de documentação/onboarding. Componente novo entra aqui.
 */
import type { MapRowChild } from '~/composables/useModalityMapCuration'
import { required, email, cpfCnpj } from '~/lib/rules'

useHead({ title: 'SmartInsure · Vitrine UI' })

const text = ref('')
const notes = ref('')
const selected = ref<string | null>(null)
const checked = ref(true)
const switchOn = ref(true)
const radioOption = ref('a')
const tab = ref('cotacoes')
const panel = ref<number>()
const dialog = ref(false)
const menu = ref(false)
const snackbar = ref(false)
const progress = ref(65)

const tablePage = ref(1)
const tablePerPage = ref(10)

// Variante sem o resumo embutido ("Mostrando N de total") — só Coberturas adicionais liga
// `hide-summary` (rodapé já monta o próprio "Exibindo X–Y de Z", handoff §5); refs isoladas
// pra não acoplar às do card acima (ADR-022 — kit ganha prop nova, vitrine mostra as duas).
const tablePageNoSummary = ref(1)
const tablePerPageNoSummary = ref(10)

// Stepper (DS): etapas concluída/atual/futura. `current` clicável volta a etapas já alcançadas.
const stepperStep = ref(1)
const stepperSteps = [
  { label: 'Dados', description: 'Tomador e vigência' },
  { label: 'Coberturas', description: 'Limites e franquia' },
  { label: 'Revisão', description: 'Confirmar proposta' },
  { label: 'Emissão' },
]

// SiSegmentedControl (ADR-022): "Agrupar por" — mesmas opções do LinkMatrix migrado.
const segmentedControlSample = ref('modality')
const segmentedControlOptions = [
  { label: 'Modalidade', value: 'modality' },
  { label: 'Seguradora', value: 'insurer' },
]

// Mapa de Modalidades (RN-109). Os ramos vêm pelo NOME ESTÁVEL do contrato (`Public`/`Private`) —
// quem traduz para "Setor Público"/"Setor Privado" é o próprio componente. O terceiro item é um ramo
// que NÃO existe no contrato: a vitrine existe também para mostrar que ramo desconhecido aparece cru
// e em tom de aviso, em vez de quebrar a tela.
const branchesSample = ['Public', 'Private', 'Fluvial']

/**
 * O painel de ofertas é GENÉRICO sobre "itens com nome e ramos" (`MapRowChild`) — serve tanto o modo
 * Modalidade (filhos = Seguradoras que ofertam) quanto o modo Seguradora (filhos = Modalidades
 * ofertadas). No desktop ele emite LINHAS REAIS de tabela (`<tr>`/`<td>`), porque é assim que a
 * coluna de ramos do painel se alinha com a coluna de ramos da linha-pai — por isso a vitrine o
 * monta DENTRO de uma `<table>` de verdade, com o mesmo cabeçalho de 6 colunas do modo Modalidade.
 * Fora de uma tabela as `<tr>` não teriam onde cair, e a vitrine mentiria sobre o componente.
 * No mobile o painel empilha (`<div>`s), então lá ele aparece solto — sem tabela nenhuma.
 */
const { mobile } = useDisplay()

const offerPanelColumns = ['', 'Modalidade', 'Situação', 'Ramos', 'Seguradoras', '']

const offerPanelItems: MapRowChild[] = [
  { id: '01990000-0000-7000-8000-0000000a1fa0', name: 'Alfa Seguros S.A.', branches: ['Public', 'Private'] },
  { id: '01990000-0000-7000-8000-0000000be7a0', name: 'Beta Companhia de Seguros', branches: ['Private'] },
]

// Índices 0-based das colunas da grade acima: nome sob `Modalidade` (1) e chips sob `Ramos` (3).
const offerPanelProps = {
  items: offerPanelItems,
  note: 'Os ramos aceitos vêm das Modalidades Importadas Ativas e não Ignoradas de cada Seguradora.',
  columnCount: offerPanelColumns.length,
  nameColumn: 1,
  branchesColumn: 3,
  emptyText: 'Nenhuma Seguradora oferta esta Modalidade hoje.',
  headers: ['Seguradora', 'Ramos aceitos'] as [string, string],
}

const offerPanelEmptyProps = { ...offerPanelProps, items: [] as MapRowChild[] }

const options = ['Cliente', 'Corretora', 'Seguradora']
const autoSelected = ref<string | null>(null)

// Formulário (onda 2) — composição dos campos Si + validação nativa.
const formRef = ref()
const formValid = ref<boolean | null>(null)
const fEmail = ref('')
const fDoc = ref('')
const fAmount = ref<number | null>(null)
const fDate = ref<string | null>(null)
const submitted = ref('')

async function submitForm() {
  const { valid } = await formRef.value.validate()
  submitted.value = valid
    ? JSON.stringify({ fEmail: fEmail.value, fDoc: fDoc.value, fAmount: fAmount.value, fDate: fDate.value })
    : 'inválido — corrija os campos'
}

const headers = [
  { title: 'Corretora', key: 'name' },
  { title: 'Prêmio', key: 'premium' },
  { title: 'Status', key: 'status' },
]
const items = [
  { name: 'Alfa Seguros', premium: 'R$ 1.240,00', status: 'Cotada' },
  { name: 'Beta Corretora', premium: 'R$ 980,50', status: 'Proposta' },
  { name: 'Gama Hub', premium: 'R$ 2.115,90', status: 'Emitida' },
]
</script>

<template>
  <VMain class="bg-background">
    <VContainer class="py-8">
      <div class="mb-8">
        <p class="text-caption text-medium-emphasis" style="letter-spacing: var(--si-ls-eyebrow)">DESIGN SYSTEM</p>
        <h1 class="text-h4 font-weight-bold">Vitrine de componentes <code>Si</code></h1>
        <p class="text-body-2 text-medium-emphasis">Só em desenvolvimento. Cada wrapper encapsula o Vuetify (ADR-013).</p>
      </div>

      <!-- Ações -->
      <SiCard class="mb-6">
        <VCardTitle>Ações — SiButton</VCardTitle>
        <VCardText class="d-flex flex-wrap align-center" style="gap: var(--si-space-3)">
          <SiButton>Primário</SiButton>
          <SiButton variant="tonal">Tonal</SiButton>
          <SiButton variant="outlined">Outlined</SiButton>
          <SiButton variant="text">Text</SiButton>
          <SiButton color="secondary">Secundário</SiButton>
          <SiButton color="error">Perigo</SiButton>
          <SiButton :loading="true">Carregando</SiButton>
          <SiButton :disabled="true">Desabilitado</SiButton>
          <SiButton size="small">Pequeno</SiButton>
          <SiButton size="large">Grande</SiButton>
        </VCardText>
      </SiCard>

      <!-- SiIconButton — botão-ícone discreto (ações de linha, ativador de menu) -->
      <SiCard class="mb-6">
        <VCardTitle>SiIconButton</VCardTitle>
        <VCardText class="d-flex flex-wrap align-center" style="gap: var(--si-space-2)">
          <SiIconButton icon="eye" tone="view" aria-label="Ver" />
          <SiIconButton icon="pencil" aria-label="Editar" />
          <SiIconButton icon="dotsHorizontal" aria-label="Mais ações" />
          <SiIconButton icon="trash" aria-label="Excluir" />
        </VCardText>
      </SiCard>

      <!-- SiIcon -->
      <SiCard class="mb-6">
        <VCardTitle>SiIcon</VCardTitle>
        <VCardText class="d-flex flex-wrap align-center" style="gap: var(--si-space-4)">
          <SiIcon icon="shieldCheck" color="primary" size="large" />
          <SiIcon icon="menu" />
        </VCardText>
      </SiCard>

      <!-- SiChip -->
      <SiCard class="mb-6">
        <VCardTitle>SiChip</VCardTitle>
        <VCardText class="d-flex flex-wrap align-center" style="gap: var(--si-space-4)">
          <SiChip>Padrão</SiChip>
          <SiChip color="success">Sucesso</SiChip>
          <SiChip color="warning">Aviso</SiChip>
          <SiChip color="error" variant="outlined">Erro</SiChip>
        </VCardText>
      </SiCard>

      <!-- SiBadge -->
      <SiCard class="mb-6">
        <VCardTitle>SiBadge</VCardTitle>
        <VCardText class="d-flex flex-wrap align-center" style="gap: var(--si-space-4)">
          <SiBadge :content="3" color="error">
            <SiIcon icon="menu" />
          </SiBadge>
        </VCardText>
      </SiCard>

      <!-- SiAvatar — foto/iniciais, tamanhos xs..xl, dot de status (DS Avatar) -->
      <SiCard class="mb-6">
        <VCardTitle>SiAvatar</VCardTitle>
        <VCardText class="d-flex flex-wrap align-center" style="gap: var(--si-space-4)">
          <SiAvatar size="xl" status="online">AS</SiAvatar>
          <SiAvatar size="lg" status="away">BC</SiAvatar>
          <SiAvatar size="md">CD</SiAvatar>
          <SiAvatar size="sm" status="offline">DR</SiAvatar>
        </VCardText>
      </SiCard>

      <!-- Campos -->
      <SiCard class="mb-6">
        <VCardTitle>Campos (secos)</VCardTitle>
        <VCardText>
          <VRow>
            <VCol cols="12" md="6">
              <SiTextField v-model="text" label="Nome" placeholder="Digite…" clearable />
            </VCol>
            <VCol cols="12" md="6">
              <SiSelect v-model="selected" :items="options" label="Tipo" clearable />
            </VCol>
            <VCol cols="12" md="6">
              <SiAutocomplete v-model="autoSelected" :items="options" label="Tipo (com busca)" clearable />
            </VCol>
            <VCol cols="12">
              <SiTextarea v-model="notes" label="Observações" auto-grow />
            </VCol>
            <VCol cols="12" md="4">
              <SiCheckbox v-model="checked" label="Aceito os termos" />
            </VCol>
            <VCol cols="12" md="4">
              <SiSwitch v-model="switchOn" label="Notificações" />
            </VCol>
            <VCol cols="12" md="4">
              <SiRadioGroup v-model="radioOption" label="Plano" inline>
                <SiRadio label="A" value="a" />
                <SiRadio label="B" value="b" />
              </SiRadioGroup>
            </VCol>
          </VRow>
          <p class="text-caption text-medium-emphasis mt-2">
            Modelos: {{ { text, selected, checked, switchOn, radioOption } }}
          </p>
        </VCardText>
      </SiCard>

      <!-- Formulário (Onda 2) — família de form composta -->
      <SiCard class="mb-6">
        <VCardTitle>Formulário — família de form (Onda 2)</VCardTitle>
        <VCardText>
          <SiForm ref="formRef" v-model="formValid">
            <VRow>
              <VCol cols="12" md="6">
                <SiTextField v-model="fEmail" label="E-mail" :rules="[required(), email()]" />
              </VCol>
              <VCol cols="12" md="6">
                <SiDocField v-model="fDoc" label="CPF/CNPJ" :rules="[required(), cpfCnpj()]" />
              </VCol>
              <VCol cols="12" md="6">
                <SiCurrencyField v-model="fAmount" label="Prêmio (BRL)" :rules="[required('Informe o valor')]" />
              </VCol>
              <VCol cols="12" md="6">
                <SiDateField v-model="fDate" label="Vigência" :rules="[required('Informe a data')]" />
                <p class="text-caption text-medium-emphasis mt-n2">valor (backend): {{ fDate ?? '—' }}</p>
              </VCol>
            </VRow>
            <div class="d-flex align-center mt-2" style="gap: var(--si-space-3)">
              <SiButton @click="submitForm">Validar e enviar</SiButton>
              <span class="text-caption text-medium-emphasis">Válido: {{ formValid }} · Enviado: {{ submitted }}</span>
            </div>
          </SiForm>
        </VCardText>
      </SiCard>

      <!-- Abas + Expansão -->
      <SiCard class="mb-6">
        <!-- Badge de contagem OPCIONAL: "Cotações" com count, "Propostas" sem. -->
        <SiTabs v-model="tab">
          <SiTab value="cotacoes" text="Cotações" :count="12" />
          <SiTab value="propostas" text="Propostas" />
        </SiTabs>
        <VCardText>
          <SiExpansionPanels v-model="panel">
            <SiExpansionPanel title="Detalhes da oferta">
              <template #text>Conteúdo do painel — aba ativa: {{ tab }}.</template>
            </SiExpansionPanel>
            <SiExpansionPanel title="Condições">
              <template #text>Prazos e coberturas.</template>
            </SiExpansionPanel>
          </SiExpansionPanels>
        </VCardText>
      </SiCard>

      <!-- Stepper — trilha de etapas (DS Stepper): concluída/atual/futura + conectores -->
      <SiCard class="mb-6">
        <VCardTitle>SiStepper</VCardTitle>
        <VCardText class="d-flex flex-column" style="gap: var(--si-space-6)">
          <div class="d-flex align-center flex-wrap" style="gap: var(--si-space-3)">
            <SiButton
              variant="outlined"
              size="small"
              :disabled="stepperStep === 0"
              @click="stepperStep = Math.max(0, stepperStep - 1)"
            >
              Anterior
            </SiButton>
            <SiButton
              size="small"
              :disabled="stepperStep === stepperSteps.length - 1"
              @click="stepperStep = Math.min(stepperSteps.length - 1, stepperStep + 1)"
            >
              Próximo
            </SiButton>
            <span class="text-caption text-medium-emphasis">etapa {{ stepperStep + 1 }}/{{ stepperSteps.length }} (clique numa etapa concluída para voltar)</span>
          </div>

          <!-- Horizontal, clicável (v-model:current) -->
          <SiStepper
            v-model:current="stepperStep"
            :steps="stepperSteps"
            clickable
          />

          <SiDivider />

          <!-- Vertical, estático (current fixo) -->
          <div style="max-width: 320px">
            <SiStepper
              :current="2"
              :steps="stepperSteps"
              orientation="vertical"
            />
          </div>
        </VCardText>
      </SiCard>

      <!-- Tabela -->
      <SiCard class="mb-6">
        <VCardTitle>SiDataTable</VCardTitle>
        <SiDataTable :headers="headers" :items="items" hide-default-footer />
        <SiPagination
          v-model:page="tablePage"
          v-model:items-per-page="tablePerPage"
          :total="2313"
        />

        <!-- hide-summary: consumidor que já mostra a própria faixa "Exibindo X–Y de Z" no
             rodapé (Coberturas adicionais) liga esta prop pra não duplicar a contagem —
             default `false` continua igual acima, pra todas as outras 7 telas. -->
        <VCardSubtitle class="mt-4">SiPagination — hide-summary (sem o resumo embutido)</VCardSubtitle>
        <SiPagination
          v-model:page="tablePageNoSummary"
          v-model:items-per-page="tablePerPageNoSummary"
          :total="2313"
          hide-summary
        />
      </SiCard>

      <!-- Overlays -->
      <SiCard class="mb-6">
        <VCardTitle>Overlays — SiDialog · SiMenu · SiTooltip</VCardTitle>
        <VCardText class="d-flex flex-wrap align-center" style="gap: var(--si-space-3)">
          <SiButton @click="dialog = true">Abrir diálogo</SiButton>
          <SiDialog v-model="dialog">
            <SiCard>
              <VCardTitle>Confirmar</VCardTitle>
              <VCardText>Deseja aceitar esta cotação?</VCardText>
              <VCardActions>
                <VSpacer />
                <SiButton variant="text" @click="dialog = false">Cancelar</SiButton>
                <SiButton @click="dialog = false">Confirmar</SiButton>
              </VCardActions>
            </SiCard>
          </SiDialog>

          <SiMenu v-model="menu">
            <template #activator="{ props }">
              <SiButton variant="outlined" v-bind="props">
                <SiIcon icon="dotsVertical" /> Menu
              </SiButton>
            </template>
            <SiList>
              <SiListItem title="Editar" value="editar" />
              <SiListItem title="Duplicar" value="duplicar" />
              <SiListItem title="Excluir" value="excluir" />
            </SiList>
          </SiMenu>

          <SiTooltip text="Dica útil">
            <template #activator="{ props }">
              <SiButton variant="tonal" v-bind="props">Passe o mouse</SiButton>
            </template>
          </SiTooltip>
        </VCardText>
      </SiCard>

      <!-- Progresso + Divider -->
      <SiCard class="mb-6">
        <VCardTitle>Progresso &amp; Divider</VCardTitle>
        <VCardText>
          <div class="d-flex align-center mb-4" style="gap: var(--si-space-4)">
            <SiProgressCircular indeterminate />
            <SiProgressCircular :model-value="progress" :size="48">{{ progress }}</SiProgressCircular>
          </div>
          <SiDivider class="my-4" />
          <SiProgressLinear :model-value="progress" class="mb-2" />
          <SiProgressLinear indeterminate color="secondary" />
        </VCardText>
      </SiCard>

      <!-- Skeleton -->
      <SiCard class="mb-6">
        <VCardTitle>SiSkeleton</VCardTitle>
        <VCardText class="d-flex flex-column" style="gap: var(--si-space-3)">
          <SiSkeleton height="76px" radius="var(--si-radius-lg)" />
          <div class="d-flex align-center" style="gap: var(--si-space-3)">
            <SiSkeleton circle width="40px" height="40px" />
            <div class="d-flex flex-column" style="gap: var(--si-space-2); flex: 1">
              <SiSkeleton width="40%" height="12px" />
              <SiSkeleton width="70%" height="10px" radius="999px" />
            </div>
          </div>
        </VCardText>
      </SiCard>

      <!-- Feedback -->
      <SiCard class="mb-6">
        <VCardTitle>SiAlert · SiSnackbar</VCardTitle>
        <VCardText class="d-flex flex-column" style="gap: var(--si-space-3)">
          <SiAlert type="success" text="Cotação recebida com sucesso." />
          <SiAlert type="info" text="Aguardando retorno da seguradora." />
          <SiAlert type="warning" text="Vigência próxima do vencimento." />
          <SiAlert type="error" text="Falha ao processar a proposta." />
          <div>
            <SiButton variant="outlined" @click="snackbar = true">Mostrar snackbar</SiButton>
          </div>
          <SiSnackbar v-model="snackbar">
            Apólice salva.
            <template #actions>
              <SiButton variant="text" @click="snackbar = false">Desfazer</SiButton>
            </template>
          </SiSnackbar>
        </VCardText>
      </SiCard>

      <!-- SiMetric — card de indicador (eyebrow + valor tabular + hint); `empty` = estado honesto -->
      <SiCard class="mb-6">
        <VCardTitle>SiMetric</VCardTitle>
        <VCardText>
          <VRow>
            <VCol cols="12" md="4"><SiMetric label="Seguradoras" :value="8" hint="habilitadas" /></VCol>
            <VCol cols="12" md="4"><SiMetric label="Prêmio emitido" empty hint="sem dados ainda" /></VCol>
            <VCol cols="12" md="4"><SiMetric label="Cotações (30d)" :value="124" /></VCol>
          </VRow>
        </VCardText>
      </SiCard>

      <!-- SiPageBack — voltar das telas de detalhe: seta (histórico) + breadcrumb (rota-pai) -->
      <SiCard class="mb-6">
        <VCardTitle>SiPageBack</VCardTitle>
        <VCardText>
          <SiPageBack to="/dev/ui" parent-label="Vitrine" current="Detalhe do item" />
        </VCardText>
      </SiCard>

      <!-- SiEmptyState — os cinco estados de listagem (ADR-022): neutro com CTA, danger com retry,
           success sem ação. Extraído de cotacoes/index.vue (aquela página não migra neste PR). -->
      <SiCard class="mb-6">
        <VCardTitle>SiEmptyState</VCardTitle>
        <VCardText>
          <VRow>
            <VCol cols="12" md="4">
              <SiEmptyState
                icon="search"
                title="Nenhuma cotação encontrada"
                text="Nada corresponde ao termo buscado. Revise ou remova os filtros aplicados."
              >
                <SiButton variant="outlined" color="secondary">Limpar filtros</SiButton>
              </SiEmptyState>
            </VCol>
            <VCol cols="12" md="4">
              <SiEmptyState
                icon="alertTriangle"
                title="Não foi possível carregar"
                text="A consulta expirou. Isso costuma ser instabilidade momentânea do serviço."
                tone="danger"
              >
                <SiButton :prepend-icon="'refresh'">Tentar novamente</SiButton>
              </SiEmptyState>
            </VCol>
            <VCol cols="12" md="4">
              <SiEmptyState
                icon="circleCheck"
                title="Tudo em dia"
                text="Nenhuma pendência no momento."
                tone="success"
              />
            </VCol>
          </VRow>
        </VCardText>
      </SiCard>

      <!-- SiSegmentedControl — alternância entre opções mutuamente exclusivas (ADR-022), ex.:
           "Agrupar por" (LinkMatrix, migrado desta vitrine para o kit). Papel radiogroup/radio;
           seta move seleção e foco juntos. -->
      <SiCard class="mb-6">
        <VCardTitle>SiSegmentedControl</VCardTitle>
        <VCardText>
          <SiSegmentedControl
            v-model="segmentedControlSample"
            aria-label="Agrupar por"
            :options="segmentedControlOptions"
          />
          <p class="mt-2 text-body-2">Selecionado: {{ segmentedControlSample }}</p>
        </VCardText>
      </SiCard>

      <!-- ModalityMapBranchChips · ModalityMapOfferPanel — peças do Mapa de Modalidades (RN-109):
           o ramo escrito POR EXTENSO em chip (nunca sigla nem contador — foi por isso que a matriz
           anterior caiu) e o painel que abre na linha dizendo quem oferta e em qual ramo. Painel sem
           nenhum item mostra a frase honesta, não uma lista vazia. -->
      <SiCard class="mb-6">
        <VCardTitle>ModalityMapBranchChips · ModalityMapOfferPanel</VCardTitle>
        <VCardText class="d-flex flex-column" style="gap: var(--si-space-4)">
          <ModalityMapBranchChips :branches="branchesSample" />

          <!-- Desktop: dentro de uma tabela real, para que as <td> do painel caiam sob as colunas
               anunciadas no <thead> — é esse alinhamento que o componente existe para dar. -->
          <table
            v-if="!mobile"
            class="si-offer-panel-demo"
          >
            <thead>
              <tr>
                <th
                  v-for="(column, index) in offerPanelColumns"
                  :key="index"
                >
                  {{ column }}
                </th>
              </tr>
            </thead>
            <tbody>
              <ModalityMapOfferPanel v-bind="offerPanelProps" />
              <ModalityMapOfferPanel v-bind="offerPanelEmptyProps" />
            </tbody>
          </table>

          <!-- Mobile: o painel empilha e não usa <td> — nada de tabela em volta. -->
          <template v-else>
            <ModalityMapOfferPanel v-bind="offerPanelProps" />
            <ModalityMapOfferPanel v-bind="offerPanelEmptyProps" />
          </template>
        </VCardText>
      </SiCard>
    </VContainer>
  </VMain>
</template>

<style scoped>
/* Tabela mínima da vitrine — só existe para dar CONTEXTO de grade ao painel de ofertas (que emite
   <tr> reais no desktop). Não é componente do kit: nenhuma tela usa esta classe. */
.si-offer-panel-demo {
  width: 100%;
  border-collapse: collapse;
}

.si-offer-panel-demo th {
  padding: var(--si-space-2) var(--si-space-3);
  border-bottom: 1px solid var(--si-cinza-claro);
  color: var(--si-cinza);
  font-size: var(--si-fs-caption);
  font-weight: var(--si-font-weight-semibold);
  text-align: left;
  text-transform: uppercase;
  letter-spacing: 0.09em;
}
</style>
