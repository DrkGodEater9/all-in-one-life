-- Hackatones: fecha de resultados, resultado y registro de lo hecho.
-- Solo agrega columnas opcionales (no modifica ni borra datos). Ejecutar una vez
-- en el SQL editor de Supabase ANTES de desplegar el código que las usa.
ALTER TABLE "Hackathon"
  ADD COLUMN IF NOT EXISTS "resultsAt"  TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "result"     TEXT,
  ADD COLUMN IF NOT EXISTS "projectUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "repoUrl"    TEXT,
  ADD COLUMN IF NOT EXISTS "demoUrl"    TEXT,
  ADD COLUMN IF NOT EXISTS "teammates"  TEXT,
  ADD COLUMN IF NOT EXISTS "learnings"  TEXT;
