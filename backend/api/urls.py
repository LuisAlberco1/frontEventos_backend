from django.urls import include, path
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from . import api

router = DefaultRouter()
router.register("categorias", api.CategoriaViewSet, basename="categoria")
router.register("etiquetas", api.EtiquetaViewSet, basename="etiqueta")
router.register("eventos", api.EventoViewSet, basename="evento")

urlpatterns = [
    path("", include(router.urls)),
    path("auth/register/", api.RegisterView.as_view(), name="auth-register"),
    path("auth/token/", TokenObtainPairView.as_view(), name="auth-token"),
    path(
        "auth/token/refresh/",
        TokenRefreshView.as_view(),
        name="auth-token-refresh",
    ),
    path("auth/profile/", api.ProfileView.as_view(), name="auth-profile"),
]
