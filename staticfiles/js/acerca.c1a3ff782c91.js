// acerca.js
// Página "Sobre el proyecto": los capítulos de la historia aparecen al bajar y
// la línea que los une se llena con el scroll (ver aparecer.js).
import { revelarAlBajar, llenarLinea } from "./aparecer.25afad52608f.js";

llenarLinea(document.getElementById('acerca-linea'));
revelarAlBajar();
