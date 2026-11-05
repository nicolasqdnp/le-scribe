CREATE TABLE prospects_pasteurs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  nom TEXT,
  prenom TEXT,
  eglise TEXT NOT NULL,
  ville TEXT,
  departement TEXT,
  denomination TEXT, -- évangélique, baptiste, pentecôtiste, réformée, catholique...
  site_web TEXT,
  telephone TEXT,
  adresse TEXT,
  source TEXT NOT NULL, -- cnef, google_places, hunter, manuel
  statut TEXT NOT NULL DEFAULT 'nouveau', -- nouveau, envoyé, répondu, converti, désabonné
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_prospects_statut ON prospects_pasteurs(statut);
CREATE INDEX idx_prospects_denomination ON prospects_pasteurs(denomination);
CREATE INDEX idx_prospects_ville ON prospects_pasteurs(ville);

-- Mise à jour auto de updated_at
CREATE OR REPLACE FUNCTION update_prospects_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_prospects_updated_at
  BEFORE UPDATE ON prospects_pasteurs
  FOR EACH ROW EXECUTE FUNCTION update_prospects_updated_at();
