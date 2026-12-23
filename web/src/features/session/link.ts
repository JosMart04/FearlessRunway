import type { Planner } from '../../data/planner.ts'
import { MAX_LENGTH, type Problem } from './saved.ts'

/**
 * The work of the coach inside an address: what `write` wrote, compressed, after the #. Browsers never send
 * that part to a server.
 *
 * Champions go by name here, and only here. An ID has 36 characters that do not compress, and with them a
 * whole series does not fit in one message of most chats. It is only compression: each name goes back to its
 * ID before `read` sees anything, and everything in the app is still joined by ID.
 */
const START = '#plan='
/** Of the link, apart from the one of what it carries: the ones already sent have to be understood. */
export const LINK_VERSION = 1
/** The code of the link, when making it and when opening it. The largest plan we tried takes about 3,400. */
export const MAX_CODE = 8000
/** From here on, some chats cut a link or do not open it. */
export const LONG_LINK = 2000

export const isPlanLink = (hash: string) => hash.startsWith(START)

type Champions = Planner['champions']
type Change = (champion: unknown) => string

/** Not something this app could have put in a link. */
class NotOurs extends Error {}

const isList = (value: unknown): value is unknown[] => Array.isArray(value)
const fieldOf = (value: unknown, name: string): unknown =>
  typeof value === 'object' && value !== null && Object.hasOwn(value, name) ? (value as Record<string, unknown>)[name] : undefined

/**
 * Changes the champions where `write` puts them, the turns and the pools, and nothing else: the notes of the
 * staff can hold names and IDs too. What does not look like a plan is left for `read` to refuse.
 */
function withChampions(file: unknown, change: Change): unknown {
  const inFirst = (entry: unknown) => {
    if (isList(entry) && entry.length > 0) entry[0] = change(entry[0])
  }
  for (const plan of [fieldOf(file, 'series'), fieldOf(file, 'other')]) {
    const games = fieldOf(plan, 'games')
    for (const game of isList(games) ? games : []) {
      const turns = fieldOf(game, 'turns')
      if (isList(turns)) turns.forEach(inFirst)
    }
  }
  for (const notes of Object.values(fieldOf(file, 'pools') ?? {})) if (isList(notes)) notes.forEach(inFirst)
  return file
}

/** Exactly one champion, or an error: never the most similar one. */
function lookUp(champions: Champions, from: 'id' | 'name', to: 'id' | 'name'): Change {
  const found = new Map<unknown, string | null>()
  for (const champion of champions) found.set(champion[from], found.has(champion[from]) ? null : champion[to])
  return (value) => {
    const other = found.get(value)
    if (other === undefined || other === null) throw new NotOurs('Not one champion of the list')
    return other
  }
}

/** Stops as soon as there is more than the limit: a short code can hold gigabytes. */
async function through(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream, most: number) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader()
  const parts: Uint8Array<ArrayBuffer>[] = []
  let length = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return new Uint8Array(await new Blob(parts).arrayBuffer())
    length += value.length
    if (length > most) {
      await reader.cancel()
      return null
    }
    parts.push(value)
  }
}

/** The one with a checksum: a link with one letter changed is damaged, never another plan. */
const FORMAT = 'deflate'

const toCode = (bytes: Uint8Array) =>
  btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')

function fromCode(code: string): Uint8Array<ArrayBuffer> {
  if (!/^[\w-]+$/.test(code)) throw new NotOurs('Not base64url')
  return Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), (letter) => letter.charCodeAt(0))
}

/** Why there is no link, or why one was not opened. Unsupported: the browser cannot compress, whatever it holds. */
export type LinkProblem = Extract<Problem, 'size' | 'damaged' | 'version'> | 'unsupported'

/** The address that carries a work. `page` is the one of the app. */
export async function toLink(
  text: string,
  { champions }: Planner,
  page: string,
): Promise<{ address: string } | { problem: Extract<LinkProblem, 'size' | 'unsupported'> }> {
  if (typeof CompressionStream === 'undefined') return { problem: 'unsupported' }
  const packed = JSON.stringify(withChampions(JSON.parse(text), lookUp(champions, 'id', 'name')))
  const bytes = await through(new TextEncoder().encode(packed), new CompressionStream(FORMAT), MAX_CODE)
  const code = bytes && toCode(bytes)
  return code && code.length <= MAX_CODE ? { address: `${page}${START}${LINK_VERSION}.${code}` } : { problem: 'size' }
}

/** What `write` wrote, letter by letter. Whether it can be used is only for `read` to say. */
export async function fromLink(hash: string, { champions }: Planner): Promise<{ text: string } | { problem: LinkProblem }> {
  const [, version, code] = /^(\d+)\.(.*)$/s.exec(hash.slice(START.length)) ?? []
  if (version === undefined || code === undefined) return { problem: 'damaged' }
  if (version !== String(LINK_VERSION)) return { problem: 'version' }
  if (code.length > MAX_CODE) return { problem: 'size' }
  if (typeof DecompressionStream === 'undefined') return { problem: 'unsupported' }
  try {
    const bytes = await through(fromCode(code), new DecompressionStream(FORMAT), MAX_LENGTH)
    if (!bytes) return { problem: 'size' }
    const packed: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    return { text: JSON.stringify(withChampions(packed, lookUp(champions, 'name', 'id'))) }
  } catch {
    return { problem: 'damaged' }
  }
}
