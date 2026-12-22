import { queueRetiredAgentRuntimeMigration } from '@data/services/retiredAgentRuntimeMigration'

import type { DbType, ISeeder } from '../../types'

export class RetiredAgentRuntimeSeeder implements ISeeder {
  readonly name = 'retiredAgentRuntime'
  readonly version = '3'
  readonly description = 'Normalize retired agents to Pi Durable'

  run(db: DbType): void {
    queueRetiredAgentRuntimeMigration(db)
  }
}
