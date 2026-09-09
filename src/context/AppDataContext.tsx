import {
  createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode,
} from 'react';
import {
  getPlaces, savePlace, updatePlace, deletePlace,
  replacePlaces,
  getUsers, saveUser, updateUser, deleteUser,
  replaceUsers,
  getBusinesses, saveBusiness, updateBusiness, deleteBusiness,
  replaceBusinesses,
  getCategories, saveCategory, updateCategory, deleteCategory,
  replaceCategories,
  generateId,
} from '@/store/db';
import type { AppPlace, AppUser, AppBusiness, AppCategory } from '@/store/types';
import {
  deleteRecord, isBackendConfigured, loadCollection, replaceCollection, saveRecord,
} from '@/lib/backend';

interface AppDataContextValue {
  // Places
  places:         AppPlace[];
  addPlace:       (p: Omit<AppPlace, 'id' | 'createdAt' | 'updatedAt'>) => void;
  editPlace:      (id: string, patch: Partial<AppPlace>) => void;
  removePlace:    (id: string) => void;
  refreshPlaces:  () => void;

  // Users
  users:          AppUser[];
  addUser:        (u: Omit<AppUser, 'id' | 'createdAt'>) => void;
  editUser:       (id: string, patch: Partial<AppUser>) => void;
  removeUser:     (id: string) => void;
  refreshUsers:   () => void;

  // Businesses
  businesses:     AppBusiness[];
  addBusiness:    (b: Omit<AppBusiness, 'id' | 'createdAt'>) => void;
  editBusiness:   (id: string, patch: Partial<AppBusiness>) => void;
  removeBusiness: (id: string) => void;
  refreshBusinesses: () => void;

  // Categories
  categories:      AppCategory[];
  addCategory:     (name: string) => void;
  renameCategory:  (id: string, name: string) => void;
  removeCategory:  (id: string) => void;
  refreshCategories: () => void;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [places,     setPlaces]     = useState<AppPlace[]>(() => getPlaces());
  const [users,      setUsers]      = useState<AppUser[]>(() => getUsers());
  const [businesses, setBusinesses] = useState<AppBusiness[]>(() => getBusinesses());
  const [categories, setCategories] = useState<AppCategory[]>(() => getCategories());

  const hydrateFromBackend = useCallback(async () => {
    if (!isBackendConfigured) return;

    try {
      const [cloudPlaces, cloudUsers, cloudBusinesses, cloudCategories] = await Promise.all([
        loadCollection<AppPlace>('places'),
        loadCollection<AppUser>('users'),
        loadCollection<AppBusiness>('businesses'),
        loadCollection<AppCategory>('categories'),
      ]);

      if (cloudPlaces === null) await replaceCollection('places', getPlaces());
      else { replacePlaces(cloudPlaces); setPlaces(cloudPlaces); }
      if (cloudUsers === null) await replaceCollection('users', getUsers());
      else { replaceUsers(cloudUsers); setUsers(cloudUsers); }
      if (cloudBusinesses === null) await replaceCollection('businesses', getBusinesses());
      else { replaceBusinesses(cloudBusinesses); setBusinesses(cloudBusinesses); }
      if (cloudCategories === null) await replaceCollection('categories', getCategories());
      else { replaceCategories(cloudCategories); setCategories(cloudCategories); }
    } catch (error) {
      console.warn('Backend hydration failed; continuing with local data.', error);
    }
  }, []);

  useEffect(() => { void hydrateFromBackend(); }, [hydrateFromBackend]);

  // ── Places ────────────────────────────────────────────────────────────────
  const addPlace = useCallback((p: Omit<AppPlace, 'id' | 'createdAt' | 'updatedAt'>) => {
    const now = new Date().toISOString();
    const place: AppPlace = { ...p, id: generateId(), createdAt: now, updatedAt: now };
    savePlace(place);
    setPlaces(getPlaces());
    void saveRecord('places', place).catch((error) => console.warn('Place backend sync failed.', error));
  }, []);

  const editPlace = useCallback((id: string, patch: Partial<AppPlace>) => {
    updatePlace(id, patch);
    const nextPlaces = getPlaces();
    setPlaces(nextPlaces);
    const updated = nextPlaces.find((place) => place.id === id);
    if (updated) void saveRecord('places', updated).catch((error) => console.warn('Place backend sync failed.', error));
  }, []);

