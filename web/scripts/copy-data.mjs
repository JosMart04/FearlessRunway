// Copies the exported data next to the app before `dev` and `build`.
// Both folders are ignored by git. Without the data, the app shows an invented example.
// With `--require` the missing data is an error instead: the public app must never show the example.
import { copyFile, mkdir, rm, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const web = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = join(web, '..', 'derived', 'web')
const target = join(web, 'public', 'data')
const files = [
  'planner.json',
  'evidence.json',
  'players.json',
  'players-evidence.json',
  'rest-evidence.json',
  'scout.json',
  'vision.json',
  'replay.json',
  'replay-evidence.json',
  'ghost.json',
]

const exists = (path) =>
  stat(path).then(
    () => true,
    () => false,
  )

const missing = []
for (const file of files) {
  if (!(await exists(join(source, file)))) missing.push(file)
}

// Old copies would hide that the export is gone.
for (const file of files) await rm(join(target, file), { force: true })

if (missing.length > 0 && process.argv.includes('--require')) {
  console.error(`Missing ${missing.join(' and ')} in derived/web. Run: uv run python -m ingest`)
  process.exitCode = 1
} else if (missing.length > 0) {
  console.log(`No match data in ${source}: the app will show its invented example.`)
} else {
  await mkdir(target, { recursive: true })
  for (const file of files) await copyFile(join(source, file), join(target, file))
  console.log(`Match data copied: ${files.join(', ')}`)
}
