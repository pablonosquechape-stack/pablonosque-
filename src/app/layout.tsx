import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Audiovisual Manager Pro", template: "%s · Audiovisual Manager Pro" },
  description: "Gestión de producción audiovisual, evidencias y facturación",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b1f38" };

const themeScript = `try{var t=localStorage.getItem('avm-theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
