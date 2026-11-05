-- Ajouter 'tshirt' et 'audio' aux produits autorisés dans orders
alter table orders drop constraint if exists orders_product_check;
alter table orders add constraint orders_product_check
  check (product in ('epub', 'physique', 'livre', 'pack3', 'pack10', 'tshirt', 'audio'));
