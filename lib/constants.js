// Shared domain constants. This file is CommonJS so that the seed/setup
// scripts (run by plain Node) and the Next.js route handlers (bundled)
// can both use the exact same source of truth.
const REASONS = ['Damaged', 'Wrong Item', 'Size Issue', 'Not As Described', 'Changed Mind'];
const STATUSES = ['Open', 'In Review', 'Approved', 'Completed', 'Rejected'];
const RESOLUTIONS = ['Refund', 'Replacement', 'Store Credit'];

// Rule 1 - the fixed lifecycle.
// Assumption (noted in README): a request may be rejected from Open or
// from In Review; everything else follows the chain Open -> In Review
// -> Approved -> Completed, and Completed/Rejected are final.
const ALLOWED_TRANSITIONS = {
  'Open': ['In Review', 'Rejected'],
  'In Review': ['Approved', 'Rejected'],
  'Approved': ['Completed'],
  'Completed': [],
  'Rejected': [],
};

const DECIDED_STATUSES = ['Approved', 'Rejected', 'Completed'];

module.exports = { REASONS, STATUSES, RESOLUTIONS, ALLOWED_TRANSITIONS, DECIDED_STATUSES };
