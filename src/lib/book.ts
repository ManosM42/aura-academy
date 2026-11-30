// src/lib/book.ts
import { supabase } from "@/lib/supabase";
import { tNow } from "@/lib/i18n";

export interface BookSettings {
  id: number;
  title: string;
  price_cents: number;
  shipping_cents: number;
  currency: string;
  stock: number | null;
  is_active: boolean;
  updated_at: string;
}

export type BookOrderStatus =
  | "pending"
  | "paid"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "refunded";

export interface BookOrder {
  id: string;
  created_at: string;
  status: BookOrderStatus;
  quantity: number;
  unit_price_cents: number;
  /** Price per copy before the member discount (null on older orders). */
  list_unit_price_cents?: number | null;
  discount_percent?: number | null;
  shipping_cents: number;
  total_cents: number;
  currency: string;
  full_name: string;
  email: string;
  phone: string;
  address_line1: string;
  address_line2: string | null;
  city: string;
  region: string | null;
  postal_code: string;
  country: string;
  notes: string | null;
  tracking_number: string | null;
  admin_note: string | null;
  paid_at: string | null;
  shipped_at: string | null;
}

export interface ShippingInput {
  quantity: number;
  fullName: string;
  email: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
  notes: string;
}

export function formatMoney(cents: number, currency = "eur"): string {
  return new Intl.NumberFormat("el-GR", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(cents / 100);
}

const ERROR_TEXT: Record<string, string> = {
  get invalid_input() { return tNow("bkm.1"); },
  get sold_out() { return tNow("bkm.2"); },
  get book_unavailable() { return tNow("bkm.3"); },
  get not_found() { return tNow("bkm.4"); },
  get server_error() { return tNow("bkm.5"); },
};

async function invoke<T>(name: string, body: unknown): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });

  if (error) {
    const res = (error as { context?: Response }).context;
    if (res && typeof res.json === "function") {
      try {
        const payload = (await res.json()) as { error?: string };
        if (payload?.error) throw new Error(ERROR_TEXT[payload.error] ?? payload.error);
      } catch (e) {
        if (e instanceof Error && e.message) throw e;
      }
    }
    throw new Error(error.message || "Request failed.");
  }

  const payload = data as { error?: string } | null;
  if (payload?.error) throw new Error(ERROR_TEXT[payload.error] ?? payload.error);
  return data as T;
}

/* ------------------------------ public ------------------------------ */

export async function getBookSettings(): Promise<BookSettings | null> {
  const { data, error } = await supabase
    .from("book_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as BookSettings | null) ?? null;
}

export function createBookCheckout(input: ShippingInput) {
  return invoke<{
    /** Viva's secure payment page: the customer is sent here to pay. */
    redirectUrl: string;
    orderId: string;
    /** Final amount to be charged (member price + shipping), decided by the server. */
    totalCents: number;
    unitPriceCents?: number;
    discountPercent?: number;
  }>(
    "create-book-checkout",
    input,
  );
}

export function confirmBookOrder(orderId: string) {
  return invoke<{ status: BookOrderStatus }>("confirm-book-order", { orderId });
}

/* ------------------------------- admin ------------------------------ */

export async function updateBookSettings(patch: {
  title: string;
  price_cents: number;
  shipping_cents: number;
  stock: number | null;
  is_active: boolean;
}): Promise<BookSettings> {
  const { data, error } = await supabase
    .from("book_settings")
    .upsert({ id: 1, ...patch })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as BookSettings;
}

export async function getBookOrders(): Promise<BookOrder[]> {
  const { data, error } = await supabase
    .from("book_orders")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as BookOrder[];
}

export async function updateBookOrder(
  id: string,
  patch: {
    status: BookOrderStatus;
    tracking_number: string | null;
    admin_note: string | null;
    shipped_at?: string;
  },
): Promise<BookOrder> {
  const { data, error } = await supabase
    .from("book_orders")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as BookOrder;
}