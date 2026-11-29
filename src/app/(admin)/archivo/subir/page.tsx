import { getPickerOptions } from "@/lib/data";
import { Card, PageHeader, LinkButton } from "@/components/ui";
import { Uploader } from "@/components/client/uploader";
import { todayAR } from "@/lib/utils";
import { maxUploadMb } from "@/lib/files";

export const metadata = { title: "Carga rápida" };

export default async function QuickUpload({ searchParams }: { searchParams: Promise<{ cliente?: string; trabajo?: string }> }) {
  const sp = await searchParams;
  const options = await getPickerOptions();
  return (
    <>
      <PageHeader
        title="Carga rápida de evidencias"
        subtitle="Subí varios archivos a la vez: video final, capturas de WhatsApp, facturas, aprobaciones… y asociálos al mismo trabajo."
        actions={<LinkButton href="/archivo" variant="outline">Ver archivo documental</LinkButton>}
      />
      <Card className="p-4 sm:p-6">
        <Uploader options={options} today={todayAR()} maxMb={maxUploadMb()} fixed={{ clientId: sp.cliente ?? null, jobId: sp.trabajo ?? null }} />
      </Card>
      <p className="mt-3 text-xs text-muted">
        Consejo: en WhatsApp Web o el correo, hacé clic derecho sobre la imagen → “Copiar imagen” y luego pegala aquí con Ctrl+V (⌘+V en Mac). Para cargar una factura con lectura automática de datos (OCR), usá Finanzas → Nueva factura.
      </p>
    </>
  );
}
