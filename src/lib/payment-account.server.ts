/**
 * School payment-account server functions (owner-only).
 *
 * Lets the owner connect the school's bank account to Paystack as a
 * SUBACCOUNT, so fee payments settle to the school. The PAYSTACK_SECRET_KEY
 * is used only here on the server — never sent to the browser.
 *
 * Idempotent: if the school already has a subaccount code, it is reused
 * rather than creating a duplicate.
 */
import { createServerFn } from "@tanstack/react-start";
import { paystackMode } from "./paystack-mode";
import { createClient } from "@supabase/supabase-js";

import { requireAuth } from "./auth-guard.server";

const PAYSTACK_BASE = "https://api.paystack.co";

function svcClient() {
  const url = process.env["SUPABASE_URL"] ?? "";
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
  const m = url.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/);
  const apiUrl = m ? `https://${m[1]}.supabase.co` : url;
  return createClient(apiUrl, key, { auth: { persistSession: false } });
}

function rawRole(role: string): string {
  return role === "finance_staff" ? "finance" : role;
}

async function requireOwner(schoolId: string) {
  const auth = await requireAuth();
  if (!auth.ok) return auth;
  if (!auth.user.schoolId || auth.user.schoolId !== schoolId) {
    return { ok: false as const, error: "You do not have access to this school." };
  }
  if (rawRole(auth.user.role) !== "owner") {
    return { ok: false as const, error: "Only the school owner can manage the payment account." };
  }
  return auth;
}

function secret() {
  const k = process.env["PAYSTACK_SECRET_KEY"];
  if (!k) return null;
  return k.trim();
}

export type Bank = { name: string; code: string };

/** List Nigerian banks supported by Paystack (for the account dropdown). */
export const listPaystackBanksServer = createServerFn({ method: "POST" })
  .validator((_: void) => _)
  .handler(async (): Promise<{ ok: true; banks: Bank[] } | { ok: false; error: string }> => {
    const k = secret();
    if (!k) return { ok: false, error: "Paystack is not configured." };
    const res = await fetch(`${PAYSTACK_BASE}/bank?country=nigeria&use_cursor=false`, {
      headers: { Authorization: `Bearer ${k}` },
    });
    const json: any = await res.json();
    if (!json?.status) return { ok: false, error: json?.message ?? "Could not load banks." };
    // Paystack's list contains banks that share a code (e.g. mobile variants
    // of the same bank). Keep the first entry per code so React keys and
    // Select values stay unique downstream.
    const banks: Bank[] = (json.data ?? [])
      .filter((b: any) => b.active !== false)
      .map((b: any) => ({ name: b.name, code: b.code }))
      .filter((b: Bank, i: number, arr: Bank[]) => arr.findIndex((x) => x.code === b.code) === i);
    return { ok: true, banks };
  });

export type PaymentAccountStatus = {
  connected: boolean;
  subaccountCode: string | null;
  businessName: string | null;
  accountName: string | null;
  accountNumber: string | null; // masked
  settlementBank: string | null;
  paystackVerified: boolean | null;
};

/** Owner-only: read the school's payment-account status. */
export const getSchoolPaymentAccountServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true; status: PaymentAccountStatus } | { ok: false; error: string }> => {
    const auth = await requireOwner(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();

    // Try the full column set (post-migration). If columns don't exist yet
    // (migration 0002 not applied), fall back to just the school name.
    let school: any = null;
    const { data: full, error: fullErr } = await sb
      .from("schools")
      .select("name,paystack_subaccount_code,settlement_bank,account_number,account_name,paystack_connected,paystack_mode")
      .eq("id", data.schoolId)
      .maybeSingle();
    if (fullErr && /column.*does not exist|Could not find/i.test(fullErr.message)) {
      const { data: basic, error: basicErr } = await sb
        .from("schools")
        .select("name")
        .eq("id", data.schoolId)
        .maybeSingle();
      if (basicErr || !basic) return { ok: false, error: basicErr?.message ?? "School not found." };
      school = basic;
    } else if (fullErr || !full) {
      return { ok: false, error: fullErr?.message ?? "School not found." };
    } else {
      school = full;
    }

    const masked = school.account_number
      ? school.account_number.replace(/.(?=.{4})/g, "•")
      : null;

    return {
      ok: true,
      status: {
        connected:
          !!school.paystack_subaccount_code &&
          school.paystack_connected !== false &&
          (school.paystack_mode ?? "test") === paystackMode(),
        subaccountCode: school.paystack_subaccount_code ?? null,
        businessName: school.name ?? null,
        accountName: school.account_name ?? null,
        accountNumber: masked,
        settlementBank: school.settlement_bank ?? null,
        paystackVerified: school.paystack_connected ?? null,
      },
    };
  });

