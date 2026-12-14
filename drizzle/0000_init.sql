CREATE TYPE "public"."fulfillment" AS ENUM('retiro', 'delivery');--> statement-breakpoint
CREATE TYPE "public"."order_status" AS ENUM('a_cotizar', 'esperando_sena', 'confirmado', 'entregado', 'cancelado');--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('transferencia', 'efectivo');--> statement-breakpoint
CREATE TABLE "order_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"order_id" integer NOT NULL,
	"from_status" "order_status",
	"to_status" "order_status" NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "order_items" (
	"order_id" integer NOT NULL,
	"variety" text NOT NULL,
	"quantity" integer NOT NULL,
	CONSTRAINT "order_items_order_id_variety_pk" PRIMARY KEY("order_id","variety")
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" serial PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"status" "order_status" NOT NULL,
	"customer_name" text NOT NULL,
	"phone" text NOT NULL,
	"pickup_point" text NOT NULL,
	"fulfillment" "fulfillment" NOT NULL,
	"address" text,
	"notes" text,
	"payment_method" "payment_method" NOT NULL,
	"total_units" integer NOT NULL,
	"subtotal" integer NOT NULL,
	"delivery_fee" integer,
	"deposit_due" integer NOT NULL,
	"deposit_paid" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orders_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "order_events" ADD CONSTRAINT "order_events_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "order_events_order_id_index" ON "order_events" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "orders_status_index" ON "orders" USING btree ("status");--> statement-breakpoint
CREATE INDEX "orders_pickup_point_index" ON "orders" USING btree ("pickup_point");--> statement-breakpoint
CREATE INDEX "orders_created_at_index" ON "orders" USING btree ("created_at");