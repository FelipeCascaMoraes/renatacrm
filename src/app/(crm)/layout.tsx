import { Suspense } from "react";
import { DadosProvider } from "@/lib/cliente";
import { Sidebar, Topbar } from "@/components/shell";
import { Carregando } from "@/components/ui";

export default function CrmLayout({ children }: { children: React.ReactNode }) {
  return (
    <DadosProvider>
      <div className="flex h-screen overflow-hidden">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          {/* As páginas dependem de dados ao vivo e da data atual: renderizam por visita, não no build. */}
          <main className="rolagem flex-1 overflow-y-auto p-8">
            <Suspense fallback={<Carregando />}>{children}</Suspense>
          </main>
        </div>
      </div>
    </DadosProvider>
  );
}
