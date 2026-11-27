import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import Purchases, { LOG_LEVEL } from "react-native-purchases";
import type { CustomerInfo, PurchasesPackage } from "react-native-purchases";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/src/auth/auth-context";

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
  const { user, localOnly, status } = useAuth();
  const rcEnabled = configured;
  // Purchases must belong to the signed-in account, never to an anonymous id.
  const userId = status === "authenticated" && !localOnly ? user?.user_id : undefined;
  const boundId = useRef<string | null>(null);
  const [identityError, setIdentityError] = useState<string | null>(null);

  useEffect(() => {
    if (!rcEnabled) return;
    (async () => {
      try {
        if (userId && boundId.current !== userId) {
          const { customerInfo } = await Purchases.logIn(userId);
          boundId.current = userId; setIdentityError(null);
          queryClient.setQueryData(["revenuecat", "customer-info"], customerInfo);
        } else if (!userId && boundId.current) {
          await Purchases.logOut(); boundId.current = null;
          await queryClient.invalidateQueries({ queryKey: ["revenuecat", "customer-info"] });
        }
      } catch {
        setIdentityError("We couldn’t link purchases to your account. Check your connection and reopen the app.");
      }
    })();
  }, [userId, rcEnabled, queryClient]);

  const customerInfoQuery = useQuery({ queryKey: ["revenuecat", "customer-info"], queryFn: () => Purchases.getCustomerInfo(), enabled: rcEnabled, staleTime: 60 * 1000 });
  const offeringsQuery = useQuery({ queryKey: ["revenuecat", "offerings"], queryFn: () => Purchases.getOfferings(), enabled: rcEnabled, staleTime: 300 * 1000 });

  useEffect(() => {
    if (!rcEnabled) return;
    const listener = (info: CustomerInfo) => queryClient.setQueryData(["revenuecat", "customer-info"], info);
    Purchases.addCustomerInfoUpdateListener(listener);
    return () => { Purchases.removeCustomerInfoUpdateListener(listener); };
  }, [queryClient, rcEnabled]);

  const purchaseMutation = useMutation({
    mutationFn: async (packageToPurchase: PurchasesPackage) => {
      const id = (await Purchases.getCustomerInfo()).originalAppUserId;
      if (id.startsWith("$RCAnonymousID:")) throw new Error("identity_not_ready");
      const { customerInfo } = await Purchases.purchasePackage(packageToPurchase);
      return customerInfo;
    },
  });
  const restoreMutation = useMutation({ mutationFn: () => Purchases.restorePurchases() });

  const originalAppUserId = customerInfoQuery.data?.originalAppUserId;
  const identityReady = !!userId && !!originalAppUserId && !originalAppUserId.startsWith("$RCAnonymousID:");
  // Paid status comes only from the store entitlement of the signed-in account.
  const isSubscribed = identityReady && customerInfoQuery.data?.entitlements.active?.[REVENUECAT_ENTITLEMENT_IDENTIFIER] !== undefined;

  return {
    available: rcEnabled,
    customerInfo: customerInfoQuery.data,
    offerings: offeringsQuery.data,
    isSubscribed,
    identityReady,
    identityError,
    isLoading: rcEnabled && (customerInfoQuery.isLoading || offeringsQuery.isLoading),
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
