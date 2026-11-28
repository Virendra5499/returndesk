import { NextResponse } from 'next/server';
import { query } from '../../../../lib/db';
import { REASONS, DECIDED_STATUSES } from '../../../../lib/constants';
const { badRequest, notFound, conflict, handleError } = require('../../../../lib/errors');

function parseId(raw) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw badRequest('Invalid request id.');
  return id;
}

// Fetch or 404. Removed rows are treated as gone (Rule 5) but stay in the DB.
async function getOr404(id) {
  const { rows } = await query('SELECT * FROM return_requests WHERE id = $1', [id]);
  const row = rows[0];
  if (!row || row.removed_at) throw notFound('Request not found. It may have been taken off the desk.');
  return row;
}

export async function GET(req, { params }) {
  try {
    const id = parseId((await params).id);
    const row = await getOr404(id);
    const notes = await query(
      'SELECT id, author, body, created_at FROM request_notes WHERE request_id = $1 ORDER BY created_at ASC, id ASC',
      [id]
    );
    return NextResponse.json({ data: { ...row, notes: notes.rows } });
  } catch (err) {
    return handleError(err);
  }
}

// PATCH — correct details of a request that has not been decided (Rule 4).
const EDITABLE = ['customer_name', 'customer_email', 'order_number', 'item_name', 'quantity', 'reason'];

export async function PATCH(req, { params }) {
  try {
    const id = parseId((await params).id);
    const existing = await getOr404(id);

    if (DECIDED_STATUSES.includes(existing.status)) {
      throw conflict('REQUEST_LOCKED', `This request is ${existing.status} and can no longer be edited.`);
    }

    const body = await req.json();
    const merged = { ...existing };
    for (const key of EDITABLE) {
      if (body[key] !== undefined) merged[key] = body[key];
    }

    const errors = {};
    for (const key of ['customer_name', 'customer_email', 'order_number', 'item_name']) {
      if (typeof merged[key] !== 'string' || merged[key].trim().length === 0) errors[key] = ['is required'];
    }
    if (!String(merged.customer_email).includes('@')) errors.customer_email = ['must look like an email address'];
    const qty = Number(merged.quantity);
    if (!Number.isInteger(qty) || qty < 1) errors.quantity = ['must be a whole number of 1 or more'];
    if (!REASONS.includes(merged.reason)) errors.reason = [`must be one of: ${REASONS.join(', ')}`];
    if (Object.keys(errors).length) throw badRequest('Please fix the highlighted fields.', errors);

    const dup = await query(
      `SELECT id FROM return_requests
       WHERE order_number = $1 AND item_name = $2 AND id <> $3
         AND status NOT IN ('Rejected','Completed') AND removed_at IS NULL`,
      [merged.order_number.trim(), merged.item_name.trim(), id]
    );
    if (dup.rows.length) {
      throw conflict('DUPLICATE_LIVE_REQUEST', `A live request already exists for item "${merged.item_name.trim()}" on order ${merged.order_number.trim()}.`);
    }

    const { rows } = await query(
      `UPDATE return_requests
       SET customer_name=$2, customer_email=$3, order_number=$4, item_name=$5,
           quantity=$6, reason=$7, updated_at=now()
       WHERE id=$1 RETURNING *`,
      [id, merged.customer_name.trim(), merged.customer_email.trim(), merged.order_number.trim(),
       merged.item_name.trim(), qty, merged.reason]
    );
    return NextResponse.json({ data: rows[0] });
  } catch (err) {
    return handleError(err);
  }
}

// DELETE — take off the desk (Rule 5). Soft removal, never destroys the record.
export async function DELETE(req, { params }) {
  try {
    const id = parseId((await params).id);
    const existing = await getOr404(id);
    if (existing.status !== 'Open' && existing.status !== 'Rejected') {
      throw conflict('REMOVAL_NOT_ALLOWED', `Only Open or Rejected requests can be removed. This request is ${existing.status}.`);
    }
    await query('UPDATE return_requests SET removed_at = now(), updated_at = now() WHERE id = $1', [id]);
    return NextResponse.json({ data: { removed: true } });
  } catch (err) {
    return handleError(err);
  }
}
