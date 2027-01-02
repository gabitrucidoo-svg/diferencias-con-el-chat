# MI VIDA

Tablero de empresas y sistema operativo personal: facturación semana a semana, gastos, ganancia, mejoras e ideas por empresa; sueños, objetivos medibles, hábitos, agenda, proyectos, empresas, finanzas personales y revisiones. React + TypeScript + Tailwind, pensada primero para iPhone. Es independiente del sitio de MEGA.

## Dónde puede funcionar

El mismo código detecta su entorno (`src/lib/platform.ts`):

| | Datos | Cuenta | IA | Sin conexión / instalable |
|---|---|---|---|---|
| Página privada en Claude | Base de la página, por persona | La de Claude | La de Claude, con permiso | No |
| Servidor propio (`server/`) | D1 + copia en el dispositivo | Correo y contraseña | Con clave propia, en el servidor | Sí |
| Local | Solo ese navegador | No | No: reglas | Sí, con https o localhost |

## Comandos

```
npm install
npm run dev             # desarrollo
npm test                # pruebas de cálculos
npm run build           # versión genérica, en dist/
npm run build:privado   # con perfil/perfil.local.json, en dist-privado/
```

**Datos personales:** este repositorio es público. `perfil/perfil.local.json` (nombre, visión, sueños y metas iniciales) no se sube; `perfil.ejemplo.json` es el modelo. Nunca publicar `dist-privado/` en un servidor abierto: cualquiera podría leer ese perfil. En un servidor propio usar `dist/` y traer los datos con Ajustes → Restaurar copia.

## Publicar en un servidor propio (Cloudflare)

1. `npx wrangler d1 create mi-vida` y copiar el `database_id` en `server/wrangler.jsonc`.
2. `npx wrangler d1 execute mi-vida --remote -c server/wrangler.jsonc --file server/schema.sql`
3. `npm run build && npx wrangler deploy -c server/wrangler.jsonc`
4. Entrar enseguida y crear la cuenta: sin código configurado, solo se permite la primera. Para sumar otras: `npx wrangler secret put CODIGO_REGISTRO -c server/wrangler.jsonc`.
5. IA (opcional): `wrangler secret put ANTHROPIC_API_KEY` y la variable `ANTHROPIC_MODEL`. Sin eso el asistente usa reglas, y lo dice.

## Facturación vinculada

En la página de Claude, la app lee con los conectores de quien la mira (`src/lib/link.ts`), sin escribir nunca en ellos:

- **Google Sheets** (`get_values`): cierres por mes, metas, publicidad, semanas y vencimientos. Busca las tablas por el nombre de sus columnas.
- **Gmail** (`search_threads`, `get_message`): los resúmenes diarios y semanales del sistema de ventas, filtrados por remitente. Cada mail se abre una sola vez.

La planilla, el remitente y la empresa se definen en `link` dentro del perfil privado o en Ajustes; nunca en el código. Una semana cargada a mano gana sobre el mail, y el mail sobre la planilla. En el servidor propio y en modo local las semanas se cargan a mano.

## Cómo se calcula

- Estado de una empresa: promedio de las últimas 4 semanas cerradas contra la meta semanal. Desde 95% va bien, desde 75% pide atención, menos es bajo la meta. La semana en curso no entra en el promedio.
- «Para no perder»: gastos del último mes cerrado divididos por el margen bruto, llevados a una semana.

- Lo que falta es «sin datos», nunca cero. Los hábitos se miden sobre lo registrado; los días sin registrar se cuentan aparte, y descanso o «no corresponde» no penalizan.
- Cada objetivo avanza según su fuente (valor cargado, ganancia de empresas, peso, tareas, hábito, etc.). Completar tareas solo lo mueve si se mide por tareas.
- Ganancia neta = facturación − costos directos − gastos − impuestos. Se muestra solo si están facturación, costos y gastos.

## Pendiente

Sincronización con Google Calendar (hoy se exporta .ics o se abre el evento en Google), importar .ics, avisos con la app cerrada, recuperar contraseña por correo.
