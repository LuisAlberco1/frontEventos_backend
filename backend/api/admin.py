from django.contrib import admin

from .models import Categoria, Etiqueta

admin.site.register([Categoria, Etiqueta])
