import { NextResponse } from 'next/server';
import { query } from '../../../../../lib/db';
import { RESOLUTIONS, ALLOWED_TRANSITIONS, DECIDED_STATUSES } from '../../../../../lib/constants';
const { badRequest, notFound, conflict, handleError } = require('../../../../../lib/errors');

// POST /api/requests/:id/transition  { to, resolution?, refund_amount? }
// Enforces Rule 1 (legal transitions) and Rule 2 (approval needs a resolution).
export async function POST(req, { params }) {
  try {
    const id = Number((await params).id);
    if (!Number.isInteger(id) || id <= 0) throw badRequest('Invalid request id.');

    const { rows } = await query('SELECT * FROM return_requests WHERE id = $1', [id]);
    const current = rows[0];
    if (!current || current.removed_at) throw notFound('Request not found.');

    const body = await req.json();
    const to = body.to;

    if (!DECIDED_STATUSES.includes(to) && to !== 'Open' && to !== 'In Review') {
      throw badRequest(`Unknown status "${to}".`, { to: ['is not a valid status'] });
    }

    const allowed = ALLOWED_TRANSITIONS[current.status] || [];
    if (!allowed.includes(to)) {
      throw conflict(
        'ILLEGAL_TRANSITION',
        `A request in "${current.status}" cannot move to "${to}". Allowed from here: ${allowed.length ? allowed.join(', ') : 'nothing — this status is final'}.`
      );
    }

    let resolution = null;
    let refundAmount = null;

    if (to === 'Approved') {
      if (!RESOLUTIONS.includes(body.resolution)) {
        throw badRequest('Approving requires a resolution of Refund, Replacement or Store Credit.',
          { resolution: ['is required and must be Refund, Replacement or Store Credit'] });
      }
      resolution = body.resolution;
      if (resolution === 'Refund') {
        const amount = Number(body.refund_amount);
        if (!Number.isFinite(amount) || amount <= 0) {
          throw badRequest('A refund amount greater than zero is required when the resolution is Refund.',
            { refund_amount: ['must be a number greater than zero'] });
        }
        refundAmount = amount;
      } else if (body.refund_amount !== undefined && body.refund_amount !== null && Number(body.refund_amount) !== 0) {
        throw badRequest('No refund amount may be set when the resolution is not Refund.',
          { refund_amount: ['must be empty when resolution is not Refund'] });
      }
    }

    const { rows: updated } = await query(
      `UPDATE return_requests
       SET status=$2,
           resolution=CASE WHEN $2 = 'Approved' THEN $3 ELSE resolution END,
           refund_amount=CASE WHEN $2 = 'Approved' THEN $4 ELSE refund_amount END,
           updated_at=now()
       WHERE id=$1 RETURNING *`,
      [id, to, resolution, refundAmount]
    );
    return NextResponse.json({ data: updated[0] });
  } catch (err) {
    return handleError(err);
  }
}
