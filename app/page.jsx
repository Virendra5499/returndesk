'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '../lib/api';
import StatusBadge from '../components/StatusBadge';

const REASONS = ['Damaged', 'Wrong Item', 'Size Issue', 'Not As Described', 'Changed Mind'];
const STATUSES = ['Open', 'In Review', 'Approved', 'Completed', 'Rejected'];
const SORTS = [
  ['-created_at', 'Newest first'],
  ['created_at', 'Oldest first'],
  ['customer_name', 'Customer A–Z'],
  ['-customer_name', 'Customer Z–A'],
  ['status', 'Status A–Z'],
  ['reference', 'Reference A–Z'],
];

export default function RequestsPage() {
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [status, setStatus] = useState('');
  const [reason, setReason] = useState('');
  const [sort, setSort] = useState('-created_at');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Debounce search: no request per keystroke.
  useEffect(() => {
    const t = setTimeout(() => { setDebouncedQ(q.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => { setPage(1); }, [status, reason]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    const params = new URLSearchParams();
    if (debouncedQ) params.set('q', debouncedQ);
    if (status) params.set('status', status);
    if (reason) params.set('reason', reason);
    params.set('sort', sort);
    params.set('page', String(page));
    api(`/api/requests?${params}`)
      .then((body) => { if (!cancelled) setResult(body); })
      .catch((e) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [debouncedQ, status, reason, sort, page]);

  const meta = result?.meta;
  const rows = result?.data ?? [];

  return (
    <div>
      <h1 className="mb-4 text-xl font-semibold">Return requests</h1>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search customer, order or reference…"
          className="w-full rounded border px-3 py-2 text-sm sm:flex-1"
        />
        <div className="flex gap-2">
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded border px-2 py-2 text-sm">
            <option value="">All statuses</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select value={reason} onChange={(e) => setReason(e.target.value)} className="rounded border px-2 py-2 text-sm">
            <option value="">All reasons</option>
            {REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value)} className="rounded border px-2 py-2 text-sm">
            {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</div>
      )}

      {loading ? (
        <p className="py-10 text-center text-sm text-gray-500">Loading requests…</p>
      ) : rows.length === 0 ? (
        <p className="rounded border border-dashed py-10 text-center text-sm text-gray-500">
          No requests match your filters.
        </p>
      ) : (
        <>
          <div className="overflow-x-auto rounded border bg-white">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-3 py-2">Reference</th>
                  <th className="px-3 py-2">Customer</th>
                  <th className="px-3 py-2">Order</th>
                  <th className="px-3 py-2">Item</th>
                  <th className="px-3 py-2">Reason</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b last:border-0 hover:bg-gray-50">
                    <td className="px-3 py-2">
                      <Link href={`/requests/${r.id}`} className="font-medium text-blue-700 hover:underline">
                        {r.reference}
                      </Link>
                    </td>
                    <td className="px-3 py-2">{r.customer_name}</td>
                    <td className="px-3 py-2">{r.order_number}</td>
                    <td className="px-3 py-2">{r.item_name} ×{r.quantity}</td>
                    <td className="px-3 py-2">{r.reason}</td>
                    <td className="px-3 py-2"><StatusBadge status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex items-center justify-between text-sm">
            <span className="text-gray-500">
              {meta.total} request{meta.total === 1 ? '' : 's'} · page {meta.page} of {meta.totalPages || 1}
            </span>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded border px-3 py-1.5 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                disabled={meta.totalPages === 0 || page >= meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded border px-3 py-1.5 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
