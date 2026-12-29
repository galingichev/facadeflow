ALTER TABLE public.projects
  ADD COLUMN estimated_remaining_cost numeric(12,2)
  CHECK (estimated_remaining_cost >= 0);
