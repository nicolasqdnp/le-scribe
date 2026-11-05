-- Colonnes ajoutées au code mais manquantes en base
alter table orders add column if not exists shipping_phone      text;
alter table orders add column if not exists sendcloud_parcel_id text;
alter table orders add column if not exists size                text;
alter table orders add column if not exists promo_code          text;

-- Élargir le CHECK product pour supporter tshirt et audio (migration 009)
alter table orders drop constraint if exists orders_product_check;
alter table orders add constraint orders_product_check
  check (product in ('epub', 'physique', 'livre', 'pack3', 'pack10', 'tshirt', 'audio'));
