const dns = require('dns');
const { MongoClient, ObjectId } = require('mongodb');

const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
const dbName = process.env.MONGODB_DBNAME || 'ims';
let mongoClient;
let mongoDb;
let memoryWrapper;

function toObjectId(id) {
  if (!id) return null;
  if (id instanceof ObjectId) return id;
  if (typeof id === 'string' && ObjectId.isValid(id)) {
    try {
      return new ObjectId(id);
    } catch (err) {
      return id;
    }
  }
  return id;
}

function ensureMongoUri() {
  if (!uri) {
    throw new Error('MONGODB_URI or MONGO_URI must be set to use MongoDB.');
  }
}

async function connectMongo() {
  if (mongoDb) return mongoDb;
  if (uri) {
    try {
      if (uri.startsWith('mongodb+srv://')) {
        dns.setServers(['8.8.8.8', '8.8.4.4']);
      }
      mongoClient = new MongoClient(uri);
      await mongoClient.connect();
      mongoDb = mongoClient.db(dbName);
      await ensureMongoIndexes(mongoDb);
      await ensureMongoSettings(mongoDb);
      console.log(`Connected to MongoDB database: ${mongoDb.databaseName}`);
      return mongoDb;
    } catch (err) {
      console.error('MongoDB connection failed; falling back to in-memory fallback:', err.message);
    }
  }
  return connectMemory();
}

function getMongo() {
  if (mongoDb) return mongoDb;
  if (!memoryWrapper) {
    memoryWrapper = connectMemory();
  }
  return memoryWrapper;
}

async function ensureMongoIndexes(db) {
  await Promise.all([
    db.collection('products').createIndex({ name: 1 }),
    db.collection('products').createIndex({ category: 1 }),
    db.collection('products').createIndex({ quantity: 1 }),
    db.collection('products').createIndex({ created_at: -1 }),
    db.collection('transactions').createIndex({ product_id: 1 }),
    db.collection('transactions').createIndex({ type: 1 }),
    db.collection('transactions').createIndex({ created_date: 1 }),
    db.collection('transactions').createIndex({ created_at: -1 }),
    db.collection('settings').createIndex({ key: 1 }, { unique: true }),
  ]);
}

async function ensureMongoSettings(db) {
  await db.collection('settings').updateOne(
    { key: 'admin_pin' },
    { $setOnInsert: { value: '1234' } },
    { upsert: true }
  );
  await db.collection('settings').updateOne(
    { key: 'shop_name' },
    { $setOnInsert: { value: 'My Shop' } },
    { upsert: true }
  );
}

