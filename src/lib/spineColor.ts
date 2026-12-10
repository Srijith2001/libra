const FALLBACK = ['#8C3B2E', '#2F4A3A', '#C9A36A', '#3B4F6B', '#7A5C3E', '#5E2F45', '#D8CBB0', '#2E3E45', '#A45A2A', '#4B5A2E']

export function fallbackColor(seed: string) {
  const h = [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7)
  return FALLBACK[h % FALLBACK.length]
}

/** Dark ink on light spines, light ink on dark ones. */
export function inkFor(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.35 ? '#16110D' : '#F3E9DA'
}

/** Average colour of the cover's left edge, which is roughly what the spine looks like. */
export function spineColorFromCover(url: string | undefined, seed: string): Promise<string> {
  if (!url) return Promise.resolve(fallbackColor(seed))
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    const done = (c: string) => resolve(c)
    const timer = setTimeout(() => done(fallbackColor(seed)), 6000)
    img.onload = () => {
      clearTimeout(timer)
      try {
        const c = document.createElement('canvas')
        c.width = 8
        c.height = 32
        const g = c.getContext('2d')!
        g.drawImage(img, 0, 0, Math.max(1, img.width * 0.12), img.height, 0, 0, 8, 32)
        const d = g.getImageData(0, 0, 8, 32).data
        let r = 0, gg = 0, b = 0
        for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2] }
        const n = d.length / 4
        const hex = (v: number) => Math.round(v / n).toString(16).padStart(2, '0')
        done('#' + hex(r) + hex(gg) + hex(b))
      } catch {
        done(fallbackColor(seed)) // the image host doesn't allow reading pixels
      }
    }
    img.onerror = () => { clearTimeout(timer); done(fallbackColor(seed)) }
    img.src = url
  })
}
