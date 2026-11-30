# JST-016 — User Support Readiness & Moderation Operations SOP

**Task:** `JST-016` — მომხმარებლის მხარდაჭერის მზადყოფნა  
**Depends On:** `JST-010` (Moderation Reports & Non-Destructive Account Deletion Flow)  
**Branch:** `codex/home-geometric-humanism`

---

## 1. Support Intake Channels

1. **In-App Moderation Reports (Authenticated 18+):**
   - Triggered from `PersonProfilePage.tsx` and `ChatPage.tsx` via `ReportUserModal.tsx`.
   - Persists to `public.user_reports` via `POST /v1/support/reports`.
   - Supports immediate optional canonical blocking (`also_block: true`), hiding the reported profile & cutting off direct chat instantly.
2. **In-App Account Deletion Request (Authenticated — Works Pre- & Post-Onboarding):**
   - Triggered from `MePage.tsx` (Settings tab) via `AccountSafetyCard.tsx`.
   - Persists to `public.account_deletion_requests` (`status='pending'`) via `POST /v1/support/account-deletion-request` and optionally sets `profiles.is_discoverable = false`.
   - Non-destructive: never executes automatic `DELETE` on `auth.users` or `public.profiles`. Supports self-service cancellation via `POST /v1/support/account-deletion-request/cancel`.
3. **External / Locked-Out Support Inbox:**
   - `support@jester.ge` (monitored queue for login lockouts, blocked/suspended inquiries, and privacy inquiries).

---

## 2. Severity & Response SLA Matrix

| Severity | Trigger / Category | Initial Triage SLA | Immediate Automated Containment |
| :--- | :--- | :--- | :--- |
| **P0 — Critical Safety** | `underage_concern` (`<18`), severe harassment, threats, non-consensual content | **<= 4 hours** | Reporter can instant-block (`also_block=true`); 18+ backend gate blocks unverified/minor social endpoints |
| **P1 — Abuse / Spam** | `harassment`, `impersonation`, `inappropriate_content`, `spam` | **<= 24 hours** | Reporter can instant-block; report logged in `public.user_reports` (`status='open'`) |
| **P1 — Privacy / Deletion** | `account_deletion_requests` (`status='pending'`) | **<= 72 hours** | Profile immediately hidden from discovery (`is_discoverable=false`) |
| **P2 — General Support** | Login help, bug reports, feedback via `support@jester.ge` | **<= 48 hours** | N/A |

---

## 3. Moderation Triage & Escalation Protocol

1. Review `public.user_reports` ordered by `reason_category = 'underage_concern'` first, then `harassment` / `impersonation`, then `created_at ASC`.
2. Preserve evidence before state changes (never silently overwrite report logs).
3. Update `public.user_reports.status` (`open -> reviewing -> resolved | dismissed`).
4. Escalate confirmed P0 underage or severe abuse cases directly to **Founder / Operator** for account restriction or Founder-authorized removal.

---

## 4. Founder-Authorized Account Deletion Execution Checklist

Per `AGENTS.md` **CRITICAL — User Data Protection**, automated code never deletes user accounts. When processing a confirmed `pending` request in `public.account_deletion_requests`:
1. Confirm the request row in `public.account_deletion_requests` is still `status = 'pending'` (not cancelled by user).
2. Confirm explicit Founder sign-off for that specific `user_id`.
3. Verify affected records (`auth.users`, `public.profiles`, `public.birth_data`, `public.profile_photos`, `public.wallets`, `public.connections`, `public.conversations`), clean up Supabase Storage photo objects via `profile-photos` admin API, archive financial/ledger audit requirements if applicable, and mark `account_deletion_requests.status = 'processed'`.

---

## 5. Georgian User-Response Templates

- **საჩივრის მიღება (Acknowledge):**  
  „გმადლობთ შეტყობინებისთვის. თქვენი საჩივარი მიღებულია და ჩვენი უსაფრთხოების გუნდი მას პრიორიტეტულად განიხილავს. თუ დაბლოკვაც მონიშნეთ, ეს პროფილი თქვენთვის უკვე მიუწვდომელია.“
- **ანგარიშის წაშლის მოთხოვნა (Pending Deletion):**  
  „თქვენი ანგარიშის წაშლის მოთხოვნა დაფიქსირებულია და პროფილი დამალულია აღმოჩენის სიიდან. დამუშავებამდე ნებისმიერ დროს შეგიძლიათ მოთხოვნის გაუქმება პროფილის პარამეტრებიდან.“
- **დაბლოკილი/ვერშესული მომხმარებლის დახმარება (`support@jester.ge`):**  
  „მოგვწერეთ რეგისტრირებული ელფოსტიდან მისამართზე support@jester.ge და ჩვენი გუნდი გადაამოწმებს წვდომის სტატუსს.“
