/**
 * The matchups whose example is the series of the picture: that opponent played it, and our team did not. It is written
 * here because the button that offers it is there before the file of the series: nothing on the welcome may move when it
 * comes. A test compares it with the data, matchup by matchup.
 */
const US: Record<string, string[]> = {
  LYON: ['Cloud9', 'Shopify Rebellion', 'Sentinels', 'Disguised', 'FlyQuest'],
  'Team Liquid': ['Shopify Rebellion', 'Sentinels', 'OpTic Gaming', 'Disguised', 'FlyQuest'],
}

export const isPictured = (us: string, them: string): boolean => US[them]?.includes(us) ?? false
