ALTER TABLE public.sales_tasks DROP CONSTRAINT IF EXISTS sales_tasks_source_check;
ALTER TABLE public.sales_tasks ADD CONSTRAINT sales_tasks_source_check CHECK (source IN ('manual','copilot','dave'));