/** Ask the bank (through Paystack) whose account this is. Returns null when it cannot be checked. */
async function resolveAccountName(k: string, bankCode: string, accountNumber: string): Promise<{ name: string | null; error: string | null }> {
  try {
    const res = await fetch(
      `${PAYSTACK_BASE}/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`,
      { headers: { Authorization: `Bearer ${k}` } },
    );
    const json: any = await res.json();
    if (json?.status && json?.data?.account_name) return { name: String(json.data.account_name), error: null };
    return { name: null, error: json?.message ?? "Could not verify the account." };
  } catch {
    return { name: null, error: "Could not reach Paystack to verify the account." };
  }
}

/** Owner-only: show the real account name before connecting, so typos are caught. */
export const resolveBankAccountServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string; bankCode: string; accountNumber: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true; accountName: string | null; note?: string } | { ok: false; error: string }> => {
    const auth = await requireOwner(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };
    if (!data.bankCode || !/^\d{10}$/.test(data.accountNumber ?? "")) return { ok: false, error: "Enter the bank and a 10-digit account number." };
    const k = secret();
    if (!k) return { ok: false, error: "Paystack is not configured." };
    // Test keys cannot look up real accounts, so skip the check there.
    if (k.startsWith("sk_test_")) return { ok: true, accountName: null, note: "Test mode: account name check skipped." };
    const r = await resolveAccountName(k, data.bankCode, data.accountNumber);
    if (r.name) return { ok: true, accountName: r.name };
    return { ok: false, error: r.error ?? "Could not verify the account." };
  });

export type ConnectAccountInput = {
  schoolId: string;
  businessName: string;
  bankCode: string;
  bankName: string;
  accountNumber: string;
};

