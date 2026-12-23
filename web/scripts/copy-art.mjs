// Copies the pictures of the champions next to the app before `dev` and `build`, only when it is asked for
// with VITE_CHAMPION_ART=on. They are from Data Dragon, of Riot Games: the app serves its own copy, so no
// visit goes to another server, and git never has them. Without the variable it deletes the copy and asks
// nobody for anything.
// They are downloaded once for each version, to derived/champion-art. The version is in config/champions.json.
// With `--require` a missing picture is an error; without it, that champion stays as if the art were off.
import { copyFile, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadEnv } from 'vite'

const HOST = 'https://ddragon.leagueoflegends.com/cdn'
/** Two times the largest one on the screen, for screens with twice the pixels. */
const SIZE = 96
const QUALITY = 80
const AT_ONCE = 8

const web = join(dirname(fileURLToPath(import.meta.url)), '..')
const target = join(web, 'public', 'champions')

/** The name of each file, the same as in `web/src/engine/champions.ts`. */
export const slugOf = (name) => name.toLowerCase().replaceAll(/[^a-z]/g, '')

/** What the variable says. Anything else is a mistake, and not a quiet "off". */
export function isOn(value = 'off') {
  if (value !== 'on' && value !== 'off') throw new Error(`VITE_CHAMPION_ART is "on" or "off", and not "${value}"`)
  return value === 'on'
}

/** The file of each champion in Data Dragon, found by its name. Null when it does not have it. */
export function filesOf(names, { data }) {
  const files = new Map(Object.values(data).map(({ name, image }) => [name, image.full]))
  return names.map((name) => ({ name, slug: slugOf(name), file: files.get(name) ?? null }))
}

const exists = (path) =>
  stat(path).then(
    () => true,
    () => false,
  )

async function download(url) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url} answered ${response.status}`)
  return Buffer.from(await response.arrayBuffer())
}

async function main() {
  const mode = process.argv.find((one) => one.startsWith('--mode='))?.slice('--mode='.length) ?? 'production'
  const on = isOn(loadEnv(mode, web).VITE_CHAMPION_ART)
  // An old copy would be published with the art off.
  await rm(target, { recursive: true, force: true })
  if (!on) return console.log('Champion art is off.')

  const { names, art_version: version } = JSON.parse(await readFile(join(web, '..', 'config', 'champions.json'), 'utf8'))
  const cache = join(web, '..', 'derived', 'champion-art', version)
  await mkdir(cache, { recursive: true })
  await mkdir(target, { recursive: true })

  const list = join(cache, 'champion.json')
  if (!(await exists(list))) await writeFile(list, await download(`${HOST}/${version}/data/en_US/champion.json`))
  const champions = filesOf(names, JSON.parse(await readFile(list, 'utf8')))

  const missing = []
  let bytes = 0
  const copy = async ({ name, slug, file }) => {
    try {
      if (file === null) throw new Error('Data Dragon does not have it')
      const small = join(cache, `${slug}-${SIZE}.webp`)
      if (!(await exists(small))) {
        const { default: sharp } = await import('sharp')
        const picture = await download(`${HOST}/${version}/img/champion/${file}`)
        await writeFile(small, await sharp(picture).resize(SIZE, SIZE).webp({ quality: QUALITY }).toBuffer())
      }
      await copyFile(small, join(target, `${slug}.webp`))
      const { size } = await stat(small)
      bytes += size
    } catch (error) {
      missing.push(`${name}: ${error.message}`)
    }
  }
  const waiting = [...champions]
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      while (waiting.length > 0) await copy(waiting.shift())
    }),
  )
  console.log(`Champion art of Data Dragon ${version}: ${champions.length - missing.length} pictures, ${Math.round(bytes / 1024)} KB.`)
  if (missing.length === 0) return
  console.error(`Without a picture:\n  ${missing.join('\n  ')}`)
  if (process.argv.includes('--require')) process.exitCode = 1
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`The champion art could not be copied: ${error.message}`)
    // Off by mistake is worse than a build that stops.
    if (process.argv.includes('--require') || error.message.startsWith('VITE_CHAMPION_ART')) process.exitCode = 1
  })
}
