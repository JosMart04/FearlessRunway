import { expect, it } from 'vitest'
import champions from '../../config/champions.json'
import { slugOf as slugOfApp } from '../src/engine/champions.ts'
import { filesOf, isOn, slugOf } from './copy-art.mjs'

it('is off unless it says on, and a mistake is not a quiet off', () => {
  expect([isOn(undefined), isOn('off'), isOn('on')]).toEqual([false, false, true])
  for (const value of ['', 'true', '1', 'On']) expect(() => isOn(value)).toThrow('VITE_CHAMPION_ART')
})

it('finds each file by the name of the champion, which is not always the one of the file', () => {
  const data = {
    MonkeyKing: { name: 'Wukong', image: { full: 'MonkeyKing.png' } },
    KSante: { name: "K'Sante", image: { full: 'KSante.png' } },
  }
  expect(filesOf(['Wukong', "K'Sante", 'Nobody'], { data })).toEqual([
    { name: 'Wukong', slug: 'wukong', file: 'MonkeyKing.png' },
    { name: "K'Sante", slug: 'ksante', file: 'KSante.png' },
    { name: 'Nobody', slug: 'nobody', file: null },
  ])
})

it('gives every champion a file of its own, with the name that the app asks for', () => {
  const slugs = champions.names.map(slugOf)
  expect(new Set(slugs).size).toBe(champions.names.length)
  expect(slugs).toEqual(champions.names.map(slugOfApp))
  expect(champions.art_version).toMatch(/^\d+\.\d+\.\d+$/)
})