  const removePlace = useCallback((id: string) => {
    deletePlace(id);
    setPlaces(getPlaces());
    void deleteRecord('places', id).catch((error) => console.warn('Place backend delete failed.', error));
  }, []);

  const refreshPlaces = useCallback(() => setPlaces(getPlaces()), []);

  // ── Users ─────────────────────────────────────────────────────────────────
  const addUser = useCallback((u: Omit<AppUser, 'id' | 'createdAt'>) => {
    const user: AppUser = { ...u, id: generateId(), createdAt: new Date().toISOString() };
    saveUser(user);
    setUsers(getUsers());
    void saveRecord('users', user).catch((error) => console.warn('User backend sync failed.', error));
  }, []);

  const editUser = useCallback((id: string, patch: Partial<AppUser>) => {
    updateUser(id, patch);
    const nextUsers = getUsers();
    setUsers(nextUsers);
    const updated = nextUsers.find((user) => user.id === id);
    if (updated) void saveRecord('users', updated).catch((error) => console.warn('User backend sync failed.', error));
  }, []);

  const removeUser = useCallback((id: string) => {
    deleteUser(id);
    setUsers(getUsers());
    void deleteRecord('users', id).catch((error) => console.warn('User backend delete failed.', error));
  }, []);

  const refreshUsers = useCallback(() => setUsers(getUsers()), []);

  // ── Businesses ────────────────────────────────────────────────────────────
  const addBusiness = useCallback((b: Omit<AppBusiness, 'id' | 'createdAt'>) => {
    const biz: AppBusiness = { ...b, id: generateId(), createdAt: new Date().toISOString() };
    saveBusiness(biz);
    setBusinesses(getBusinesses());
    void saveRecord('businesses', biz).catch((error) => console.warn('Business backend sync failed.', error));
  }, []);

  const editBusiness = useCallback((id: string, patch: Partial<AppBusiness>) => {
    updateBusiness(id, patch);
    const nextBusinesses = getBusinesses();
    setBusinesses(nextBusinesses);
    const updated = nextBusinesses.find((business) => business.id === id);
    if (updated) void saveRecord('businesses', updated).catch((error) => console.warn('Business backend sync failed.', error));
  }, []);

  const removeBusiness = useCallback((id: string) => {
    deleteBusiness(id);
    setBusinesses(getBusinesses());
    void deleteRecord('businesses', id).catch((error) => console.warn('Business backend delete failed.', error));
  }, []);

  const refreshBusinesses = useCallback(() => setBusinesses(getBusinesses()), []);

  // ── Categories ────────────────────────────────────────────────────────────
  const addCategory = useCallback((name: string) => {
    const cat: AppCategory = {
      id: generateId(),
      name,
      createdAt: new Date().toISOString(),
    };
    saveCategory(cat);
    setCategories(getCategories());
    void saveRecord('categories', cat).catch((error) => console.warn('Category backend sync failed.', error));
  }, []);

  const renameCategory = useCallback((id: string, name: string) => {
    updateCategory(id, name);
    const nextCategories = getCategories();
    setCategories(nextCategories);
    const updated = nextCategories.find((category) => category.id === id);
    if (updated) void saveRecord('categories', updated).catch((error) => console.warn('Category backend sync failed.', error));
  }, []);

  const removeCategory = useCallback((id: string) => {
    deleteCategory(id);
    setCategories(getCategories());
    void deleteRecord('categories', id).catch((error) => console.warn('Category backend delete failed.', error));
  }, []);

  const refreshCategories = useCallback(() => setCategories(getCategories()), []);

  const value = useMemo<AppDataContextValue>(
    () => ({
      places, addPlace, editPlace, removePlace, refreshPlaces,
      users, addUser, editUser, removeUser, refreshUsers,
      businesses, addBusiness, editBusiness, removeBusiness, refreshBusinesses,
      categories, addCategory, renameCategory, removeCategory, refreshCategories,
    }),
    [places, users, businesses, categories,
     addPlace, editPlace, removePlace, refreshPlaces,
     addUser, editUser, removeUser, refreshUsers,
     addBusiness, editBusiness, removeBusiness, refreshBusinesses,
     addCategory, renameCategory, removeCategory, refreshCategories],
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used within AppDataProvider');
  return ctx;
}
