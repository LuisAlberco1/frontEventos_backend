# Front de Agenda de Eventos · Evaluación Sumativa 4

Aplicación en Next.js que consume la API que tú construyes con Django REST Framework.
**No se modifica**: lee los campos por su nombre exacto, tal como lo fija `Contrato_API_Eventos.md`.

## Puesta en marcha

Requiere Node.js 20 o superior.

```
npm install
cp .env.local.example .env.local     # en Windows: copy .env.local.example .env.local
npm run dev
```

Abre `http://localhost:3000` (o `http://127.0.0.1:3000`). Tu API debe estar encendida en la URL
indicada en `.env.local` (por defecto `http://127.0.0.1:8000/api/v1`) y permitir CORS desde esos dos orígenes.

Lo único que puedes configurar es `NEXT_PUBLIC_API_URL`. Si la cambias, reinicia `npm run dev`.

## Qué incluye

| Ruta | Qué hace | Endpoints que usa |
|---|---|---|
| `/` | Lista de eventos con búsqueda, filtro por categoría, orden y paginación | E1, K1 |
| `/eventos/[id]` | Detalle; el organizador puede editar y eliminar | E3, E6 |
| `/eventos/nuevo`, `/eventos/[id]/editar` | Formularios (muestran los errores 400 por campo) | E2, E4, K1, T1 |
| `/categorias` | Crear, renombrar y eliminar categorías; crear etiquetas | K1–K5, T1, T2 |
| `/login`, `/registro`, `/perfil` | Sesión con JWT; renueva el access con el refresh | A1–A4 |
| `/diagnostico` | **Verificador del contrato**: prueba cada endpoint y marca ✓ o ✗ con el motivo | todos |

## Cómo usar el diagnóstico

1. Enciende tu API y abre `/diagnostico`.
2. Pulsa **Ejecutar verificación**. Crea usuarios y registros de prueba y los elimina al terminar.
   Los usuarios y las etiquetas de prueba quedan en tu base de datos (el contrato no tiene rutas para borrarlos).
3. Revisa los grupos en rojo: cada ✗ indica qué parte del contrato no se cumple.
4. Repite hasta que no falle ninguna verificación. Es la misma verificación que se usará en la evaluación.

También puedes ejecutarlo por consola, sin navegador: `npm run verificar -- http://127.0.0.1:8000/api/v1`.

Mientras corre verás errores 4xx en la consola del navegador: son esperados (se provocan a propósito).
