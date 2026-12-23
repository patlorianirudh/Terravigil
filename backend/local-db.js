'use strict';

// A single-process, durable collection store for the local desktop application.
// MongoDB remains available for deployments with multiple backend processes.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const copy = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const field = (row, key) => key.split('.').reduce((value, part) => value?.[part], row);
const duplicate = () => Object.assign(new Error('Duplicate record identity.'), { code: 11000 });

function matches(row, query = {}) {
  return Object.entries(query).every(([key, expected]) => {
    if (key === '$and') return expected.every(part => matches(row, part));
    if (key === '$or') return expected.some(part => matches(row, part));
    const value = field(row, key);
    if (expected && typeof expected === 'object' && !Array.isArray(expected) && !(expected instanceof Date)) {
      const operators = Object.keys(expected);
      if (!operators.some(op => op.startsWith('$'))) return same(value, expected);
      return operators.every(op => {
        const other = expected[op];
        if (op === '$ne') return !same(value, other);
        if (op === '$eq') return same(value, other);
        if (op === '$in') return other.some(item => same(value, item));
        if (op === '$nin') return !other.some(item => same(value, item));
        if (op === '$exists') return (value !== undefined) === Boolean(other);
        if (op === '$gt') return value > other;
        if (op === '$gte') return value >= other;
        if (op === '$lt') return value < other;
        if (op === '$lte') return value <= other;
        throw new Error(`Unsupported local query operator: ${op}`);
      });
    }
    return same(value, expected);
  });
}

