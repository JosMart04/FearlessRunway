/**
 * Champions of the game without a single game in the data. They have a name and an ID of our own, so
 * a coach can write, pick and ban them. The prefix is the one of `ingest/record.py`: GRID IDs are
 * UUIDs, and none has a colon.
 */
export const NO_GAMES = 'no-games:'

export const hasGames = (championId: string) => !championId.startsWith(NO_GAMES)

export const NO_GAMES_COPY = 'no games in this data'

/** The name of a champion in an ID of our own, and in the file of its picture. */
export const slugOf = (name: string) => name.toLowerCase().replaceAll(/[^a-z]/g, '')

/**
 * The ID that each saved one has today, or null when nobody knows it. A champion that was saved
 * without games and has since appeared in the data is the same one, under its GRID ID.
 */
export function championIds(champions: { id: string; name: string }[]) {
  const known = new Set(champions.map(({ id }) => id))
  const own = new Map(champions.map(({ id, name }) => [NO_GAMES + slugOf(name), id]))
  return (id: unknown): string | null => {
    if (typeof id !== 'string') return null
    return known.has(id) ? id : (own.get(id) ?? null)
  }
}
