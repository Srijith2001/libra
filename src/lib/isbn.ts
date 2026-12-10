/** Returns a valid ISBN-13 for an ISBN-10 or ISBN-13 (with or without dashes), else null. */
export function normalizeIsbn(raw: string): string | null {
  const s = raw.replace(/[^0-9Xx]/g, '').toUpperCase()
  if (s.length === 13 && /^97[89]\d{10}$/.test(s)) {
    const sum = [...s.slice(0, 12)].reduce((a, d, i) => a + Number(d) * (i % 2 ? 3 : 1), 0)
    return (10 - (sum % 10)) % 10 === Number(s[12]) ? s : null
  }
  if (s.length === 10 && /^\d{9}[\dX]$/.test(s)) {
    const sum = [...s].reduce((a, c, i) => a + (c === 'X' ? 10 : Number(c)) * (10 - i), 0)
    if (sum % 11) return null
    const core = '978' + s.slice(0, 9)
    const t = [...core].reduce((a, d, i) => a + Number(d) * (i % 2 ? 3 : 1), 0)
    return core + ((10 - (t % 10)) % 10)
  }
  return null
}
