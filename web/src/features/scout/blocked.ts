import { createContext } from 'react'

/** Why a ban of that champion is not possible in the game that is open, for every place of Scout that offers one. */
export const BlockedContext = createContext<(championId: string, short: boolean) => string | null>(() => null)
