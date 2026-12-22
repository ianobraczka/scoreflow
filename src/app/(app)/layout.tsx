import { redirect } from "next/navigation";
import { Topbar } from "@/components/layout/topbar";
import { LibraryProvider } from "@/hooks/use-library";
import { OfflineProvider } from "@/hooks/use-offline";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return (
    <LibraryProvider userId={user.id}>
      <OfflineProvider>
        <div className="min-h-dvh">
          <Topbar />
          <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 md:px-6 md:pt-8">
            {children}
          </main>
        </div>
      </OfflineProvider>
    </LibraryProvider>
  );
}
