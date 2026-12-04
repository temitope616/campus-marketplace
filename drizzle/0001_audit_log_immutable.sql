-- Admin audit logs are append-only.
-- Any UPDATE or DELETE on admin_audit_logs is rejected by the database itself,
-- so a bug or a compromised admin session in the app cannot rewrite history.
-- (Deleting a referenced admin account still works: the FK sets actor_id to NULL
--  via a cascaded update, which we explicitly allow below.)

CREATE OR REPLACE FUNCTION prevent_audit_log_changes() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.actor_id IS NULL
     AND OLD.actor_id IS NOT NULL
     AND (to_jsonb(NEW) - 'actor_id') = (to_jsonb(OLD) - 'actor_id') THEN
    -- Only allowed change: actor_id cleared because the admin's account was deleted.
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'admin_audit_logs is append-only (% not allowed)', TG_OP;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER admin_audit_logs_append_only
BEFORE UPDATE OR DELETE ON admin_audit_logs
FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_changes();
--> statement-breakpoint
-- Platform settings always has exactly one row.
INSERT INTO platform_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
