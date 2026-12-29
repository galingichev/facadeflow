BEGIN;
\i 001_initial_schema.sql
\i 20260423184623_create_coordination_tables.sql
\i 20260514150000_add_project_financial_tracking.sql
INSERT INTO auth.users(id) VALUES(gen_random_uuid());
INSERT INTO public.users(id,name) SELECT id,'Test' FROM auth.users;
INSERT INTO clients(name) VALUES('Sample');
INSERT INTO projects(client_id,name,address,created_by,budget,contract_value) SELECT c.id,'Test','{}',u.id,9000,10000 FROM clients c CROSS JOIN public.users u;
\i 20261229000100_remaining_cost.sql
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM projects WHERE estimated_remaining_cost IS NULL AND budget=9000 AND contract_value=10000) THEN RAISE EXCEPTION 'existing row'; END IF;
 UPDATE projects SET estimated_remaining_cost=1000.12;
 IF NOT EXISTS(SELECT 1 FROM projects WHERE estimated_remaining_cost=1000.12) THEN RAISE EXCEPTION 'cents'; END IF;
 UPDATE projects SET estimated_remaining_cost=0;
 BEGIN UPDATE projects SET estimated_remaining_cost=-0.01; RAISE EXCEPTION 'negative allowed'; EXCEPTION WHEN check_violation THEN NULL; END;
 UPDATE projects SET estimated_remaining_cost=NULL;
END $$;
SELECT 'PASS: existing project, cents, zero, negative rejected, clearing' AS result;
-- Synthetic second member: measure the visibility of the shared demo.
INSERT INTO auth.users (id) VALUES ('00000000-0000-4000-8000-000000000002');
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"role":"authenticated","sub":"00000000-0000-4000-8000-000000000002"}';
SELECT auth.role() AS member_role, count(*) AS other_member_projects FROM projects WHERE created_by <> auth.uid();
ROLLBACK;
