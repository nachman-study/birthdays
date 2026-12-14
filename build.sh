#!/bin/bash
# בונה את app.js (React + האפליקציה, מקומפל ומכווץ) – בלי Babel בדפדפן
set -e
cd "$(dirname "$0")"
ES=/opt/npm-tools/node_modules/esbuild/bin/esbuild
export NODE_PATH=/opt/npm-tools/node_modules
$ES vendor-entry.js --bundle --minify --format=iife --define:process.env.NODE_ENV='"production"' --outfile=/tmp/vendor.min.js --log-level=error
$ES app.jsx --loader:.jsx=jsx --minify --target=es2019 --outfile=/tmp/app.min.js --log-level=error
cat /tmp/vendor.min.js /tmp/app.min.js > app.js
ls -la app.js
