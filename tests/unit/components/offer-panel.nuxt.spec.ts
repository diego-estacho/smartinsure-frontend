// @vitest-environment nuxt
import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import OfferPanel from '~/components/modalityMap/OfferPanel.vue'
import type { MapInsurer } from '~/composables/useModalityMap'

const insurers: MapInsurer[] = [
  {
    insurerId: '1',
    insurerName: 'Essor Seguros S.A.',
    insurerTradeName: 'Essor',
    count: 2,
    origins: ['Performance'],
    acceptedBranches: ['Private', 'Public'],
  },
] as MapInsurer[]

describe('RN-109 — painel de ofertas do Mapa de Modalidades', () => {
  it('lista a Seguradora pelo nome completo, nunca pela sigla', async () => {
    const wrapper = await mountSuspended(OfferPanel, { props: { insurers } })

    expect(wrapper.text()).toContain('Essor Seguros S.A.')

    // `wrapper.text()` devolve texto sem marcação — `<` e `>` nunca aparecem, então checar
    // substring com tags (`>Essor<`) nunca falha, seja qual for o dado renderizado. E como a
    // sigla é prefixo do nome completo, nem uma checagem de substring por palavra isolada
    // (`\bEssor\b`) distinguiria os dois casos: ela casaria com o "Essor" que abre o nome
    // completo mesmo que o componente estivesse correto. A comparação honesta é isolar o
    // elemento que renderiza a Seguradora e conferir que o texto dele é o nome completo
    // exato — isso falha de verdade se o componente trocar para a sigla.
    expect(wrapper.get('.si-offer-panel__insurer').text()).toBe(insurers[0].insurerName)
  })

  it('escreve os ramos aceitos por extenso, sem sigla nem contador', async () => {
    const wrapper = await mountSuspended(OfferPanel, { props: { insurers } })
    const text = wrapper.text()

    expect(text).toContain('Setor Privado')
    expect(text).toContain('Setor Público')
    // Boundary com `\b` puro trata "ú" como não-palavra (classe `\w` do JS não cobre acentuado) e
    // por isso `\bPú\b` casaria dentro do próprio "Público" — falso positivo. `\p{L}` reconhece
    // letra acentuada como letra, então a sigla só casa quando é um token isolado.
    expect(text).not.toMatch(/(?<!\p{L})P[úr](?!\p{L})/u)
  })

  it('explica a ausência em vez de listar Seguradora vazia', async () => {
    const wrapper = await mountSuspended(OfferPanel, { props: { insurers: [] } })

    expect(wrapper.text()).toContain('Nenhuma Seguradora oferta esta Modalidade hoje.')
  })

  it('não pinta o chip de ramo com a cor de status positivo (verde)', async () => {
    const wrapper = await mountSuspended(OfferPanel, { props: { insurers } })

    // Chip de CATEGORIA (ramo) tem que ficar visualmente longe da pílula de SITUAÇÃO ("Ativa"),
    // que é verde (`success`) e aparece na mesma linha da tabela (ModalityTable). `primary` e
    // `success` são o mesmo verde (tokens.ts) — nenhum dos dois pode pintar o chip de ramo.
    const chips = wrapper.findAll('.si-chip')
    expect(chips).toHaveLength(2)
    for (const chip of chips) {
      expect(chip.classes()).not.toContain('text-primary')
      expect(chip.classes()).not.toContain('text-success')
    }

    // Cor vem do mapa único `getSuretyBranchView`: Privado em `secondary` (slate), Público em
    // `info` (azul) — nenhuma das duas é a família verde/âmbar/vermelho de status.
    expect(chips[0]!.classes()).toContain('text-secondary')
    expect(chips[1]!.classes()).toContain('text-info')
  })

  it('mantém a frase que explica a origem do dado', async () => {
    const wrapper = await mountSuspended(OfferPanel, { props: { insurers } })

    expect(wrapper.text()).toContain(
      'Os ramos aceitos vêm das Modalidades Importadas Ativas e não Ignoradas de cada Seguradora.',
    )
  })
})
