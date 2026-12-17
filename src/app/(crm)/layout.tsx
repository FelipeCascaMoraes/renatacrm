import { Suspense } from "react";
import { DadosProvider } from "@/lib/cliente";
import { Sidebar, Topbar } from "@/components/shell";
import { Carregando } from "@/components/ui";
import { Protegido } from "@/components/protegido";

export default function CrmLayout({ children }: { children: React.ReactNode }) {
  return (
    <Protegido>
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
    </Protegido>
  );
}
