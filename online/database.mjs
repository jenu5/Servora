export { createClient } from '@libsql/client/web';
import { AsyncLocalStorage } from 'node:async_hooks';

// The CRM expects the prepare/bind/batch interface used by its original database.
export function database(client) {
  const transactions = new AsyncLocalStorage();
  const connection = () => transactions.getStore() || client;
  const result = item => ({results:item.rows.map(row => ({...row})),meta:{
    changes:item.rowsAffected, last_row_id:item.lastInsertRowid == null ? 0 : Number(item.lastInsertRowid)
  }});
  function prepare(sql) {
    const execute = args => connection().execute({sql,args});
    return {
      async get(...args) { return (await execute(args)).rows[0] ?? null; },
      async all(...args) { return (await execute(args)).rows; },
      async run(...args) { return result(await execute(args)); },
      bind(...args) {
        return {
          sql,args,
          async first() { return (await execute(args)).rows[0] ?? null; },
          async all() { return result(await execute(args)); },
          async run() { return result(await execute(args)); }
        };
      }
    };
  }
  async function atomic(task) {
    const tx = await client.transaction('write');
    try {
      const value = await transactions.run(tx,task);
      await tx.commit();
      return value;
    } finally { tx.close(); }
  }
  async function batch(items) {
    if (!items.length) return [];
    return (await client.batch(items.map(({sql,args}) => ({sql,args})), 'write')).map(result);
  }
  return { prepare,atomic,batch };
}
