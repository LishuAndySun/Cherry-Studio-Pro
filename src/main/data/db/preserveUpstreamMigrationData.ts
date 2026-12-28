import { sql } from 'drizzle-orm'
import { readMigrationFiles } from 'drizzle-orm/migrator'

import type { DbType } from './types'

const TASK_MIGRATION_TIME = 1797507362871
const PLUGIN_MIGRATION_TIME = 1797854273681

/** Preserve user data that the upstream schema conversion would otherwise discard. */
export function preserveUpstreamMigrationData(db: DbType, migrationsFolder: string): void {
  const hasTable = (name: string) => !!db.get(sql`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ${name}`)
  if (!hasTable('__drizzle_migrations')) return
  const latest = db.get<{ value: number | null }>(sql`SELECT max(created_at) AS value FROM __drizzle_migrations`)
  const current = Number(latest?.value ?? 0)
  if (current >= PLUGIN_MIGRATION_TIME) return
  const migrations = readMigrationFiles({ migrationsFolder })
  const task = migrations.find((item) => item.folderMillis === TASK_MIGRATION_TIME)
  const plugin = migrations.find((item) => item.folderMillis === PLUGIN_MIGRATION_TIME)
  const pendingTask = current < TASK_MIGRATION_TIME && !!task
  const pendingPlugin = current < PLUGIN_MIGRATION_TIME && !!plugin
  if (!pendingTask && !pendingPlugin) return
  if (pendingTask && task.hash !== 'ae6aa5de969717bfd81b7e1872f6f8ec4d33275b2f75d2193dc2b80a7b2d86e5')
    throw new Error('Unknown task migration; CSP cannot guarantee data preservation')
  if (pendingPlugin && plugin.hash !== '8b7376a28ba5a531cdf96b3542621f970afc19ae3b9568e00c34960d22074266')
    throw new Error('Unknown plugin migration; CSP cannot guarantee data preservation')

  db.transaction((tx) => {
    const archive = (source: string, destination: string, columns: string[]) => {
      if (!hasTable(source)) return
      const available = tx.all<{ name: string }>(sql.raw(`PRAGMA table_info("${source}")`)).map((column) => column.name)
      const selected = columns.filter((column) => available.includes(column))
      if (selected.length < 2) return
      const names = selected.map((column) => `"${column}"`).join(', ')
      tx.run(sql.raw(`CREATE TABLE IF NOT EXISTS "${destination}" AS SELECT ${names} FROM "${source}" WHERE 0`))
      tx.run(sql.raw(`INSERT INTO "${destination}" (${names}) SELECT ${names} FROM "${source}"`))
    }
    if (pendingTask) {
      archive('agent_session', 'csp_legacy_agent_session_task_archive', ['id', 'task_id', 'is_task_reuse_target'])
    }
    if (!pendingPlugin) return
    archive('mcp_server', 'csp_legacy_mcp_policy_archive', [
      'id',
      'source_plugin_id',
      'disabled_tools',
      'disabled_auto_approve_tools'
    ])
    archive('agent_global_skill', 'csp_legacy_skill_ownership_archive', ['id', 'source_plugin_id'])
    archive('plugin_installation', 'csp_legacy_plugin_installation_archive', [
      'id',
      'source',
      'source_url',
      'commit_sha',
      'version',
      'digest',
      'install_state',
      'created_at',
      'updated_at'
    ])
    archive('plugin_kv', 'csp_legacy_plugin_kv_archive', [
      'plugin_id',
      'key',
      'value_json',
      'revision',
      'created_at',
      'updated_at'
    ])
    archive('plugin_entity_state', 'csp_legacy_plugin_entity_archive', [
      'plugin_id',
      'entity_type',
      'entity_id',
      'namespace',
      'key',
      'value_json',
      'revision',
      'created_at',
      'updated_at'
    ])
    archive('plugin_secret', 'csp_legacy_plugin_secret_archive', [
      'plugin_id',
      'key',
      'secret_value',
      'created_at',
      'updated_at'
    ])

    const storage = ['plugin_kv', 'plugin_entity_state', 'plugin_secret'].filter(hasTable)
    if (!storage.length) return
    const unions = storage.map((name) => `SELECT plugin_id, created_at, updated_at FROM "${name}"`).join(' UNION ALL ')
    const orphanQuery = `SELECT plugin_id FROM (${unions}) WHERE plugin_id NOT LIKE 'builtin.%' GROUP BY plugin_id`
    if (!hasTable('plugin_installation')) {
      if (tx.get(sql.raw(`SELECT 1 FROM (${orphanQuery}) LIMIT 1`))) {
        throw new Error('Cannot safely upgrade orphaned plugin data before plugin installation metadata exists')
      }
      return
    }
    tx.run(
      sql.raw(`INSERT OR IGNORE INTO plugin_installation
      (id, source, digest, install_state, created_at, updated_at)
      SELECT plugin_id, 'local', 'csp-preserved-orphan', 'installed-disabled', MIN(created_at), MAX(updated_at)
      FROM (${unions}) WHERE plugin_id NOT LIKE 'builtin.%' GROUP BY plugin_id`)
    )
  })
}
