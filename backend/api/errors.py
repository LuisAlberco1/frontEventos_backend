from django.http import JsonResponse


def bad_request(request, exception=None):
    return JsonResponse({"detail": "Solicitud inválida."}, status=400)


def permission_denied(request, exception=None):
    return JsonResponse({"detail": "Permiso denegado."}, status=403)


def page_not_found(request, exception=None):
    return JsonResponse({"detail": "Recurso no encontrado."}, status=404)


def server_error(request):
    return JsonResponse({"detail": "Error interno del servidor."}, status=500)
