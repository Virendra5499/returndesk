import { NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { query } from '../../../lib/db';
import { REASONS, STATUSES } from '../../../lib/constants';
const { badRequest, conflict, handleError } = require('../../../lib/errors');

const SORTABLE = {
  created_at: 'created_at',
  reference: 'reference',
  customer_name: 'customer_name',
  order_number: 'order_number',
  status: 'status',
};

// GET /api/requests?q=&status=&reason=&sort=&page=&pageSize=
// All search/filter/sort/paging happens in SQL, never in the browser.
export async function GET(request) {
  try {
    const sp = request.nextUrl.searchParams;
    const conditions = ['removed_at IS NULL'];
    const params = [];

    const q = (sp.get('q') || '').trim();
    if (q) {
      params.push(`%${q}%`);
      const i = params.length;
      conditions.push(
        `(reference ILIKE $${i} OR customer_name ILIKE $${i} OR customer_email ILIKE $${i} OR order_number ILIKE $${i})`
      );
    }
    const status = sp.get('status');
    if (status) {
      if (!STATUSES.includes(status)) throw badRequest('Unknown status filter.', { status: [`must be one of: ${STATUSES.join(', ')}`] });
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }
    const reason = sp.get('reason');
    if (reason) {
      if (!REASONS.includes(reason)) throw badRequest('Unknown reason filter.', { reason: [`must be one of: ${REASONS.join(', ')}`] });
      params.push(reason);
      conditions.push(`reason = $${params.length}`);
    }

    const where = `WHERE ${conditions.join(' AND ')}`;

    let sort = sp.get('sort') || '-created_at';
    let dir = 'ASC';
    let key = sort;
    if (key.startsWith('-')) { dir = 'DESC'; key = key.slice(1); }
    if (!SORTABLE[key]) { key = 'created_at'; dir = 'DESC'; }
    const orderBy = `${SORTABLE[key]} ${dir}, id ${dir}`;

    const page = Math.max(1, parseInt(sp.get('page'), 10) || 1);
    const pageSize = Math.min(50, Math.max(1, parseInt(sp.get('pageSize'), 10) || 10));

    const count = await query(`SELECT count(*)::int AS total FROM return_requests ${where}`, params);
    const total = count.rows[0].total;
    params.push(pageSize, (page - 1) * pageSize);
    const { rows } = await query(
      `SELECT id, reference, customer_name, customer_email, order_number, item_name,
              quantity, reason, status, resolution, refund_amount, created_at, updated_at
       FROM return_requests ${where} ORDER BY ${orderBy} LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );

    return NextResponse.json({
      data: rows,
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    });
  } catch (err) {
    return handleError(err);
  }
}

function validateFields(body) {
  const errors = {};
  const str = (v) => typeof v === 'string' && v.trim().length > 0;
  if (!str(body.customer_name)) errors.customer_name = ['is required'];
  if (!str(body.customer_email)) errors.customer_email = ['is required'];
  else if (!body.customer_email.includes('@')) errors.customer_email = ['must look like an email address'];
  if (!str(body.order_number)) errors.order_number = ['is required'];
  if (!str(body.item_name)) errors.item_name = ['is required'];
  const qty = Number(body.quantity);
  if (!Number.isInteger(qty) || qty < 1) errors.quantity = ['must be a whole number of 1 or more'];
  if (!REASONS.includes(body.reason)) errors.reason = [`must be one of: ${REASONS.join(', ')}`];
  return errors;
}

async function generateReference() {
  for (let attempt = 0; attempt < 8; attempt++) {
    const reference = `RTN-${new Date().getFullYear()}-${randomBytes(3).toString('hex').toUpperCase()}`;
    const { rows } = await query('SELECT 1 FROM return_requests WHERE reference = $1', [reference]);
    if (rows.length === 0) return reference;
  }
  throw new (require('../../../lib/errors').ApiError)(500, 'REFERENCE_GENERATION_FAILED', 'Could not generate a unique reference.');
}

// POST /api/requests  — Rule 3 (one live request per item) checked here AND
// backed by the partial unique index in the schema.
export async function POST(request) {
  try {
    const body = await request.json();
    const errors = validateFields(body);
    if (Object.keys(errors).length) throw badRequest('Please fix the highlighted fields.', errors);

    const dup = await query(
      `SELECT id FROM return_requests
       WHERE order_number = $1 AND item_name = $2
         AND status NOT IN ('Rejected','Completed') AND removed_at IS NULL`,
      [body.order_number.trim(), body.item_name.trim()]
    );
    if (dup.rows.length) {
      throw conflict(
        'DUPLICATE_LIVE_REQUEST',
        `A live request already exists for item "${body.item_name.trim()}" on order ${body.order_number.trim()}.`
      );
    }

    const reference = await generateReference();
    const { rows } = await query(
      `INSERT INTO return_requests (reference, customer_name, customer_email, order_number, item_name, quantity, reason)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [reference, body.customer_name.trim(), body.customer_email.trim(), body.order_number.trim(),
       body.item_name.trim(), Number(body.quantity), body.reason]
    );
    return NextResponse.json({ data: rows[0] }, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}
