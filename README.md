# Bitácora de Archivo — UNAD

Sistema para reorganizar las historias académicas de la UNAD: la bitácora
diaria de cada monitor, la base institucional de expedientes (formato
RegistroDoc) y el seguimiento de Registro y Control y del Director.

## Cómo funciona

- **Ingreso:** cédula + PIN de 6 dígitos. Las cuentas las crea Registro y
  Control; la primera cuenta (desarrollador) se crea en la configuración
  inicial.
- **Monitor:** registra su jornada y sus cajas, sus metas, su informe
  (semanal, quincenal o mensual, individual o conjunto) y edita en la base
  solo lo que RyC le asignó.
- **Registro y Control:** crea cuentas, importa el Excel RegistroDoc, planea
  cajas, asigna metas y trabajo, confirma cajas y exporta.
- **Director:** tablero de inicio y base (solo consulta y exportar).
- **Desarrollador:** todo, y cambia entre los tres modos desde su perfil.

## Mapa del código

```
packages/core/src/      Lógica sin pantallas, con sus pruebas (*.test.ts)
  date.ts, periodo.ts     Fechas, semanas, quincenas y meses
  report.ts               Informes, metas y avance por vigencia
  equipo.ts               Vínculos entre monitores e informe conjunto
  expedientes.ts          Dictado por voz y páginas de cada expediente
  registro.ts             Base RegistroDoc: importar, alertas, log, exportar
  actividad.ts            Cifras del tablero de inicio
  texto.ts                Utilidades de texto (tildes, mayúsculas...)
apps/web/src/
  App.tsx                 Qué pantalla ve cada persona
  firebase.ts             Conexión con Firebase y caché local
  lib/                    Lectura y escritura en la base (repo, base, cuentas...)
  components/             Pantallas y partes de la interfaz
  styles/                 Estilos (global.css) y la hoja del informe
packages/reglas/        Pruebas de las reglas de seguridad (emulador)
firestore.rules         Reglas de seguridad de la base de datos
```

Regla práctica: si algo se puede calcular sin tocar la pantalla ni la base,
va en `packages/core` con su prueba; `apps/web` solo muestra y guarda.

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
| `npm run test:reglas` | Prueba las reglas de seguridad en el emulador (necesita Java) |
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
