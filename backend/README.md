# API Agenda de Eventos

Backend Django REST Framework separado del frontend Next.js.
Las vistas de recursos usan `ModelViewSet` y `DefaultRouter`, siguiendo el
patrón visto en clases; registro y perfil usan vistas genéricas.

## Preparar el entorno en Windows

Desde la carpeta del frontend:

```powershell
py -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
```

## Inicializar la base de datos y ejecutar

Desde la carpeta del frontend:

```powershell
backend\.venv\Scripts\python.exe backend\manage.py migrate
backend\.venv\Scripts\python.exe backend\manage.py runserver 127.0.0.1:8000
```

La API queda bajo `http://127.0.0.1:8000/api/v1/`. El frontend puede seguir
ejecutándose por separado con `npm run dev`. No es necesario modificar su
configuración para la URL predeterminada.

## Categorías

- `GET /api/v1/categorias/`: lista pública sin paginación, ordenada por nombre.
- `POST /api/v1/categorias/`: crea una categoría; requiere token.
- `GET /api/v1/categorias/{id}/`: consulta una categoría.
- `PUT` y `PATCH /api/v1/categorias/{id}/`: actualizan una categoría; requieren token.
- `DELETE /api/v1/categorias/{id}/`: elimina si no tiene eventos asociados.

## Etiquetas

- `GET /api/v1/etiquetas/`: lista pública sin paginación, ordenada por nombre.
- `POST /api/v1/etiquetas/`: crea una etiqueta; requiere token.

## Consulta de eventos (E1, E3)

- `GET /api/v1/eventos/`: lista paginada; acepta `page`, `page_size`, `search`,
  `ordering`, `categoria` y `mios=1`.
- `GET /api/v1/eventos/{id}/`: consulta el detalle y sus relaciones.
- `POST /api/v1/eventos/`: crea un evento; requiere token y toma el organizador
  del usuario autenticado.
- `PUT`, `PATCH` y `DELETE /api/v1/eventos/{id}/`: requieren token del organizador.
- La página predeterminada contiene 6 elementos y `page_size` tiene un máximo de 50.

## Autenticación JWT (A1–A4)

- `POST /api/v1/auth/register/`: crea una cuenta; devuelve `id`, `username` y `email`.
- `POST /api/v1/auth/token/`: recibe `username` y `password`; devuelve `access` y `refresh`.
- `POST /api/v1/auth/token/refresh/`: recibe `refresh`; devuelve un nuevo `access`.
- `GET /api/v1/auth/profile/`: requiere `Authorization: Bearer <access>` y devuelve
  `id`, `username` y `email`.

Los access tokens duran 30 minutos y los refresh tokens, 1 día. El cliente web
guarda los tokens y renueva el access cuando hace falta.
