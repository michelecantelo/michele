import { TabBar, ErrorReporter } from "@/components/ui";
import { ClientOnly } from "@/components/ClientOnly";

export default function TabsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh max-w-md mx-auto pb-32">
      <ClientOnly>{children}</ClientOnly>
      <TabBar />
      <ErrorReporter />
    </div>
  );
}
