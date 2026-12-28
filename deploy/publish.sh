#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
rsync -r --times --delete --chmod=D755,F644 \
	--exclude=flatland.txt \
	index.html style.css js fonts img data "${1:-/var/www/about}/"
