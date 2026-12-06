// A D1 stand-in for Worker tests: real SQLite (Node's built-in node:sqlite)
// with the real migrations applied, behind the slice of the D1 API the Worker
// uses (prepare/bind/first/all/run and batch as one transaction).
//
// Node modules are imported by a computed name so this file compiles under
// the Worker's types (tsconfig.worker.json has no Node types).

interface SqliteStatement {
  all(...params: unknown[]): Record<string, unknown>[]
  get(...params: unknown[]): Record<string, unknown> | undefined
  run(...params: unknown[]): { changes: number | bigint }
}
interface SqliteDatabase {
  exec(sql: string): void
  prepare(sql: string): SqliteStatement
}

const load = (name: string) => import(/* @vite-ignore */ name)

class Statement {
  constructor(
    private readonly sqlite: SqliteDatabase,
    readonly sql: string,
    readonly params: unknown[] = [],
  ) {}

  bind(...params: unknown[]) {
    return new Statement(this.sqlite, this.sql, params)
  }

  private prepared() {
    return this.sqlite.prepare(this.sql)
  }

  async first<T>(column?: string): Promise<T | null> {
    const row = this.prepared().get(...this.params)
    if (!row) return null
    return (column ? row[column] : { ...row }) as T
  }

  async all<T>() {
    return { results: this.prepared().all(...this.params).map((r) => ({ ...r })) as T[], success: true, meta: {} }
  }

  async run() {
    const { changes } = this.prepared().run(...this.params)
    return { results: [], success: true, meta: { changes: Number(changes) } }
  }
}

export async function createSqliteD1(): Promise<D1Database> {
  const { DatabaseSync } = (await load('node:sqlite')) as { DatabaseSync: new (path: string) => SqliteDatabase }
  const fs = (await load('node:fs')) as { readdirSync(p: string): string[]; readFileSync(p: string, e: string): string }
  const sqlite = new DatabaseSync(':memory:')

  // Tests run from the repo root.
  const { cwd } = (await load('node:process')) as { cwd(): string }
  const dir = `${cwd()}/migrations/`
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    sqlite.exec(fs.readFileSync(dir + file, 'utf8'))
  }

  const db = {
    prepare: (sql: string) => new Statement(sqlite, sql),
    async batch(statements: Statement[]) {
      sqlite.exec('BEGIN')
      try {
        const results = []
        for (const s of statements) results.push(await s.all())
        sqlite.exec('COMMIT')
        return results
      } catch (err) {
        sqlite.exec('ROLLBACK')
        throw err
      }
    },
  }
  return db as unknown as D1Database
}
