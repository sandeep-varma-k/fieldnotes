-- Security advisor fixes: pin the search path and stop API roles from calling the signup trigger function.
alter function public.set_updated_at() set search_path = public;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
