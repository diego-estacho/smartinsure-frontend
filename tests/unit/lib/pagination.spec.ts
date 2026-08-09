import { describe, expect, it } from 'vitest'
import { paginate } from '../../../app/lib/pagination'

/**
 * `paginate` é o recorte de página compartilhado entre Coberturas Adicionais (RN-108) e o Mapa de
 * Modalidades (RN-109) — testes consolidados aqui (antes duplicados em cada composable de curadoria).
 */
describe('paginate', () => {
  it('devolve a faixa exibida e o total de páginas', () => {
    const result = paginate(Array.from({ length: 23 }, (_, i) => i), 3, 10)

    expect(result.items).toEqual([20, 21, 22])
    expect(result.from).toBe(21)
    expect(result.to).toBe(23)
    expect(result.total).toBe(23)
    expect(result.pageCount).toBe(3)
  })

  it('não estoura quando a lista está vazia', () => {
    const result = paginate([], 1, 10)

    expect(result.items).toEqual([])
    expect(result.from).toBe(0)
    expect(result.to).toBe(0)
    expect(result.pageCount).toBe(1)
  })

  it('não estoura quando a página pedida é maior que o total de páginas', () => {
    const result = paginate([1, 2, 3], 99, 10)

    expect(result.items).toEqual([1, 2, 3])
    expect(result.pageCount).toBe(1)
  })

  it('trata pageSize inválido (0 ou negativo) como 1 em vez de estourar pageCount para Infinity', () => {
    const zero = paginate([1, 2, 3], 1, 0)

    expect(zero.pageCount).toBe(3)
    expect(zero.items).toEqual([1])
    expect(zero.from).toBe(1)
    expect(zero.to).toBe(1)

    const negative = paginate([1, 2, 3], 1, -5)

    expect(negative.pageCount).toBe(3)
    expect(negative.items).toEqual([1])
  })

  it('pagina preservando a contagem total (RN-109)', () => {
    const result = paginate(['execução', 'judicial'], 2, 1)

    expect(result.items).toEqual(['judicial'])
    expect(result.from).toBe(2)
    expect(result.to).toBe(2)
    expect(result.total).toBe(2)
    expect(result.pageCount).toBe(2)
  })
})
