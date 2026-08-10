// @vitest-environment nuxt
import { describe, it, expect } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import SiEmptyState from '~/components/ui/SiEmptyState.vue'

describe('SiEmptyState — estados de listagem (ADR-013/ADR-022)', () => {
  it('renderiza título, texto e a ação do slot', async () => {
    const wrapper = await mountSuspended(SiEmptyState, {
      props: { icon: 'search', title: 'Nada encontrado', text: 'Revise o termo.' },
      slots: { default: '<button type="button">Limpar filtros</button>' },
    })

    expect(wrapper.text()).toContain('Nada encontrado')
    expect(wrapper.text()).toContain('Revise o termo.')
    expect(wrapper.find('button').text()).toBe('Limpar filtros')
  })

  it('aplica o tom no círculo do ícone', async () => {
    const wrapper = await mountSuspended(SiEmptyState, {
      props: { icon: 'alertTriangle', title: 'Falhou', tone: 'danger' },
    })

    expect(wrapper.find('.si-empty-state__icon--danger').exists()).toBe(true)
  })

  it('sem tom, o tom é neutro e sem slot não renderiza ação', async () => {
    const wrapper = await mountSuspended(SiEmptyState, {
      props: { icon: 'fileText', title: 'Você ainda não tem cotações' },
    })

    expect(wrapper.find('.si-empty-state__icon--neutral').exists()).toBe(true)
    expect(wrapper.find('.si-empty-state__action').exists()).toBe(false)
  })
})
