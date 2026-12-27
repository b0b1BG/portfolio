#!/bin/sh
# Copy the site to the folder Apache serves. No sudo needed after setup.
# train.html and the book it reads stay here.
set -eu
cd "$(dirname "$0")/.."
rsync -r --times --delete --chmod=D755,F644 \
	--exclude=flatland.txt \
	index.html style.css js fonts data "${1:-/var/www/about}/"
