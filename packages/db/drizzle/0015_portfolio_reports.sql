CREATE TABLE "analytics_report_recipients" (
	"schedule_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "analytics_report_recipients_schedule_id_user_id_pk" PRIMARY KEY("schedule_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "analytics_report_schedules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text DEFAULT 'portfolio' NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"cadence" text DEFAULT 'weekly' NOT NULL,
	"day_of_week" integer DEFAULT 1 NOT NULL,
	"send_hour" integer DEFAULT 8 NOT NULL,
	"timezone" text DEFAULT 'UTC' NOT NULL,
	"organization_id" uuid,
	"sections" jsonb DEFAULT '{"attention":true,"movers":true,"releases":true,"pages":false}'::jsonb NOT NULL,
	"excluded_project_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "analytics_report_schedules_cadence_check" CHECK ("analytics_report_schedules"."cadence" in ('daily', 'weekly', 'monthly')),
	CONSTRAINT "analytics_report_schedules_day_check" CHECK ("analytics_report_schedules"."day_of_week" between 1 and 7),
	CONSTRAINT "analytics_report_schedules_hour_check" CHECK ("analytics_report_schedules"."send_hour" between 0 and 23)
);
--> statement-breakpoint
CREATE TABLE "analytics_report_sends" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"schedule_id" uuid NOT NULL,
	"period_key" text NOT NULL,
	"cadence" text NOT NULL,
	"period_label" text NOT NULL,
	"user_id" text NOT NULL,
	"status" text DEFAULT 'sending' NOT NULL,
	"attempts" integer DEFAULT 1 NOT NULL,
	"provider_message_id" text,
	"error" text,
	"claimed_at" timestamp with time zone NOT NULL,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "analytics_report_recipients" ADD CONSTRAINT "analytics_report_recipients_schedule_id_analytics_report_schedules_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."analytics_report_schedules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analytics_report_recipients" ADD CONSTRAINT "analytics_report_recipients_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analytics_report_schedules" ADD CONSTRAINT "analytics_report_schedules_organization_id_analytics_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."analytics_organizations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analytics_report_schedules" ADD CONSTRAINT "analytics_report_schedules_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analytics_report_sends" ADD CONSTRAINT "analytics_report_sends_schedule_id_analytics_report_schedules_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."analytics_report_schedules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analytics_report_sends" ADD CONSTRAINT "analytics_report_sends_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "analytics_report_schedules_key_idx" ON "analytics_report_schedules" USING btree ("key");--> statement-breakpoint
CREATE UNIQUE INDEX "analytics_report_sends_unique_idx" ON "analytics_report_sends" USING btree ("schedule_id","period_key","user_id");--> statement-breakpoint
CREATE INDEX "analytics_report_sends_schedule_claimed_idx" ON "analytics_report_sends" USING btree ("schedule_id","claimed_at");