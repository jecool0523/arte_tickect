-- Email/password signup is disabled; the email-confirmation UI and its RPC are retired.
set local lock_timeout = '5s';
alter function public.get_user_email_status(uuid) set schema archive;
