"use client";

// This file manages global customer auth modal state and server-seeded session awareness without browser token storage.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { CustomerAuthModal } from "./CustomerAuthModal";

// This union defines the supported customer authentication tabs inside the storefront modal.
export type CustomerAuthMode = "login" | "register";

// This interface defines the safe public user fields passed from the server layout.
export interface CustomerSessionUser {
  id: string;
  name: string;
  email: string;
  role: "CUSTOMER" | "ADMIN";
}

// This interface describes the state and actions exposed to storefront components.
export interface CustomerAuthModalContextValue {
  isOpen: boolean;
  mode: CustomerAuthMode;
  user: CustomerSessionUser | null;
  isAuthenticated: boolean;
  openAuthModal: (mode?: CustomerAuthMode) => void;
  closeAuthModal: () => void;
  setMode: (mode: CustomerAuthMode) => void;
  markAuthenticated: (nextUser?: CustomerSessionUser | null) => void;
  refreshSession: () => Promise<void>;
}

// This context holds shared customer auth modal controls and in-memory session state.
const CustomerAuthModalContext = createContext<CustomerAuthModalContextValue | null>(null);

// This provider accepts server-seeded initialUser to avoid noisy unauthenticated /api/auth/me 401 requests on mount.
export function CustomerAuthModalProvider({
  children,
  initialUser,
}: {
  children: ReactNode;
  initialUser?: CustomerSessionUser | null;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<CustomerAuthMode>("login");
  const [user, setUser] = useState<CustomerSessionUser | null>(initialUser ?? null);
  const [isAuthenticated, setIsAuthenticated] = useState(Boolean(initialUser));

  // This effect syncs client state when server-seeded initialUser updates after router.refresh().
  useEffect(() => {
    if (initialUser === undefined) return;
    setUser(initialUser);
    setIsAuthenticated(Boolean(initialUser));
  }, [initialUser]);

  // This callback checks the HttpOnly session cookie via /api/auth/me and treats 401 quietly as logged out.
  const refreshSession = useCallback(async () => {
    try {
      const response = await fetch("/api/auth/me", { method: "GET" });
      if (!response.ok) {
        setUser(null);
        setIsAuthenticated(false);
        return;
      }
      const body = await response.json().catch(() => null);
      if (body?.data?.id) {
        setUser({
          id: body.data.id,
          name: body.data.name ?? "",
          email: body.data.email ?? "",
          role: body.data.role ?? "CUSTOMER",
        });
        setIsAuthenticated(true);
      } else {
        setUser(null);
        setIsAuthenticated(false);
      }
    } catch {
      // This branch degrades quietly to logged-out state when offline or unavailable.
      setUser(null);
      setIsAuthenticated(false);
    }
  }, []);

  // This effect runs a fallback probe only when initialUser was not provided by the server layout.
  useEffect(() => {
    if (initialUser !== undefined) return;
    void refreshSession();
  }, [initialUser, refreshSession]);

  // This callback opens the modal directly to the requested customer auth mode.
  const openAuthModal = useCallback((nextMode: CustomerAuthMode = "login") => {
    setMode(nextMode);
    setIsOpen(true);
  }, []);

  // This callback closes the customer auth modal.
  const closeAuthModal = useCallback(() => {
    setIsOpen(false);
  }, []);

  // This callback updates in-memory authenticated state immediately after login or registration.
  const markAuthenticated = useCallback((nextUser?: CustomerSessionUser | null) => {
    if (nextUser) setUser(nextUser);
    setIsAuthenticated(true);
  }, []);

  const value = useMemo<CustomerAuthModalContextValue>(
    () => ({
      isOpen,
      mode,
      user,
      isAuthenticated,
      openAuthModal,
      closeAuthModal,
      setMode,
      markAuthenticated,
      refreshSession,
    }),
    [isOpen, mode, user, isAuthenticated, openAuthModal, closeAuthModal, markAuthenticated, refreshSession],
  );

  return (
    <CustomerAuthModalContext.Provider value={value}>
      {children}
      <CustomerAuthModal />
    </CustomerAuthModalContext.Provider>
  );
}

// This hook accesses the customer auth modal context and requires provider placement.
export function useCustomerAuthModal(): CustomerAuthModalContextValue {
  const context = useContext(CustomerAuthModalContext);
  if (!context) {
    throw new Error("useCustomerAuthModal must be used within a CustomerAuthModalProvider.");
  }
  return context;
}

// This hook safely reads the customer auth modal context when rendered in isolated tests.
export function useOptionalCustomerAuthModal(): CustomerAuthModalContextValue | null {
  return useContext(CustomerAuthModalContext);
}
