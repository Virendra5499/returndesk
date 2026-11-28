require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../lib/db');

(async () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8');
  await pool.query(sql);
  console.log('Schema applied to the database.');
  await pool.end();
})().catch((err) => {
  console.error('db:setup failed:', err.message);
  process.exit(1);
});
