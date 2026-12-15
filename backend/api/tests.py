from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from .models import Categoria, Etiqueta, Evento

User = get_user_model()


class APIConfigurationTests(TestCase):
    def test_api_root_returns_json(self):
        response = self.client.get("/api/v1/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "application/json")
        self.assertIsInstance(response.json(), dict)

    def test_api_not_found_returns_json(self):
        response = self.client.get("/api/v1/not-found/")

        self.assertEqual(response.status_code, 404)
        self.assertEqual(response["Content-Type"], "application/json")
        self.assertEqual(response.json(), {"detail": "Recurso no encontrado."})

    def test_cors_allows_both_frontend_origins(self):
        for origin in ("http://localhost:3000", "http://127.0.0.1:3000"):
            with self.subTest(origin=origin):
                response = self.client.get(
                    "/api/v1/categorias/",
                    HTTP_ORIGIN=origin,
                )

                self.assertEqual(
                    response["Access-Control-Allow-Origin"],
                    origin,
                )

    def test_cors_preflight_allows_json_and_authorization_headers(self):
        response = self.client.options(
            "/api/v1/categorias/",
            HTTP_ORIGIN="http://localhost:3000",
            HTTP_ACCESS_CONTROL_REQUEST_METHOD="POST",
            HTTP_ACCESS_CONTROL_REQUEST_HEADERS="authorization,content-type",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response["Access-Control-Allow-Origin"],
            "http://localhost:3000",
        )
        self.assertIn("authorization", response["Access-Control-Allow-Headers"])
        self.assertIn("content-type", response["Access-Control-Allow-Headers"])


class CategoriaListAPITests(APITestCase):
    password = "CatalogTest!Password2026"

    def setUp(self):
        User.objects.create_user(
            username="catalog_owner",
            password=self.password,
        )
        login = self.client.post(
            "/api/v1/auth/token/",
            {"username": "catalog_owner", "password": self.password},
            format="json",
        )
        self.auth = {
            "HTTP_AUTHORIZATION": f"Bearer {login.data['access']}",
        }

    def test_categoria_list_is_public_unpaginated_and_ordered(self):
        zeta = Categoria.objects.create(nombre="Zeta")
        alfa = Categoria.objects.create(nombre="Alfa")

        response = self.client.get("/api/v1/categorias/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response["Content-Type"], "application/json")
        self.assertEqual(
            response.data,
            [
                {"id": alfa.id, "nombre": "Alfa"},
                {"id": zeta.id, "nombre": "Zeta"},
            ],
        )
        self.assertIsInstance(response.data, list)

    def test_create_category_requires_authentication_and_returns_exact_fields(self):
        denied = self.client.post(
            "/api/v1/categorias/",
            {"nombre": "Musica"},
            format="json",
        )
        created = self.client.post(
            "/api/v1/categorias/",
            {"nombre": "Musica"},
            format="json",
            **self.auth,
        )

        self.assertEqual(denied.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertIsInstance(denied.data["detail"], str)
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        self.assertEqual(set(created.data), {"id", "nombre"})
        self.assertEqual(created.data["nombre"], "Musica")

    def test_create_category_validates_missing_name(self):
        response = self.client.post(
            "/api/v1/categorias/",
            {},
            format="json",
            **self.auth,
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIsInstance(response.data["nombre"], list)

    def test_put_and_patch_category_update_name_with_contract_shape(self):
        category = Categoria.objects.create(nombre="Original")

        updated = self.client.put(
            f"/api/v1/categorias/{category.id}/",
            {"nombre": "Completa"},
            format="json",
            **self.auth,
        )
        incomplete = self.client.put(
            f"/api/v1/categorias/{category.id}/",
            {},
            format="json",
            **self.auth,
        )
        patched = self.client.patch(
            f"/api/v1/categorias/{category.id}/",
            {"nombre": "Parcial"},
            format="json",
            **self.auth,
        )

        self.assertEqual(updated.status_code, status.HTTP_200_OK)
        self.assertEqual(set(updated.data), {"id", "nombre"})
        self.assertEqual(updated.data["nombre"], "Completa")
        self.assertEqual(incomplete.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIsInstance(incomplete.data["nombre"], list)
        self.assertEqual(patched.status_code, status.HTTP_200_OK)
        self.assertEqual(patched.data["nombre"], "Parcial")

    def test_category_detail_returns_item_or_json_404(self):
        category = Categoria.objects.create(nombre="Taller")

        response = self.client.get(f"/api/v1/categorias/{category.id}/")
        missing = self.client.get("/api/v1/categorias/987654321/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data, {"id": category.id, "nombre": "Taller"})
        self.assertEqual(missing.status_code, status.HTTP_404_NOT_FOUND)
        self.assertIsInstance(missing.data["detail"], str)

    def test_category_delete_returns_409_when_events_are_associated(self):
        category = Categoria.objects.create(nombre="Asociada")
        Evento.objects.create(
            titulo="Evento asociado",
            descripcion="Descripcion suficientemente larga",
            lugar="Plaza",
            categoria=category,
            organizador=User.objects.get(username="catalog_owner"),
        )

        response = self.client.delete(
            f"/api/v1/categorias/{category.id}/",
            **self.auth,
        )

        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertIsInstance(response.data["detail"], str)
        self.assertTrue(Categoria.objects.filter(pk=category.id).exists())

    def test_category_delete_without_associations_returns_empty_204(self):
        category = Categoria.objects.create(nombre="Sin eventos")

        response = self.client.delete(
            f"/api/v1/categorias/{category.id}/",
            **self.auth,
        )

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(response.content, b"")
        self.assertFalse(Categoria.objects.filter(pk=category.id).exists())

    def test_tag_list_is_public_unpaginated_and_ordered(self):
        zeta = Etiqueta.objects.create(nombre="Zeta")
        alfa = Etiqueta.objects.create(nombre="Alfa")

        response = self.client.get("/api/v1/etiquetas/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response.data,
            [
                {"id": alfa.id, "nombre": "Alfa"},
                {"id": zeta.id, "nombre": "Zeta"},
            ],
        )

    def test_create_tag_requires_authentication_and_validates_name(self):
        denied = self.client.post(
            "/api/v1/etiquetas/",
            {"nombre": "Gratis"},
            format="json",
        )
        created = self.client.post(
            "/api/v1/etiquetas/",
            {"nombre": "Gratis"},
            format="json",
            **self.auth,
        )
        invalid = self.client.post(
            "/api/v1/etiquetas/",
            {},
            format="json",
            **self.auth,
        )

        self.assertEqual(denied.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        self.assertEqual(set(created.data), {"id", "nombre"})
        self.assertEqual(invalid.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIsInstance(invalid.data["nombre"], list)


class EventoReadAPITests(APITestCase):
    password = "EventoTest!Password2026"
    evento_fields = {
        "id",
        "titulo",
        "descripcion",
        "lugar",
        "categoria",
        "categoria_detalle",
        "etiquetas",
        "etiquetas_detalle",
        "organizador",
    }

    def setUp(self):
        self.ana = User.objects.create_user(
            username="ana_eventos",
            password=self.password,
        )
        self.beto = User.objects.create_user(
            username="beto_eventos",
            password=self.password,
        )
        self.categoria = Categoria.objects.create(nombre="Cultura")
        self.otra_categoria = Categoria.objects.create(nombre="Deportes")
        self.etiqueta_gratis = Etiqueta.objects.create(nombre="Gratis")
        self.etiqueta_aire_libre = Etiqueta.objects.create(nombre="Aire libre")

    def crear_evento(
        self,
        titulo="Evento de prueba",
        descripcion="Descripcion suficientemente larga para probar",
        lugar="Plaza central",
        organizador=None,
        categoria=None,
        etiquetas=(),
    ):
        evento = Evento.objects.create(
            titulo=titulo,
            descripcion=descripcion,
            lugar=lugar,
            organizador=organizador or self.ana,
            categoria=categoria,
        )
        evento.etiquetas.set(etiquetas)
        return evento

    def access_token(self, username):
        response = self.client.post(
            "/api/v1/auth/token/",
            {"username": username, "password": self.password},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        return response.data["access"]

    def test_event_list_has_paginated_contract_envelope_and_default_page_size(self):
        for index in range(8):
            self.crear_evento(titulo=f"Festival {index:02d}")

        response = self.client.get("/api/v1/eventos/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            set(response.data),
            {"count", "next", "previous", "results"},
        )
        self.assertEqual(response.data["count"], 8)
        self.assertEqual(len(response.data["results"]), 6)
        self.assertIn("page=2", response.data["next"])
        self.assertTrue(response.data["next"].startswith("http://testserver/"))
        self.assertIsNone(response.data["previous"])
        for evento in response.data["results"]:
            self.assertEqual(set(evento), self.evento_fields)

        second_page = self.client.get("/api/v1/eventos/?page=2")
        self.assertEqual(second_page.status_code, status.HTTP_200_OK)
        self.assertEqual(len(second_page.data["results"]), 2)
        self.assertIsNone(second_page.data["next"])
        self.assertIsInstance(second_page.data["previous"], str)
        self.assertTrue(second_page.data["previous"].startswith("http://testserver/"))

    def test_page_size_is_configurable_and_capped_and_missing_page_is_404(self):
        for index in range(55):
            self.crear_evento(titulo=f"Festival {index:02d}")

        custom_size = self.client.get("/api/v1/eventos/?page_size=3")
        capped_size = self.client.get("/api/v1/eventos/?page_size=1000")
        missing_page = self.client.get("/api/v1/eventos/?page=99")

        self.assertEqual(len(custom_size.data["results"]), 3)
        self.assertEqual(len(capped_size.data["results"]), 50)
        self.assertEqual(missing_page.status_code, status.HTTP_404_NOT_FOUND)
        self.assertIsInstance(missing_page.data["detail"], str)

    def test_search_is_case_insensitive_across_title_description_and_place(self):
        title_match = self.crear_evento(titulo="MarcaTituloQZ")
        description_match = self.crear_evento(
            titulo="Evento descripcion",
            descripcion="MarcaDescripcionQZ dentro del texto",
        )
        place_match = self.crear_evento(
            titulo="Evento lugar",
            lugar="MarcaLugarQZ",
        )

        for term, expected_id in (
            ("marcatituloqz", title_match.id),
            ("MARCAdescripcionqz", description_match.id),
            ("marcalugarqz", place_match.id),
        ):
            with self.subTest(term=term):
                response = self.client.get(
                    f"/api/v1/eventos/?search={term}"
                )
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                self.assertEqual(response.data["count"], 1)
                self.assertEqual(response.data["results"][0]["id"], expected_id)

    def test_category_filter_and_allowed_ordering(self):
        alfa = self.crear_evento(
            titulo="Alfa evento",
            categoria=self.categoria,
        )
        beta = self.crear_evento(
            titulo="Beta evento",
            categoria=self.categoria,
        )
        self.crear_evento(
            titulo="Zeta evento",
            categoria=self.otra_categoria,
        )

        by_category = self.client.get(
            f"/api/v1/eventos/?categoria={self.categoria.id}"
        )
        ignored_category = self.client.get(
            "/api/v1/eventos/?categoria=abc"
        )
        descending = self.client.get("/api/v1/eventos/?ordering=-titulo")
        by_id = self.client.get("/api/v1/eventos/?ordering=id&page_size=50")

        self.assertEqual(by_category.data["count"], 2)
        self.assertEqual(
            {event["id"] for event in by_category.data["results"]},
            {alfa.id, beta.id},
        )
        self.assertEqual(
            by_category.data["results"][0]["titulo"],
            "Alfa evento",
        )
        self.assertEqual(ignored_category.data["count"], 3)
        self.assertEqual(descending.data["results"][0]["titulo"], "Zeta evento")
        ids = [event["id"] for event in by_id.data["results"]]
        self.assertEqual(ids, sorted(ids))

    def test_mios_filters_only_for_authenticated_user(self):
        self.crear_evento(titulo="Ana uno", organizador=self.ana)
        self.crear_evento(titulo="Ana dos", organizador=self.ana)
        self.crear_evento(titulo="Beto uno", organizador=self.beto)
        ana_token = self.access_token("ana_eventos")
        beto_token = self.access_token("beto_eventos")

        public = self.client.get("/api/v1/eventos/?mios=1")
        ana_events = self.client.get(
            "/api/v1/eventos/?mios=1",
            HTTP_AUTHORIZATION=f"Bearer {ana_token}",
        )
        beto_events = self.client.get(
            "/api/v1/eventos/?mios=1",
            HTTP_AUTHORIZATION=f"Bearer {beto_token}",
        )

        self.assertEqual(public.data["count"], 3)
        self.assertEqual(ana_events.data["count"], 2)
        self.assertEqual(beto_events.data["count"], 1)

    def test_create_event_requires_token_and_uses_authenticated_organizer(self):
        body = {
            "titulo": "Evento nuevo",
            "descripcion": "Descripcion de prueba suficientemente larga",
            "lugar": "Centro cultural",
            "categoria": self.categoria.id,
            "etiquetas": [self.etiqueta_gratis.id],
            "organizador": self.beto.username,
        }
        denied = self.client.post(
            "/api/v1/eventos/",
            body,
            format="json",
        )
        created = self.client.post(
            "/api/v1/eventos/",
            body,
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {self.access_token('ana_eventos')}",
        )

        self.assertEqual(denied.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertIsInstance(denied.data["detail"], str)
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        self.assertEqual(set(created.data), self.evento_fields)
        self.assertEqual(created.data["organizador"], self.ana.username)
        self.assertEqual(created.data["categoria"], self.categoria.id)
        self.assertEqual(created.data["etiquetas"], [self.etiqueta_gratis.id])

    def test_create_event_without_optional_relations_returns_null_and_empty_lists(self):
        response = self.client.post(
            "/api/v1/eventos/",
            {
                "titulo": "Evento simple",
                "descripcion": "Descripcion larga para el evento",
                "lugar": "Plaza",
            },
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {self.access_token('ana_eventos')}",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIsNone(response.data["categoria"])
        self.assertIsNone(response.data["categoria_detalle"])
        self.assertEqual(response.data["etiquetas"], [])
        self.assertEqual(response.data["etiquetas_detalle"], [])

    def test_create_event_returns_field_errors_for_missing_and_short_values(self):
        token = self.access_token("ana_eventos")
        incomplete = self.client.post(
            "/api/v1/eventos/",
            {"titulo": "ab", "descripcion": "corta"},
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {token}",
        )
        short_after_trim = self.client.post(
            "/api/v1/eventos/",
            {
                "titulo": "  ab  ",
                "descripcion": "   corta   ",
                "lugar": "Plaza",
            },
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {token}",
        )

        self.assertEqual(incomplete.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIsInstance(incomplete.data["titulo"], list)
        self.assertIsInstance(incomplete.data["descripcion"], list)
        self.assertIsInstance(incomplete.data["lugar"], list)
        self.assertEqual(short_after_trim.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIsInstance(short_after_trim.data["titulo"], list)
        self.assertIsInstance(short_after_trim.data["descripcion"], list)

    def test_create_event_rejects_nonexistent_category_and_tag_ids(self):
        token = self.access_token("ana_eventos")
        category_response = self.client.post(
            "/api/v1/eventos/",
            {
                "titulo": "Evento válido",
                "descripcion": "Descripcion suficientemente larga",
                "lugar": "Plaza",
                "categoria": 987654321,
            },
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {token}",
        )
        tag_response = self.client.post(
            "/api/v1/eventos/",
            {
                "titulo": "Evento válido",
                "descripcion": "Descripcion suficientemente larga",
                "lugar": "Plaza",
                "etiquetas": [987654321],
            },
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {token}",
        )

        self.assertEqual(category_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIsInstance(category_response.data["categoria"], list)
        self.assertEqual(tag_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIsInstance(tag_response.data["etiquetas"], list)

    def test_owner_put_replaces_event_values_and_tags(self):
        evento = self.crear_evento(
            categoria=self.categoria,
            etiquetas=[self.etiqueta_gratis, self.etiqueta_aire_libre],
        )
        response = self.client.put(
            f"/api/v1/eventos/{evento.id}/",
            {
                "titulo": "Evento reemplazado",
                "descripcion": "Descripcion completa reemplazada",
                "lugar": "Centro cívico",
                "categoria": self.otra_categoria.id,
                "etiquetas": [self.etiqueta_gratis.id],
            },
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {self.access_token('ana_eventos')}",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(set(response.data), self.evento_fields)
        self.assertEqual(response.data["titulo"], "Evento reemplazado")
        self.assertEqual(response.data["categoria"], self.otra_categoria.id)
        self.assertEqual(response.data["etiquetas"], [self.etiqueta_gratis.id])
        self.assertEqual(response.data["organizador"], self.ana.username)

    def test_put_event_requires_all_mandatory_fields(self):
        evento = self.crear_evento()
        response = self.client.put(
            f"/api/v1/eventos/{evento.id}/",
            {"titulo": "Solo titulo"},
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {self.access_token('ana_eventos')}",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIsInstance(response.data["descripcion"], list)
        self.assertIsInstance(response.data["lugar"], list)

    def test_owner_patch_changes_only_sent_fields_and_rejects_invalid_title(self):
        evento = self.crear_evento(
            categoria=self.categoria,
            etiquetas=[self.etiqueta_gratis],
        )
        token = self.access_token("ana_eventos")
        patched = self.client.patch(
            f"/api/v1/eventos/{evento.id}/",
            {"lugar": "Teatro municipal"},
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {token}",
        )
        invalid = self.client.patch(
            f"/api/v1/eventos/{evento.id}/",
            {"titulo": "ab"},
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {token}",
        )

        self.assertEqual(patched.status_code, status.HTTP_200_OK)
        self.assertEqual(patched.data["lugar"], "Teatro municipal")
        self.assertEqual(patched.data["titulo"], evento.titulo)
        self.assertEqual(patched.data["categoria"], self.categoria.id)
        self.assertEqual(patched.data["etiquetas"], [self.etiqueta_gratis.id])
        self.assertEqual(invalid.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIsInstance(invalid.data["titulo"], list)

    def test_event_update_checks_authentication_existence_and_ownership_before_data(self):
        evento = self.crear_evento()
        without_token = self.client.put(
            "/api/v1/eventos/987654321/",
            {"titulo": "x"},
            format="json",
        )
        missing = self.client.put(
            "/api/v1/eventos/987654321/",
            {"titulo": "x"},
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {self.access_token('beto_eventos')}",
        )
        other_owner = self.client.put(
            f"/api/v1/eventos/{evento.id}/",
            {"titulo": "x"},
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {self.access_token('beto_eventos')}",
        )

        self.assertEqual(without_token.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(missing.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(other_owner.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIsInstance(other_owner.data["detail"], str)

    def test_event_delete_owner_returns_empty_204_and_then_404(self):
        evento = self.crear_evento()
        token = self.access_token("ana_eventos")

        deleted = self.client.delete(
            f"/api/v1/eventos/{evento.id}/",
            HTTP_AUTHORIZATION=f"Bearer {token}",
        )
        missing = self.client.get(f"/api/v1/eventos/{evento.id}/")

        self.assertEqual(deleted.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(deleted.content, b"")
        self.assertEqual(missing.status_code, status.HTTP_404_NOT_FOUND)

    def test_event_detail_includes_nested_relations_and_empty_values(self):
        populated = self.crear_evento(
            categoria=self.categoria,
            etiquetas=[self.etiqueta_gratis, self.etiqueta_aire_libre],
        )
        empty = self.crear_evento(titulo="Evento sin relaciones")

        detail = self.client.get(f"/api/v1/eventos/{populated.id}/")
        empty_detail = self.client.get(f"/api/v1/eventos/{empty.id}/")
        missing = self.client.get("/api/v1/eventos/987654321/")

        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        self.assertEqual(set(detail.data), self.evento_fields)
        self.assertEqual(detail.data["categoria"], self.categoria.id)
        self.assertEqual(
            detail.data["categoria_detalle"],
            {"id": self.categoria.id, "nombre": "Cultura"},
        )
        self.assertEqual(
            detail.data["etiquetas"],
            [item["id"] for item in detail.data["etiquetas_detalle"]],
        )
        self.assertEqual(detail.data["organizador"], self.ana.username)
        self.assertIsNone(empty_detail.data["categoria"])
        self.assertIsNone(empty_detail.data["categoria_detalle"])
        self.assertEqual(empty_detail.data["etiquetas"], [])
        self.assertEqual(empty_detail.data["etiquetas_detalle"], [])
        self.assertEqual(missing.status_code, status.HTTP_404_NOT_FOUND)
        self.assertIsInstance(missing.data["detail"], str)


class AuthenticationAPITests(APITestCase):
    password = "D1agStrong!Password"

    def register(self, username="ana_api"):
        return self.client.post(
            "/api/v1/auth/register/",
            {
                "username": username,
                "email": f"{username}@example.com",
                "password": self.password,
                "password2": self.password,
            },
            format="json",
        )

    def test_register_returns_only_public_user_fields_and_hashes_password(self):
        response = self.register()

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(set(response.data), {"id", "username", "email"})
        self.assertEqual(response.data["username"], "ana_api")
        user = User.objects.get(username="ana_api")
        self.assertNotEqual(user.password, self.password)
        self.assertTrue(user.check_password(self.password))

    def test_register_accepts_omitted_email(self):
        response = self.client.post(
            "/api/v1/auth/register/",
            {
                "username": "sin_correo",
                "password": self.password,
                "password2": self.password,
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["email"], "")

    def test_register_reports_duplicate_username(self):
        self.register()

        response = self.register()

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIsInstance(response.data["username"], list)

    def test_register_reports_password_mismatch_by_field(self):
        response = self.client.post(
            "/api/v1/auth/register/",
            {
                "username": "ana_api",
                "password": self.password,
                "password2": "Different!Password9",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIsInstance(response.data["password2"], list)

    def test_register_rejects_weak_password_by_field(self):
        response = self.client.post(
            "/api/v1/auth/register/",
            {
                "username": "ana_api",
                "password": "123",
                "password2": "123",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIsInstance(response.data["password"], list)

    def test_login_returns_access_and_refresh_with_contract_lifetimes(self):
        self.register()

        response = self.client.post(
            "/api/v1/auth/token/",
            {"username": "ana_api", "password": self.password},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(set(response.data), {"access", "refresh"})
        access = AccessToken(response.data["access"])
        refresh = RefreshToken(response.data["refresh"])
        self.assertEqual(
            access["exp"] - access["iat"],
            int(timedelta(minutes=30).total_seconds()),
        )
        self.assertEqual(
            refresh["exp"] - refresh["iat"],
            int(timedelta(days=1).total_seconds()),
        )
        self.assertEqual(api_settings.AUTH_HEADER_TYPES, ("Bearer",))

    def test_login_with_invalid_credentials_returns_401_detail(self):
        self.register()

        response = self.client.post(
            "/api/v1/auth/token/",
            {"username": "ana_api", "password": "wrong-password"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertIsInstance(response.data["detail"], str)

    def test_refresh_returns_only_access_and_access_authenticates_profile(self):
        self.register()
        login = self.client.post(
            "/api/v1/auth/token/",
            {"username": "ana_api", "password": self.password},
            format="json",
        )

        response = self.client.post(
            "/api/v1/auth/token/refresh/",
            {"refresh": login.data["refresh"]},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(set(response.data), {"access"})
        profile = self.client.get(
            "/api/v1/auth/profile/",
            HTTP_AUTHORIZATION=f"Bearer {response.data['access']}",
        )
        self.assertEqual(profile.status_code, status.HTTP_200_OK)
        self.assertEqual(set(profile.data), {"id", "username", "email"})
        self.assertEqual(profile.data["username"], "ana_api")

    def test_invalid_refresh_returns_401_detail(self):
        response = self.client.post(
            "/api/v1/auth/token/refresh/",
            {"refresh": "invalid.refresh.token"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertIsInstance(response.data["detail"], str)

    def test_expired_refresh_returns_401_detail(self):
        user = User.objects.create_user(username="ana_api", password=self.password)
        refresh = RefreshToken.for_user(user)
        refresh["exp"] = 1

        response = self.client.post(
            "/api/v1/auth/token/refresh/",
            {"refresh": str(refresh)},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertIsInstance(response.data["detail"], str)

    def test_profile_requires_valid_access_token(self):
        user = User.objects.create_user(username="ana_api", password=self.password)
        expired_access = AccessToken.for_user(user)
        expired_access["exp"] = 1

        without_token = self.client.get("/api/v1/auth/profile/")
        with_invalid_token = self.client.get(
            "/api/v1/auth/profile/",
            HTTP_AUTHORIZATION="Bearer invalid.access.token",
        )
        with_expired_token = self.client.get(
            "/api/v1/auth/profile/",
            HTTP_AUTHORIZATION=f"Bearer {expired_access}",
        )

        self.assertEqual(without_token.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertIsInstance(without_token.data["detail"], str)
        self.assertEqual(
            with_invalid_token.status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        self.assertIsInstance(with_invalid_token.data["detail"], str)
        self.assertEqual(
            with_expired_token.status_code,
            status.HTTP_401_UNAUTHORIZED,
        )
        self.assertIsInstance(with_expired_token.data["detail"], str)
