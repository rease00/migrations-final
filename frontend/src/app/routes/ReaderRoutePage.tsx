import React from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router';
import { Loader2 } from 'lucide-react';
import { RouteLoadingFallback } from '@/ui/RouteLoadingFallback';

const ReaderView = React.lazy(() =>
  import('../../features/library/components/ReaderView').then((m) => ({ default: m.ReaderView }))
);

export function ReaderRoutePage() {
  const { bookId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const decodedBookId = decodeURIComponent(String(bookId || ''));
  const bookSource = searchParams.get('source');
  const [book, setBook] = React.useState<any>(null);

  React.useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const { readRememberedLibraryBook } = await import('../../features/library/services/bookDiscoveryService');
        const rememberedBook = readRememberedLibraryBook(decodedBookId);
        if (rememberedBook) {
          if (active) setBook(rememberedBook);
          return;
        }

        const { API_ROUTES } = await import('../../shared/api/routes');
        const url = new URL(API_ROUTES.library.book(decodedBookId), window.location.origin);
        if (bookSource) {
          url.searchParams.set('source', bookSource);
        }

        const res = await fetch(url.toString(), {
          cache: 'no-store',
          signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) throw new Error('Not found');
        const data = (await res.json()) as { book?: any };
        if (!data.book) throw new Error('Not found');
        if (active) setBook(data.book);
      } catch {
        if (active) navigate('/app/library', { replace: true });
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [decodedBookId, bookSource, navigate]);

  if (!book) {
    return (
      <div
        className="flex min-h-[100dvh] items-center justify-center"
        style={{ background: 'var(--vf-bg)' }}
      >
        <Loader2 className="h-8 w-8 animate-spin text-blue-400" />
      </div>
    );
  }

  return (
    <React.Suspense fallback={<RouteLoadingFallback label="Loading reader…" />}>
      <ReaderView book={book} onClose={() => navigate('/app/library')} />
    </React.Suspense>
  );
}
