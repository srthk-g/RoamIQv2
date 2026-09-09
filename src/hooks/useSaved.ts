import { useCallback, useEffect, useState } from 'react';
import {
  deleteRecord, isBackendConfigured, loadCollection, readLocalCollection,
  saveRecord, writeLocalCollection,
} from '@/lib/backend';
import type { SavedTrip, ItineraryDay, TripPreferences } from '@/types';

const LOCAL_KEY = 'roamiq_saved_trips';

function mapSavedTrip(row: Record<string, unknown>): SavedTrip {
  return {
    id: String(row.id),
    title: String(row.title ?? ''),
    preferences: (row.preferences ?? row.preferences) as TripPreferences,
    days: (row.days ?? row.days) as ItineraryDay[],
    totalCost: Number(row.total_cost ?? 0),
    createdAt: String(row.created_at ?? row.createdAt ?? ''),
  };
}

export function useSavedTrips() {
  const [trips, setTrips] = useState<SavedTrip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const records = isBackendConfigured
        ? await loadCollection<SavedTrip>('saved_trips')
        : readLocalCollection<SavedTrip>(LOCAL_KEY);
      setTrips((records ?? []).map((row) => mapSavedTrip(row as unknown as Record<string, unknown>)));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load saved trips.');
    }
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const saveTrip = useCallback(
    async (title: string, preferences: TripPreferences, days: ItineraryDay[], totalCost: number) => {
      const saved: SavedTrip = {
        id: crypto.randomUUID(),
        title,
        preferences,
        days,
        totalCost,
        createdAt: new Date().toISOString(),
      };
      try {
        if (isBackendConfigured) await saveRecord('saved_trips', saved);
        else writeLocalCollection(LOCAL_KEY, [saved, ...readLocalCollection<SavedTrip>(LOCAL_KEY)]);
        setTrips((prev) => [saved, ...prev]);
        return saved;
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save trip.');
        return null;
      }
    },
    [],
  );

  const deleteTrip = useCallback(async (id: string) => {
    try {
      if (isBackendConfigured) await deleteRecord('saved_trips', id);
      else writeLocalCollection(LOCAL_KEY, readLocalCollection<SavedTrip>(LOCAL_KEY).filter((trip) => trip.id !== id));
      setTrips((prev) => prev.filter((t) => t.id !== id));
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete trip.');
    }
  }, []);

  return { trips, loading, error, saveTrip, deleteTrip, reload: load };
}
