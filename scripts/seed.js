require('dotenv').config();
const { pool } = require('../lib/db');
const { REASONS } = require('../lib/constants');

// Deterministic PRNG so the seed data is stable between runs.
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(42);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const int = (min, max) => min + Math.floor(rand() * (max - min + 1));

const FIRST = ['Aarav', 'Priya', 'Rohan', 'Ananya', 'Vikram', 'Sneha', 'Karan', 'Meera', 'Arjun', 'Isha',
  'Dev', 'Nina', 'Rahul', 'Tara', 'Aditya', 'Kavya', 'Manish', 'Riya', 'Suresh', 'Lakshmi'];
const LAST = ['Sharma', 'Patel', 'Iyer', 'Khan', 'Mehta', 'Reddy', 'Das', 'Nair', 'Gupta', 'Singh',
  'Kulkarni', 'Bose', 'Chopra', 'Mukherjee', 'Joshi'];
const ITEMS = ['Wireless Mouse', 'USB-C Cable 1m', 'Running Shoes', 'Cotton T-Shirt', 'Ceramic Mug',
  'Desk Lamp', 'Notebook A5', 'Phone Case', 'Water Bottle', 'Headphones'];
const NOTE_TEXTS = [
  'Customer emailed photos of the damage.',
  'Called the customer, verified the order.',
  'Item collected by the courier today.',
  'Replacement shipped, tracking shared with customer.',
  'Customer agreed to store credit instead.',
  'Checked warehouse stock for replacement.',
  'Refund processed via payment gateway.',
  'Customer confirmed receipt, closing the loop.',
  'Escalated to the vendor for quality check.',
  'Waiting for the customer to send the item back.',
];

(async () => {
  const client = await pool.connect();
  let seq = 1;
  const ref = () => `RTN-2026-${String(seq++).padStart(4, '0')}`;

  try {
    await client.query('BEGIN');
    await client.query('TRUNCATE request_notes, return_requests RESTART IDENTITY');

    const insert = `INSERT INTO return_requests
      (reference, customer_name, customer_email, order_number, item_name, quantity, reason,
       status, resolution, refund_amount, removed_at, created_at, updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, now() - ($12 || ' days')::interval, now() - ($12 || ' days')::interval)`;

    // Status mix: every status covered. removed_at is only ever set on
    // Open/Rejected rows, per Rule 5.
    const plan = [
      ...Array(8).fill('Open'),
      ...Array(7).fill('In Review'),
      ...Array(6).fill('Approved'),
      ...Array(6).fill('Completed'),
      ...Array(6).fill('Rejected'),
    ];
    // 3 removed rows: 2 that were Open, 1 that was Rejected.
    plan[0] = 'Open*';
    plan[1] = 'Open*';
    plan[plan.length - 1] = 'Rejected*';

    const usedPairs = new Set();
    let requestIndex = 0;
    for (const statusPlan of plan) {
      const removed = statusPlan.endsWith('*');
      const status = removed ? statusPlan.slice(0, -1) : statusPlan;

      let orderNumber, itemName;
      do {
        orderNumber = `ORD-${int(1000, 1099)}`;
        itemName = pick(ITEMS);
      } while (usedPairs.has(`${orderNumber}|${itemName}`));
      usedPairs.add(`${orderNumber}|${itemName}`);

      const name = `${pick(FIRST)} ${pick(LAST)}`;
      const resolution = status === 'Approved' || status === 'Completed'
        ? (rand() < 0.6 ? 'Refund' : pick(['Replacement', 'Store Credit']))
        : null;
      const refund = resolution === 'Refund' ? (int(199, 4999) / 100).toFixed(2) : null;
      const daysAgo = int(0, 30);
      const reason = REASONS[requestIndex++ % REASONS.length];

      const { rows } = await client.query(insert + ' RETURNING id', [
        ref(), name, `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@example.com`,
        orderNumber, itemName, int(1, 3), reason, status, resolution, refund,
        removed ? new Date() : null, String(daysAgo),
      ]);
      const id = rows[0].id;

      if (rand() < 0.75) {
        const n = int(1, 3);
        for (let i = 0; i < n; i++) {
          await client.query(
            `INSERT INTO request_notes (request_id, author, body, created_at)
             VALUES ($1, $2, $3, now() - ($4 || ' hours')::interval)`,
            [id, pick(['Agent Smith', 'Agent Patel', 'Agent Lee']), pick(NOTE_TEXTS), String(int(1, daysAgo * 24 || 1))]
          );
        }
      }
    }

    // Demonstrate Rule 3's "closed requests don't block": an order/item pair
    // whose first request was Rejected now has a second, live request.
    await client.query(insert + ' RETURNING id', [
      ref(), 'Demo Customer', 'demo.customer@example.com', 'ORD-DEMO-1', 'Wireless Mouse', 1,
      'Damaged', 'Rejected', null, null, null, '20',
    ]).then(async ({ rows }) => {
      await client.query(
        `INSERT INTO request_notes (request_id, author, body) VALUES ($1, 'Agent Smith', 'Wrong item was actually the courier fault — rejected.')`,
        [rows[0].id]
      );
    });
    await client.query(insert, [
      ref(), 'Demo Customer', 'demo.customer@example.com', 'ORD-DEMO-1', 'Wireless Mouse', 1,
      'Wrong Item', 'Open', null, null, null, '2',
    ]);

    await client.query('COMMIT');
    const count = await client.query('SELECT count(*)::int AS n FROM return_requests');
    console.log(`Seeded ${count.rows[0].n} requests (plus notes). Removed rows stay hidden from the desk.`);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Seed failed:', err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
})();
