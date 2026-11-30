-- 036_moderation_reports_and_deletion_requests.sql
-- Moderation reports and non-destructive account deletion requests (JST-010).
-- Completely non-destructive: zero deletion, idempotent.

BEGIN;

-- 1. User Moderation Reports
CREATE TABLE IF NOT EXISTS public.user_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    reported_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    target_type TEXT NOT NULL CHECK (target_type IN ('profile', 'message', 'conversation', 'other')),
    target_id TEXT,
    reason_category TEXT NOT NULL CHECK (reason_category IN (
        'harassment',
        'spam',
        'impersonation',
        'inappropriate_content',
        'underage_concern',
        'other'
    )),
    details TEXT CHECK (details IS NULL OR char_length(details) <= 1000),
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT user_reports_no_self_report CHECK (reported_user_id IS NULL OR reported_user_id <> reporter_id)
);

CREATE INDEX IF NOT EXISTS idx_user_reports_reporter_created
    ON public.user_reports (reporter_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_reports_status_created
    ON public.user_reports (status, created_at DESC);

ALTER TABLE public.user_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_reports FROM public, anon, authenticated;
GRANT SELECT, INSERT ON public.user_reports TO authenticated;
GRANT ALL ON public.user_reports TO service_role;

DROP POLICY IF EXISTS user_reports_insert_own ON public.user_reports;
CREATE POLICY user_reports_insert_own ON public.user_reports
    FOR INSERT TO authenticated
    WITH CHECK (
        auth.uid() = reporter_id
        AND (reported_user_id IS NULL OR reported_user_id <> auth.uid())
    );

DROP POLICY IF EXISTS user_reports_select_own ON public.user_reports;
CREATE POLICY user_reports_select_own ON public.user_reports
    FOR SELECT TO authenticated
    USING (auth.uid() = reporter_id);

-- 2. Non-Destructive Account Deletion Requests
CREATE TABLE IF NOT EXISTS public.account_deletion_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    reason TEXT CHECK (reason IS NULL OR char_length(reason) <= 1000),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'cancelled', 'processed')),
    requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    cancelled_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_account_deletion_requests_one_pending
    ON public.account_deletion_requests (user_id)
    WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_account_deletion_requests_user_updated
    ON public.account_deletion_requests (user_id, updated_at DESC);

ALTER TABLE public.account_deletion_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_deletion_requests FROM public, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.account_deletion_requests TO authenticated;
GRANT ALL ON public.account_deletion_requests TO service_role;

DROP POLICY IF EXISTS account_deletion_requests_select_own ON public.account_deletion_requests;
CREATE POLICY account_deletion_requests_select_own ON public.account_deletion_requests
    FOR SELECT TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS account_deletion_requests_insert_own ON public.account_deletion_requests;
CREATE POLICY account_deletion_requests_insert_own ON public.account_deletion_requests
    FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = user_id AND status = 'pending');

DROP POLICY IF EXISTS account_deletion_requests_update_own ON public.account_deletion_requests;
CREATE POLICY account_deletion_requests_update_own ON public.account_deletion_requests
    FOR UPDATE TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id AND status IN ('pending', 'cancelled'));

COMMIT;
