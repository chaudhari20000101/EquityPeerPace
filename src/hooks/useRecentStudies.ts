import { useCallback, useState } from 'react';
import {
  clearRecentStudies,
  loadRecentStudies,
  recordRecentStudy,
  removeRecentStudy,
  saveRecentStudies,
  type RecentStudyRecord,
} from '../utils/recentStudies.ts';

export function useRecentStudies() {
  const [recentStudies, setRecentStudies] = useState<RecentStudyRecord[]>(() =>
    loadRecentStudies(),
  );

  const handleRecordRecentStudy = useCallback(
    (input: { tickers: string[]; label?: string | null; listId?: string | null }) => {
      setRecentStudies((prev) => {
        const next = recordRecentStudy(prev, input);
        saveRecentStudies(next);
        return next;
      });
    },
    [],
  );

  const handleRemoveRecentStudy = useCallback((id: string) => {
    setRecentStudies((prev) => {
      const next = removeRecentStudy(prev, id);
      saveRecentStudies(next);
      return next;
    });
  }, []);

  const handleClearRecentStudies = useCallback(() => {
    setRecentStudies([]);
    clearRecentStudies();
  }, []);

  return {
    recentStudies,
    handleRecordRecentStudy,
    handleRemoveRecentStudy,
    handleClearRecentStudies,
  };
}
