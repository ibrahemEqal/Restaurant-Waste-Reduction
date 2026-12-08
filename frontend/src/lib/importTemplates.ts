import type { ImportKind } from '@/api/types'

// The CSV templates live in data/import-templates/ and are shared with BE; never copy them into code.
const files = import.meta.glob('../../../data/import-templates/*.csv', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

export const IMPORT_KINDS: ImportKind[] = ['ingredients', 'menu_items', 'recipes', 'purchases', 'stock_counts', 'sales', 'waste']

export function importTemplate(kind: ImportKind): string {
  return Object.entries(files).find(([path]) => path.endsWith(`/${kind}.csv`))?.[1] ?? ''
}
