ALTER TABLE auth_accounts
    ADD COLUMN display_name VARCHAR(120)
    CHECK (display_name IS NULL OR length(trim(display_name)) > 0);

ALTER TABLE workspace_history ADD COLUMN actor_name VARCHAR(128);

-- Old events have no name snapshot; retain the known login at migration time.
UPDATE workspace_history h
SET actor_name = a.login_name
FROM auth_accounts a
WHERE h.actor_id = a.id;
