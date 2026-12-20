export function downloadCsv(filename: string, rows: ReadonlyArray<ReadonlyArray<string | number>>) {
  const csv = rows.map((row) => row.map((cell) => {
    const text = String(cell)
    const value = typeof cell === 'string' && /^[\s]*[=+@-]/.test(text) ? "'" + text : text
    return '"' + value.replaceAll('"', '""') + '"'
  }).join(',')).join('\r\n')

  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
