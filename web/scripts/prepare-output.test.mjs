// Each test breaks a good build in one way. All names, folders and values here are invented.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import published from '../../config/published-fields.json'
import { exampleEvidence, examplePlanner } from '../src/data/example.ts'
import { cleanOutput, inspect } from './prepare-output.mjs'

const PLANNER = 'static/data/planner.json'
const EVIDENCE = 'static/data/evidence.json'
const teams = examplePlanner.teams.map((team) => team.name)
const secrets = [['user name', 'somebody'], ['value from .env', 'an-invented-value']]

let output
const write = (name, content) => {
  mkdirSync(dirname(join(output, name)), { recursive: true })
  writeFileSync(join(output, name), typeof content === 'string' ? content : JSON.stringify(content))
}
const problems = (options) => inspect(output, { published, teams, secrets, ...options }).problems

beforeEach(() => {
  output = mkdtempSync(join(tmpdir(), 'output-'))
  write('config.json', { version: 3 })
  write('builds.json', { target: 'production' })
  write('static/index.html', '<!doctype html>')
  write('static/assets/index-abc.js', 'console.log(1)')
  write(PLANNER, examplePlanner)
  write(EVIDENCE, exampleEvidence)
})
afterEach(() => rmSync(output, { recursive: true }))

it('accepts a good build', () => expect(problems()).toEqual([]))

it('accepts the verification file of Riot, and no other text file', () => {
  write('static/riot.txt', 'an-invented-code')
  expect(problems()).toEqual([])
  write('static/notes.txt', 'an-invented-code')
  write('static/data/riot.txt', 'an-invented-code')
  expect(problems()).toEqual(['static/data/riot.txt: unexpected file', 'static/notes.txt: unexpected file'])
})

it('stops with an API key in the verification file', () => {
  write('static/riot.txt', `RGAPI${'-'}an-invented-key`)
  expect(problems()).toEqual(['static/riot.txt: key or token'])
})

it('drops the traces and the folders of this computer, and keeps the command', () => {
  write('diagnostics/cli_traces.json', [{ tags: { path: 'D:\\tools\\vercel' } }])
  write('builds.json', {
    target: 'production',
    argv: ['D:\\tools\\node.exe', 'D:\\tools\\vc.js', 'build', '--prod'],
    builds: [{ use: '@vercel/static-build', requirePath: 'D:\\tools\\static-build' }],
  })
  expect(problems()).toEqual([
    'builds.json: local path',
    'diagnostics/cli_traces.json: unexpected file',
    'diagnostics/cli_traces.json: local path',
  ])
  cleanOutput(output)
  expect(problems()).toEqual([])
  expect(JSON.parse(readFileSync(join(output, 'builds.json'), 'utf8'))).toEqual({
    target: 'production',
    argv: ['node', 'vercel', 'build', '--prod'],
    builds: [{ use: '@vercel/static-build' }],
  })
})

it('stops without the match data', () => {
  rmSync(join(output, PLANNER))
  expect(problems()).toEqual([`${PLANNER}: missing`])
})

it('stops with the invented example', () => {
  expect(problems({ teams: ['Real team', 'Other team'] })).toEqual([
    'planner.json: not the teams of lineups-2027.json',
  ])
})

it.each([
  ['a source map', 'static/assets/index-abc.js.map', '{}', 'unexpected file'],
  ['its reference', 'static/assets/a.js', '//# sourceMappingURL=a.js.map', 'source map reference'],
  ['a Windows path', 'static/assets/a.js', String.raw`"C:\\Users\\nobody\\app"`, 'local path'],
  ['a path with slashes', 'static/assets/a.js', '"D:/work/app"', 'local path'],
  ['a Unix path', 'static/assets/a.js', '"/home/nobody/app"', 'local path'],
  ['the private notes', 'static/assets/a.js', 'see MASTER.md', 'private notes'],
  ['a key', 'static/assets/a.js', `gh${'p_'}${'a'.repeat(36)}`, 'key or token'],
  ['analytics', 'static/assets/a.js', '/_vercel/insights/script.js', 'analytics'],
  ['cookies', 'static/assets/a.js', 'document.cookie = "a=1"', 'cookies'],
  ['the user name', 'static/assets/a.js', 'By Somebody', 'user name'],
  ['a value from .env', 'static/assets/a.js', 'x="an-invented-value"', 'value from .env'],
])('stops with %s', (_, name, content, kind) => {
  write(name, content)
  expect(problems()).toEqual([`${name}: ${kind}`])
})

it('does not repeat the value it found', () => {
  write('static/assets/a.js', 'somebody an-invented-value')
  expect(problems().join()).not.toMatch(/somebody|an-invented-value/)
})

it.each([
  ['a new field', { ...examplePlanner, events: [] }, 'field not allowed in planner'],
  ['a nested field', { ...examplePlanner, curve: [{ x: 1 }] }, 'field not allowed in planner.curve'],
  ['a time', { ...examplePlanner, referenceDate: '2030-01-20T18:30:00' }, 'time of day in planner.referenceDate'],
  ['a coordinate', { ...examplePlanner, windowDays: 1234.56 }, 'decimals in planner.windowDays'],
])('stops with %s in the planner', (_, planner, problem) => {
  write(PLANNER, planner)
  expect(problems()).toEqual([`planner.json: ${problem}`])
})

it.each([
  ['a fourth value', ['2030-01-01', 'Cup', 1, 1234]],
  ['a time', ['2030-01-01T10:00', 'Cup', 1]],
  ['a number that is not a game', ['2030-01-01', 'Cup', 1234]],
])('stops with %s in the evidence', (_, row) => {
  write(EVIDENCE, { player: { champion: [row] } })
  expect(problems()).toEqual(['evidence.json: a row is not [day, event, game]'])
})
