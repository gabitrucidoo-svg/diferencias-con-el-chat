#!/usr/bin/env bash
# Arma wix/build.zip a partir de ../web. Uso: ./preparar.sh [direccion-publica-sin-barra-final]
set -euo pipefail
cd "$(dirname "$0")"
URL="${1:-https://headless-ogwakkvazca-gabitrucidoo-140c.wix-site-host.com}"
rm -rf public dist .wix build.zip
mkdir -p public
cp ../web/* public/
rm public/index.html public/robots.txt public/sitemap.xml
sed "s#https://www.megaportoneselectricos.uy#$URL#g" ../web/index.html > src/pagina.html
[ -d node_modules ] || npm ci --no-audit --no-fund
export ASTRO_TELEMETRY_DISABLED=1 WIX_CLOUD_PROVIDER=wix WIX_CLIENT_ID=e961027c-e145-4083-ba02-4d0b3d7b2bbc
npx astro build
python3 -c "
import os, zipfile
with zipfile.ZipFile('build.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    for r in ('.wix', 'dist'):
        for d, _, fs in os.walk(r):
            for f in fs: z.write(os.path.join(d, f))
"
ls -l build.zip
