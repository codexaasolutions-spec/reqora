import mongoose from 'mongoose';

// ACID transactions for multi-document writes (checkout, accepting an offer).
// MongoDB Atlas (a replica set) supports them; a plain local `mongod` does not, so there the caller's
// compensating rollback is used instead. The check runs once per connection.
let supported = null;
export async function transactionsSupported() {
  if (supported !== null) return supported;
  if (mongoose.connection.readyState !== 1) return false;
  try {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    supported = Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch { supported = false; }
  return supported;
}

// Runs work(session) inside a transaction when the database supports it, else work(null).
// work may run more than once (the driver retries transient errors), so it must not send notifications:
// do those after this resolves.
export async function runTransaction(work) {
  if (!(await transactionsSupported())) return work(null);
  const session = await mongoose.startSession();
  try {
    let out;
    await session.withTransaction(async () => { out = await work(session); });
    return out;
  } finally { await session.endSession(); }
}
