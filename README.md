# diferencias-con-el-chat

Sitio web de MEGA Portones Eléctricos y MEGA Carga Eléctrica (Uruguay).

- `web/`: la web final, lista para cualquier hosting de archivos estáticos. **Los cambios se hacen acá.** Usa la dirección `https://www.megaportoneselectricos.uy`.
- `artefacto/index.html`: la versión de la página publicada como artefacto privado en Claude. Usa las mismas fotos y el video de `web/`.
- `wix/`: el proyecto que empaqueta `web/` para el hosting de Wix. `wix/preparar.sh` genera `wix/build.zip`; acepta la dirección pública como parámetro.

## Estado

- Publicada en una dirección provisoria: https://headless-ogwakkvazca-gabitrucidoo-140c.wix-site-host.com
- Pendiente: conectar el dominio `megaportoneselectricos.uy`, y después volver a publicar con esa dirección.
- Pendiente: cambiar las reseñas por capturas reales de Google de 5 estrellas.

Para probarla en la computadora, abrir `web/index.html` en el navegador.
