# Restore drill

The free Supabase plan has **no PITR and no automatic backups**. The nightly dump in
`.github/workflows/backup.yml` is the only copy of production, so this drill is the only evidence that the copy can
be used. It runs quarterly, and after any change to the workflow or the `age` build.

Read this with `ADMIN.md` open; the keys it mentions are listed there.

## What exists

| Piece | Where |
|---|---|
| Recipient key (public) | GitHub secret `BACKUP_AGE_KEY` |
| Private key | offline with the owner (`backup-key.txt`, never committed) |
| Dumps | GitHub Releases tagged `db-backup-YYYYMMDD`, last 30 days |
| Production dump login | `backup_reader` role, `SUPABASE_DB_URL` secret |
| Staging connection | `STAGING_DB_URL` secret (session pooler, `aws-1-eu-west-1`, port 6543) |

## One-time setup (owner)

1. In the production SQL editor:

   ```sql
   create role backup_reader nologin;
   grant usage on schema public to backup_reader;
   grant select on all tables in schema public to backup_reader;
   alter default privileges in schema public grant select on tables to backup_reader;
   create role backup_login login password '<long-random-string>' in role backup_reader;
   ```

2. Build the read-only connection string (`aws-1-eu-west-1.pooler.supabase.com:6543`, user
   `postgres.<ref>`) and add it as the `SUPABASE_DB_URL` secret. Never use the `postgres` password for this.
3. Generate the keypair once: `node scripts/backup/age-keygen.mjs --out backup-key.txt`. Move that file somewhere
   offline (printed envelope or a personal password manager) and delete it from the machine. The recipient goes in
   `BACKUP_AGE_KEY`.

## Quarterly drill

1. **Take a fresh dump first.** `gh workflow run nightly-backup` and wait for the green run.
2. **Rehearse with the automated drill**, which does not touch production or staging's own data:

   ```bash
   gh workflow run nightly-backup -f drill=true
   gh run watch
   ```

   It dumps staging, replays the dump into a `drill_restore` schema, compares row counts with
   `scripts/backup/verify-restore.mjs`, and drops the schema again. A mismatch fails the run.
3. **Prove the dump decrypts**, from the machine that holds the private key:

   ```bash
   gh release download "db-backup-<date>" -O b.age
   age -d -i backup-key.txt b.age | pg_restore -l | head
   ```

   This only lists contents; it does not restore anywhere live.
4. **Record the result** in the table below. A drill nobody wrote down did not happen.

## Sign-off

| Date | Dump size | Dump time | Restore time | Tables compared | Mismatches | Run by |
|---|---|---|---|---|---|---|
| 2026-12-09 | 37 s | 169 s | 13 tables matched | 0 | automated drill (staging → `drill_restore`), run [48205091296](https://github.com/AyeniTaiwoSPC270/Nammes-Hub/actions/runs/48205091296) |

## Known limits

- **RPO is up to 24 h.** A night's dump is the newest copy; nothing written since it is recoverable.
- **A restore is not a failover.** Restoring production means taking the site read-only, replaying into a fresh project
  or `public` schema, and repointing the client keys — budget an hour, not a minute.
- **The dump excludes storage objects.** Buckets (`documents`, `merch-images`, `merch-receipts`, quiz images) are not
  in it; a full recovery needs the Supabase Storage files too.
- **Free-tier projects pause after inactivity.** A paused project still holds the data; the dump job failing for this
  reason is not data loss.
