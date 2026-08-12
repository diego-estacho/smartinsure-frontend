/**
 * Recorte de página compartilhado entre as listagens (Coberturas Adicionais e Mapa de
 * Modalidades) — função pura, sem estado e sem chamada de rede.
 */
export function paginate<T>(items: T[], page: number, pageSize: number) {
  const size = Math.max(1, pageSize)
  const total = items.length
  const pageCount = Math.max(1, Math.ceil(total / size))
  const current = Math.min(Math.max(page, 1), pageCount)
  const start = (current - 1) * size

  return {
    items: items.slice(start, start + size),
    from: total === 0 ? 0 : start + 1,
    to: Math.min(start + size, total),
    total,
    pageCount,
  }
}
