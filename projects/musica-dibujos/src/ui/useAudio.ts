import { useCallback, useEffect, useRef, useState } from 'react'
import { AudioEngine } from '../audio/engine'
import { renderImage } from '../audio/render'
import type { RenderedAudio } from '../audio/render'
import type { ProjectSettings } from '../domain/types'
import type { Bands } from '../mapping/bands'
import { foldToBands, imageToRaster, RASTER_COLUMNS } from '../mapping/raster'
import type { PixelImage, Raster } from '../mapping/raster'
import { loopSeconds } from '../mapping/timing'

/**
 * Conecta el lienzo con el motor de audio: reduce la imagen a un raster, lo agrupa en bandas
 * y lo envía al AudioWorklet cada vez que el dibujo cambia.
 */
export function useAudio(settings: ProjectSettings, bands: Bands) {
  const engineRef = useRef<AudioEngine | null>(null)
  const rasterRef = useRef<Raster | null>(null)
  const [playing, setPlaying] = useState(false)
  const [volume, setVolumeState] = useState(0.8)
  const [error, setError] = useState<string | null>(null)

  const engine = useCallback((): AudioEngine => {
    engineRef.current ??= new AudioEngine()
    return engineRef.current
  }, [])

  useEffect(() => {
    const e = engine()
    e.onEnded = () => {
      setPlaying(false)
    }
    return () => {
      e.onEnded = null
      void e.dispose()
      engineRef.current = null
    }
  }, [engine])

  // Al cambiar la afinación cambian las bandas: se reconfigura y se reenvía el último raster.
  useEffect(() => {
    const e = engine()
    e.configure(RASTER_COLUMNS, bands.freqs)
    if (rasterRef.current) e.setImage(foldToBands(rasterRef.current, bands))
  }, [engine, bands])

  useEffect(() => {
    engine().setLoop(loopSeconds(settings), settings.loop)
  }, [engine, settings])

  const update = useCallback(
    (img: PixelImage) => {
      const raster = imageToRaster(img)
      rasterRef.current = raster
      engine().setImage(foldToBands(raster, bands))
    },
    [engine, bands],
  )

  const play = useCallback(async () => {
    try {
      await engine().play()
      setPlaying(true)
      setError(null)
    } catch {
      setError('No se pudo iniciar el audio en este navegador.')
    }
  }, [engine])

  const pause = useCallback(() => {
    engine().pause()
    setPlaying(false)
  }, [engine])

  const stop = useCallback(() => {
    engine().pause()
    engine().seek(0)
    setPlaying(false)
  }, [engine])

  const toggle = useCallback(() => {
    if (playing) pause()
    else void play()
  }, [playing, pause, play])

  const seek = useCallback(
    (fraction: number) => {
      engine().seek(fraction)
    },
    [engine],
  )

  const setVolume = useCallback(
    (v: number) => {
      setVolumeState(v)
      engine().setVolume(v)
    },
    [engine],
  )

  const getPlayhead = useCallback(() => engine().playhead(), [engine])

  const playRendered = useCallback(
    async (audio: RenderedAudio) => {
      if (playing) pause()
      await engine().playBuffer(audio)
    },
    [engine, playing, pause],
  )

  const render = useCallback(
    (img: PixelImage, seconds: number, sampleRate?: number) =>
      renderImage(img, settings, seconds, {
        volume,
        sampleRate: sampleRate ?? engine().sampleRate,
      }),
    [engine, settings, volume],
  )

  return {
    playing,
    volume,
    error,
    play,
    pause,
    stop,
    toggle,
    seek,
    setVolume,
    getPlayhead,
    update,
    render,
    playRendered,
  }
}
