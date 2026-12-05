---
id: damage-step
titulo: Damage Step
activacion: phase=damage_step
orden: 110
fuente: Resumen propio a partir de yugioh_rules_llm_reference.md (material del usuario, sin fuente ni licencia) y de las correcciones de la spec
url:
fecha: 2026-12-04
licencia: sin especificar (material aportado por el usuario); resumido con palabras propias, sin copiar el original
estado: borrador
version: 1
---
- Sub-pasos: (1) Start of the Damage Step; (2) Before Damage Calculation: el monstruo atacado boca abajo se voltea, pero sus Flip Effects todavía no se activan; (3) During Damage Calculation: se calcula y aplica el daño, y se determina qué monstruos quedan "destruidos por batalla" (siguen en el campo); (4) After Damage Calculation: se activan los Flip Effects y efectos que dependen del daño o del volteo; (5) End of the Damage Step: los monstruos destruidos por batalla van al GY y se activan los efectos que dependen de eso.
- Solo pueden activarse en el Damage Step: Counter Traps; efectos obligatorios; efectos rápidos que modifican directamente ATK/DEF (hasta Before Damage Calculation); efectos rápidos que niegan la activación de otra carta; y efectos cuyo texto dice que se activan en el Damage Step o al recibir daño o ser destruido en batalla.
- Un efecto que solo niega el efecto (no la activación) no puede activarse en el Damage Step, salvo que su texto lo permita.
