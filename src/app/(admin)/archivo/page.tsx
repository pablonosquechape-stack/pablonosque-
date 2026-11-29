import Link from "next/link";
import { and, desc, eq, gte, ilike, isNull, lte, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { files, jobs } from "@/db/schema";
import { getClientsWithProjects, getPickerOptions } from "@/lib/data";
import { toFileCard } from "@/lib/files";
import { Card, PageHeader, LinkButton, Input, Select, Button, Table, Th, Td, buttonClass } from "@/components/ui";
import { FileGrid } from "@/components/client/file-viewer";
import { FILE_CATEGORIES, labelOf } from "@/lib/constants";
import { fmtDate, fmtDateTime, humanSize } from "@/lib/utils";

export const metadata = { title: "Archivo documental y evidencias" };
type SP = Record<string, string | undefined>;
const LIMIT = 300;

export default async function ArchivePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const cs = await getClientsWithProjects();
  const options = await getPickerOptions();
  const conds: SQL[] = [isNull(files.deletedAt), eq(files.status, "ready")];
  if (sp.cliente === "none") conds.push(isNull(files.clientId));
  else if (sp.cliente) conds.push(eq(files.clientId, sp.cliente));
  if (sp.proyecto) conds.push(eq(files.projectId, sp.proyecto));
  if (sp.trabajo) conds.push(eq(files.jobId, sp.trabajo));
  if (sp.categoria) conds.push(eq(files.category, sp.categoria));
  if (sp.tipo) conds.push(ilike(files.mimeType, `${sp.tipo}%`));
  if (sp.desde) conds.push(gte(files.documentDate, sp.desde));
  if (sp.hasta) conds.push(lte(files.documentDate, sp.hasta));
  if (sp.q) {
    const like = `%${sp.q.trim()}%`;
    conds.push(or(ilike(files.originalName, like), ilike(files.description, like), ilike(jobs.code, like), ilike(jobs.title, like))!);
  }
  const rows = await db
    .select({ f: files })
    .from(files)
    .leftJoin(jobs, eq(jobs.id, files.jobId))
    .where(and(...conds))
    .orderBy(desc(files.createdAt))
    .limit(LIMIT);
  const cname = new Map(cs.map((c) => [c.id, c.name]));
  const jname = new Map(options.jobs.map((j) => [j.id, `${j.code} ${j.title}`]));
  const cards = rows.map((r) => toFileCard(r.f, { clients: cname, jobs: jname }));
  const tabla = sp.vista === "tabla";
  const qs = (patch: SP) => `/archivo?${new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][])}`;

  return (
    <>
      <PageHeader
        title="Archivo documental y evidencias"
        subtitle={`${cards.length}${cards.length === LIMIT ? "+" : ""} archivos`}
        actions={
          <>
            <div className="inline-flex rounded-lg border border-border p-0.5">
              <Link href={qs({ vista: undefined })} className={buttonClass(tabla ? "ghost" : "secondary", "sm")}>Galería</Link>
              <Link href={qs({ vista: "tabla" })} className={buttonClass(tabla ? "secondary" : "ghost", "sm")}>Tabla</Link>
            </div>
            <LinkButton href="/archivo/subir">Subir archivos</LinkButton>
          </>
        }
      />
      <Card className="mb-4 p-3">
        <form method="get" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {tabla && <input type="hidden" name="vista" value="tabla" />}
          <Input name="q" defaultValue={sp.q} placeholder="Nombre de archivo, descripción, código…" className="lg:col-span-2" />
          <Select name="cliente" defaultValue={sp.cliente ?? ""}>
            <option value="">Todos los clientes</option>
            <option value="none">Sin cliente asignado</option>
            {cs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          <Select name="proyecto" defaultValue={sp.proyecto ?? ""}>
            <option value="">Todos los proyectos</option>
            {cs.map((c) => (
              <optgroup key={c.id} label={c.name}>
                {c.projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </optgroup>
            ))}
          </Select>
          <Select name="trabajo" defaultValue={sp.trabajo ?? ""}>
            <option value="">Todos los trabajos</option>
            {options.jobs.map((j) => <option key={j.id} value={j.id}>{j.code} · {j.title}</option>)}
          </Select>
          <Select name="categoria" defaultValue={sp.categoria ?? ""}>
            <option value="">Todas las categorías</option>
            {FILE_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </Select>
          <Select name="tipo" defaultValue={sp.tipo ?? ""}>
            <option value="">Todo tipo de archivo</option>
            <option value="image/">Imágenes</option>
            <option value="video/">Videos</option>
            <option value="audio/">Audio</option>
            <option value="application/pdf">PDF</option>
            <option value="application/">Documentos</option>
            <option value="text/">Textos</option>
          </Select>
          <div className="flex gap-2">
            <Input type="date" name="desde" defaultValue={sp.desde} aria-label="Fecha de documento desde" title="Fecha del documento desde" />
            <Input type="date" name="hasta" defaultValue={sp.hasta} aria-label="Fecha de documento hasta" title="Fecha del documento hasta" />
          </div>
          <div className="flex gap-2 lg:col-span-4">
            <Button type="submit">Filtrar</Button>
            <LinkButton href="/archivo" variant="ghost">Limpiar</LinkButton>
          </div>
        </form>
      </Card>
      {tabla ? (
        <Card>
          <Table>
            <thead>
              <tr><Th>Archivo</Th><Th>Categoría</Th><Th>Fecha doc.</Th><Th>Carga</Th><Th>Cliente / trabajo</Th><Th className="text-right">Tamaño</Th><Th /></tr>
            </thead>
            <tbody>
              {rows.map(({ f }) => (
                <tr key={f.id} className="hover:bg-surface-2">
                  <Td className="max-w-xs"><a href={`/api/files/${f.id}`} target="_blank" className="block truncate font-medium hover:text-accent">{f.originalName}</a>{f.description && <p className="truncate text-xs text-muted">{f.description}</p>}</Td>
                  <Td className="text-sm">{labelOf(FILE_CATEGORIES, f.category)}</Td>
                  <Td className="text-sm tabular-nums">{fmtDate(f.documentDate)}</Td>
                  <Td className="text-sm tabular-nums">{fmtDateTime(f.createdAt)}</Td>
                  <Td className="text-sm">
                    {f.clientId ? cname.get(f.clientId) : <span className="text-muted">Sin asignar</span>}
                    {f.jobId && <Link href={`/produccion/${f.jobId}`} className="block text-xs text-accent">{jname.get(f.jobId)}</Link>}
                  </Td>
                  <Td className="text-right text-sm tabular-nums">{humanSize(f.sizeBytes)}</Td>
                  <Td><a className="text-xs text-accent" href={`/api/files/${f.id}?download=1`}>Descargar</a></Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      ) : (
        <FileGrid files={cards} options={options} />
      )}
    </>
  );
}
