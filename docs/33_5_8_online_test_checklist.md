# Stage 33.5.8 — Live acceptance checklist

Run at the Vercel frontend with fictional tickets and harmless attachments.
Record PASS / FAIL / NOT TESTED; do not treat an untested item as passed.
Use only accounts you control. Avoid production personal data and secrets.

- [ ] Render API health and Vercel login page respond; both use latest commit.
- [ ] Register a requester, valid login works, wrong password fails.
- [ ] Sign out and try protected routes; access requires login.
- [ ] Super Administrator can manage roles; role list scrolls; IT Department Manager can select and save department; ordinary users cannot elevate.
- [ ] Requester creates a ticket, previews/removes attachment before submission, gets a reference; authorised staff preview attachment after submission.
- [ ] Service Administrator classifies and assigns ticket.
- [ ] Assigned IT Personnel starts and resolves ticket; another technician cannot access it without permission.
- [ ] Requester sees resolution, submits feedback or confirms close where supported; internal note remains private.
- [ ] IT Department Manager sees scoped department data; Head of IT sees permitted overview.
- [ ] Audit trail, filters and authorised exports work; unprivileged users are denied.
- [ ] Forgot password (real approved registered inbox) delivers live link; reset succeeds, old password fails, new works; previously authenticated session fails on next protected API call.
- [ ] Reusing reset link fails. Expired link fails (wait 15 minutes). Unknown account response is generic; no email delivered.
- [ ] Mobile layout and desktop layout are usable; no obvious horizontal overflow.
- [ ] Help Centre opens; verify AI assistant behavior and label disabled integrations honestly.
- [ ] Ticket notifications and AI remain separate from password recovery; record any disabled integration as DEFERRED, not PASS.
- [ ] No .env, API key, database dumps, real credentials or reset links committed or publicly shared.

Finish by recording any known limitations in the project README (Stage 33.6).
Free-service cold starts can make first requests slow; retry after wakeup.
