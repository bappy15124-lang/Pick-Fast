import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  collectionGroup,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { clampString, extractDate } from '../lib/validation';
import {
  AccountStatus,
  ActiveMode,
  AppLanguage,
  Restaurant,
  RestaurantApplication,
  RestaurantStaffMember,
  RiderApplication,
  RiderProfile,
  UserPrivateInfo,
  UserProfile,
  UserRole,
} from '../types/domain';

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  needsEmailVerification: boolean;
  userProfile: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
  roles: UserRole[];
  riderProfile: RiderProfile | null;
  riderApplication: RiderApplication | null;
  ownedRestaurants: Restaurant[];
  activeRestaurant: Restaurant | null;
  selectedRestaurantId: string | null;
  setSelectedRestaurantId: (id: string) => void;
  restaurantApplication: RestaurantApplication | null;
  restaurantStaffRole: 'owner' | 'manager' | 'kitchen' | null;
  isAdmin: boolean;
  isApprovedRider: boolean;
  isApprovedRestaurant: boolean;
  accountStatus: AccountStatus;
  isAccountRestricted: boolean;
  activeMode: ActiveMode;
  setActiveMode: (mode: ActiveMode) => Promise<void>;
  updateLanguagePreference: (lang: AppLanguage) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (displayName: string, email: string, password: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerification: () => Promise<boolean>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const BOOTSTRAP_ADMIN_EMAIL = 'bappy15124@gmail.com';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [verificationTick, setVerificationTick] = useState(0);

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [roles, setRoles] = useState<UserRole[]>(['customer']);
  const [riderProfile, setRiderProfile] = useState<RiderProfile | null>(null);
  const [riderApplication, setRiderApplication] = useState<RiderApplication | null>(null);
  const [directOwnedRestaurants, setDirectOwnedRestaurants] = useState<Restaurant[]>([]);
  const [staffEntries, setStaffEntries] = useState<RestaurantStaffMember[]>([]);
  const [staffRestaurants, setStaffRestaurants] = useState<Restaurant[]>([]);
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string | null>(null);
  const [restaurantApplication, setRestaurantApplication] =
    useState<RestaurantApplication | null>(null);
  const [localModeOverride, setLocalModeOverride] = useState<ActiveMode | null>(null);
  const [hasAdminDoc, setHasAdminDoc] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setUserProfile(null);
        setPrivateInfo(null);
        setRoles(['customer']);
        setRiderProfile(null);
        setRiderApplication(null);
        setDirectOwnedRestaurants([]);
        setStaffEntries([]);
        setStaffRestaurants([]);
        setSelectedRestaurantId(null);
        setRestaurantApplication(null);
        setLocalModeOverride(null);
        setHasAdminDoc(false);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid ?? null;
  const emailVerified = Boolean(user?.emailVerified);
  const needsEmailVerification = Boolean(user && !emailVerified);

  // Bootstrap missing user profile/private/role documents once verified and record lastLoginAt
  useEffect(() => {
    if (!authReady || !user || !emailVerified) return;
    let cancelled = false;

    async function ensureUserRecords(currentUser: User) {
      const userId = currentUser.uid;
      const userRef = doc(db, 'users', userId);
      const privRef = doc(db, 'users', userId, 'private', 'profile');
      const roleRef = doc(db, 'user_roles', userId);

      try {
        const [userSnap, privSnap, roleSnap, adminSnap] = await Promise.all([
          getDoc(userRef),
          getDoc(privRef),
          getDoc(roleRef),
          getDoc(doc(db, 'admins', userId)),
        ]);

        if (cancelled) return;
        setHasAdminDoc(adminSnap.exists());

        const batch = writeBatch(db);
        let hasWrites = false;
        const pendingPhone = localStorage.getItem('pice_pending_phone');
        const pendingTerms = localStorage.getItem('pice_pending_terms') === 'true';

        if (!userSnap.exists()) {
          const safeName = clampString(
            currentUser.displayName || currentUser.email?.split('@')[0] || 'PICE User',
            100
          );
          const payload: Record<string, unknown> = {
            uid: userId,
            displayName: safeName,
            activeMode: 'customer',
            status: 'active',
            language: localStorage.getItem('pice_lang') === 'bn' ? 'bn' : 'en',
            lastLoginAt: serverTimestamp(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (currentUser.photoURL) {
            payload.photoUrl = clampString(currentUser.photoURL, 500);
          }
          batch.set(userRef, payload);
          hasWrites = true;
        } else {
          batch.update(userRef, {
            lastLoginAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          hasWrites = true;
        }

        if (!privSnap.exists()) {
          const privPayload: Record<string, unknown> = {
            uid: userId,
            email: clampString(currentUser.email || 'user@picefast.local', 200),
            walletBalance: 1000.0,
            acceptedTerms: pendingTerms,
            updatedAt: serverTimestamp(),
          };
          if (pendingPhone) {
            privPayload.phone = clampString(pendingPhone, 32);
          }
          batch.set(privRef, privPayload);
          hasWrites = true;
        } else if (pendingPhone) {
          batch.update(privRef, {
            phone: clampString(pendingPhone, 32),
            acceptedTerms: true,
            updatedAt: serverTimestamp(),
          });
          hasWrites = true;
        }

        if (!roleSnap.exists()) {
          batch.set(roleRef, {
            uid: userId,
            roles: ['customer'],
            updatedAt: serverTimestamp(),
          });
          hasWrites = true;
        }

        if (hasWrites) {
          await batch.commit();
          if (pendingPhone) localStorage.removeItem('pice_pending_phone');
          if (pendingTerms) localStorage.removeItem('pice_pending_terms');
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${userId}`);
      }
    }

    void ensureUserRecords(user);
    return () => {
      cancelled = true;
    };
  }, [authReady, user, emailVerified, verificationTick]);

  // Live subscriptions when authenticated and verified
  useEffect(() => {
    if (!authReady || !uid || !emailVerified) return;

    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          setUserProfile(snap.data() as UserProfile);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
    );

    const unsubPrivate = onSnapshot(
      doc(db, 'users', uid, 'private', 'profile'),
      (snap) => {
        if (snap.exists()) {
          setPrivateInfo(snap.data() as UserPrivateInfo);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/private/profile`)
    );

    const unsubRoles = onSnapshot(
      doc(db, 'user_roles', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as { roles?: UserRole[] };
          if (Array.isArray(data.roles) && data.roles.length > 0) {
            setRoles(data.roles);
          }
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `user_roles/${uid}`)
    );

    const unsubRider = onSnapshot(
      doc(db, 'riders', uid),
      (snap) => {
        setRiderProfile(snap.exists() ? (snap.data() as RiderProfile) : null);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `riders/${uid}`)
    );

    const appQuery = query(
      collection(db, 'rider_applications'),
      where('applicantUid', '==', uid),
      limit(1)
    );
    const unsubApp = onSnapshot(
      appQuery,
      (snap) => {
        if (snap.empty) {
          setRiderApplication(null);
        } else {
          const d = snap.docs[0];
          setRiderApplication({ ...(d.data() as Omit<RiderApplication, 'id'>), id: d.id });
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'rider_applications')
    );

    const ownedRestQuery = query(
      collection(db, 'restaurants'),
      where('ownerId', '==', uid),
      limit(10)
    );
    const unsubOwnedRest = onSnapshot(
      ownedRestQuery,
      (snap) => {
        setDirectOwnedRestaurants(
          snap.docs.map((d) => ({ ...(d.data() as Omit<Restaurant, 'id'>), id: d.id }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'restaurants')
    );

    const staffQuery = query(
      collectionGroup(db, 'staff'),
      where('uid', '==', uid),
      limit(10)
    );
    const unsubStaff = onSnapshot(
      staffQuery,
      (snap) => {
        const activeList = snap.docs
          .map((d) => d.data() as RestaurantStaffMember)
          .filter((s) => s.isActive);
        setStaffEntries(activeList);
      },
      () => {
        // Collection group may not have records yet
        setStaffEntries([]);
      }
    );

    const restAppQuery = query(
      collection(db, 'restaurant_applications'),
      where('applicantUid', '==', uid),
      limit(5)
    );
    const unsubRestApp = onSnapshot(
      restAppQuery,
      (snap) => {
        if (snap.empty) {
          setRestaurantApplication(null);
        } else {
          const sorted = snap.docs
            .map((d) => ({ ...(d.data() as Omit<RestaurantApplication, 'id'>), id: d.id }))
            .sort((a, b) => {
              const ta = extractDate(a.updatedAt)?.getTime() ?? 0;
              const tb = extractDate(b.updatedAt)?.getTime() ?? 0;
              return tb - ta;
            });
          setRestaurantApplication(sorted[0]);
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'restaurant_applications')
    );

    return () => {
      unsubProfile();
      unsubPrivate();
      unsubRoles();
      unsubRider();
      unsubApp();
      unsubOwnedRest();
      unsubStaff();
      unsubRestApp();
    };
  }, [authReady, uid, emailVerified, verificationTick]);

  // Resolve parent restaurant docs for active staff assignments
  useEffect(() => {
    if (!uid || staffEntries.length === 0) {
      setStaffRestaurants([]);
      return;
    }
    let cancelled = false;
    Promise.all(
      staffEntries.map(async (entry) => {
        try {
          const snap = await getDoc(doc(db, 'restaurants', entry.restaurantId));
          if (snap.exists()) {
            return { ...(snap.data() as Omit<Restaurant, 'id'>), id: snap.id };
          }
        } catch {
          // Ignore single restaurant fetch error
        }
        return null;
      })
    ).then((items) => {
      if (!cancelled) {
        setStaffRestaurants(items.filter((r): r is Restaurant => Boolean(r)));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [uid, staffEntries]);

  const ownedRestaurants: Restaurant[] = React.useMemo(() => {
    const map = new Map<string, Restaurant>();
    directOwnedRestaurants.forEach((r) => map.set(r.id, r));
    staffRestaurants.forEach((r) => {
      if (!map.has(r.id)) map.set(r.id, r);
    });
    return Array.from(map.values());
  }, [directOwnedRestaurants, staffRestaurants]);

  useEffect(() => {
    if (ownedRestaurants.length === 0) {
      setSelectedRestaurantId(null);
      return;
    }
    if (!selectedRestaurantId || !ownedRestaurants.some((r) => r.id === selectedRestaurantId)) {
      setSelectedRestaurantId(ownedRestaurants[0].id);
    }
  }, [ownedRestaurants, selectedRestaurantId]);

  const activeRestaurant = React.useMemo(
    () => ownedRestaurants.find((r) => r.id === selectedRestaurantId) ?? ownedRestaurants[0] ?? null,
    [ownedRestaurants, selectedRestaurantId]
  );

  const restaurantStaffRole: 'owner' | 'manager' | 'kitchen' | null = React.useMemo(() => {
    if (!uid || !activeRestaurant) return null;
    if (activeRestaurant.ownerId === uid) return 'owner';
    const match = staffEntries.find((s) => s.restaurantId === activeRestaurant.id && s.isActive);
    return match ? match.role : null;
  }, [uid, activeRestaurant, staffEntries]);

  const isAdmin = Boolean(
    emailVerified &&
      (hasAdminDoc ||
        roles.includes('admin') ||
        roles.includes('super_admin') ||
        user?.email === BOOTSTRAP_ADMIN_EMAIL)
  );

  const isApprovedRider = Boolean(emailVerified && riderProfile?.status === 'approved');
  const isApprovedRestaurant = Boolean(
    emailVerified &&
      ownedRestaurants.length > 0 &&
      activeRestaurant?.status !== 'suspended' &&
      restaurantApplication?.status !== 'blocked' &&
      restaurantApplication?.status !== 'suspended'
  );

  const accountStatus: AccountStatus = userProfile?.status ?? 'active';
  const isAccountRestricted = accountStatus === 'suspended' || accountStatus === 'blocked';

  const resolvedStoredMode: ActiveMode =
    isApprovedRider && userProfile?.activeMode === 'rider'
      ? 'rider'
      : isApprovedRestaurant && userProfile?.activeMode === 'restaurant'
      ? 'restaurant'
      : 'customer';

  const activeMode: ActiveMode =
    localModeOverride === 'restaurant' && isApprovedRestaurant
      ? 'restaurant'
      : localModeOverride === 'rider' && isApprovedRider
      ? 'rider'
      : localModeOverride === 'customer'
      ? 'customer'
      : resolvedStoredMode;

  const setActiveMode = useCallback(
    async (mode: ActiveMode) => {
      if (!uid) return;
      if (mode === 'rider' && !isApprovedRider) {
        throw new Error('Only approved riders can switch to Rider Mode.');
      }
      if (mode === 'restaurant' && !isApprovedRestaurant) {
        throw new Error('Only Admin-approved restaurants or active staff can open Restaurant Panel.');
      }
      setLocalModeOverride(mode);
      if (mode === 'restaurant' && !roles.includes('restaurant')) {
        // Active staff member without restaurant role in user_roles: switch via local state safely
        return;
      }
      try {
        await updateDoc(doc(db, 'users', uid), {
          activeMode: mode,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [uid, isApprovedRider, isApprovedRestaurant, roles]
  );

  const updateLanguagePreference = useCallback(
    async (lang: AppLanguage) => {
      if (!uid || !emailVerified) return;
      try {
        await updateDoc(doc(db, 'users', uid), {
          language: lang,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    },
    [uid, emailVerified]
  );

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const registerWithEmail = useCallback(
    async (displayName: string, email: string, password: string) => {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, {
        displayName: clampString(displayName, 100),
      });
      await sendEmailVerification(cred.user);
      setUser(auth.currentUser);
    },
    []
  );

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    const current = auth.currentUser;
    if (!current || !current.email) {
      throw new Error('No email/password session active.');
    }
    const cred = EmailAuthProvider.credential(current.email, currentPassword);
    await reauthenticateWithCredential(current, cred);
    await updatePassword(current, newPassword);
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  }, []);

  const refreshVerification = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    setUser({ ...auth.currentUser } as User);
    setVerificationTick((t) => t + 1);
    return Boolean(auth.currentUser.emailVerified);
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        authReady,
        user,
        needsEmailVerification,
        userProfile,
        privateInfo,
        roles,
        riderProfile,
        riderApplication,
        ownedRestaurants,
        activeRestaurant,
        selectedRestaurantId,
        setSelectedRestaurantId,
        restaurantApplication,
        restaurantStaffRole,
        isAdmin,
        isApprovedRider,
        isApprovedRestaurant,
        accountStatus,
        isAccountRestricted,
        activeMode,
        setActiveMode,
        updateLanguagePreference,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        changePassword,
        resetPassword,
        resendVerificationEmail,
        refreshVerification,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
