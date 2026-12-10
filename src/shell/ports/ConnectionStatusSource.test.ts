import { describe, it, expectTypeOf } from 'vitest'
import type { ConnectionStatusSource } from './ConnectionStatusSource'
import type { WsClient } from '../../client/WsClient'

describe('ConnectionStatusSource', () => {
  it('stays structurally compatible with WsClient', () => {
    expectTypeOf<WsClient>().toExtend<ConnectionStatusSource>()
  })
})
