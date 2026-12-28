#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
root=${WEB_ROOT:-/var/www/html}
backups=${BACKUPS:-$HOME/.local/share/krstev-site}

[ -d "$root" ] && [ -w "$root" ] || { echo "Cannot write to $root" >&2; exit 1; }

place() { cp "$1" "$2.new" && chmod 644 "$2.new" && mv -f "$2.new" "$2"; }

if [ "${1:-}" = --undo ]; then
	[ -e "$backups/index.html" ] || { echo "No earlier page in $backups" >&2; exit 1; }
	place "$backups/index.html" "$root/index.html"
	if [ -e "$backups/htaccess" ]; then place "$backups/htaccess" "$root/.htaccess"; else rm -f "$root/.htaccess"; fi
	echo "The earlier page is back."
	exit 0
fi

if [ ! -e "$backups/index.html" ] && [ -e "$root/index.html" ]; then
	mkdir -p "$backups"
	[ ! -e "$root/.htaccess" ] || cp -p "$root/.htaccess" "$backups/htaccess"
	cp -p "$root/index.html" "$backups/index.html"
	echo "Saved the old page in $backups"
fi

./deploy/publish.sh "$root"
place deploy/htaccess "$root/.htaccess"
echo "Copied to $root"

[ "$root" = /var/www/html ] || exit 0
fail=0
for url in https://krstev.site https://www.krstev.site; do
	for file in index.html js/main.js style.css; do
		if curl -fsS -m 15 "$url/$file" | cmp -s - "$file"; then
			echo "OK    $url/$file"
		else
			echo "FAIL  $url/$file is not the new version" >&2
			fail=1
		fi
	done
done
exit $fail
