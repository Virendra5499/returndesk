const { Pool } = require('pg');

// A single pool shared by every route handler and the scripts.
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL && process.env.DATABASE_URL.includes('localhost')
    ? undefined
    : { rejectUnauthorized: false }, // required by managed Postgres (Neon/Supabase/Render)
});

function query(text, params) {
  return pool.query(text, params);
}

module.exports = { pool, query };
