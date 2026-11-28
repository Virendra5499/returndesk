import { NextResponse } from 'next/server';
import { query } from '../../../../../lib/db';
const { badRequest, notFound, handleError } = require('../../../../../lib/errors');

// Notes can be added at any point in a request's life (Rule 4) and are
// append-only: the API offers no edit or delete.
export async function POST(req, { params }) {
  try {
    const id = Number((await params).id);
    if (!Number.isInteger(id) || id <= 0) throw badRequest('Invalid request id.');
    const { rows } = await query(
      'SELECT id, removed_at FROM return_requests WHERE id = $1', [id]
    );
    if (!rows[0] || rows[0].removed_at) throw notFound('Request not found.');

    const body = await req.json();
    const author = typeof body.author === 'string' && body.author.trim() ? body.author.trim() : 'Support Agent';
    const text = typeof body.body === 'string' ? body.body.trim() : '';
    if (!text) throw badRequest('A note cannot be empty.', { body: ['is required'] });

    const note = await query(
      'INSERT INTO request_notes (request_id, author, body) VALUES ($1,$2,$3) RETURNING *',
      [id, author, text]
    );
    return NextResponse.json({ data: note.rows[0] }, { status: 201 });
  } catch (err) {
    return handleError(err);
  }
}
