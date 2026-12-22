import { it, expect } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import {
  mkdtemp,
  mkdir,
  readFile,
  writeFile,
  copyFile,
  rm,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
it('migrates legacy labels to shared types without losing assignments, metadata or captured posts', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'collection-type-upgrade-'))
  const pg = new PGlite({ extensions: { vector } }),
    db = drizzle(pg)
  try {
    const journal = JSON.parse(
      await readFile('src/db/migrations/meta/_journal.json', 'utf8'),
    )
    journal.entries = journal.entries.filter(
      (entry: { idx: number }) => entry.idx <= 27,
    )
    await mkdir(join(folder, 'meta'))
    await writeFile(join(folder, 'meta/_journal.json'), JSON.stringify(journal))
    await Promise.all(
      journal.entries.map((entry: { tag: string }) =>
        copyFile(
          `src/db/migrations/${entry.tag}.sql`,
          join(folder, `${entry.tag}.sql`),
        ),
      ),
    )
    await migrate(db, { migrationsFolder: folder })
    const {
      rows: [nails],
    } = await pg.query<{ id: string }>(
      `insert into collections(name,types) values ('Nail references','["Nails","nails","Gel"]') returning id`,
    )
    const {
      rows: [food],
    } = await pg.query<{ id: string }>(
      `insert into collections(name) values ('Food') returning id`,
    )
    const {
      rows: [post],
    } = await pg.query<{ id: string }>(
      `insert into saved_items(source,original_url,canonical_url,title,metadata_overrides) values ('web','https://example.com/kept','https://example.com/kept','Owner title','{"Technique":"Marble","Coats":2}') returning id`,
    )
    await pg.query(
      'insert into item_collections(item_id,collection_id) values ($1,$2)',
      [post.id, nails.id],
    )
    await pg.query(
      `insert into metadata_properties(collection_id,key,type) values ($1,'Coats','integer')`,
      [nails.id],
    )
    const {
      rows: [before],
    } = await pg.query('select * from saved_items where id=$1', [post.id])
    await migrate(db, { migrationsFolder: './src/db/migrations' })
    const { rows: types } = await pg.query<{
      name: string
      collection_id: string
    }>(
      `select t.name,m.collection_id from collection_types t join collection_type_memberships m on m.collection_type_id=t.id order by t.name`,
    )
    expect(
      types
        .filter((t) => t.collection_id === nails.id)
        .map((t) => t.name.toLowerCase())
        .sort(),
    ).toEqual(['gel', 'nails'])
    expect(
      types.filter((t) => t.collection_id === food.id).map((t) => t.name),
    ).toEqual(['Food'])
    const {
      rows: [after],
    } = await pg.query('select * from saved_items where id=$1', [post.id])
    expect(after).toEqual(before)
    expect(
      (
        await pg.query(
          'select key,type from metadata_properties where collection_id=$1',
          [nails.id],
        )
      ).rows,
    ).toEqual([{ key: 'Coats', type: 'integer' }])
    expect(
      (
        await pg.query('select * from item_collections where item_id=$1', [
          post.id,
        ])
      ).rows,
    ).toEqual([{ item_id: post.id, collection_id: nails.id }])
  } finally {
    await pg.close()
    await rm(folder, { recursive: true, force: true })
  }
}, 30000)
