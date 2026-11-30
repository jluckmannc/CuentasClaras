# Reparto - propuesta final de interaccion

## Objetivo

Definir como deberia funcionar el paso **Reparto** antes de seguir iterando sobre la interfaz.

La meta es que esta pantalla se sienta:

- simple por defecto;
- potente solo cuando hace falta;
- clara para usuarios no tecnicos;
- coherente con el tono liviano de `Gastos`.

---

## 1. Cambio de enfoque

`Reparto` no deberia sentirse como una tabla para editar a todos.

Deberia sentirse como una pantalla para **declarar excepciones** al reparto base.

La idea correcta es esta:

> "El reparto ya esta listo. Si alguien debe asumir mas, menos o tiene un tope, aqui puedes hacer esa excepcion."

Eso cambia completamente la UX.

---

## 2. Que debe resolver este paso

Este paso debe permitir:

- seguir sin tocar nada;
- abrir un modo avanzado si hace falta;
- elegir a quien ajustar;
- marcar cambios pendientes;
- confirmar esos cambios antes del resultado final.

No deberia obligar al usuario a revisar una lista completa si solo quiere modificar 1 o 2 personas.

---

## 3. Problemas que debemos evitar

### 3.1. Sensacion de planilla

Si mostramos demasiadas filas editables desde el inicio, la pantalla se vuelve administrativa.

### 3.2. Saltos bruscos

Si una persona desaparece de su lugar apenas se ajusta, la UX se siente insegura.

### 3.3. Botones perdidos

Si la accion importante depende del scroll, el usuario se desorienta.

### 3.4. Doble backend

No conviene duplicar en JS la logica exacta que luego vivira en Python.

Por eso:

- el frontend puede mostrar estados;
- pero el recálculo oficial debe seguir viviendo en Python.

---

## 4. Principio rector

La experiencia ideal no es:

`Entro -> abro una tabla -> edito filas`

La experiencia ideal es:

`Entro -> confirmo el reparto base -> si hace falta, hago una excepcion puntual`

La pieza central del modo abierto no es la lista.

La pieza central del modo abierto es:

> **la persona que estoy ajustando ahora**

---

## 5. Estado inicial

El estado inicial debe sentirse como una confirmacion serena.

### Estructura

- titulo: `Reparto`
- subtitulo breve: `Se calcula automaticamente segun los gastos registrados.`
- chips:
  - `3 gastos`
  - `11 personas`
- total
- CTA principal: `Continuar`
- CTA secundaria: `Cambiar reparto`

### Intencion UX

Transmitir:

- "esto ya esta listo";
- "no necesitas tocar nada para seguir";
- "si quieres intervenir, existe una capa avanzada clara".

---

## 6. Estado abierto

Al abrir `Cambiar reparto`, la tarjeta no deberia transformarse en una tabla enorme.

Deberia desplegar una segunda capa enfocada.

### Orden general

1. Encabezado breve del modo avanzado
2. Zona de acceso para elegir a quien ajustar
3. Persona en foco
4. Excepciones activas
5. Resto del grupo
6. Barra flotante para confirmar cambios

---

## 7. Zona de acceso

Esta zona no es el centro de la pantalla.

Es solo la puerta de entrada al ajuste.

### Estructura recomendada

- buscador: `Buscar participante`
- atajos visuales de 4 personas
- accion secundaria: `Ver todos`

Ejemplo conceptual:

`[ Buscar participante ]`

`Camila  Esteban  Rocio  Damian   [Ver todos]`

### Logica

- el buscador es la entrada principal;
- los 4 nombres visibles son atajos;
- `Ver todos` abre el resto del grupo si hace falta.

---

## 8. Persona en foco

Esta es la pieza principal del modo abierto.

Cuando el usuario elige a alguien, esa persona aparece en un bloque claro y protagonista.

### Estructura recomendada

- nombre visible
- monto actual visible
- controles de peso
- tope maximo
- opcion de limpiar esa excepcion

Ejemplo conceptual:

`Ajustando a Camila`

`Actualmente figura con $2.810`

`Peso`

`[ 0.5x ] [ 1x ] [ 2x ] [ Otro ]`

`Tope maximo`

`[            ]`

`[ Quitar ajuste ]`

### Regla UX importante

Solo una persona deberia estar en foco a la vez.

Eso hace que:

- el usuario sepa donde mirar;
- la pantalla no parezca una tabla editable;
- el modo avanzado tenga un centro visual claro.

---

## 9. Como mostrar un cambio pendiente

Aqui esta la decision clave.

No deberiamos recalcular los montos exactos en frontend si esa logica oficial la llevara Python.

Entonces, cuando el usuario hace un cambio:

- el monto visible sigue siendo el actual;
- la persona queda marcada como `Pendiente`;
- se muestra el resumen del cambio hecho;
- aparece la accion global para confirmar.

