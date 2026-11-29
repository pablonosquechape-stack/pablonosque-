// Crea el usuario administrador y los clientes/proyectos iniciales (solo si no existen).
// No crea trabajos, facturas ni pagos ficticios.
import postgres from "postgres";
import bcrypt from "bcryptjs";

async function main() {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1, prepare: process.env.DB_PREPARE !== "false" });
  const email = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? "";
  if (!email || password.length < 8) throw new Error("Definí ADMIN_EMAIL y ADMIN_PASSWORD (mín. 8 caracteres) en .env");

  const [existing] = await sql`select id from users where email = ${email}`;
  if (!existing) {
    const hash = await bcrypt.hash(password, 12);
    await sql`insert into users (email, name, password_hash, role) values (${email}, ${process.env.ADMIN_NAME ?? "Administrador"}, ${hash}, 'admin')`;
    console.log(`✔ Administrador creado: ${email}`);
  } else if (process.env.ADMIN_RESET_PASSWORD === "true") {
    // Recuperación: con ADMIN_RESET_PASSWORD=true se reemplaza la contraseña por ADMIN_PASSWORD y se cierran sus sesiones.
    const hash = await bcrypt.hash(password, 12);
    await sql`update users set password_hash = ${hash}, active = true where id = ${existing.id}`;
    await sql`delete from sessions where user_id = ${existing.id}`;
    await sql`insert into activity_log (user_id, user_name, action, entity, entity_id, summary) values (${existing.id}, 'Sistema', 'editar', 'usuario', ${existing.id}, 'Contraseña de administrador restablecida desde las variables del servidor')`;
    console.log(`✔ Contraseña del administrador ${email} restablecida. Quitá ADMIN_RESET_PASSWORD.`);
  } else console.log(`• El administrador ${email} ya existe`);

  const initial: { name: string; projects: { name: string; platform: string }[] }[] = [
    {
      name: "Consultorio Mateo 6:33",
      projects: [
        { name: "Instagram", platform: "Instagram" },
        { name: "Canal de YouTube", platform: "YouTube" },
      ],
    },
    {
      name: "La Verdad Nos Hará Libre",
      projects: [
        { name: "Canal de YouTube", platform: "YouTube" },
        { name: "Redes sociales", platform: "Redes sociales" },
      ],
    },
  ];
  for (const c of initial) {
    let [client] = await sql`select id from clients where name = ${c.name}`;
    if (!client) {
      [client] = await sql`insert into clients (name) values (${c.name}) returning id`;
      console.log(`✔ Cliente: ${c.name}`);
    }
    for (const p of c.projects) {
      const [pr] = await sql`select id from projects where client_id = ${client.id} and name = ${p.name}`;
      if (!pr) {
        await sql`insert into projects (client_id, name, platform) values (${client.id}, ${p.name}, ${p.platform})`;
        console.log(`  ✔ Proyecto: ${p.name}`);
      }
    }
  }
  await sql.end();
}
main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
