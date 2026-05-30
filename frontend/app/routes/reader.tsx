import type { MetaFunction } from "react-router";
import { ReaderRoutePage } from '@/app/routes/ReaderRoutePage';

export function ErrorBoundary({ error }: { error: Error }) {
  console.error("[route]", error);
  return (
    <div className="flex min-h-[50vh] items-center justify-center p-8">
      <div className="text-center max-w-md">
        <h1 className="text-2xl font-bold mb-2">Something went wrong</h1>
        <p className="text-muted-foreground mb-4">
          An unexpected error occurred. Please try again.
        </p>
        <a href="/" className="text-primary hover:underline">Return home</a>
      </div>
    </div>
  );
}

export const meta: MetaFunction = () => [
  { title: "Reader | V FLOW AI" },
  { name: "description", content: "Read and listen to AI-narrated novels and books on V FLOW AI Reader." },
];

export default function ReaderRoute() {
  return <ReaderRoutePage />;
}
