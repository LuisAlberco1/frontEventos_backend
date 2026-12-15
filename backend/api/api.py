"""API views and endpoint logic."""

from django.db.models import Q
from rest_framework import generics, mixins, status, viewsets
from rest_framework.permissions import (
    AllowAny,
    IsAuthenticated,
    IsAuthenticatedOrReadOnly,
)
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response

from .models import Categoria, Etiqueta, Evento
from .permissions import IsEventoOrganizadorOrReadOnly
from .serializers import (
    CategoriaSerializer,
    EtiquetaSerializer,
    EventoCreateSerializer,
    EventoSerializer,
    RegisterSerializer,
    UserSerializer,
)


class CategoriaViewSet(viewsets.ModelViewSet):
    queryset = Categoria.objects.all()
    serializer_class = CategoriaSerializer
    permission_classes = [IsAuthenticatedOrReadOnly]

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance.eventos.exists():
            return Response(
                {"detail": "La categoría tiene eventos asociados."},
                status=status.HTTP_409_CONFLICT,
            )
        self.perform_destroy(instance)
        return Response(status=status.HTTP_204_NO_CONTENT)


class EtiquetaViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    viewsets.GenericViewSet,
):
    queryset = Etiqueta.objects.all()
    serializer_class = EtiquetaSerializer
    permission_classes = [IsAuthenticatedOrReadOnly]


class EventoPagination(PageNumberPagination):
    page_size = 6
    page_size_query_param = "page_size"
    max_page_size = 50


class EventoViewSet(viewsets.ModelViewSet):
    queryset = Evento.objects.select_related(
        "categoria",
        "organizador",
    ).prefetch_related("etiquetas")
    permission_classes = [
        IsAuthenticatedOrReadOnly,
        IsEventoOrganizadorOrReadOnly,
    ]
    pagination_class = EventoPagination

    def get_serializer_class(self):
        if self.action in {"create", "update", "partial_update"}:
            return EventoCreateSerializer
        return EventoSerializer

    def get_queryset(self):
        queryset = Evento.objects.select_related(
            "categoria",
            "organizador",
        ).prefetch_related("etiquetas")

        search = self.request.query_params.get("search", "")
        if search:
            queryset = queryset.filter(
                Q(titulo__icontains=search)
                | Q(descripcion__icontains=search)
                | Q(lugar__icontains=search)
            )

        category = self.request.query_params.get("categoria")
        if category is not None:
            try:
                category_id = int(category)
            except ValueError:
                pass
            else:
                queryset = queryset.filter(categoria_id=category_id)

        if (
            self.request.query_params.get("mios") == "1"
            and self.request.user.is_authenticated
        ):
            queryset = queryset.filter(organizador=self.request.user)

        ordering = self.request.query_params.get("ordering", "titulo")
        if ordering not in {"titulo", "-titulo", "id", "-id"}:
            ordering = "titulo"
        return queryset.order_by(ordering, "id")

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        evento = serializer.save(organizador=request.user)
        return Response(
            EventoSerializer(evento, context=self.get_serializer_context()).data,
            status=status.HTTP_201_CREATED,
        )

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = self.get_serializer(
            instance,
            data=request.data,
            partial=partial,
        )
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)
        if getattr(instance, "_prefetched_objects_cache", None) is not None:
            instance._prefetched_objects_cache = {}
        return Response(
            EventoSerializer(
                instance,
                context=self.get_serializer_context(),
            ).data
        )


class RegisterView(generics.CreateAPIView):
    serializer_class = RegisterSerializer
    authentication_classes = []
    permission_classes = [AllowAny]

class ProfileView(generics.RetrieveAPIView):
    serializer_class = UserSerializer
    permission_classes = [IsAuthenticated]

    def get_object(self):
        return self.request.user
