ALTER TABLE subscription_plan_offers ADD COLUMN deleted BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE subscription_plan_offers ADD CONSTRAINT ck_deleted_offer_unavailable CHECK (NOT deleted OR NOT available);
ALTER TABLE subscription_plan_offer_history DROP CONSTRAINT subscription_plan_offer_history_action_check;
ALTER TABLE subscription_plan_offer_history ADD CONSTRAINT subscription_plan_offer_history_action_check
    CHECK (action IN ('CREATED','UPDATED','RETIRED','DELETED'));
