# Phase 12: Pulido (estados, móvil, auditoría)

## Objetivo
La app se siente terminada: estados de carga/vacío/error en todo el panel, responsive en móvil,
auditoría completa de acciones sensibles y checklist de operación básica. Lista para los primeros
emisores reales.

## Stack y contexto
- Panel React + Lambda + BD (`audit_logs`)
- Lo que debe existir antes: todas las fases anteriores

## Archivos a crear
| Archivo | Tipo | Descripción |
|---|---|---|
| `apps/admin/src/components/EmptyState.tsx` | nuevo | Componente reutilizable de estado vacío |
| `apps/admin/src/components/ErrorState.tsx` | nuevo | Componente reutilizable de error |
| `apps/admin/src/components/Loading.tsx` | nuevo | Skeleton/spinner consistente |
| `apps/api/src/lib/audit.ts` | nuevo | Helper para escribir `audit_logs` |
| `docs/runbooks/first-users.md` | nuevo | Checklist operativo para primeros emisores |

## Archivos a modificar
| Archivo | Cambio |
|---|---|
| Todas las páginas del panel | Aplicar loading/empty/error states consistentes |
| Layout y páginas clave | Responsive: que el panel sirva en móvil |
| `invoices-create.ts`, `onboarding-save.ts`, `stripe-webhook.ts`, etc. | Escribir `audit_logs` en acciones sensibles (timbrado, cambios fiscales, pagos) |

## Lógica clave
- `audit.ts` registra `action`, `resource_type`, `resource_id`, `user_id`, metadata.
- Acciones que SIEMPRE se auditan: timbrado, cancelación (futura), cambios de perfil fiscal, depósitos/consumos de crédito, pagos.
- Estados visuales unificados: ninguna pantalla truena con datos vacíos o error de red.
- Revisar que logs no impriman CSD, API keys, XML completo ni datos fiscales innecesarios.
- Crear checklist manual para alta de primer usuario, revisión de CSD, créditos iniciales y rollback.

## NO construir en esta fase
- Dashboards analíticos (ver `_exclusions.md`)
- Tema oscuro / personalización visual (post-MVP)

## Sanity checks
- [ ] Cada lista del panel tiene empty state, loading y manejo de error
- [ ] El panel se usa decentemente en pantalla de móvil
- [ ] Timbrar una factura deja un registro en `audit_logs`
- [ ] Consumo/reembolso de crédito deja auditoría o ledger suficiente para reconstrucción
- [ ] Un error de red en cualquier pantalla muestra mensaje, no pantalla en blanco
- [ ] No hay secretos ni datos fiscales sensibles en logs locales/deploy
- [ ] `npm run build` limpio en todo el monorepo
- [ ] Recorrido completo del MVP de punta a punta sin crashes

## Dependencias
Todas las fases anteriores.

## Tiempo estimado
~3-4 horas de Claude Code
