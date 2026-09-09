import {
  createContext, useCallback, useContext, useEffect, useState, type ReactNode,
} from 'react';
import {
  deleteRecord, isBackendConfigured, loadCollection, readLocalCollection,
  saveRecord, writeLocalCollection,
} from '@/lib/backend';
import type { SavedItem } from '@/types';

const LOCAL_KEY = 'roamiq_saved_items';

interface SavedItemsContextValue {
  items: SavedItem[];
  loading: boolean;
  error: string | null;
  isSaved: (itemId: string) => boolean;
  toggleSave: (item: Omit<SavedItem, 'id' | 'savedAt'>) => Promise<void>;
  removeByItemId: (itemId: string) => Promise<void>;
}

function mapSavedItem(row: Record<string, unknown>): SavedItem {
  return {
    id: String(row.id),
    itemType: (row.item_type ?? row.itemType) as SavedItem['itemType'],
    itemId: String(row.item_id ?? row.itemId),
    name: String(row.name ?? ''),
    image: String(row.image ?? ''),
    category: String(row.category ?? ''),
    location: String(row.location ?? ''),
    savedAt: String(row.saved_at ?? row.savedAt ?? ''),
  };
}

const SavedItemsContext = createContext<SavedItemsContextValue | null>(null);

export function SavedItemsProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<SavedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const records = isBackendConfigured
        ? await loadCollection<SavedItem>('saved_items')
        : readLocalCollection<SavedItem>(LOCAL_KEY);
      setItems((records ?? []).map((row) => mapSavedItem(row as unknown as Record<string, unknown>)));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load saved items.');
    }
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const isSaved = useCallback(
    (itemId: string) => items.some((i) => i.itemId === itemId),
    [items],
  );

  const toggleSave = useCallback(
    async (item: Omit<SavedItem, 'id' | 'savedAt'>) => {
      const existing = items.find((i) => i.itemId === item.itemId);
      if (existing) {
        try {
          if (isBackendConfigured) await deleteRecord('saved_items', existing.id);
          else writeLocalCollection(LOCAL_KEY, readLocalCollection<SavedItem>(LOCAL_KEY).filter((saved) => saved.itemId !== item.itemId));
        } catch (deleteError) {
          setError(deleteError instanceof Error ? deleteError.message : 'Unable to remove saved item.');
          return;
        }
        setItems((prev) => prev.filter((i) => i.itemId !== item.itemId));
      } else {
        const saved: SavedItem = {
          id: crypto.randomUUID(),
          itemType: item.itemType,
          itemId: item.itemId,
          name: item.name,
          image: item.image,
          category: item.category,
          location: item.location,
          savedAt: new Date().toISOString(),
        };
        try {
          if (isBackendConfigured) await saveRecord('saved_items', saved as SavedItem & { id: string });
          else writeLocalCollection(LOCAL_KEY, [saved, ...readLocalCollection<SavedItem>(LOCAL_KEY)]);
          setItems((prev) => [saved, ...prev]);
        } catch (saveError) {
          setError(saveError instanceof Error ? saveError.message : 'Unable to save item.');
        }
      }
    },
    [items],
  );

  const removeByItemId = useCallback(
    async (itemId: string) => {
      const existing = items.find((item) => item.itemId === itemId);
      if (!existing) return;
      try {
        if (isBackendConfigured) await deleteRecord('saved_items', existing.id);
        else writeLocalCollection(LOCAL_KEY, readLocalCollection<SavedItem>(LOCAL_KEY).filter((saved) => saved.itemId !== itemId));
      } catch (deleteError) {
        setError(deleteError instanceof Error ? deleteError.message : 'Unable to remove saved item.');
        return;
      }
      setItems((prev) => prev.filter((i) => i.itemId !== itemId));
    },
    [items],
  );

  return (
    <SavedItemsContext.Provider value={{ items, loading, error, isSaved, toggleSave, removeByItemId }}>
      {children}
    </SavedItemsContext.Provider>
  );
}

export function useSavedItemsContext() {
  const ctx = useContext(SavedItemsContext);
  if (!ctx) throw new Error('useSavedItemsContext must be used within SavedItemsProvider');
  return ctx;
}
