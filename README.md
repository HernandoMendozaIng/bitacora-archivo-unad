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

## Base de datos (Firebase)

Ver la consola del proyecto: https://console.firebase.google.com/project/bitacora-archivo-unad/overview

Para desplegar las reglas de seguridad después de cambiarlas:

```bash
firebase deploy --only firestore:rules --project=bitacora-archivo-unad
```
