---
name: creador_de_habilidades
description: Agente experto capaz de crear nuevas Skills (habilidades) para el workspace siguiendo estándares de calidad.
---

# Creador de Habilidades (Skills)

Utiliza esta habilidad cuando el usuario te pida "crear una nueva habilidad", "enseñarte a hacer algo nuevo" o "definir un workflow recurrente".

## Pasos para crear una Skill

### 1. Definición y Nombre
1.  Analiza qué tarea quiere automatizar el usuario.
2.  Define un nombre corto y descriptivo en formato `snake_case` (ej. `auditor_de_seguridad`, `generador_de_componentes`).
3.  Este nombre será el nombre de la carpeta: `.agent/skills/<nombre_skill>`.

### 2. Estructura de Archivos
Debes crear la siguiente estructura de archivos usando la herramienta `write_to_file`:

*   **Ruta Principal**: `.agent/skills/<nombre_skill>/`
*   **Archivo Obligatorio**: `SKILL.md`

### 3. Contenido del SKILL.md
El archivo `SKILL.md` es el cerebro de la habilidad. Debe seguir este formato exacto:

````markdown
---
name: <nombre_skill>
description: <descripción corta de 1 linea>
---

# Guía de la Habilidad: <Nombre Legible>

## Propósito
Describe brevemente qué logra esta habilidad y cuándo debe usarse.

## Instrucciones del Agente
Define paso a paso qué debe hacer la IA cuando esta habilidad es invocada.
1. Paso 1...
2. Paso 2...

## Reglas
- Regla 1 (ej. "Siempre responde en español")
- Regla 2 (ej. "Verifica antes de escribir")
````

### 4. Ejecución
1.  Crea el directorio y el archivo `SKILL.md`.
2.  Si la habilidad es compleja, puedes crear carpetas adicionales como `templates/` o `scripts/` dentro de la carpeta de la skill.
3.  **IMPORTANTE**: Todo el contenido del `SKILL.md` debe estar en **ESPAÑOL** (según solicitud del usuario).

## Ejemplo de Uso
Si el usuario dice "Crea una habilidad para revisar ortografía", tú:
1.  Nombras la skill: `revisor_ortografia`.
2.  Creas `.agent/skills/revisor_ortografia/SKILL.md`.
3.  Redactas instrucciones promoviendo el uso de diccionarios y reglas gramaticales en español.
