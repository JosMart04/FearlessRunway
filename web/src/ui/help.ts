import { createContext } from 'react'

/** Opens the help, from the bar or from the line at the end of any screen. */
export interface HelpAccess {
  open: () => void
  /** Until when the data goes, for the line at the end of every screen. */
  data: string
}

export const HelpContext = createContext<HelpAccess | null>(null)
