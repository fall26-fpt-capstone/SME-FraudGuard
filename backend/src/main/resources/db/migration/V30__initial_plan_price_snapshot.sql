-- Historical allocations have no reliable price snapshot. Do not invent past revenue.
ALTER TABLE workspace_plan_allocations
    ADD COLUMN offer_version BIGINT,
    ADD COLUMN amount NUMERIC(19,4),
    ADD COLUMN currency VARCHAR(3),
    ADD COLUMN tax_treatment VARCHAR(500),
    ADD CONSTRAINT allocation_price_snapshot CHECK (
        (offer_version IS NULL AND amount IS NULL AND currency IS NULL AND tax_treatment IS NULL)
        OR (offer_version IS NOT NULL AND offer_version >= 0 AND amount IS NOT NULL AND amount >= 0
            AND currency IS NOT NULL AND currency ~ '^[A-Z]{3}$' AND tax_treatment IS NOT NULL)
    );
