"""
Almacenamiento de archivos estáticos para producción (Render).

Se usa solo en la configuración de la rama `production`:

    STATICFILES_STORAGE = 'cuentasclaras.almacenamiento.EstaticosVersionados'

Por qué: el wizard es un conjunto de módulos ES (`main.js` importa
`./wizard.js`, que importa `./stateManager.js`, etc.). El almacenamiento de
whitenoise le pone un código de versión al nombre de cada archivo
(main.5ab5bfd88087.js), pero no cambiaba las rutas *dentro* de los `import`.
Así, tras una publicación, el navegador podía mezclar un `main.js` nuevo con
módulos antiguos que tenía en caché (hasta 60 s) y la página fallaba con
"does not provide an export named ...".

Con `support_js_module_import_aggregation` (Django 4.2) los `import` también
apuntan a la versión exacta (./wizard.8b648cdd29d4.js). Cada publicación usa
nombres nuevos, nunca se mezclan versiones y whitenoise puede guardarlos en
caché para siempre.
"""

from whitenoise.storage import CompressedManifestStaticFilesStorage


class EstaticosVersionados(CompressedManifestStaticFilesStorage):
    support_js_module_import_aggregation = True
    # Cada módulo depende de las versiones de los que importa (main -> pasos ->
    # autoguardado -> wizard -> ui -> animaciones): hacen falta varias pasadas.
    max_post_process_passes = 10
