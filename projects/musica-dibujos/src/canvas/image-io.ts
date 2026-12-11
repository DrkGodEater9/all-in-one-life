/** Utilidades de imagen que dependen del navegador (canvas, Blob, FileReader). */

export function createCanvas(width: number, height: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  return c
}

export function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas 2D no disponible')
  return ctx
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('No se pudo codificar la imagen'))
    }, 'image/png')
  })
}

/** Decodifica un PNG y lo devuelve como `ImageData` de un tamaño dado. */
export async function blobToImageData(
  blob: Blob,
  width: number,
  height: number,
): Promise<ImageData> {
  const bitmap = await createImageBitmap(blob)
  const ctx = context2d(createCanvas(width, height))
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  return ctx.getImageData(0, 0, width, height)
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('Lectura inválida'))
    }
    reader.onerror = () => {
      reject(reader.error ?? new Error('Lectura fallida'))
    }
    reader.readAsDataURL(blob)
  })
}

export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl)
  return res.blob()
}

export function imageDataToBlob(img: ImageData): Promise<Blob> {
  const canvas = createCanvas(img.width, img.height)
  context2d(canvas).putImageData(img, 0, 0)
  return canvasToBlob(canvas)
}
