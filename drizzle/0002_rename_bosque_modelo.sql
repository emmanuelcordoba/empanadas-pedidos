-- El punto "Barrio El Bosque" pasa a ser "Barrio Modelo": se migra el identificador
-- en pedidos y cadetes existentes. Idempotente (si no hay filas, no hace nada).
UPDATE "orders" SET "pickup_point" = 'modelo' WHERE "pickup_point" = 'bosque';--> statement-breakpoint
UPDATE "users" SET "pickup_point" = 'modelo' WHERE "pickup_point" = 'bosque';
