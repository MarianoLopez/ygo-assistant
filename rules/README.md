# Rulings (un archivo .md por concepto)

`npm run db:build` carga estos archivos en la tabla `concepts` de la base. Editarlos no requiere tocar código (RDOC-02).

## Formato

```
---
id: identificador-unico
titulo: Nombre del concepto
activacion: <condición, ver abajo>
orden: 10                      # orden de aparición en el prompt
fuente: de dónde sale (Konami, Yugipedia, Fandom o propia)
url: https://...               # opcional
fecha: 2026-12-04
licencia: condiciones de reuso y atribución
estado: borrador               # borrador | revisado
version: 1
---
Cuerpo: la regla en español, con los términos del juego en inglés.
```

## Estado

- Todo lo importado entra como `borrador` (RC-06). Un borrador NO se usa en el prompt salvo que se active "Incluir borradores" en la app.
- Para pasar un concepto a `revisado`, verificalo contra una fuente verificable (Konami o Yugipedia, RC-01), anotá la fuente en `fuente`/`url`, subí `version` y cambiá `estado`.
- Como el repositorio es público, cada fuente debe registrar su licencia (RC-07). Ante la duda, resumí con palabras propias y enlazá el original.
- Los comentarios `<!-- ... -->` son notas para quien edita y no llegan al prompt.

## Campo `activacion`

Una o más condiciones separadas por `|` (basta con que se cumpla una):

| Condición | Se cumple cuando |
| --- | --- |
| `always` | siempre |
| `links>=N` | hay N o más chain links |
| `triggers>=N` | hay N o más Trigger Effects entre los links |
| `monster` / `spelltrap` | participa un monstruo / una Spell o Trap |
| `activated_effect` | hay algún efecto activado |
| `trigger_optional` | algún link es un Trigger Effect opcional |
| `trigger_when` | algún link es un Trigger Effect opcional cuyo texto usado dice «when» (el que puede perder el timing) |
| `cost` | algún link pagó un costo (cartas o texto libre) o su efecto elegido indica uno; fuera de la cadena, algún efecto de las cartas indica un costo |
| `used_effects` | el usuario anotó efectos ya usados este turno |
| `phase=damage_step` | la fase es Battle Phase, Damage Step |
| `text:<texto>` | el texto de alguna carta contiene `<texto>` (sin distinguir mayúsculas) |
| `used_text:<texto>` | el texto de algún efecto usado en la cadena contiene `<texto>`; si el link no tiene efecto elegido, se mira la carta entera. Fuera de la cadena, igual que `text:` |

Preferí `used_text:` cuando el concepto depende del efecto que se usó y no de otro efecto de la misma carta: así el prompt no carga rulings que no vienen al caso.
