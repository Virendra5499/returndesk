const STYLES = {
  'Open': 'bg-blue-100 text-blue-800',
  'In Review': 'bg-amber-100 text-amber-800',
  'Approved': 'bg-violet-100 text-violet-800',
  'Completed': 'bg-green-100 text-green-800',
  'Rejected': 'bg-red-100 text-red-800',
};

export default function StatusBadge({ status }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STYLES[status] || 'bg-gray-100 text-gray-800'}`}>
      {status}
    </span>
  );
}
