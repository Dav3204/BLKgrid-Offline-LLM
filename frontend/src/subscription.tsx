import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import Purchases, { LOG_LEVEL } from "react-native-purchases";
import type { CustomerInfo, PurchasesPackage } from "react-native-purchases";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/src/auth/auth-context";
import { cacheEntitlement, entitlementActive, readEntitlement, SavedEntitlement } from '@/src/entitlement-cache';

const REVENUECAT_TEST_API_KEY = process.env.EXPO_PUBLIC_REVENUECAT_TEST_API_KEY;
const REVENUECAT_IOS_API_KEY = process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY;
const REVENUECAT_ANDROID_API_KEY = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY;

export const REVENUECAT_ENTITLEMENT_IDENTIFIER = "pro";

// Web preview uses the Test Store; there is no store on production web.
let configured = false;
export const storeIsSimulated = Platform.OS === "web" || __DEV__;

function getRevenueCatApiKey() {
  // Only the key for the platform that is running is needed.
  const key = Platform.OS === "web" || __DEV__ ? REVENUECAT_TEST_API_KEY : Platform.OS === "ios" ? REVENUECAT_IOS_API_KEY : REVENUECAT_ANDROID_API_KEY;
  if (!key) throw new Error("RevenueCat public API key not found for this platform");
  return key;
}

export function initializeRevenueCat() {
  if (Platform.OS === "web" && !__DEV__) return;
  Purchases.setLogLevel(__DEV__ ? LOG_LEVEL.DEBUG : LOG_LEVEL.WARN);
  const apiKey = getRevenueCatApiKey();
  // A Test Store key makes the store SDK stop a release build at launch; leave purchases off instead.
  if (Platform.OS !== "web" && !__DEV__ && apiKey.startsWith("test_")) return;
  Purchases.configure({ apiKey });
  configured = true;
}

