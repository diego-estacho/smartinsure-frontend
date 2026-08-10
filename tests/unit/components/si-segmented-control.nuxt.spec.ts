// @vitest-environment nuxt
import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import SiSegmentedControl from '~/components/ui/SiSegmentedControl.vue'

const options = [
  { label: 'Modalidade', value: 'modality' },
  { label: 'Seguradora', value: 'insurer' },
]

describe('SiSegmentedControl — alternância entre opções mutuamente exclusivas (ADR-013/ADR-022)', () => {
  it('renderiza uma opção por item', async () => {
    const wrapper = await mountSuspended(SiSegmentedControl, {
      props: { modelValue: 'modality', options },
    })

    const radios = wrapper.findAll('[role="radio"]')
    expect(radios).toHaveLength(2)
    expect(radios.map(radio => radio.text())).toEqual(['Modalidade', 'Seguradora'])
  })

  it('marca a opção ativa com aria-checked="true" e as demais com "false"', async () => {
    const wrapper = await mountSuspended(SiSegmentedControl, {
      props: { modelValue: 'insurer', options },
    })

    const radios = wrapper.findAll('[role="radio"]')
    expect(radios[0]!.attributes('aria-checked')).toBe('false')
    expect(radios[1]!.attributes('aria-checked')).toBe('true')
  })

  it('clicar numa opção inativa emite update:modelValue com o valor certo', async () => {
    const wrapper = await mountSuspended(SiSegmentedControl, {
      props: { modelValue: 'modality', options },
    })

    await wrapper.findAll('[role="radio"]')[1]!.trigger('click')

    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['insurer'])
  })

  it('clicar na opção já ativa não emite update:modelValue de novo', async () => {
    const wrapper = await mountSuspended(SiSegmentedControl, {
      props: { modelValue: 'modality', options },
    })

    await wrapper.findAll('[role="radio"]')[0]!.trigger('click')

    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  })

  it('o grupo tem papel radiogroup com aria-label', async () => {
    const wrapper = await mountSuspended(SiSegmentedControl, {
      props: { modelValue: 'modality', options, ariaLabel: 'Agrupar por' },
    })

    const group = wrapper.find('[role="radiogroup"]')
    expect(group.exists()).toBe(true)
    expect(group.attributes('aria-label')).toBe('Agrupar por')
  })

  it('seta para a direita move a seleção para a próxima opção (navegação por teclado)', async () => {
    const wrapper = await mountSuspended(SiSegmentedControl, {
      props: { modelValue: 'modality', options },
    })

    await wrapper.findAll('[role="radio"]')[0]!.trigger('keydown', { key: 'ArrowRight' })

    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['insurer'])
  })

  it('seta para a esquerda na primeira opção dá a volta pra última (roving)', async () => {
    const wrapper = await mountSuspended(SiSegmentedControl, {
      props: { modelValue: 'modality', options },
    })

    await wrapper.findAll('[role="radio"]')[0]!.trigger('keydown', { key: 'ArrowLeft' })

    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['insurer'])
  })

  it('só a opção ativa é alcançável por tab (roving tabindex)', async () => {
    const wrapper = await mountSuspended(SiSegmentedControl, {
      props: { modelValue: 'insurer', options },
    })

    const radios = wrapper.findAll('[role="radio"]')
    expect(radios[0]!.attributes('tabindex')).toBe('-1')
    expect(radios[1]!.attributes('tabindex')).toBe('0')
  })

  it('CRITICAL (code review): depois de uma seta, o foco real do DOM vai para o botão que passou a ser selecionado', async () => {
    const wrapper = await mountSuspended(SiSegmentedControl, {
      props: { modelValue: 'modality', options },
      attachTo: document.body,
    })

    const radios = wrapper.findAll('[role="radio"]')
    radios[0]!.element.focus()
    await radios[0]!.trigger('keydown', { key: 'ArrowRight' })
    // O pai controla o v-model; o teste precisa refletir a prop atualizada pra o roving tabindex
    // corresponder ao botão que o handler tentou focar.
    await wrapper.setProps({ modelValue: 'insurer' })
    await nextTick()

    expect(document.activeElement).toBe(radios[1]!.element)

    wrapper.unmount()
  })

  it('CRITICAL (code review): duas setas seguidas na mesma direção (2 opções) voltam pra primeira — índice parte do valor atual, sem travar no dedupe', async () => {
    const wrapper = await mountSuspended(SiSegmentedControl, {
      props: { modelValue: 'modality', options },
      attachTo: document.body,
    })

    const radios = wrapper.findAll('[role="radio"]')
    radios[0]!.element.focus()
    await radios[0]!.trigger('keydown', { key: 'ArrowRight' })
    await wrapper.setProps({ modelValue: 'insurer' })
    await nextTick()

    // O segundo keydown dispara em quem está DE FATO focado agora (a opção que passou a ativa),
    // não no primeiro botão do v-for — é isso que expõe o índice fechado no closure do v-for.
    const focused = document.activeElement as HTMLElement
    await focused.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
    await nextTick()

    expect(wrapper.emitted('update:modelValue')?.[1]).toEqual(['modality'])

    wrapper.unmount()
  })

  it('Home seleciona e foca a primeira opção', async () => {
    const wrapper = await mountSuspended(SiSegmentedControl, {
      props: { modelValue: 'insurer', options },
      attachTo: document.body,
    })

    const radios = wrapper.findAll('[role="radio"]')
    radios[1]!.element.focus()
    await radios[1]!.trigger('keydown', { key: 'Home' })
    await nextTick()

    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['modality'])
    expect(document.activeElement).toBe(radios[0]!.element)

    wrapper.unmount()
  })

  it('End seleciona e foca a última opção', async () => {
    const wrapper = await mountSuspended(SiSegmentedControl, {
      props: { modelValue: 'modality', options },
      attachTo: document.body,
    })

    const radios = wrapper.findAll('[role="radio"]')
    radios[0]!.element.focus()
    await radios[0]!.trigger('keydown', { key: 'End' })
    await nextTick()

    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['insurer'])
    expect(document.activeElement).toBe(radios[1]!.element)

    wrapper.unmount()
  })

  it('aceita um data-test opcional por opção, pra telas que já dependem de um seletor estável', async () => {
    const wrapper = await mountSuspended(SiSegmentedControl, {
      props: {
        modelValue: 'modality',
        options: [
          { label: 'Modalidade', value: 'modality', dataTest: 'group-by-modality' },
          { label: 'Seguradora', value: 'insurer', dataTest: 'group-by-insurer' },
        ],
      },
    })

    expect(wrapper.find('[data-test="group-by-modality"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="group-by-insurer"]').exists()).toBe(true)
  })
})
