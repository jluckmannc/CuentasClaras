import json
from django.shortcuts import render
from django.http import HttpResponse, JsonResponse
from django.views.decorators.csrf import csrf_exempt, ensure_csrf_cookie

from . import services
from .calculators import RepartoInvalido
from .validators import PayloadInvalido


def home(request):
    return render(request, 'static_pages/home.html')

# La cookie CSRF la usa el paso 4 para pedir el PDF.
@ensure_csrf_cookie
def wizard(request):
    return render(request, 'balances/wizard.html')


@csrf_exempt
def procesar_gastos(request):
    """Recibe gastos, personas (cupos) y montos máximos; responde quién le paga a quién."""
    if request.method != 'POST':
        return JsonResponse({"error": "Método no permitido"}, status=405)

    datos, error = _leer_json(request)
    if error:
        return error

    try:
        return JsonResponse(services.procesar_gastos(datos))
    except (PayloadInvalido, RepartoInvalido) as error:
        return JsonResponse({"error": str(error)}, status=400)


def _leer_json(request):
    try:
        return json.loads(request.body), None
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None, JsonResponse({"error": "Datos JSON inválidos"}, status=400)


def exportar_pdf(request):
    """Mismo payload que /procesar-gastos/; responde el resumen de pagos en PDF."""
    if request.method != 'POST':
        return JsonResponse({"error": "Método no permitido"}, status=405)

    datos, error = _leer_json(request)
    if error:
        return error

    try:
        contenido, nombre = services.generar_pdf(datos)
    except (PayloadInvalido, RepartoInvalido) as error:
        return JsonResponse({"error": str(error)}, status=400)

    respuesta = HttpResponse(contenido, content_type='application/pdf')
    respuesta['Content-Disposition'] = f'attachment; filename="{nombre}"'
    return respuesta


def about(request):
    return render(request, 'static_pages/about.html')
