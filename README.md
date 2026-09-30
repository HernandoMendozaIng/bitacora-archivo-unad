# Bitácora de Archivo — UNAD

Registro diario de cajas y carpetas para el monitoreo de archivo, con informe
semanal descargable como imagen para el director.

## Estructura (monorepo)

```
apps/web/        App de React + Vite + Firebase (lo que se despliega)
packages/core/   Tipos y lógica compartida (fechas, semanas, totales)
firestore.rules  Reglas de seguridad de la base de datos
firebase.json    Configuración del proyecto Firebase
```

## Cómo funciona

- Cada monitor entra con su **cédula** (sin clave). Si es la primera vez,
  crea su perfil ahí mismo con su nombre.
- Cada día marca si sigue en la misma caja o si ya la terminó.
- El **historial** guarda cada caja con sus carpetas, fechas y clasificación.
- El **informe semanal** arma una hoja con el logo de la UNAD, el nombre del
  monitor y las cajas terminadas esa semana, y se descarga como PNG con un
  clic — eso es lo que se le manda al director.

## Desarrollo local

```bash
npm install
cp apps/web/.env.example apps/web/.env   # y pega ahí tus llaves de Firebase
npm run dev
```

| Comando             | Qué hace                                        |
| ------------------- | ----------------------------------------------- |
| `npm run dev`       | Levanta la app en http://localhost:5173         |
| `npm test`          | Corre los tests de `packages/core` (Vitest)     |
| `npm run typecheck` | Revisa tipos de TypeScript en todo el monorepo  |
| `npm run build`     | Compila la app a `apps/web/dist`                |

GitHub Actions corre tests, typecheck y build en cada push a `main`.

## Base de datos (Firebase)

Consola del proyecto: https://console.firebase.google.com/project/bitacora-archivo-unad/overview

La app necesita dos cosas activas en Firebase:

1. **Authentication → Método de acceso → Anónimo** habilitado.
2. **Firestore Database** creada (en modo producción).

Las reglas (`firestore.rules`) no permiten listar la colección de usuarios y
validan cada campo de cajas y registros. Para desplegarlas después de
cambiarlas:

```bash
firebase deploy --only firestore:rules --project=bitacora-archivo-unad
```

Antes de desplegar reglas nuevas, pruébalas contra el emulador (necesita
Java; en este equipo está en `/opt/homebrew/opt/openjdk`):

```
npm run test:reglas
```

Para probar la app completa sin tocar la base real, arranca los emuladores
y la app apuntando a ellos:

```
PATH=/opt/homebrew/opt/openjdk/bin:$PATH firebase emulators:start --only auth,firestore --project demo-bitacora
VITE_EMULADORES=1 npm run dev
```

## Despliegue (Vercel)

`vercel.json` ya trae el comando de build y la carpeta de salida. En el
proyecto de Vercel hay que cargar las mismas seis variables `VITE_FIREBASE_*`
del `.env` (Settings → Environment Variables) y agregar el dominio de Vercel
en Firebase (Authentication → Configuración → Dominios autorizados).
