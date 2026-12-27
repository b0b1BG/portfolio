#!/bin/sh
# One-time setup for about.krstev.site. Run with sudo. Safe to run again.
set -eu
cd "$(dirname "$0")/.."
[ "$(id -u)" = 0 ] || { echo "Run with: sudo $0" >&2; exit 1; }

install -d -o bobi -g bobi /var/www/about
runuser -u bobi -- ./deploy/publish.sh

# Leave an existing vhost alone: certbot edits it to add the redirect
conf=/etc/apache2/sites-available/about.conf
[ -e "$conf" ] || install -m 644 deploy/about.conf "$conf"
a2ensite about
apache2ctl configtest
systemctl reload apache2

certbot --apache -n --redirect --keep-until-expiring -d about.krstev.site

echo
curl -sSI https://about.krstev.site | head -n 1
