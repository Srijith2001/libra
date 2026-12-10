import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'

type Detector = { detect: (src: ImageBitmapSource) => Promise<{ rawValue: string }[]> }
let detector: Promise<Detector> | null = null

/** A barcode detector for book EAN-13 codes: the browser's own where available, else a bundled WebAssembly reader. */
export function getDetector(): Promise<Detector> {
  detector ??= (async () => {
    const native = (globalThis as { BarcodeDetector?: { new (o: object): Detector; getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector
    if (native && (await native.getSupportedFormats?.())?.includes('ean_13')) {
      return new native({ formats: ['ean_13'] })
    }
    const mod = await import('barcode-detector/ponyfill')
    mod.prepareZXingModule({ overrides: { locateFile: (p: string, prefix: string) => (p.endsWith('.wasm') ? wasmUrl : prefix + p) } })
    return new mod.BarcodeDetector({ formats: ['ean_13'] }) as Detector
  })()
  return detector
}

/** First ISBN-looking (978/979) barcode in an image, video frame or canvas. */
export async function findIsbn(src: ImageBitmapSource): Promise<string | null> {
  const codes = await (await getDetector()).detect(src)
  return codes.map((c) => c.rawValue).find((v) => /^97[89]\d{10}$/.test(v)) ?? null
}
