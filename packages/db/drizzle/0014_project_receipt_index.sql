-- Bound the time ingest waits behind this transactional index build.
SET LOCAL lock_timeout = '1s';--> statement-breakpoint
SET LOCAL statement_timeout = '5s';--> statement-breakpoint
CREATE INDEX "analytics_events_project_received_idx" ON "analytics_events" USING btree ("project_id","received_at");--> statement-breakpoint
SET LOCAL statement_timeout TO DEFAULT;--> statement-breakpoint
SET LOCAL lock_timeout TO DEFAULT;
