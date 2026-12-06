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
	CONSTRAINT "bookings_tier_ck" CHECK("bookings"."tier" IN ('standard','sliding','free_seat')),
	CONSTRAINT "bookings_status_ck" CHECK("bookings"."status" IN ('pending_payment','payment_submitted','confirmed','cancelled','free_seat_requested'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bookings_ref_unique` ON `bookings` (`ref`);--> statement-breakpoint
CREATE INDEX `bookings_status_idx` ON `bookings` (`status`);--> statement-breakpoint
CREATE TABLE `contact_messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`subject` text NOT NULL,
	`message` text NOT NULL,
	`status` text DEFAULT 'new' NOT NULL,
	CONSTRAINT "contact_messages_status_ck" CHECK("contact_messages"."status" IN ('new','replied'))
);
--> statement-breakpoint
CREATE INDEX `contact_messages_status_idx` ON `contact_messages` (`status`);--> statement-breakpoint
CREATE TABLE `explainer_feedback` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`slug` text NOT NULL,
	`helpful` integer NOT NULL,
	CONSTRAINT "explainer_feedback_helpful_ck" CHECK("explainer_feedback"."helpful" IN (0,1))
);
--> statement-breakpoint
CREATE INDEX `explainer_feedback_slug_idx` ON `explainer_feedback` (`slug`);--> statement-breakpoint
CREATE TABLE `newsletter_subscribers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`email` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`status` text NOT NULL,
	`confirm_token` text NOT NULL,
	`confirmed_at` text,
	`source` text,
	CONSTRAINT "newsletter_status_ck" CHECK("newsletter_subscribers"."status" IN ('pending','confirmed','unsubscribed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `newsletter_subscribers_email_unique` ON `newsletter_subscribers` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `newsletter_subscribers_confirm_token_unique` ON `newsletter_subscribers` (`confirm_token`);--> statement-breakpoint
CREATE TABLE `payments` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`booking_id` integer NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`provider` text DEFAULT 'upi_manual' NOT NULL,
	`amount_inr` integer NOT NULL,
	`utr` text,
	`status` text NOT NULL,
	`verified_at` text,
	FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "payments_status_ck" CHECK("payments"."status" IN ('submitted','verified','rejected'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `payments_utr_unique` ON `payments` (`utr`);--> statement-breakpoint
CREATE INDEX `payments_booking_idx` ON `payments` (`booking_id`);--> statement-breakpoint
CREATE TABLE `testimonials` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`full_name` text NOT NULL,
	`display_pref` text NOT NULL,
	`email` text NOT NULL,
	`college_or_company` text NOT NULL,
	`course_and_year` text,
	`taught_from` text NOT NULL,
	`taught_to` text,
	`topics` text NOT NULL,
	`format` text NOT NULL,
	`rating` integer NOT NULL,
	`story` text NOT NULL,
	`linkedin_url` text,
	`consent_public` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`featured` integer DEFAULT 0 NOT NULL,
	`approved_at` text,
	CONSTRAINT "testimonials_display_pref_ck" CHECK("testimonials"."display_pref" IN ('full','first_initial')),
	CONSTRAINT "testimonials_format_ck" CHECK("testimonials"."format" IN ('one_on_one','group','workshop')),
	CONSTRAINT "testimonials_rating_ck" CHECK("testimonials"."rating" BETWEEN 1 AND 5),
	CONSTRAINT "testimonials_consent_ck" CHECK("testimonials"."consent_public" = 1),
	CONSTRAINT "testimonials_status_ck" CHECK("testimonials"."status" IN ('pending','approved','hidden'))
);
--> statement-breakpoint
CREATE INDEX `testimonials_status_featured_idx` ON `testimonials` (`status`,`featured`);