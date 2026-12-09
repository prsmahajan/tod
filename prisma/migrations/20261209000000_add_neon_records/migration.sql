CREATE TABLE tod_records (
  collection text NOT NULL CHECK (collection IN ('transactions', 'subscriptions', 'user_photos', 'articles', 'animals_fed')),
  id text NOT NULL,
  payload jsonb NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  version bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (collection, id)
);

CREATE INDEX tod_records_collection_pagination ON tod_records (collection, created_at, id);
CREATE INDEX tod_records_payload_search ON tod_records USING gin (payload jsonb_path_ops);
CREATE UNIQUE INDEX tod_records_provider_subscription
  ON tod_records ((payload->>'razorpaySubscriptionId'))
  WHERE collection = 'subscriptions' AND nullif(payload->>'razorpaySubscriptionId', '') IS NOT NULL;

CREATE UNIQUE INDEX tod_records_provider_payment
  ON tod_records ((payload->>'razorpayPaymentId'))
  WHERE collection = 'transactions' AND nullif(payload->>'razorpayPaymentId', '') IS NOT NULL;

CREATE TABLE tod_media (
  id text PRIMARY KEY,
  owner_id text NOT NULL,
  public_image boolean NOT NULL DEFAULT false
);
