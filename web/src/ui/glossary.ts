/** Every League of Legends or statistics term of the app, in words anybody can follow. */
export const GLOSSARY = {
  ban: 'A champion that nobody can play in this game. Each team bans five per game.',
  available:
    'Only games where the champion could still be banned: not played earlier in the series, and not banned by the other team.',
  blue: 'The team that starts at the bottom left of the map. The data does not say who chose the side.',
  red: 'The team that starts at the top right of the map. The data does not say who chose the side.',
  first: 'This team picks the first champion of the draft. The data does not say who chose the order.',
  second:
    'The other team picks the first champion of the draft, and this one the next two. The data does not say who chose the order.',
  'first-pick': "The first of the five champions a team picks in a game.",
  'last-pick':
    'The fifth champion a team picks. By then the other team has few picks left to answer it.',
  top: 'The player of the top lane, usually alone against one rival.',
  jungle: 'The player who moves between the lanes and fights neutral monsters.',
  mid: 'The player of the middle lane.',
  bot: 'The player of the bottom lane, who usually attacks from range.',
  support: 'The player who goes with bot and helps the rest of the team.',
  dragon: 'A neutral monster. The team that kills it gets a bonus for the rest of the game.',
  void_grub: 'A group of small neutral monsters. They help the team that kills them against towers.',
  rift_herald: 'A neutral monster. The team that beats it can send it against a tower.',
  comfort: 'A champion the player used in two or more pro games in the year before that series.',
  series: 'All the games two teams play in one match. The first to win two or three takes it.',
  fearless: 'A champion played by either team is gone for the rest of the series.',
  league: 'Every other game of the same season: the ones this team did not play.',
  strong:
    'With this many games, the whole likely range of the rate is above the league. It was above in both halves of the season too.',
  weaker:
    'Above the league in both halves of the season, but part of the likely range is not. It can be luck.',
  interval: 'A 95% interval. With this many games, the usual rate of the team could be anywhere inside.',
} as const

export type TermId = keyof typeof GLOSSARY

/** A sentence with some of its words explained. */
export type Part = string | { term: TermId; text: string }

export const textOf = (parts: Part[]) =>
  parts.map((part) => (typeof part === 'string' ? part : part.text)).join('')
