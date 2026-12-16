# IT Helpdesk on the UPITRA VPS

Stack `upitra-helpdesk`: `helpdesk-api` (Rust), `helpdesk-web` (React, nginx) and
`helpdesk-db` (its own PostgreSQL 16). HTTPS comes from the shared Caddy in
`cangpol/Website-Baru` (`deploy/infra.yml`), which proxies `HELPDESK_DOMAIN`
(default `panix.upitra.ac.id`). The repo is public, so no deploy key is needed.

## First install

1. DNS: an A record `panix` -> `202.155.136.95`. Check with `dig +short panix.upitra.ac.id`.
2. Caddy: pull Website-Baru so the helpdesk block is in the Caddyfile, set
   `HELPDESK_DOMAIN=panix.upitra.ac.id` in `/opt/upitra/Website-Baru/deploy/.env`, then
   `cd /opt/upitra/Website-Baru/deploy && docker compose -f infra.yml up -d`.
3. Code and settings:
   ```bash
   cd /opt/upitra
   git clone https://github.com/cangpol/IT-Service-Solution.git
   cd IT-Service-Solution/deploy
   cp .env.example .env && chmod 600 .env
   sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(openssl rand -hex 24)|" .env
   nano .env        # ADMIN_EMAIL; SMTP and Microsoft 365 can wait
   ```
4. Build and start (the Rust build takes several minutes the first time):
   `./update.sh`
5. First login: `docker compose logs helpdesk-api | grep "Superadmin awal"` shows the
   admin email and a one-time password. Open `https://panix.upitra.ac.id/login`,
   log in, and set a new password.
6. Daily backup at 03:00 (`crontab -e`):
   `0 3 * * * /opt/upitra/IT-Service-Solution/deploy/backup.sh >> /opt/upitra/backups/backup.log 2>&1`
7. Before approving the first laptop request, a Superadmin fills in
   **Penandatangan Surat** (`/admin/letter-settings`).

## Updating

`/opt/upitra/IT-Service-Solution/deploy/update.sh` backs up, pulls `main`, rebuilds
and restarts this stack only.

## Useful commands (from this folder)

```bash
docker compose ps
docker compose logs -f helpdesk-api
docker compose restart helpdesk-api      # after editing .env
```

Restore a backup (replace the date):

```bash
docker compose stop helpdesk-api
docker compose exec -T helpdesk-db pg_restore -U helpdesk_user -d helpdesk_upitra --clean --if-exists < /opt/upitra/backups/db/helpdesk_DATE.dump
docker run --rm -i -v upitra-helpdesk_uploads:/data alpine:3 tar xzf - -C /data < /opt/upitra/backups/uploads/helpdesk-uploads_DATE.tar.gz
docker compose start helpdesk-api
# Blog images (folder media/ next to the code):
docker compose stop helpdesk-minio
docker run --rm -i -v "$(cd .. && pwd)/media":/data alpine:3 tar xzf - -C /data < /opt/upitra/backups/uploads/helpdesk-media_DATE.tar.gz
docker compose start helpdesk-minio
```

Never run `docker compose down -v`: it deletes the database and the attachments.
