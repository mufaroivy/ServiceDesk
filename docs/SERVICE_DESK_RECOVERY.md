# Service Desk recovery runbook

Keep any actual passwords, connection strings, database backups, recovery codes and API keys in encrypted storage, not in GitHub. This document itself contains no credentials.

## What is backed up where?

- GitHub: committed source code, SQL scripts, lockfiles and Git history.
- Neon: deployed database including users, roles, tickets, audit records and database-backed attachments.
- Render and Vercel: deployment configuration and environment variables; not a substitute for a separately secured configuration inventory.
- Local PostgreSQL: development database, separate from Neon.
- Password manager: account recovery, MFA recovery codes and private configuration.

## Back up both databases

1. Use pgAdmin Backup (Custom format, full database, schema plus data). Back up local service_desk to a location outside the repository. Name with the date, e.g. service_desk_local_2027-01-01.backup.
2. For Neon, Connect > production > neondb > owner role > pooling OFF. Note the direct hostname, username and database name privately. Use a PostgreSQL client at least as new as the source server's major version. If installed PostgreSQL 17 is too old, install a matching/current client.
3. Example Windows CMD commands (replace PGHOST with the actual direct Neon hostname, and adjust the executable path to the installed client version):

```cmd
mkdir "%USERPROFILE%\Documents\ServiceDeskBackups"
set "PGHOST=YOUR_DIRECT_NEON_HOST"
set "PGPORT=5432"
set "PGDATABASE=neondb"
set "PGUSER=neondb_owner"
set "PGSSLMODE=require"
"C:\Program Files\PostgreSQL\17\bin\pg_dump.exe" -W -Fc -f "%USERPROFILE%\Documents\ServiceDeskBackups\neondb-2027-01-01.backup"
```

Enter the owner password only at the hidden prompt. Use certificate-verified TLS (verify-full) when the PostgreSQL client is configured with the appropriate trusted roots. Check command completion, file size and the archive contents:

```cmd
"C:\Program Files\PostgreSQL\17\bin\pg_restore.exe" --list "%USERPROFILE%\Documents\ServiceDeskBackups\neondb-2027-01-01.backup"
```

Do not share the backup: it includes sensitive records and password hashes. Store an encrypted copy separate from the laptop. Repeat regularly and after significant schema/data changes. Listing verifies the archive can be read, but is not a restore test.

## Prove restoration works

Restore into a NEW isolated database (never the active production database).
Use a compatible PostgreSQL version and review required extensions, owner roles and grants. A complete database archive does not recreate cluster-level roles or their passwords. pgAdmin Restore or pg_restore can restore custom archives. For an isolated data-only validation of an archive's usability, use --no-owner --no-privileges if destination roles differ; before using that instance as an app database, explicitly restore the intended least-privilege permissions and function ownership. Do not connect the public app until authentication, access control, triggers and data counts are verified. Compare users, tickets, roles, audit entries and attachments. Record a successful restore date privately.

## If the laptop is lost

1. On a trusted replacement device, install Git, Node.js/npm and PostgreSQL/pgAdmin; recover your GitHub account using MFA.
2. Clone the repository and run npm ci in backend and frontend.
3. Recreate private backend/.env using the secured configuration inventory. Use a new local password/JWT secret as needed; do not use production credentials for local routine testing.
4. Restore the local database from your latest encrypted backup or build an isolated development database. The online application remains independent of the laptop as long as hosting and database accounts remain active.
5. Recover access to Neon, Render, Vercel and Resend. Rotate credentials and revoke GitHub tokens/sessions if the laptop was lost or stolen. Review account activity and regenerate affected API keys, database passwords and JWT secrets as appropriate. Rotation of JWT secrets invalidates existing sessions and outstanding password reset tokens.
6. Start locally, test, then push future changes; do not overwrite the live database with local data.

## Release and routine deployment

After testing, commit intended source files only. Push main and verify both hosting platforms deploy the intended Git commit. Use GitHub Releases to record a v1.0.0 tag only after final acceptance. For a rollback, prefer the last known-good compatible deployment; database migrations are separate and must be checked before rolling back application code.

Official reference:
- https://neon.com/docs/import/migrate-from-postgres
- https://www.postgresql.org/docs/current/app-pgrestore.html
