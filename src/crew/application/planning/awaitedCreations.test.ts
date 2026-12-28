import { describe, expect, it } from 'vitest'
import { AwaitedCreations } from './awaitedCreations'

const item = (id: string, name = 'Léa') => ({ id, name })
const old = item('old')

/** The server's agreement comes before the state holding what was created. */
function setup(...names: string[]) {
  const lost: number[] = []
  const awaited = new AwaitedCreations<{ name: string }>(creation => lost.push(creations.indexOf(creation)))
  awaited.receive([old])
  const creations = names.map(name => ({ name }))
  for (const creation of creations) awaited.start(creation)
  const receive = (...items: ReturnType<typeof item>[]) =>
    awaited.receive(items).map(({ creation, id }) => [creations.indexOf(creation as { name: string }), id])
  return { awaited, creations, receive, lost }
}

describe('AwaitedCreations', () => {
  it('finds what was created in the state that follows the agreement, once, whatever the spaces', () => {
    const { awaited, creations, receive } = setup('Zoé   Blanc')
    awaited.agree(creations[0]!, {})
    expect(receive(old)).toEqual([])
    expect(receive(old, item('z', 'Zoé Blanc'))).toEqual([[0, 'z']])
    expect(receive(old, item('z', 'Zoé Blanc'), item('z2', 'Zoé Blanc'))).toEqual([])
  })

  it('matches nothing before the agreement, and never a namesake received by then', () => {
    const { awaited, creations, receive } = setup('Léa')
    expect(receive(old, item('other'))).toEqual([])
    awaited.agree(creations[0]!, {})
    expect(receive(old, item('other'))).toEqual([])
    expect(receive(old, item('other'), item('mine'))).toEqual([[0, 'mine']])
  })

  it('a namesake that went away and came back is not new', () => {
    const { awaited, creations, receive } = setup('Léa')
    receive()
    awaited.agree(creations[0]!, {})
    expect(receive(old)).toEqual([])
  })

  it('already run before the connection was lost: looks in the state already received', () => {
    const { awaited, creations, receive } = setup('Léa')
    expect(receive(old, item('mine'))).toEqual([])
    expect(awaited.agree(creations[0]!, { duplicate: true })).toEqual([{ creation: creations[0], id: 'mine' }])
  })

  it('trusts none of two candidates for one creation', () => {
    const { awaited, creations, receive } = setup('Léa')
    awaited.agree(creations[0]!, {})
    expect(receive(old, item('a'), item('b'))).toEqual([])
  })

  it.each([
    ['one state each', [[old, item('a')], [old, item('a'), item('b')]]],
    ['a single state for both', [[old, item('a'), item('b')]]],
  ])('gives two creations of the same name one each, in order (%s)', (_, states) => {
    const { awaited, creations, receive } = setup('Léa', 'Léa')
    for (const creation of creations) awaited.agree(creation, {})
    expect(states.flatMap(items => receive(...items))).toEqual([[0, 'a'], [1, 'b']])
  })

  it('forgets a refused creation', () => {
    const { awaited, creations, receive } = setup('Léa', 'Léa')
    awaited.drop(creations[0]!)
    awaited.agree(creations[1]!, {})
    expect(receive(old, item('a'))).toEqual([[1, 'a']])
  })

  describe('already run, not found in the state already received: given up, no later state can tell', () => {
    it('two candidates, then one goes away', () => {
      const { awaited, creations, receive, lost } = setup('Léa')
      receive(old, item('mine'), item('other'))
      expect(awaited.agree(creations[0]!, { duplicate: true })).toEqual([])
      expect(lost).toEqual([0])
      expect(receive(old, item('other'))).toEqual([])
    })

    it('no candidate, then a namesake shows up', () => {
      const { awaited, creations, receive, lost } = setup('Léa')
      awaited.agree(creations[0]!, { duplicate: true })
      expect(lost).toEqual([0])
      expect(receive(old, item('other'))).toEqual([])
    })

    it('waits for the answer of a creation of the same name, which may tell them apart', () => {
      const { awaited, creations, receive, lost } = setup('Léa', 'Léa')
      receive(old, item('a'), item('b'))
      expect(awaited.agree(creations[0]!, { duplicate: true })).toEqual([])
      expect(lost).toEqual([])
      expect(awaited.agree(creations[1]!, { duplicate: true }).map(f => f.id)).toEqual(['a', 'b'])
      expect(lost).toEqual([])
    })

    it('given up when that other creation is refused', () => {
      const { awaited, creations, receive, lost } = setup('Léa', 'Léa')
      receive(old, item('a'), item('b'))
      awaited.agree(creations[0]!, { duplicate: true })
      awaited.drop(creations[1]!)
      expect(lost).toEqual([0])
    })
  })
})