/** Owner-only: create (or reuse) a Paystack subaccount for the school. */
export const connectSchoolPaymentAccountServer = createServerFn({ method: "POST" })
  .validator((input: ConnectAccountInput) => input)
  .handler(async ({ data }): Promise<{ ok: true; subaccountCode: string } | { ok: false; error: string }> => {
    const auth = await requireOwner(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };
    if (!data.businessName?.trim()) return { ok: false, error: "Business name is required." };
    if (!data.bankCode) return { ok: false, error: "Select a settlement bank." };
    if (!/^\d{10}$/.test(data.accountNumber ?? "")) return { ok: false, error: "Enter a valid 10-digit account number." };

    const k = secret();
    if (!k) return { ok: false, error: "Paystack is not configured." };

    const sb = svcClient();

    // 0. Check the account really exists and belongs to the name we will store.
    let accountName = data.businessName.trim();
    if (!k.startsWith("sk_test_")) {
      const r = await resolveAccountName(k, data.bankCode, data.accountNumber);
      if (!r.name) return { ok: false, error: `We could not verify that account. ${r.error ?? ""} Check the bank and account number.`.trim() };
      accountName = r.name;
    }

    // 1. Reuse an existing subaccount if one already exists for this school.
    const { data: school } = await sb
      .from("schools")
      .select("paystack_subaccount_code,paystack_mode")
      .eq("id", data.schoolId)
      .maybeSingle();

    // A subaccount made with the other kind of key (test vs live) does not exist here.
    let subaccountCode =
      (school?.paystack_mode ?? "test") === paystackMode() ? (school?.paystack_subaccount_code ?? null) : null;

    if (subaccountCode) {
      // Update the existing subaccount's bank details rather than create a new one.
      let upd: any = null;
      try {
        const r = await fetch(`${PAYSTACK_BASE}/subaccount/${encodeURIComponent(subaccountCode)}`, {
          method: "PUT",
          headers: { Authorization: `Bearer ${k}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            business_name: data.businessName.trim(),
            settlement_bank: data.bankCode,
            account_number: data.accountNumber,
          }),
        });
        upd = await r.json();
      } catch {
        return { ok: false, error: "Could not reach Paystack. Nothing was changed. Please try again." };
      }
      // Never report success if Paystack refused the change.
      if (!upd?.status) return { ok: false, error: upd?.message ?? "Paystack did not accept the new bank details." };
    } else {
      // 2. Create a new subaccount.
      const res = await fetch(`${PAYSTACK_BASE}/subaccount`, {
        method: "POST",
        headers: { Authorization: `Bearer ${k}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          business_name: data.businessName.trim(),
          settlement_bank: data.bankCode,
          account_number: data.accountNumber,
          percentage_charge: 0,
        }),
      });
      const json: any = await res.json();
      if (!json?.status || !json?.data?.subaccount_code) {
        return { ok: false, error: json?.message ?? "Paystack could not create the subaccount." };
      }
      subaccountCode = json.data.subaccount_code;
    }

    // 3. Persist against the school.
    const { error } = await sb
      .from("schools")
      .update({
        paystack_subaccount_code: subaccountCode,
        settlement_bank: data.bankName,
        account_number: data.accountNumber,
        account_name: accountName,
        paystack_connected: true,
        paystack_mode: paystackMode(),
      })
      .eq("id", data.schoolId);

    if (error) {
      // subaccount_code column may be absent pre-migration.
      if (/paystack_subaccount_code|Could not find|column/.test(error.message)) {
        return {
          ok: false,
          error: "Subaccount created but could not be saved to the school record. Apply migration 0002 to store it.",
        };
      }
      return { ok: false, error: error.message };
    }

    return { ok: true, subaccountCode };
  });

/** Owner-only: verify the subaccount still exists on Paystack (test connection). */
export const testPaystackSubaccountServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true; verified: boolean } | { ok: false; error: string }> => {
    const auth = await requireOwner(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };
    const k = secret();
    if (!k) return { ok: false, error: "Paystack is not configured." };
    const sb = svcClient();
    const { data: school, error: colErr } = await sb
      .from("schools")
      .select("paystack_subaccount_code")
      .eq("id", data.schoolId)
      .maybeSingle();
    if (colErr && /column.*does not exist|Could not find/i.test(colErr.message)) {
      return { ok: false, error: "No Paystack subaccount is connected yet." };
    }
    const code = school?.paystack_subaccount_code;
    if (!code) return { ok: false, error: "No Paystack subaccount is connected yet." };
    const res = await fetch(`${PAYSTACK_BASE}/subaccount/${encodeURIComponent(code)}`, {
      headers: { Authorization: `Bearer ${k}` },
    });
    const json: any = await res.json();
    if (!json?.status) return { ok: false, error: json?.message ?? "Subaccount lookup failed." };
    return { ok: true, verified: !!json.data?.subaccount_code };
  });

/** Owner-only: disconnect the school's payment account. Fee payments stop until a new one is connected. */
export const disconnectSchoolPaymentAccountServer = createServerFn({ method: "POST" })
  .validator((input: { schoolId: string }) => input)
  .handler(async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
    const auth = await requireOwner(data.schoolId);
    if (!auth.ok) return { ok: false, error: auth.error };
    const sb = svcClient();
    const { error } = await sb
      .from("schools")
      .update({
        paystack_connected: false,
        paystack_mode: null,
        paystack_subaccount_code: null,
        settlement_bank: null,
        account_number: null,
        account_name: null,
      })
      .eq("id", data.schoolId);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  });
