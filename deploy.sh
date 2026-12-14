#!/bin/bash
# בנייה + העלאת גרסה חדשה (עדכון אוטומטי אצל המשתמשים)
set -e
cd "$(dirname "$0")"
./build.sh >/dev/null
V=$(date +%Y%m%d%H%M%S)
echo "{\"v\":\"$V\"}" > version.json
sed -i "s/window.BUILD = \"[0-9]*\"/window.BUILD = \"$V\"/; s/app.js?v=[0-9]*/app.js?v=$V/" index.html
git add -A
git -c user.name="nachman-study" -c user.email="nachman-study@users.noreply.github.com" commit -qm "$1"
git -c push.negotiate=true push 2>&1 | tail -1
