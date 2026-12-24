# Running it

## With containers

    cp .env.example .env        # fill in POSTGRES_PASSWORD and PLATFORM_SECRET_KEY (openssl rand -hex 32)
    docker compose up -d
    docker compose logs platform | grep -A1 "administrator's key"

The first start makes the first administrator and prints the key **once**. Open `http://localhost:8080/` and enter
it. The compose file publishes the port to this machine only; to open it to others, put a web server that speaks
https in front of it (Caddy, nginx) and set `PLATFORM_URL` to that address.

## Without containers

Node 22 or later and a plain Postgres 15 or later: no extension is needed.

    npm ci && npm run build
    PLATFORM_DB_URL=postgres://user:password@host:5432/dbname  PLATFORM_SECRET_KEY=…  node dist/serve.mjs

Without `PLATFORM_DB_URL` it runs on a database in memory, to try it out: nothing is kept — files included, unless
`PLATFORM_FILES_DIR` names a folder. For one machine with no Postgres to run, `PLATFORM_DB_DIR=/path/to/folder` keeps
the database in that folder (one process only; for more than light use, run Postgres).

## What is set where it is started

| Name | For |
|---|---|
| `PLATFORM_DB_URL` | The Postgres it keeps everything in. The schema is made and brought up to date at start |
| `PLATFORM_DB_DIR` | Instead of the above: a folder the database is kept in (one machine, one process) |
| `PLATFORM_DB_POOL` | How many database connections it may hold |
| `PLATFORM_READY_PAGES` | `off`: the front page's box offers only the pages that are here. Otherwise it also offers the pages the page library could make at once — for each class here, and for each class of the class library people enter into — and makes the one chosen on the spot, bringing its class in when it is not here |
| `PLATFORM_HOST`, `PLATFORM_PORT` | Where it listens (default `127.0.0.1:8080`) |
| `PLATFORM_URL` | The address people reach it at; needed for signing in at sources (OAuth returns to `/connect/back`) |
| `PLATFORM_SIGNIN_ISSUER`, `PLATFORM_SIGNIN_CLIENT_ID` | To let people come in through your organization's own sign-in (OpenID Connect: a university's, a company's, Google's…): the provider's address and what you registered the platform as there (redirect address `<PLATFORM_URL>/signin/back`; `PLATFORM_SIGNIN_CLIENT_SECRET` if it gave one). The console then shows that sign-in instead of the key box; programs keep their keys |
| `PLATFORM_SIGNIN_ADMINS` | The addresses (emails) of the people who are administrators when they sign in, separated by commas. Anyone else who signs in is a member |
| `PLATFORM_SIGNIN_DOMAINS`, `PLATFORM_SIGNIN_NAME` | Optional: only addresses at these domains come in; what the button says |
| `DROPBOX_CLIENT_ID`, `DROPBOX_CLIENT_SECRET` | To let users connect their Dropbox: the key and secret of an app you create at dropbox.com/developers/apps (scopes `files.metadata.read`, `files.content.read`; redirect address `<PLATFORM_URL>/connect/back`) |
| `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET` | To let users connect their Google Drive: an OAuth client (Web application) of a Google Cloud project with the Drive API enabled and the same redirect address |
| `PLATFORM_SECRET_KEY` | Seals the keys users give for their own accounts. Without it no account can be connected. **Keep it with the backups**: sealed keys cannot be read without it |
| `PLATFORM_FILES_DIR` | A folder for files, or |
| `PLATFORM_FILES_BUCKET`, `PLATFORM_FILES_REGION`, `PLATFORM_FILES_KEY_ID`, `PLATFORM_FILES_KEY_SECRET` | an object store with the S3 interface |
| `PLATFORM_FILE_MAX_MB` | The largest file taken in |
| `PLATFORM_JOBS` | `off`: this process runs no jobs (for a second process that only answers) |
| `PLATFORM_JOB_TICK_MS`, `JOB_CONCURRENCY` | How often due jobs are looked for; how many run at once in a process (16) |
| `QUEUE_FULL` | How many pieces of work may wait in one queue before the platform's own low-priority messages are held back (400) |
| `PLATFORM_INSTANCE` | A name for this process in the work it takes, when several run on one database |
| `PLATFORM_AGENTS` | `on`: agents take the requests sent to them |
| `PLATFORM_AGENT_TICK_MS`, `PLATFORM_AGENT_TURNS` | How often agents look for work; how many turns one piece of work may take |
| `PLATFORM_FETCH_MAX_MB`, `PLATFORM_SOURCE_MAX_MB` | The largest answer taken from a source |
| *the names of keys* | A model or a source names its key (`OPENAI_API_KEY`, `CENSUS_API_KEY`); the value is set here, under that name, and is never stored in the database |

## Looking after it

- **Health**: `GET /health` answers without a key.
- **A lost administrator key**: on the machine, with the same settings, `node dist/serve.mjs admin-key` prints a new
  key for an administrator and ends (in a container: `docker compose run --rm platform node dist/serve.mjs admin-key`).
  The old keys keep working until taken back (`user.revoke_keys`).
- **Backups**: everything is in the one Postgres database (`pg_dump`), plus the files folder or bucket, plus
  `PLATFORM_SECRET_KEY`. Restore all three together.
  `platform/bin/backup.sh` does the first two once a day (from a timer or cron), keeps fourteen days, and says how to
  restore; copy the folder it fills to another machine or a bucket, or a lost disk loses the backups with the data.
- **Upgrading**: stop, replace the build, start. The schema moves forward by itself in numbered steps, each applied
  once. Take a backup first.
- **Going back in time** inside the data needs no backup: every write is a version (`restore`, `task.undo`).
- **Keys**: a user's key is shown once when made (console: Users → New key); only its hash is kept. A lost key is
  replaced, not recovered. If an administrator's key is lost, whoever runs the machine makes a new one
  (`node dist/serve.mjs admin-key`, above).