function connectMemory() {
  if (memoryWrapper) return memoryWrapper;

  const products = [];
  const transactions = [];
  const settings = [
    { key: 'admin_pin', value: '1234', _id: 'admin_pin' },
    { key: 'shop_name', value: 'My Shop', _id: 'shop_name' },
  ];
  let productCounter = 0;
  let transactionCounter = 0;

  const sampleProducts = [
    { name: 'Sunflower Oil 1L', category: 'Kirana', buying_price: 180, selling_price: 210, quantity: 24, supplier: 'Pashupati Traders', low_stock_threshold: 5 },
    { name: 'Cement 50kg', category: 'Hardware', buying_price: 650, selling_price: 720, quantity: 40, supplier: 'Shivam Hardware', low_stock_threshold: 10 },
    { name: 'Men Cotton Shirt', category: 'Clothes', buying_price: 450, selling_price: 650, quantity: 15, supplier: 'Fashion Hub', low_stock_threshold: 3 },
    { name: 'Surf Excel 1kg', category: 'Kirana', buying_price: 220, selling_price: 250, quantity: 8, supplier: 'Local Distributor', low_stock_threshold: 5 },
    { name: 'PVC Pipe 2 inch', category: 'Hardware', buying_price: 320, selling_price: 380, quantity: 3, supplier: 'Plumbing Depot', low_stock_threshold: 5 },
    { name: 'School Notebook', category: 'Other', buying_price: 35, selling_price: 50, quantity: 100, supplier: 'Stationery Mart', low_stock_threshold: 20 },
  ];

  for (const product of sampleProducts) {
    productCounter += 1;
    const created_at = new Date().toISOString();
    const created_date = created_at.slice(0, 10);
    products.push({ _id: productCounter, created_at, updated_at: created_at, created_date, ...product });
    transactions.push({ _id: ++transactionCounter, product_id: productCounter, type: 'purchase', quantity: product.quantity, unit_price: product.buying_price, total: product.buying_price * product.quantity, note: 'Opening stock', created_at, created_date });
  }

  function resolveValue(value, doc) {
    if (typeof value === 'string' && value.startsWith('$')) {
      const path = value.slice(1).split('.');
      let current = doc;
      for (const segment of path) {
        if (current == null) return undefined;
        current = current[segment];
      }
      return current;
    }
    if (Array.isArray(value)) {
      return value.map((v) => resolveValue(v, doc));
    }
    return value;
  }

  function matchesFilter(doc, filter) {
    if (!filter || Object.keys(filter).length === 0) return true;
    for (const key of Object.keys(filter)) {
      const expr = filter[key];
      if (key === '$expr') {
        if (!evaluateExpr(expr, doc)) return false;
        continue;
      }
      const actual = doc[key];
      if (expr && typeof expr === 'object' && !(expr instanceof RegExp)) {
        if (expr.$regex) {
          const regex = new RegExp(expr.$regex, expr.$options || '');
          if (!regex.test(actual || '')) return false;
          continue;
        }
        if (expr.$in) {
          if (!expr.$in.includes(actual)) return false;
          continue;
        }
        if (expr.$eq !== undefined) {
          if (actual != expr.$eq) return false;
          continue;
        }
      }
      if (actual != expr) return false;
    }
    return true;
  }

  function evaluateExpr(expr, doc) {
    if (expr.$lte) {
      const [left, right] = expr.$lte;
      return resolveValue(left, doc) <= resolveValue(right, doc);
    }
    if (expr.$gte) {
      const [left, right] = expr.$gte;
      return resolveValue(left, doc) >= resolveValue(right, doc);
    }
    if (expr.$eq) {
      const [left, right] = expr.$eq;
      return resolveValue(left, doc) == resolveValue(right, doc);
    }
    return false;
  }

  function applyUpdate(doc, update) {
    const result = { ...doc };
    if (update.$set) {
      Object.assign(result, update.$set);
    }
    if (update.$inc) {
      for (const key of Object.keys(update.$inc)) {
        result[key] = (result[key] || 0) + update.$inc[key];
      }
    }
    return result;
  }

  function allRows(collectionName) {
    if (collectionName === 'products') return products;
    if (collectionName === 'transactions') return transactions;
    if (collectionName === 'settings') return settings;
    return [];
  }

  function createCursor(collectionName, filter) {
    const cursor = {
      filter,
      sortSpec: null,
      limitCount: null,
      async toArray() {
        let rows = allRows(collectionName).filter((doc) => matchesFilter(doc, filter));
        if (cursor.sortSpec) {
          const keys = Object.keys(cursor.sortSpec);
          rows.sort((a, b) => {
            for (const key of keys) {
              const order = cursor.sortSpec[key];
              const av = a[key];
              const bv = b[key];
              if (av === bv) continue;
              if (av == null) return 1;
              if (bv == null) return -1;
              if (av < bv) return order === 1 ? -1 : 1;
              if (av > bv) return order === 1 ? 1 : -1;
            }
            return 0;
          });
        }
        if (cursor.limitCount != null) rows = rows.slice(0, cursor.limitCount);
        return rows;
      },
      sort(sortSpec) {
        cursor.sortSpec = sortSpec;
        return cursor;
      },
      limit(n) {
        cursor.limitCount = n;
        return cursor;
      },
    };
    return cursor;
  }

  memoryWrapper = {
    collection(name) {
      const collectionName = name;
      return {
        createIndex() {
          return Promise.resolve();
        },
        find(filter = {}) {
          return createCursor(collectionName, filter);
        },
        async findOne(filter) {
          const rows = await this.find(filter).limit(1).toArray();
          return rows[0] || null;
        },
        async insertOne(doc) {
          if (collectionName === 'products') {
            productCounter += 1;
            const now = new Date().toISOString();
            const created_date = now.slice(0, 10);
            const record = { _id: productCounter, created_at: now, updated_at: now, created_date, ...doc };
            products.push(record);
            return { insertedId: record._id };
          }
          if (collectionName === 'transactions') {
            transactionCounter += 1;
            const now = new Date().toISOString();
            const created_date = now.slice(0, 10);
            const record = { _id: transactionCounter, created_at: now, created_date, ...doc };
            transactions.push(record);
            return { insertedId: record._id };
          }
          if (collectionName === 'settings') {
            const existing = settings.find((item) => item.key === doc.key);
            if (existing) existing.value = doc.value;
            else settings.push({ key: doc.key, value: doc.value, _id: doc.key });
            return { insertedId: doc.key };
          }
          return { insertedId: null };
        },
        async insertMany(docs) {
          const insertedIds = {};
          for (let i = 0; i < docs.length; i += 1) {
            const result = await this.insertOne(docs[i]);
            insertedIds[i] = result.insertedId;
          }
          return { insertedCount: docs.length, insertedIds };
        },
        async findOneAndUpdate(filter, update, options = {}) {
          const rows = await this.find(filter).limit(1).toArray();
          const current = rows[0] || null;
          if (!current && options.upsert) {
            const toInsert = { ...filter };
            if (update.$set) Object.assign(toInsert, update.$set);
            const result = await this.insertOne(toInsert);
            const inserted = { ...toInsert, _id: result.insertedId };
            return { value: inserted };
          }
          if (!current) return { value: null };
          const updatedDoc = applyUpdate(current, update);
          if (collectionName === 'products') {
            const index = products.findIndex((item) => item._id === current._id);
            products[index] = updatedDoc;
          } else if (collectionName === 'transactions') {
            const index = transactions.findIndex((item) => item._id === current._id);
            transactions[index] = updatedDoc;
          } else if (collectionName === 'settings') {
            await this.updateOne(filter, update, options);
          }
          return { value: updatedDoc };
        },
        async updateOne(filter, update, options = {}) {
          const rows = await this.find(filter).limit(1).toArray();
          const current = rows[0] || null;
          if (!current) {
            if (options.upsert) {
              const data = { ...filter };
              if (update.$set) Object.assign(data, update.$set);
              if (update.$setOnInsert) Object.assign(data, update.$setOnInsert);
              await this.insertOne(data);
              return { matchedCount: 0, modifiedCount: 1, upsertedId: data.key };
            }
            return { matchedCount: 0, modifiedCount: 0 };
          }
          const updated = applyUpdate(current, update);
          if (collectionName === 'products') {
            const index = products.findIndex((item) => item._id === current._id);
            products[index] = updated;
          } else if (collectionName === 'transactions') {
            const index = transactions.findIndex((item) => item._id === current._id);
            transactions[index] = updated;
          } else if (collectionName === 'settings') {
            await this.insertOne({ key: updated.key, value: updated.value });
          }
          return { matchedCount: 1, modifiedCount: 1 };
        },
        async deleteMany(filter) {
          const rows = await this.find(filter).toArray();
          if (collectionName === 'products') {
            for (const doc of rows) {
              const index = products.findIndex((item) => item._id === doc._id);
              if (index >= 0) products.splice(index, 1);
            }
          } else if (collectionName === 'transactions') {
            for (const doc of rows) {
              const index = transactions.findIndex((item) => item._id === doc._id);
              if (index >= 0) transactions.splice(index, 1);
            }
          }
          return { deletedCount: rows.length };
        },
        async deleteOne(filter) {
          const rows = await this.find(filter).limit(1).toArray();
          if (!rows[0]) return { deletedCount: 0 };
          const doc = rows[0];
          if (collectionName === 'products') {
            const index = products.findIndex((item) => item._id === doc._id);
            if (index >= 0) products.splice(index, 1);
          } else if (collectionName === 'transactions') {
            const index = transactions.findIndex((item) => item._id === doc._id);
            if (index >= 0) transactions.splice(index, 1);
          }
          return { deletedCount: 1 };
        },
        async countDocuments(filter = {}) {
          const rows = await this.find(filter).toArray();
          return rows.length;
        },
        aggregate: (pipeline = []) => ({
          toArray: async () => {
            let docs = allRows(collectionName);
            for (const stage of pipeline) {
              if (stage.$match) {
                docs = docs.filter((doc) => matchesFilter(doc, stage.$match));
              } else if (stage.$sort) {
                const keys = Object.keys(stage.$sort);
                docs.sort((a, b) => {
                  for (const key of keys) {
                    const order = stage.$sort[key];
                    const av = a[key];
                    const bv = b[key];
                    if (av === bv) continue;
                    if (av == null) return 1;
                    if (bv == null) return -1;
                    if (av < bv) return order === 1 ? -1 : 1;
                    if (av > bv) return order === 1 ? 1 : -1;
                  }
                  return 0;
                });
              } else if (stage.$limit) {
                docs = docs.slice(0, stage.$limit);
              } else if (stage.$lookup) {
                const foreign = allRows(stage.$lookup.from);
                docs = docs.map((doc) => {
                  const local = resolveValue(`$${stage.$lookup.localField}`, doc);
                  const matched = foreign.filter((fdoc) => fdoc._id == local);
                  return { ...doc, [stage.$lookup.as]: matched };
                });
              } else if (stage.$unwind) {
                const path = stage.$unwind.path.slice(1);
                const preserveNull = stage.$unwind.preserveNullAndEmptyArrays;
                const newDocs = [];
                for (const doc of docs) {
                  const array = resolveValue(`$${path}`, doc);
                  if (Array.isArray(array) && array.length > 0) {
                    for (const item of array) {
                      newDocs.push({ ...doc, [path]: item });
                    }
                  } else if (preserveNull) {
                    newDocs.push({ ...doc, [path]: array });
                  }
                }
                docs = newDocs;
              } else if (stage.$addFields) {
                docs = docs.map((doc) => {
                  const next = { ...doc };
                  for (const key of Object.keys(stage.$addFields)) {
                    const value = stage.$addFields[key];
                    if (typeof value === 'string' && value.startsWith('$')) {
                      next[key] = resolveValue(value, doc);
                    } else {
                      next[key] = value;
                    }
                  }
                  return next;
                });
              } else if (stage.$project) {
                docs = docs.map((doc) => {
                  const next = { ...doc };
                  for (const key of Object.keys(stage.$project)) {
                    if (stage.$project[key] === 0) {
                      delete next[key];
                    }
                  }
                  return next;
                });
              } else if (stage.$group) {
                const groupId = stage.$group._id;
                const key = groupId === null ? null : groupId.slice(1);
                const grouped = {};
                for (const doc of docs) {
                  const groupKey = key ? resolveValue(groupId, doc) : 'null';
                  if (!grouped[groupKey]) grouped[groupKey] = [];
                  grouped[groupKey].push(doc);
                }
                const result = [];
                for (const groupKey of Object.keys(grouped)) {
                  const members = grouped[groupKey];
                  const out = { _id: groupKey === 'null' ? null : groupKey };
                  for (const field of Object.keys(stage.$group)) {
                    if (field === '_id') continue;
                    const expr = stage.$group[field];
                    if (expr.$sum) {
                      if (typeof expr.$sum === 'object' && expr.$sum.$multiply) {
                        out[field] = members.reduce((sum, doc) => {
                          const [left, right] = expr.$sum.$multiply;
                          return sum + (resolveValue(left, doc) || 0) * (resolveValue(right, doc) || 0);
                        }, 0);
                      } else if (expr.$sum === 1) {
                        out[field] = members.length;
                      }
                    }
                  }
                  result.push(out);
                }
                docs = result;
              }
            }
            return docs;
          },
        }),
      };
    },
  };
}

function normalizeProduct(doc) {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return { id: String(_id), ...rest };
}

function normalizeTransaction(doc) {
  if (!doc) return null;
  const { _id, product_id, ...rest } = doc;
  return { id: String(_id), product_id: product_id ? String(product_id) : null, ...rest };
}

async function getSetting(key, fallback = '') {
  const row = await getMongo().collection('settings').findOne({ key });
  return row ? row.value : fallback;
}

async function setSetting(key, value) {
  await getMongo().collection('settings').updateOne(
    { key },
    { $set: { value: String(value) } },
    { upsert: true }
  );
}

module.exports = {
  connectMongo,
  getMongo,
  toObjectId,
  normalizeProduct,
  normalizeTransaction,
  getSetting,
  setSetting,
};
