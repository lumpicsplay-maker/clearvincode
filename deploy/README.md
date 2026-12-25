# Putting the site on a server

The first installation is a private test site on its own subdomain. It does not touch clearvincode.com.

## 1. Server
Create a **new, empty** server: Ubuntu 24.04, EU location, 2 vCPU and 4 GB memory. Add your SSH key and turn on the provider's automatic server backups: the daily backups below stay on the same machine.

## 2. Subdomain
In your DNS (Cloudflare), add one record: type `A`, name `test`, value: the server's IP address, proxy status **DNS only**. Leave all existing records alone.

## 3. Install
Sign in to the server as root, then:
```bash
curl -fsSLO https://raw.githubusercontent.com/lumpicsplay-maker/clearvincode/main/deploy/install.sh
```
```bash
bash install.sh test.clearvincode.com
```
```bash
bash /opt/clearvincode/current/deploy/admin.sh you@example.com
```
If the repository is private, the first command and the server's download need a GitHub deploy key; set `REPO` to the SSH address.

## 4. Email
Create an account with a transactional email service and verify the domain with the DNS records it gives you (add, do not replace, and keep a single SPF record). Then edit the settings:
```bash
nano /etc/clearvincode.env
```
Set `SMTP_URL=smtps://USER:PASSWORD@HOST:465` (or `smtp://…:587`), `MAIL_FROM="ClearVINCode <orders@clearvincode.com>"` and `ADMIN_NOTIFY_EMAIL`. Write special characters in the user or password URL-encoded, for example `@` as `%40`. Apply:
```bash
bash /opt/clearvincode/current/deploy/update.sh
```
The same command installs new versions from GitHub.

## Before the real launch
Each of these needs its own decision. None happens by itself.
- [ ] Emails arrive in both languages, including "Track order"
- [ ] Terms and Privacy reviewed; the word "Draft" removed
- [ ] A backup restored once on another machine
- [ ] Google IDs set, and events seen in Google Analytics after consent
- [ ] Payments: wallets set, both live switches set, one small transfer per currency checked
- [ ] Plan agreed for customers of the old site: where they sign in after the domain moves
- [ ] `basicauth` (or `basic_auth`) block removed from `/etc/caddy/Caddyfile`, `ALLOW_INDEXING=yes`, `SITE_URL` changed, then `update.sh`
- [ ] Domain moved

## Restore a backup
Stop the site, copy a folder from `/var/backups/clearvincode` to `/var/lib/clearvincode/data`, give it to the `clearvincode` user, start the site. Keep the `APP_SECRET` from `/etc/clearvincode.env` with your backups: without it, links already emailed stop working.
