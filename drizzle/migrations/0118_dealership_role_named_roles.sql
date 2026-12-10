-- Named dealership roles requested by the owner on 2026-12-10.
-- Adds values only; no existing row, policy or function is changed here.
alter type public.dealership_role add value if not exists 'finance_manager';
alter type public.dealership_role add value if not exists 'general_sales_manager';
alter type public.dealership_role add value if not exists 'general_manager';