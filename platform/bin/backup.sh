#!/usr/bin/env bash
# A nightly backup of one instance: its database (pg_dump, custom format) and its files folder, kept for KEEP_DAYS.
# Reads PLATFORM_DB_URL and PLATFORM_FILES_DIR from the .env beside it (DIR, the working folder unless said).
# Where Postgres runs in a container and no pg_dump is installed here, name the container: PG_CONTAINER=my-postgres.
# Run it from a timer or cron once a day. Keep PLATFORM_SECRET_KEY with the backups: sealed keys are unreadable without it.
# To restore:  pg_restore --clean -d <database> db-<day>.dump ;  tar xzf files-<day>.tgz
set -euo pipefail
DIR=${DIR:-$PWD}; KEEP_DAYS=${KEEP_DAYS:-14}; cd "$DIR"; umask 077; mkdir -p backups
eval "$(python3 - <<'PY'
from urllib.parse import urlparse,unquote
import shlex
u=[l for l in open(".env") if l.startswith("PLATFORM_DB_URL=")][0].split("=",1)[1].strip().strip('"')
p=urlparse(u)
print("export PGUSER=%s PGPASSWORD=%s PGHOST=%s PGPORT=%s DB=%s"%tuple(shlex.quote(str(x)) for x in (unquote(p.username or ""),unquote(p.password or ""),p.hostname or "127.0.0.1",p.port or 5432,p.path.lstrip("/"))))
PY
)"
FILES=$(grep -E '^PLATFORM_FILES_DIR=' .env | head -1 | cut -d= -f2- || true); FILES=${FILES:-$DIR/files}
day=$(date -u +%F); out="backups/db-$day.dump"
if [ -n "${PG_CONTAINER:-}" ]; then docker exec -e PGUSER -e PGPASSWORD "$PG_CONTAINER" pg_dump -h 127.0.0.1 -Fc "$DB" > "$out.part"
else pg_dump -Fc "$DB" > "$out.part"; fi
[ -s "$out.part" ] && mv "$out.part" "$out"
[ -d "$FILES" ] && tar czf "backups/files-$day.tgz" -C "$(dirname "$FILES")" "$(basename "$FILES")"
find backups -type f -mtime +"$KEEP_DAYS" -delete
ls -l "$out"
