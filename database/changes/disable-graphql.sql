-- The app only uses PostgREST (supabase-js .from/.rpc); GraphQL is unused.
-- Removing pg_graphql clears the "table exposed via GraphQL" advisor warning.
-- Re-enable later with: create extension pg_graphql schema graphql;
drop extension if exists pg_graphql;