### Señales visuales recomendadas

- fondo coral muy suave;
- pill pequena: `Pendiente`;
- resumen corto del ajuste:
  - `Peso 2x`
  - `Tope $8.000`

### Lo que no debe pasar

- no debe moverse de lugar;
- no debe desaparecer;
- no debe fingir un monto nuevo no confirmado.

---

## 10. Excepciones activas

Esta seccion existe, pero ya no es el centro.

Sirve como resumen de personas modificadas.

### Estructura recomendada

Cada fila deberia mostrar:

- nombre
- resumen corto de la excepcion
- boton `Editar`

Ejemplo:

`Camila      Peso 2x            [Editar]`

`Rocio       Tope $8.000        [Editar]`

### Regla

Debe ser breve y liviana.

No debe transformarse en otro editor paralelo.

---

## 11. Resto del grupo

No conviene mostrar una lista larga por defecto.

### Estructura recomendada

- si hay muchas personas:
  - `7 personas siguen igual`
  - `Ver personas`

- si hay pocas:
  - mostrar 4
  - y luego `Ver todos`

### Intencion UX

Mantener visibilidad sin ensuciar.

---

## 12. Aplicar cambios

La confirmacion de cambios no deberia estar perdida en la lista.

Tampoco deberia ser un boton flotante sin contexto.

### Solucion elegida

Una **barra flotante contextual**.

### Contenido recomendado

- `1 cambio pendiente`
- `Aplicar cambios`

O:

- `3 cambios pendientes`
- `Aplicar cambios`

### Comportamiento

- aparece solo cuando hay cambios pendientes;
- desaparece cuando se aplican o se revierten;
- siempre se mantiene en la misma posicion de pantalla.

### Posicion sugerida

Desktop:

- abajo centrada o abajo derecha;
- por encima del contenido;
- sin tocar el footer.

Movil:

- abajo fija;
- comoda para el pulgar;
- respetando area segura.

### Por que esta solucion es buena

- no depende del scroll;
- no se pierde;
- deja claro que falta confirmar algo;
- reduce ansiedad.

---

## 13. Animacion de la barra flotante

La barra no deberia aparecer como toast ni como alerta.

Deberia sentirse como una capa temporal importante.

### Entrada

- nace un poco mas abajo;
- entra con inclinacion muy sutil;
- sube mientras gana opacidad;
- se acomoda en su posicion final.

Sensacion buscada:

- "aparecio una herramienta importante";
- "flota por encima del contenido".

### Salida

- baja un poco;
- pierde opacidad;
- se inclina apenas hacia dentro;
- desaparece limpio.

### Criterio

La animacion debe ser:

- corta;
- sobria;
- con una leve sensacion 3D;
- nada efectista.

---

## 14. Que pasa con Continuar

`Continuar` no deberia quedarse como un boton muerto.

### Comportamiento recomendado

Si no hay cambios pendientes:

- avanza normal.

Si hay cambios pendientes:

- el usuario puede apretar `Continuar`;
- no avanza;
- la barra flotante hace pulse;
- aparece un mensaje minimo:
  - `Primero aplica los cambios.`

### Intencion UX

No castigar.

Guiar.

---

## 15. Integracion futura con Python

La fuente de verdad debe seguir siendo Python.

### Frontend

- guarda cambios temporales;
- marca estado pendiente;
- mueve el foco visual;
- guia al usuario.

### Python

- recalcula oficialmente cuando el usuario confirma;
- luego actualiza montos y reparto real.

### Beneficio

- no mantenemos dos algoritmos delicados en paralelo;
- no nos obligamos a sincronizar dos "backends";
- la app sigue siendo mantenible.

---

## 16. Direccion visual final

La pantalla completa deberia sentirse asi:

- cerrada: serena, clara, casi de confirmacion;
- abierta: enfocada, no tecnica;
- persona en foco: protagonista;
- excepciones activas: resumen secundario;
- barra flotante: confirmacion global.

---

## 17. Implementacion recomendada

### Prioridad 1

Cambiar la mentalidad de lista editable a persona en foco.

### Prioridad 2

Mover la confirmacion a una barra flotante contextual.

### Prioridad 3

Mostrar cambios pendientes sin recalcular montos oficiales aun.

### Prioridad 4

Mantener `Continuar` como accion guiada, no muerta.

---

## 18. Conclusion

La mejor direccion para `Reparto` es esta:

- simple por defecto;
- avanzada solo si hace falta;
- centrada en excepciones;
- con una persona en foco;
- con cambios pendientes claros;
- con confirmacion global flotante;
- y con Python como fuente oficial del recalculo.

Si esto se implementa bien, `Reparto` puede dejar de sentirse como el paso mas fragil de la app y pasar a ser una de sus mejores decisiones de producto.