function useSubscriptionContext() {
  const queryClient = useQueryClient();
  const { user, localOnly, status, offlineSession } = useAuth();
  const rcEnabled = configured;
  // Purchases must belong to the signed-in account, never to an anonymous id.
  const userId = status === "authenticated" && !localOnly ? user?.user_id : undefined;
  const boundId = useRef<string | null>(null);
  const [boundOwner, setBoundOwner] = useState<string | null>(null);
  const [identityError, setIdentityError] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedEntitlement | null>(null); const [cacheReady, setCacheReady] = useState(false);
  const [clock, setClock] = useState(() => Date.now());
  const activeOwner = useRef(userId); useEffect(() => { activeOwner.current = userId; }, [userId]);
  useEffect(() => {
    let alive = true;
    Promise.resolve().then(() => { if (!alive) return null; setSaved(null); setCacheReady(false); return userId ? readEntitlement(userId) : null; }).then(value => { if (alive) { setSaved(value); setClock(Date.now()); } }).finally(() => { if (alive) setCacheReady(true); });
    return () => { alive = false; };
  }, [userId]);
  useEffect(() => { if (!saved?.expiresAt) return; const expires = Date.parse(saved.expiresAt); if (!Number.isFinite(expires) || expires <= Date.now()) return; const timer = setTimeout(() => setClock(Date.now()), Math.min(expires - Date.now() + 50, 2147483647)); return () => clearTimeout(timer); }, [saved, clock]);

  useEffect(() => {
    if (!rcEnabled) return; let alive = true;
    (async () => {
      try {
        if (userId && boundId.current !== userId) {
          // SDK identity is cached on-device. Do not force a network login for the same account.
          const sdkId = await Purchases.getAppUserID();
          const customerInfo = sdkId === userId ? await Purchases.getCustomerInfo() : (await Purchases.logIn(userId)).customerInfo;
          if (!alive || activeOwner.current !== userId) return;
          boundId.current = userId; setBoundOwner(userId); setClock(Date.now()); setIdentityError(null);
          queryClient.setQueryData(["revenuecat", "customer-info", userId], customerInfo);
          const snapshot = await cacheEntitlement(userId, customerInfo); if (alive) setSaved(snapshot);
        } else if (!userId && boundId.current) {
          await Purchases.logOut(); boundId.current = null; if (alive) setBoundOwner(null);
          await queryClient.invalidateQueries({ queryKey: ["revenuecat", "customer-info"] });
        }
      } catch {
        if (alive) setIdentityError("Connect to the internet to link or restore purchases. Previously verified on-device access remains available until its expiry.");
      }
    })();
    return () => { alive = false; };
  }, [userId, rcEnabled, queryClient, offlineSession]);

  const customerInfoQuery = useQuery({ queryKey: ["revenuecat", "customer-info", userId], queryFn: async () => { if (await Purchases.getAppUserID() !== userId) throw new Error('identity_not_ready'); return Purchases.getCustomerInfo(); }, enabled: rcEnabled && !!userId && !offlineSession, staleTime: 60 * 1000, retry: false });
  const offeringsQuery = useQuery({ queryKey: ["revenuecat", "offerings"], queryFn: () => Purchases.getOfferings(), enabled: rcEnabled && !offlineSession, staleTime: 300 * 1000, retry: false });

  useEffect(() => {
    if (!rcEnabled) return;
    const listener = async (info: CustomerInfo) => {
      const owner = activeOwner.current;
      if (!owner || boundId.current !== owner || await Purchases.getAppUserID().catch(() => null) !== owner) return;
      queryClient.setQueryData(["revenuecat", "customer-info", owner], info);
      const snapshot = await cacheEntitlement(owner, info).catch(() => null);
      if (snapshot && activeOwner.current === owner) { setSaved(snapshot); setClock(Date.now()); }
    };
    Purchases.addCustomerInfoUpdateListener(listener);
    return () => { Purchases.removeCustomerInfoUpdateListener(listener); };
  }, [queryClient, rcEnabled]);

  const purchaseMutation = useMutation({
    mutationFn: async (packageToPurchase: PurchasesPackage) => {
      const id = await Purchases.getAppUserID();
      if (!userId || id !== userId || offlineSession) throw new Error("identity_not_ready");
      const { customerInfo } = await Purchases.purchasePackage(packageToPurchase);
      queryClient.setQueryData(["revenuecat", "customer-info", userId], customerInfo);
      const snapshot = await cacheEntitlement(userId, customerInfo); if (activeOwner.current === userId) setSaved(snapshot);
      return customerInfo;
    },
  });
  const restoreMutation = useMutation({ mutationFn: async () => { if (!userId || offlineSession || await Purchases.getAppUserID() !== userId) throw new Error('identity_not_ready'); const info = await Purchases.restorePurchases(); queryClient.setQueryData(["revenuecat", "customer-info", userId], info); const snapshot = await cacheEntitlement(userId, info); if (activeOwner.current === userId) setSaved(snapshot); return info; } });

  const originalAppUserId = customerInfoQuery.data?.originalAppUserId;
  const identityReady = !!userId && boundOwner === userId && !!originalAppUserId && !offlineSession;
  // Paid status comes only from the store entitlement of the signed-in account.
  const livePro = customerInfoQuery.data?.entitlements.active?.[REVENUECAT_ENTITLEMENT_IDENTIFIER];
  const liveActive = !!livePro && (!livePro.expirationDate || Date.parse(livePro.expirationDate) > clock);
  const isSubscribed = customerInfoQuery.data && userId && boundOwner === userId ? liveActive : entitlementActive(saved, userId, clock);

  return {
    available: rcEnabled,
    customerInfo: customerInfoQuery.data,
    offerings: offeringsQuery.data,
    isSubscribed,
    cacheReady,
    identityReady,
    identityError,
    isLoading: !cacheReady || (rcEnabled && !offlineSession && (customerInfoQuery.isLoading || offeringsQuery.isLoading)),
    purchase: purchaseMutation.mutateAsync,
    restore: restoreMutation.mutateAsync,
    isPurchasing: purchaseMutation.isPending,
    isRestoring: restoreMutation.isPending,
  };
}

type SubscriptionContextValue = ReturnType<typeof useSubscriptionContext>;
const Context = createContext<SubscriptionContextValue | null>(null);

export function SubscriptionProvider({ children }: { children: React.ReactNode }) {
  const value = useSubscriptionContext();
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSubscription() {
  const ctx = useContext(Context);
  if (!ctx) throw new Error("useSubscription must be used within a SubscriptionProvider");
  return ctx;
}
