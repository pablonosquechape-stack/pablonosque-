-- Defensa en profundidad para Supabase: se habilita RLS en todas las tablas SIN políticas.
-- Así, aunque alguien obtenga la clave pública "anon" de Supabase, la API REST (PostgREST)
-- no puede leer ni escribir nada. La aplicación se conecta con el rol propietario (servidor),
-- que no está sujeto a RLS, y aplica los permisos por usuario/cliente en el backend.
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "sessions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "login_attempts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "clients" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "projects" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "jobs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "job_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "invoices" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "invoice_jobs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "payments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "files" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "comments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "activity_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "counters" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- El historial es inalterable: se bloquea UPDATE y DELETE a nivel base de datos.
CREATE OR REPLACE FUNCTION avm_block_change() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'El historial (%) no puede modificarse ni eliminarse', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint
CREATE TRIGGER job_events_immutable BEFORE UPDATE OR DELETE ON "job_events"
  FOR EACH ROW EXECUTE FUNCTION avm_block_change();--> statement-breakpoint
CREATE TRIGGER activity_log_immutable BEFORE UPDATE OR DELETE ON "activity_log"
  FOR EACH ROW EXECUTE FUNCTION avm_block_change();
