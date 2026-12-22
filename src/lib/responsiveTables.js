// On phones, data tables are shown as stacked cards (see the
// `table.att-table` and `table.rms-table` rules in the CSS). Each cell needs
// its column name as a data-label so the card can show "Status: Approved".
// Rather than repeat the header text in every component, this copies the
// <th> text onto each <td>, and keeps doing so as tables re-render.

const TABLE_SELECTOR = 'table.att-table, table.rms-table'

export function labelTable(table) {
  const headers = [...table.querySelectorAll('thead th')].map((th) => th.textContent.trim())
  if (!headers.length) return
  for (const row of table.querySelectorAll('tbody tr')) {
    for (const cell of row.cells) {
      const label = headers[cell.cellIndex] ?? ''
      if (cell.getAttribute('data-label') !== label) cell.setAttribute('data-label', label)
    }
  }
}

export function labelTables(root = document) {
  root.querySelectorAll(TABLE_SELECTOR).forEach(labelTable)
}

export function watchResponsiveTables() {
  if (typeof window === 'undefined' || typeof MutationObserver === 'undefined') return () => {}
  let frame = 0
  const schedule = () => {
    if (frame) return
    frame = window.requestAnimationFrame(() => {
      frame = 0
      labelTables()
    })
  }
  const observer = new MutationObserver(schedule)
  observer.observe(document.body, { childList: true, subtree: true })
  schedule()
  return () => {
    observer.disconnect()
    if (frame) window.cancelAnimationFrame(frame)
  }
}
