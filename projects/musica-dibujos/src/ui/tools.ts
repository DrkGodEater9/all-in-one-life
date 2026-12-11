import type { Tool } from '../canvas/PaintCanvas'

export interface ToolInfo {
  id: Tool
  label: string
  key: string
  hint: string
}

/** Herramientas agrupadas por función (proximidad de Gestalt): pintar, formas y reutilizar. */
export const TOOL_GROUPS: { label: string; tools: ToolInfo[] }[] = [
  {
    label: 'Pintar',
    tools: [
      { id: 'pencil', label: 'Lápiz', key: 'P', hint: 'Trazo duro y preciso' },
      { id: 'brush', label: 'Pincel', key: 'B', hint: 'Trazo de bordes suaves' },
      { id: 'spray', label: 'Aerosol', key: 'A', hint: 'Puntos dispersos: suena como crepitar' },
      { id: 'fill', label: 'Relleno', key: 'F', hint: 'Bote de pintura' },
      { id: 'eraser', label: 'Borrador', key: 'E', hint: 'Borra lo que toca (silencio)' },
      { id: 'picker', label: 'Cuentagotas', key: 'I', hint: 'Toma un color del dibujo' },
    ],
  },
  {
    label: 'Formas',
    tools: [
      { id: 'line', label: 'Línea', key: 'L', hint: 'Nota sostenida o glissando' },
      { id: 'rect', label: 'Rectángulo', key: 'R', hint: 'Relleno: acorde o banda de ruido' },
      { id: 'ellipse', label: 'Elipse', key: 'O', hint: 'Óvalo o círculo' },
    ],
  },
  {
    label: 'Reutilizar',
    tools: [
      { id: 'select', label: 'Selección', key: 'S', hint: 'Marca un rectángulo para guardarlo' },
      { id: 'stamp', label: 'Sello', key: 'T', hint: 'Estampa un elemento de la librería' },
    ],
  },
]

export const TOOLS: ToolInfo[] = TOOL_GROUPS.flatMap((g) => g.tools)
