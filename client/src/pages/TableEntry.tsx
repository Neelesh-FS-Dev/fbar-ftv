import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '@/lib/api';
import { useTable } from '@/store/table';
import { PageLoader } from '@/components/ui';

/** Landing page for a scanned table QR: /t/:number — verifies, then enters menu. */
export default function TableEntry() {
  const { number } = useParams();
  const navigate = useNavigate();
  const setTable = useTable((s) => s.setTable);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!number) return;
    api
      .get(`/table/${number}/verify`)
      .then(() => {
        setTable(number);
        navigate('/menu', { replace: true });
      })
      .catch(() => setError('This table QR is invalid. Please ask staff for help.'));
  }, [number]);

  if (error) return <div className="p-20 text-center text-white/60">{error}</div>;
  return <PageLoader label={`Connecting to table ${number}…`} />;
}
