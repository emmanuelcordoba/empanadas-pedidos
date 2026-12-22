CREATE TYPE "public"."purchase_order_status" AS ENUM('pendiente', 'recibido', 'cancelado');--> statement-breakpoint
CREATE TABLE "purchase_order_items" (
	"purchase_order_id" integer NOT NULL,
	"variety" text NOT NULL,
	"quantity" integer NOT NULL,
	"received_quantity" integer,
	"price_per_dozen" integer NOT NULL,
	CONSTRAINT "purchase_order_items_purchase_order_id_variety_pk" PRIMARY KEY("purchase_order_id","variety")
);
--> statement-breakpoint
CREATE TABLE "purchase_orders" (
	"id" serial PRIMARY KEY NOT NULL,
	"status" "purchase_order_status" DEFAULT 'pendiente' NOT NULL,
	"expected_at" text,
	"note" text,
	"created_by" integer,
	"received_by" integer,
	"received_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "stock_movements" ADD COLUMN "purchase_order_id" integer;--> statement-breakpoint
ALTER TABLE "purchase_order_items" ADD CONSTRAINT "purchase_order_items_purchase_order_id_purchase_orders_id_fk" FOREIGN KEY ("purchase_order_id") REFERENCES "public"."purchase_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_received_by_users_id_fk" FOREIGN KEY ("received_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "purchase_orders_status_index" ON "purchase_orders" USING btree ("status");--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_purchase_order_id_purchase_orders_id_fk" FOREIGN KEY ("purchase_order_id") REFERENCES "public"."purchase_orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "stock_movements_purchase_order_id_index" ON "stock_movements" USING btree ("purchase_order_id");