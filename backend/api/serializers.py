from django.contrib.auth import get_user_model, password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from .models import Categoria, Etiqueta, Evento

User = get_user_model()


class CategoriaSerializer(serializers.ModelSerializer):
    class Meta:
        model = Categoria
        fields = ["id", "nombre"]


class EtiquetaSerializer(serializers.ModelSerializer):
    class Meta:
        model = Etiqueta
        fields = ["id", "nombre"]


class EventoSerializer(serializers.ModelSerializer):
    categoria = serializers.PrimaryKeyRelatedField(read_only=True)
    categoria_detalle = CategoriaSerializer(source="categoria", read_only=True)
    etiquetas = serializers.PrimaryKeyRelatedField(many=True, read_only=True)
    etiquetas_detalle = EtiquetaSerializer(
        source="etiquetas",
        many=True,
        read_only=True,
    )
    organizador = serializers.CharField(
        source="organizador.username",
        read_only=True,
    )

    class Meta:
        model = Evento
        fields = [
            "id",
            "titulo",
            "descripcion",
            "lugar",
            "categoria",
            "categoria_detalle",
            "etiquetas",
            "etiquetas_detalle",
            "organizador",
        ]


class EventoCreateSerializer(serializers.ModelSerializer):
    titulo = serializers.CharField(min_length=3, max_length=200)
    descripcion = serializers.CharField(min_length=10)
    lugar = serializers.CharField(min_length=1, max_length=150)
    categoria = serializers.PrimaryKeyRelatedField(
        queryset=Categoria.objects.all(),
        required=False,
        allow_null=True,
    )
    etiquetas = serializers.PrimaryKeyRelatedField(
        queryset=Etiqueta.objects.all(),
        many=True,
        required=False,
    )

    class Meta:
        model = Evento
        fields = [
            "titulo",
            "descripcion",
            "lugar",
            "categoria",
            "etiquetas",
        ]

    def create(self, validated_data):
        etiquetas = validated_data.pop("etiquetas", [])
        evento = Evento.objects.create(**validated_data)
        evento.etiquetas.set(etiquetas)
        return evento


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "username", "email"]


class RegisterSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(required=False, allow_blank=True)
    password = serializers.CharField(write_only=True)
    password2 = serializers.CharField(write_only=True)

    class Meta:
        model = User
        fields = ["id", "username", "email", "password", "password2"]
        read_only_fields = ["id"]

    def validate_password(self, value):
        try:
            password_validation.validate_password(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages) from exc
        return value

    def validate(self, attrs):
        password = attrs.get("password")
        password2 = attrs.get("password2")
        if password is not None and password2 is not None and password != password2:
            raise serializers.ValidationError(
                {"password2": ["Las contraseñas no coinciden."]}
            )
        return attrs

    def create(self, validated_data):
        validated_data.pop("password2")
        password = validated_data.pop("password")
        return User.objects.create_user(password=password, **validated_data)
