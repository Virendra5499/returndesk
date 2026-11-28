'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { api } from '../../../lib/api';
import StatusBadge from '../../../components/StatusBadge';

const REASONS = ['Damaged', 'Wrong Item', 'Size Issue', 'Not As Described', 'Changed Mind'];
const RESOLUTIONS = ['Refund', 'Replacement', 'Store Credit'];
const TRANSITIONS = {
  'Open': ['In Review', 'Rejected'],
  'In Review': ['Approved', 'Rejected'],
  'Approved': ['Completed'],
};

const inputCls = 'w-full rounded border px-3 py-2 text-sm';

export default function RequestDetailPage() {
  const { id } = useParams();
  const router = useRouter();
  const [req, setReq] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({});
  const [approveOpen, setApproveOpen] = useState(false);
  const [resolution, setResolution] = useState('Refund');
  const [refundAmount, setRefundAmount] = useState('');

  const [noteAuthor, setNoteAuthor] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [noteError, setNoteError] = useState('');
  const [noteOk, setNoteOk] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError(''); setNotFound(false);
    try {
      const body = await api(`/api/requests/${id}`);
      setReq(body.data);
      setForm({
        customer_name: body.data.customer_name,
        customer_email: body.data.customer_email,
        order_number: body.data.order_number,
        item_name: body.data.item_name,
        quantity: String(body.data.quantity),
        reason: body.data.reason,
      });
    } catch (e) {
      if (e.code === 'NOT_FOUND') setNotFound(true);
      else setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  async function doTransition(to, extra = {}) {
    setActionError('');
    try {
      await api(`/api/requests/${id}/transition`, {
        method: 'POST',
        body: JSON.stringify({ to, ...extra }),
      });
      setApproveOpen(false);
      await load();
    } catch (e) {
      setActionError(e.message);
    }
  }

  function submitApprove() {
    setActionError('');
    if (resolution === 'Refund') {
      const amount = Number(refundAmount);
      if (!Number.isFinite(amount) || amount <= 0) {
        setActionError('Enter a refund amount greater than zero.');
        return;
      }
      doTransition('Approved', { resolution, refund_amount: amount });
    } else {
      doTransition('Approved', { resolution, refund_amount: null });
    }
  }

  async function submitEdit() {
    setActionError('');
    try {
      await api(`/api/requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ ...form, quantity: Number(form.quantity) }),
      });
      setEditing(false);
      await load();
    } catch (e) {
      setActionError(e.message);
    }
  }

  async function removeRequest() {
    setActionError('');
    if (!confirm('Take this request off the desk? The record is kept but disappears from the desk.')) return;
    try {
      await api(`/api/requests/${id}`, { method: 'DELETE' });
      router.push('/');
    } catch (e) {
      setActionError(e.message);
    }
  }

  async function addNote(e) {
    e.preventDefault();
    setNoteError(''); setNoteOk('');
    try {
      await api(`/api/requests/${id}/notes`, {
        method: 'POST',
        body: JSON.stringify({ author: noteAuthor, body: noteBody }),
      });
      setNoteBody('');
      setNoteOk('Note added.');
      await load();
    } catch (e) {
      setNoteError(e.message);
    }
  }

  if (loading) return <p className="py-10 text-center text-sm text-gray-500">Loading request…</p>;
  if (notFound) return (
    <div className="py-10 text-center">
      <p className="text-sm text-gray-500">This request does not exist or has been taken off the desk.</p>
      <Link href="/" className="mt-2 inline-block text-sm text-blue-700 hover:underline">Back to the desk</Link>
    </div>
  );
  if (error) return (
    <div className="py-10 text-center">
      <p className="text-sm text-red-700">{error}</p>
      <Link href="/" className="mt-2 inline-block text-sm text-blue-700 hover:underline">Back to the desk</Link>
    </div>
  );

  const transitions = TRANSITIONS[req.status] || [];
  const canEdit = req.status === 'Open' || req.status === 'In Review';
  const canRemove = req.status === 'Open' || req.status === 'Rejected';

  return (
    <div>
      <Link href="/" className="text-sm text-blue-700 hover:underline">← Back to the desk</Link>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">{req.reference}</h1>
        <StatusBadge status={req.status} />
      </div>

      {actionError && (
        <div className="mt-3 rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">{actionError}</div>
      )}

      {!editing ? (
        <dl className="mt-4 grid grid-cols-1 gap-3 rounded border bg-white p-4 text-sm sm:grid-cols-2">
          <div><dt className="text-gray-500">Customer</dt><dd>{req.customer_name}</dd></div>
          <div><dt className="text-gray-500">Email</dt><dd>{req.customer_email}</dd></div>
          <div><dt className="text-gray-500">Order</dt><dd>{req.order_number}</dd></div>
          <div><dt className="text-gray-500">Item</dt><dd>{req.item_name} ×{req.quantity}</dd></div>
          <div><dt className="text-gray-500">Reason</dt><dd>{req.reason}</dd></div>
          <div><dt className="text-gray-500">Resolution</dt><dd>{req.resolution || '—'}</dd></div>
          <div><dt className="text-gray-500">Refund amount</dt><dd>{req.refund_amount != null ? `₹${Number(req.refund_amount).toFixed(2)}` : '—'}</dd></div>
          <div><dt className="text-gray-500">Opened</dt><dd>{new Date(req.created_at).toLocaleString()}</dd></div>
        </dl>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3 rounded border bg-white p-4 sm:grid-cols-2">
          <label className="text-sm">Customer
            <input className={inputCls} value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} />
          </label>
          <label className="text-sm">Email
            <input className={inputCls} value={form.customer_email} onChange={(e) => setForm({ ...form, customer_email: e.target.value })} />
          </label>
          <label className="text-sm">Order
            <input className={inputCls} value={form.order_number} onChange={(e) => setForm({ ...form, order_number: e.target.value })} />
          </label>
          <label className="text-sm">Item
            <input className={inputCls} value={form.item_name} onChange={(e) => setForm({ ...form, item_name: e.target.value })} />
          </label>
          <label className="text-sm">Quantity
            <input type="number" min="1" className={inputCls} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
          </label>
          <label className="text-sm">Reason
            <select className={inputCls} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })}>
              {REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <button onClick={submitEdit} className="rounded bg-gray-900 px-3 py-1.5 text-sm text-white">Save changes</button>
            <button onClick={() => setEditing(false)} className="rounded border px-3 py-1.5 text-sm">Cancel</button>
          </div>
        </div>
      )}

      {/* Only legal actions for the current state are offered (the server
          still enforces every rule independently). */}
      <div className="mt-4 flex flex-wrap gap-2">
        {canEdit && !editing && (
          <button onClick={() => setEditing(true)} className="rounded border px-3 py-1.5 text-sm">Edit details</button>
        )}
        {transitions.includes('In Review') && (
          <button onClick={() => doTransition('In Review')} className="rounded bg-amber-600 px-3 py-1.5 text-sm text-white">Start review</button>
        )}
        {transitions.includes('Approved') && !approveOpen && (
          <button onClick={() => { setApproveOpen(true); setActionError(''); }} className="rounded bg-violet-700 px-3 py-1.5 text-sm text-white">Approve…</button>
        )}
        {transitions.includes('Completed') && (
          <button onClick={() => doTransition('Completed')} className="rounded bg-green-700 px-3 py-1.5 text-sm text-white">Mark completed</button>
        )}
        {transitions.includes('Rejected') && (
          <button onClick={() => doTransition('Rejected')} className="rounded bg-red-600 px-3 py-1.5 text-sm text-white">Reject</button>
        )}
        {canRemove && (
          <button onClick={removeRequest} className="rounded border border-red-300 px-3 py-1.5 text-sm text-red-700">Remove from desk</button>
        )}
      </div>

      {approveOpen && (
        <div className="mt-4 max-w-sm rounded border bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold">Approve request</h2>
          <label className="text-sm">Resolution
            <select className={inputCls} value={resolution} onChange={(e) => setResolution(e.target.value)}>
              {RESOLUTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
          {resolution === 'Refund' && (
            <label className="mt-3 block text-sm">Refund amount
              <input type="number" min="0" step="0.01" className={inputCls} value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)} placeholder="0.00" />
            </label>
          )}
          <div className="mt-3 flex gap-2">
            <button onClick={submitApprove} className="rounded bg-violet-700 px-3 py-1.5 text-sm text-white">Confirm approval</button>
            <button onClick={() => setApproveOpen(false)} className="rounded border px-3 py-1.5 text-sm">Cancel</button>
          </div>
        </div>
      )}

      <section className="mt-8">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Notes</h2>
        {req.notes.length === 0 ? (
          <p className="text-sm text-gray-500">No notes yet.</p>
        ) : (
          <ul className="space-y-2">
            {req.notes.map((n) => (
              <li key={n.id} className="rounded border bg-white p-3 text-sm">
                <div className="mb-1 text-xs text-gray-500">{n.author} · {new Date(n.created_at).toLocaleString()}</div>
                <p className="whitespace-pre-wrap">{n.body}</p>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={addNote} className="mt-4 rounded border bg-white p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <input className={inputCls} placeholder="Your name (optional)" value={noteAuthor} onChange={(e) => setNoteAuthor(e.target.value)} />
            <textarea required className={inputCls + ' sm:col-span-2'} rows={3} placeholder="Write a note…" value={noteBody} onChange={(e) => setNoteBody(e.target.value)} />
          </div>
          {noteError && <p className="mt-2 text-sm text-red-700">{noteError}</p>}
          {noteOk && <p className="mt-2 text-sm text-green-700">{noteOk}</p>}
          <button className="mt-3 rounded bg-gray-900 px-3 py-1.5 text-sm text-white">Add note</button>
        </form>
      </section>
    </div>
  );
}
