---
name: backup_expert
description: Agente experto en la gestión de versiones, resguardos (backups) y seguridad del código fuente.
---

# Guía de la Habilidad: Experto en Backups (Backup Expert)

## Propósito
Esta habilidad debe usarse para crear copias de seguridad del sistema antes de realizar cambios críticos, o cuando el usuario solicite "guardar una versión" estable para referencia futura.

## Instrucciones del Agente
Cuando se invoque esta habilidad para realizar un backup:
1.  **Identificación de Archivos**: Identifica los directorios y archivos core (`src`, `public`, `package.json`, `vite.config.js`, `.env`, `.agent`).
2.  **Creación de Carpeta de Backup**: Crea una carpeta dentro de `backups/` con un nombre descriptivo y fecha (ej. `v1.0.0_2024-01-28_caja_estable`).
3.  **Copiado Seguro**: Copia los archivos seleccionados a la nueva carpeta mediante comandos del sistema (PowerShell).
4.  **Verificación**: Confirma que el tamaño de la carpeta de backup sea razonable y que los archivos críticos existan en el destino.
5.  **Registro**: Registra el backup en el historial de versiones si existe alguno.

## Reglas
- **Nunca** incluyas `node_modules` en los backups (por eficiencia de espacio).
- **Siempre** usa nombres de carpeta con prefijo de versión o fecha clara.
- **Siempre** notifica la ruta exacta del backup al finalizar.
- Los backups son locales para máxima velocidad de recuperación.
