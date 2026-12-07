-- Release 2 (§0d.5, §0d.10): free demo tier, new booking statuses, payment method, bank-transfer references.
-- SQLite can't alter a CHECK constraint, so both tables are rebuilt. Order matters for the payments → bookings
-- foreign key: rename the old tables away first (SQLite rewrites the FK to follow the rename), create the new
-- tables under the real names, copy the rows, drop the old tables (payments_old first), then recreate the indexes.
ALTER TABLE `bookings` RENAME TO `bookings_old`;--> statement-breakpoint
ALTER TABLE `payments` RENAME TO `payments_old`;--> statement-breakpoint
CREATE TABLE `bookings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`ref` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`service_slug` text NOT NULL,
	`tier` text NOT NULL,
	`amount_inr` integer NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`phone` text,
	`country` text NOT NULL,
	`timezone` text,
	`preferred_slots` text,
	`notes` text,
	`free_seat_reason` text,
	`status` text NOT NULL,
	`payment_method` text DEFAULT 'upi' NOT NULL,
	`email_norm` text,
	`phone_norm` text,
	`scheduled_for` text,
	`confirmed_at` text,
	`bank_details_sent_at` text,
	`bank_details_sends` integer DEFAULT 0 NOT NULL,
	CONSTRAINT "bookings_tier_ck" CHECK("tier" IN ('standard','sliding','free_seat','free_demo')),
	CONSTRAINT "bookings_status_ck" CHECK("status" IN ('pending_payment','payment_submitted','confirmed','cancelled','free_seat_requested','pending_confirmation','declined','awaiting_bank_details','bank_details_sent')),
	CONSTRAINT "bookings_payment_method_ck" CHECK("payment_method" IN ('upi','bank_transfer','none'))
);
--> statement-breakpoint
INSERT INTO `bookings` ("id", "ref", "created_at", "service_slug", "tier", "amount_inr", "name", "email", "phone", "country", "timezone", "preferred_slots", "notes", "free_seat_reason", "status", "payment_method", "email_norm")
SELECT "id", "ref", "created_at", "service_slug", "tier", "amount_inr", "name", "email", "phone", "country", "timezone", "preferred_slots", "notes", "free_seat_reason", "status",
	CASE WHEN "tier" = 'free_seat' THEN 'none' ELSE 'upi' END, lower(trim("email"))
FROM `bookings_old`;--> statement-breakpoint
CREATE TABLE `payments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`booking_id` integer NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`provider` text DEFAULT 'upi_manual' NOT NULL,
	`amount_inr` integer NOT NULL,
	`utr` text,
	`reference` text,
	`status` text NOT NULL,
	`verified_at` text,
	FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "payments_status_ck" CHECK("status" IN ('submitted','verified','rejected')),
	CONSTRAINT "payments_provider_ck" CHECK("provider" IN ('upi_manual','bank_transfer','razorpay'))
);
--> statement-breakpoint
INSERT INTO `payments` ("id", "booking_id", "created_at", "provider", "amount_inr", "utr", "status", "verified_at")
SELECT "id", "booking_id", "created_at", "provider", "amount_inr", "utr", "status", "verified_at" FROM `payments_old`;--> statement-breakpoint
DROP TABLE `payments_old`;--> statement-breakpoint
DROP TABLE `bookings_old`;--> statement-breakpoint
CREATE UNIQUE INDEX `bookings_ref_unique` ON `bookings` (`ref`);--> statement-breakpoint
CREATE INDEX `bookings_status_idx` ON `bookings` (`status`);--> statement-breakpoint
CREATE INDEX `bookings_tier_email_idx` ON `bookings` (`tier`,`email_norm`);--> statement-breakpoint
CREATE INDEX `bookings_tier_phone_idx` ON `bookings` (`tier`,`phone_norm`);--> statement-breakpoint
CREATE UNIQUE INDEX `payments_utr_unique` ON `payments` (`utr`);--> statement-breakpoint
CREATE UNIQUE INDEX `payments_reference_unique` ON `payments` (`reference`);--> statement-breakpoint
CREATE INDEX `payments_booking_idx` ON `payments` (`booking_id`);
