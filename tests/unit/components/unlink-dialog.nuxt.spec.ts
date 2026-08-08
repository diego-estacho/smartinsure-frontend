// @vitest-environment nuxt
import { afterEach, describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import UnlinkDialog from '~/components/additionalCoverageMap/UnlinkDialog.vue'

const link = {
  importedCoverageId: 'a',
  insurerId: 'i1',
  insurerName: 'AXA Seguros S.A.',
  insurerTradeName: 'AXA',
  modalityName: 'Executante construtor',
  coverageName: 'Multas e penalidades',
  status: 'Active',
}

// SiDialog teleporta o conteúdo para document.body, fora da subárvore do wrapper (ver nota do
// brief) — sem limpar, o conteúdo teleportado de um teste vaza para o próximo.
afterEach(() => {
  document.body.innerHTML = ''
})

describe('RN-046 — desvincular a última Importada Ativa tira a cobertura da cotação', () => {
  it('avisa da consequência quando é o último vínculo ativo', async () => {
    await mountSuspended(UnlinkDialog, {
      props: { modelValue: true, link, isLastActiveLink: true, coverageName: 'Multas' },
      attachTo: document.body,
    })

    expect(document.body.textContent).toContain('deixa de ser oferecida')
  })

  it('confirma sem o aviso quando restam outros vínculos ativos', async () => {
    await mountSuspended(UnlinkDialog, {
      props: { modelValue: true, link, isLastActiveLink: false, coverageName: 'Multas' },
      attachTo: document.body,
    })

    expect(document.body.textContent).not.toContain('deixa de ser oferecida')
    expect(document.body.textContent).toContain('AXA Seguros S.A.')
  })

  it('confirma sempre — o gatilho não muda, emite confirm em qualquer caso', async () => {
    const wrapper = await mountSuspended(UnlinkDialog, {
      props: { modelValue: true, link, isLastActiveLink: true, coverageName: 'Multas' },
      attachTo: document.body,
    })

    const buttons = [...document.body.querySelectorAll('button')]
    const confirmButton = buttons.find(b => b.textContent?.includes('Confirmar'))
    confirmButton!.dispatchEvent(new Event('click', { bubbles: true }))
    await wrapper.vm.$nextTick()

    expect(wrapper.emitted('confirm')).toHaveLength(1)
  })

  it('reflete o estado de carregamento no botão de confirmar', async () => {
    await mountSuspended(UnlinkDialog, {
      props: { modelValue: true, link, isLastActiveLink: false, coverageName: 'Multas', loading: true },
      attachTo: document.body,
    })

    expect(document.body.querySelector('.v-btn--loading')).not.toBeNull()
  })
})