function createLocalDb(filename) {
  const file = path.resolve(filename);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // Each collection is stored in its own sidecar file. A single-file store
  // rewrites every collection on each write, so one large collection (the RAG
  // embedding vectors) would make every unrelated write slow. The sidecar
  // directory is derived from the main filename so existing callers are
  // unchanged.
  const sidecarDirectory = `${file}.collections`;
  fs.mkdirSync(sidecarDirectory, { recursive: true });
  const sidecarFile = (name) => path.join(sidecarDirectory, `${name}.json`);
  let state = { version: 1, collections: {}, indexes: {} };
  if (fs.existsSync(file)) {
    try {
      state = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (state.version !== 1 || !state.collections || !state.indexes ||
          !Object.values(state.collections).every(Array.isArray)) throw new Error('Invalid schema');
    } catch {
      throw new Error(`The local database is corrupt or invalid: ${file}. Restore a backup; it has not been overwritten.`);
    }
  }
  // Migrate any collection still held in the main file into its sidecar once.
  for (const [name, records] of Object.entries(state.collections)) {
    const target = sidecarFile(name);
    if (fs.existsSync(target)) continue;
    const temporary = `${target}.${process.pid}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(records));
    renameWithRetry(temporary, target);
  }
  // Load every collection from its sidecar. The main file keeps only the
  // schema version and index definitions.
  for (const entry of fs.readdirSync(sidecarDirectory)) {
    if (!entry.endsWith('.json')) continue;
    const name = entry.slice(0, -'.json'.length);
    if (!/^[a-z][a-z0-9_]{0,63}$/.test(name)) continue;
    try {
      const records = JSON.parse(fs.readFileSync(path.join(sidecarDirectory, entry), 'utf8'));
      if (Array.isArray(records)) state.collections[name] = records;
    } catch {
      throw new Error(`The local database collection is corrupt or invalid: ${entry}. Restore a backup; it has not been overwritten.`);
    }
  }
  // The main file always exists so a corrupt or missing store is detectable and
  // never silently replaced. Collections live in the sidecar directory.
  if (!fs.existsSync(file)) {
    const temporary = `${file}.${process.pid}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify({ version: 1, collections: {}, indexes: state.indexes || {} }));
    renameWithRetry(temporary, file);
  }
  const rows = (data, name) => data.collections[name] || [];
  function checkUnique(data, name) {
    const records = rows(data, name);
    const indexes = [{ keys: { _id: 1 }, unique: true }, ...(data.indexes[name] || [])];
    for (const index of indexes.filter(item => item.unique)) {
      const seen = new Set();
      for (const row of records) {
        if (index.partialFilterExpression && !matches(row, index.partialFilterExpression)) continue;
        const key = JSON.stringify(Object.keys(index.keys).map(k => field(row, k) ?? null));
        if (seen.has(key)) throw duplicate();
        seen.add(key);
      }
    }
  }
  // Windows can transiently refuse a rename while an indexer or antivirus holds
  // the destination. Retry briefly before surfacing the failure.
  function renameWithRetry(from, to) {
    let lastError;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      try { fs.renameSync(from, to); return; }
      catch (error) {
        lastError = error;
        if (!['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20 * (attempt + 1));
      }
    }
    throw lastError;
  }
  function mutate(name, operation) {
    // Copy only the collection being changed. A full deep copy of the whole
    // store would clone every other collection too — including the large
    // rag_embeddings vectors — on every single write.
    const next = { ...state, collections: { ...state.collections } };
    next.collections[name] = copy(rows(state, name));
    const result = operation(next.collections[name], next);
    checkUnique(next, name);
    const target = sidecarFile(name);
    const temporary = `${target}.${process.pid}.${crypto.randomUUID()}.tmp`;
    let fd;
    try {
      fd = fs.openSync(temporary, 'wx', 0o600);
      fs.writeFileSync(fd, JSON.stringify(next.collections[name]));
      fs.fsyncSync(fd);
      fs.closeSync(fd); fd = undefined;
      renameWithRetry(temporary, target);
      state = next;
    } finally {
      if (fd !== undefined) fs.closeSync(fd);
      if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    }
    return result;
  }
  function collection(name) {
    if (typeof name !== 'string' || !/^[a-z][a-z0-9_]{0,63}$/.test(name)) throw new Error('Invalid collection name.');
    return {
      find(query = {}) {
        // Filter first, then copy only the rows that survive. Copying before
        // filtering would clone every row in the collection on each read.
        let selected = rows(state, name).filter(row => matches(row, query));
        return {
          sort(spec = {}) {
            selected.sort((a, b) => {
              for (const [key, direction] of Object.entries(spec)) {
                const av = field(a, key), bv = field(b, key);
                if (!same(av, bv)) return (av < bv ? -1 : 1) * (direction < 0 ? -1 : 1);
              }
              return 0;
            });
            return this;
          },
          limit(count) { if (Number.isInteger(count) && count > 0) selected = selected.slice(0, count); return this; },
          maxTimeMS() { return this; },
          async toArray() { return copy(selected); }
        };
      },
      async findOne(query = {}) { return copy(rows(state, name).find(row => matches(row, query))) || null; },
      async countDocuments(query = {}) { return rows(state, name).filter(row => matches(row, query)).length; },
      async insertOne(document) {
        const row = { ...copy(document), _id: document._id ?? crypto.randomUUID() };
        return mutate(name, records => { records.push(row); return { acknowledged: true, insertedId: row._id }; });
      },
      async insertMany(documents) {
        return mutate(name, records => {
          const insertedIds = {};
          documents.forEach((document, index) => {
            const row = { ...copy(document), _id: document._id ?? crypto.randomUUID() };
            records.push(row); insertedIds[index] = row._id;
          });
          return { acknowledged: true, insertedCount: documents.length, insertedIds };
        });
      },
      async updateOne(query, update, options = {}) {
        for (const key of Object.keys(update)) if (!['$set', '$unset', '$inc', '$setOnInsert'].includes(key)) throw new Error('Unsupported local update.');
        return mutate(name, records => {
          let index = records.findIndex(row => matches(row, query));
          const inserted = index < 0;
          if (inserted && !options.upsert) return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };
          if (inserted) {
            const base = Object.fromEntries(Object.entries(query).filter(([key, value]) => !key.startsWith('$') && (value === null || typeof value !== 'object')));
            records.push({ _id: crypto.randomUUID(), ...copy(base), ...copy(update.$setOnInsert || {}) });
            index = records.length - 1;
          }
          const row = records[index], before = JSON.stringify(row);
          Object.assign(row, copy(update.$set || {}));
          for (const key of Object.keys(update.$unset || {})) delete row[key];
          for (const [key, amount] of Object.entries(update.$inc || {})) row[key] = (row[key] ?? 0) + amount;
          return { acknowledged: true, matchedCount: inserted ? 0 : 1, modifiedCount: before === JSON.stringify(row) ? 0 : 1, upsertedCount: inserted ? 1 : 0, ...(inserted ? { upsertedId: row._id } : {}) };
        });
      },
      /**
       * Apply many $set updates and deletes in a single durable write. The local
       * store rewrites the whole file per mutation, so a per-record loop over a
       * large collection is quadratic; batching keeps a bulk pass linear.
       */
      async bulkWrite(operations) {
        if (!Array.isArray(operations) || operations.length === 0) {
          return { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 0, deletedCount: 0 };
        }
        for (const operation of operations) {
          const update = operation?.updateOne?.update;
          if (operation?.deleteOne) continue;
          if (!update || typeof update !== 'object') throw new Error('Unsupported local bulk operation.');
          for (const key of Object.keys(update)) if (!['$set', '$unset', '$inc', '$setOnInsert'].includes(key)) throw new Error('Unsupported local update.');
        }
        return mutate(name, records => {
          let matchedCount = 0, modifiedCount = 0, upsertedCount = 0, deletedCount = 0;
          for (const operation of operations) {
            if (operation.deleteOne) {
              const index = records.findIndex(row => matches(row, operation.deleteOne.filter || {}));
              if (index >= 0) { records.splice(index, 1); deletedCount += 1; }
              continue;
            }
            const { filter = {}, update, upsert = false } = operation.updateOne;
            let index = records.findIndex(row => matches(row, filter));
            const inserted = index < 0;
            if (inserted && !upsert) continue;
            if (inserted) {
              const base = Object.fromEntries(Object.entries(filter).filter(([key, value]) => !key.startsWith('$') && (value === null || typeof value !== 'object')));
              records.push({ _id: crypto.randomUUID(), ...copy(base), ...copy(update.$setOnInsert || {}) });
              index = records.length - 1;
              upsertedCount += 1;
            } else {
              matchedCount += 1;
            }
            const row = records[index], before = JSON.stringify(row);
            Object.assign(row, copy(update.$set || {}));
            for (const key of Object.keys(update.$unset || {})) delete row[key];
            for (const [key, amount] of Object.entries(update.$inc || {})) row[key] = (row[key] ?? 0) + amount;
            if (before !== JSON.stringify(row)) modifiedCount += 1;
          }
          return { acknowledged: true, matchedCount, modifiedCount, upsertedCount, deletedCount };
        });
      },
      async replaceOne(query, replacement, options = {}) {
        return mutate(name, records => {
          const index = records.findIndex(row => matches(row, query));
          if (index < 0 && !options.upsert) return { matchedCount: 0, modifiedCount: 0 };
          const row = { ...copy(replacement), _id: replacement._id ?? records[index]?._id ?? crypto.randomUUID() };
          if (index < 0) records.push(row); else records[index] = row;
          return { matchedCount: index < 0 ? 0 : 1, modifiedCount: index < 0 ? 0 : 1, upsertedCount: index < 0 ? 1 : 0 };
        });
      },
      async deleteMany(query = {}) {
        return mutate(name, records => {
          let deletedCount = 0;
          for (let i = records.length - 1; i >= 0; i--) if (matches(records[i], query)) { records.splice(i, 1); deletedCount++; }
          return { acknowledged: true, deletedCount };
        });
      },
      async deleteOne(query = {}) {
        return mutate(name, records => {
          const index = records.findIndex(row => matches(row, query));
          if (index >= 0) records.splice(index, 1);
          return { acknowledged: true, deletedCount: index < 0 ? 0 : 1 };
        });
      },
      async createIndex(keys, options = {}) {
        const indexName = options.name || Object.keys(keys).join('_');
        const definition = { keys, ...copy(options), name: indexName };
        if ((state.indexes[name] || []).some(index => same(index, definition))) return indexName;
        const nextIndexes = { ...state.indexes, [name]: [...(state.indexes[name] || []).filter(index => index.name !== indexName), definition] };
        // Index definitions live in the main file, not a collection sidecar.
        const temporary = `${file}.${process.pid}.${crypto.randomUUID()}.tmp`;
        let fd;
        try {
          fd = fs.openSync(temporary, 'wx', 0o600);
          fs.writeFileSync(fd, JSON.stringify({ version: 1, collections: {}, indexes: nextIndexes }));
          fs.fsyncSync(fd);
          fs.closeSync(fd); fd = undefined;
          renameWithRetry(temporary, file);
          state = { ...state, indexes: nextIndexes };
        } finally {
          if (fd !== undefined) fs.closeSync(fd);
          if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
        }
        return indexName;
      }
    };
  }
  return { collection, filename: file };
}

module.exports = { createLocalDb, matches };
