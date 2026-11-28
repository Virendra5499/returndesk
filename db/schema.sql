-- ReturnDesk schema. Re-runnable (IF NOT EXISTS everywhere).

CREATE TABLE IF NOT EXISTS return_requests (
  id             BIGSERIAL PRIMARY KEY,
  reference      VARCHAR(20)  NOT NULL UNIQUE,
  customer_name  TEXT         NOT NULL,
  customer_email TEXT         NOT NULL,
  order_number   VARCHAR(40)  NOT NULL,
  item_name      TEXT         NOT NULL,
  quantity       INT          NOT NULL CHECK (quantity > 0),
  reason         TEXT         NOT NULL CHECK (reason IN
                   ('Damaged','Wrong Item','Size Issue','Not As Described','Changed Mind')),
  status         TEXT         NOT NULL DEFAULT 'Open' CHECK (status IN
                   ('Open','In Review','Approved','Completed','Rejected')),
  resolution     TEXT         CHECK (resolution IS NULL OR resolution IN
                   ('Refund','Replacement','Store Credit')),
  refund_amount  NUMERIC(10,2) CHECK (refund_amount IS NULL OR refund_amount >= 0),
  removed_at     TIMESTAMPTZ,           -- soft removal (Rule 5): hidden, never deleted
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Rule 3 enforced at the database level: at most one LIVE request per
-- (order, item). Closed (Rejected/Completed) or removed rows are excluded
-- by the partial index, so a new request is allowed once the old one closes.
CREATE UNIQUE INDEX IF NOT EXISTS one_live_request_per_item
  ON return_requests (order_number, item_name)
  WHERE status NOT IN ('Rejected','Completed') AND removed_at IS NULL;

CREATE TABLE IF NOT EXISTS request_notes (
  id         BIGSERIAL PRIMARY KEY,
  request_id BIGINT      NOT NULL REFERENCES return_requests(id) ON DELETE CASCADE,
  author     TEXT        NOT NULL,
  body       TEXT        NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_requests_status  ON return_requests (status);
CREATE INDEX IF NOT EXISTS idx_requests_created ON return_requests (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notes_request    ON request_notes (request_id, created_at);
