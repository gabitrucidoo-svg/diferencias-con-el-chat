# diferencias-con-el-chat

Sitio web de MEGA Portones Eléctricos y MEGA Carga Eléctrica (Uruguay).

- `web/`: la web final, lista para cualquier hosting de archivos estáticos. **Los cambios se hacen acá.** Usa la dirección `https://www.megaportoneselectricos.uy`.
- `artefacto/index.html`: la versión de la página publicada como artefacto privado en Claude. Usa las mismas fotos y el video de `web/`.
- `wix/`: el proyecto que empaqueta `web/` para el hosting de Wix. `wix/preparar.sh` genera `wix/build.zip`; acepta la dirección pública como parámetro.

- `mi-vida/`: app personal MI VIDA, independiente del sitio. Ver `mi-vida/README.md`.

## Estado

- Publicada en Cloudflare (Worker `mega-portones-web`, `wrangler.jsonc` y `src/worker.js`): https://mega-portones-web.megaportones.workers.dev
- Dominio `megaportoneselectricos.uy` (con y sin www) ya enlazado en Cloudflare. Pendiente: delegarlo en Antel a `maya.ns.cloudflare.com` y `terry.ns.cloudflare.com`.
- Copia anterior en Wix: https://headless-ogwakkvazca-gabitrucidoo-140c.wix-site-host.com
- Pendiente: cambiar las reseñas por capturas reales de Google de 5 estrellas.

Para probarla en la computadora, abrir `web/index.html` en el navegador.
