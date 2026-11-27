// Make one cell safe for CSV
function toCsvCell(value: string | number | null | undefined): string {
  let text = value === null || value === undefined ? "" : String(value)

  // Stop Excel from running answers as formulas (CSV injection)
  if (/^[=+\-@]/.test(text)) text = "'" + text

  // Wrap in quotes if the text has a comma, quote or line break
  if (/[",\r\n]/.test(text)) text = '"' + text.replace(/"/g, '""') + '"'

  return text
}

// Turn rows (lists of cells) into CSV text
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const lines = rows.map((row) => row.map(toCsvCell).join(","))
  return "\uFEFF" + lines.join("\r\n") // BOM so Excel reads UTF-8 correctly
}
