-- 007_onboarding_extractions.sql
-- Permite registrar la extracción de una CSF antes de crear el perfil fiscal.
-- Las extracciones de clientes siguen requiriendo un client_id.

ALTER TABLE constancia_extractions
  DROP CONSTRAINT constancia_extractions_target_match;

ALTER TABLE constancia_extractions
  ADD CONSTRAINT constancia_extractions_target_match CHECK (
    (
      target_type = 'fiscal_profile'
      AND client_id IS NULL
    )
    OR
    (
      target_type = 'client'
      AND client_id IS NOT NULL
      AND user_fiscal_profile_id IS NULL
    )
  );