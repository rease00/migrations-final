import React from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';

export function ReaderRedirectRoutePage() {
  const params = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  React.useEffect(() => {
    const getRedirect = async () => {
      const { resolveLegacyReaderRedirect } = await import('../legacyReaderRedirect');
      const slug = params['*']?.split('/').filter(Boolean) || [];
      const searchParamsObj: Record<string, any> = {};
      searchParams.forEach((value, key) => {
        searchParamsObj[key] = value;
      });
      const target = resolveLegacyReaderRedirect(slug, searchParamsObj);
      navigate(target, { replace: true });
    };
    getRedirect();
  }, [params, searchParams, navigate]);

  return null;
}
