import { Suspense } from "react";
import ProtectedViewer from "@/components/ProtectedViewer";

async function ViewerLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProtectedViewer noteId={id} />;
}

export default function ViewNotePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-slate-950 text-slate-200 flex items-center justify-center p-8 text-sm">
          Preparing protected viewer…
        </div>
      }
    >
      <ViewerLoader params={params} />
    </Suspense>
  );
}
