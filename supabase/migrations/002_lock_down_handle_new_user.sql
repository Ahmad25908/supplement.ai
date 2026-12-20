-- The signup trigger function must not be callable through the public API (/rest/v1/rpc/handle_new_user).
-- The trigger itself keeps working: triggers do not need EXECUTE granted to API roles.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
