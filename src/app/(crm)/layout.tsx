import { DadosProvider } from "@/lib/cliente";
import { Sidebar, Topbar } from "@/components/shell";

export default function CrmLayout({ children }: { children: React.ReactNode }) {
  return (
    <DadosProvider>
      <div className="flex h-screen overflow-hidden">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <main className="rolagem flex-1 overflow-y-auto p-8">{children}</main>
        </div>
      </div>
    </DadosProvider>
  );
}
