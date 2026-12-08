# Private feedback inbox — staging preparation
Production additive migration 20261208125312_zoom_private_feedback_inbox has been applied and is tracked in supabase/migrations. The original SQL draft is retained for reference. Database RLS isolation probes passed in a rollback transaction; no test messages were retained. No staging branch was available. Actual authenticated storage and browser end-to-end testing remain required before claiming full verification.

## User experience
- Both existing feedback forms accept multiple attachments (any type).
- Admin feedback queue: private report-specific reply and a separate direct conversation picker.
- Member Feedback page: My messages, original report, private conversation, direct messages and authenticated downloads.
- Both sides can send text, files or both, with visible failure messages and manual refresh. No realtime push, unread badge, malware scan, or email notification is claimed.
- Defaults proposed for review: 10 files, 10 MiB each, 50 MiB combined. No file-type filter; download as binary, never execute or embed user content. Remind agents to redact customer details.

## Release gate
1. Review draft SQL, confirm project/staging identity, existing role helpers, grants, bucket quotas, schema and retention. Generate a versioned migration through the existing migration workflow. Do not apply draft directly to production.
2. Apply migration in staging and test member A, member B, lead, admin and unauthenticated sessions: members can only read their own reports/messages/files; cannot impersonate senders or target other members; lead must not gain admin permissions. Check revoked access. Verify both sides can send and download images and documents; test 10 files, size limits, duplicate names, upload failure, report failure, cleanup, and blocked deletion of referenced files.
3. Test cross-thread spoofing, forged attachment manifests, storage path traversal, cross-member file access and metadata leakage; run security advisors. Review actual file sizes, upload quotas, orphan cleanup and retention; the manifest limits alone are not an abuse-proof storage quota. Evaluate malware scanning before general production availability.
4. Run full CI and actual browser tests at desktop and minimized widths, with existing feedback forms, queue and older reports. Verify login and approved support workflow unchanged.
5. Only after successful staging review, apply approved production migration, deploy UI, verify real authenticated member/admin round trip, add What's New release note, and check both hosting mirrors. Do not bypass CI; report any remaining authenticated browser/storage verification limitations.
