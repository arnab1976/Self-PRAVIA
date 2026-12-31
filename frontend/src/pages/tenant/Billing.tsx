import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Chips, Kpi, PageTitle, Progress, ST, Tabs, Tag, useUI } from "../../components/ui";
import { api, download } from "../../lib/api";
import { useApi } from "../../lib/useApi";

function fmtMoney(amount: number, currency: string) {
  const sym = currency === "INR" ? "₹" : "$";
  return `${sym}${Number(amount || 0).toLocaleString(currency === "INR" ? "en-IN" : "en-US", {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

type CheckoutRequest =
  | { kind: "plan"; plan: any; billingCycle: "monthly" | "annual" }
  | { kind: "topup"; pack: any }
  | { kind: "addon"; addon: any };

function CheckoutModal({
  req,
  overview,
  initialCurrency,
  onDone,
  onClose,
}: {
  req: CheckoutRequest;
  overview: any;
  initialCurrency: "USD" | "INR";
  onDone: (updatedOverview: any) => void;
  onClose: () => void;
}) {
  const ui = useUI();
  const sub = overview.subscription;
  const [currency, setCurrency] = useState<"USD" | "INR">(initialCurrency);
  const [gateway, setGateway] = useState<string>(initialCurrency === "INR" ? "razorpay" : sub.gateway || "stripe");
  const [method, setMethod] = useState<string>(initialCurrency === "INR" ? "UPI AutoPay (pravia@upi)" : "Corporate Card (•••• 4242)");
  const [company, setCompany] = useState<string>(sub.billing_company || "");
  const [email, setEmail] = useState<string>(sub.billing_email || "");
  const [country, setCountry] = useState<string>(initialCurrency === "INR" ? "IN" : sub.billing_country || "US");
  const [taxId, setTaxId] = useState<string>(sub.tax_id || "");
  const [promo, setPromo] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const gwObj = (overview.gateways || []).find((g: any) => g.id === gateway) || overview.gateways?.[0];

  const onGatewayChange = (nextGw: string) => {
    setGateway(nextGw);
    if (nextGw === "razorpay") {
      setCurrency("INR");
      setCountry("IN");
      setMethod("UPI AutoPay (pravia@upi)");
    } else if (nextGw === "stripe") {
      setCurrency("USD");
      if (country === "IN") setCountry("US");
      setMethod("Corporate Card (•••• 4242)");
    } else if (nextGw === "invoice") {
      setMethod("Net-30 Purchase Order (PO)");
    } else {
      setMethod(currency === "INR" ? "Simulated UPI (pravia@upi)" : "Simulated Test Card (•••• 4242)");
    }
  };

  let title = "";
  let baseAmount = 0;
  let creditsInfo = "";
  if (req.kind === "plan") {
    title = `${req.plan.name} (${req.billingCycle === "annual" ? "Annual · 20% off" : "Monthly"})`;
    const m = currency === "INR" ? req.plan.price_inr_monthly : req.plan.price_usd_monthly;
    baseAmount = req.billingCycle === "annual" ? Math.round(m * 12 * 0.8) : m;
    creditsInfo = `${req.plan.monthly_credits} credits/mo · up to ${req.plan.max_targets} targets`;
  } else if (req.kind === "topup") {
    title = req.pack.name;
    baseAmount = currency === "INR" ? req.pack.price_inr : req.pack.price_usd;
    creditsInfo = `+${req.pack.credits} evaluation credits added immediately`;
  } else {
    title = `${req.addon.name} (Monthly Add-On)`;
    baseAmount = currency === "INR" ? req.addon.price_inr_monthly : req.addon.price_usd_monthly;
    creditsInfo = req.addon.summary;
  }

  const promoUpper = promo.trim().toUpperCase();
  const promoPct = promoUpper === "PRAVIA20" ? 20 : promoUpper === "STARTUP15" ? 15 : promoUpper === "AUDIT10" ? 10 : 0;
  const discount = Math.round(baseAmount * promoPct) / 100;
  const subtotal = Math.max(0, baseAmount - discount);
  const tax = currency === "INR" ? Math.round(subtotal * 0.18 * 100) / 100 : 0;
  const total = Math.round((subtotal + tax) * 100) / 100;

  const submit = async () => {
    setErr("");
    setBusy(true);
    try {
      let r: any;
      if (req.kind === "plan") {
        r = await api("/api/billing/checkout", {
          body: {
            plan_id: req.plan.id,
            billing_cycle: req.billingCycle,
            currency,
            gateway,
            payment_method: method,
            billing_email: email,
            billing_company: company,
            billing_country: country,
            tax_id: taxId,
            promo_code: promoUpper,
          },
        });
        ui.toast(`Plan updated to ${req.plan.name} · Invoice ${r.invoice.id}`);
      } else if (req.kind === "topup") {
        r = await api("/api/billing/topup", {
          body: {
            pack_id: req.pack.id,
            currency,
            gateway,
            payment_method: method,
            tax_id: taxId,
            promo_code: promoUpper,
          },
        });
        ui.toast(`+${req.pack.credits} credits added · Invoice ${r.invoice.id}`);
      } else {
        r = await api("/api/billing/addons", {
          body: {
            addon_id: req.addon.id,
            currency,
            gateway,
            payment_method: method,
            tax_id: taxId,
            promo_code: promoUpper,
          },
        });
        ui.toast(`${req.addon.name} activated · Invoice ${r.invoice.id}`);
      }
      onDone(r.overview);
      onClose();
    } catch (e: any) {
      setErr(e.message || "Checkout failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
        <div>
          <h3 style={{ margin: 0 }}>PRAVIA Payment Gateway Checkout</h3>
          <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>{title}</div>
        </div>
        <button className="btn sm" onClick={onClose} aria-label="Close checkout">✕</button>
      </div>

      <div className="callout" style={{ marginBottom: 12, fontSize: 12.5 }}>
        <b>Entitlements unlocked:</b> {creditsInfo}
      </div>

      <div className="field">
        <label className="fl">Choose Payment Gateway</label>
        <div className="grid g2" style={{ gap: 8 }}>
          {(overview.gateways || []).map((g: any) => (
            <div
              key={g.id}
              className={`optcard ${gateway === g.id ? "on" : ""}`}
              style={{ padding: "9px 11px" }}
              onClick={() => onGatewayChange(g.id)}
            >
              <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
                <b style={{ fontSize: 13 }}>{g.name}</b>
                <Tag kind={g.mode === "live" ? "grn" : "p2"}>{g.mode.toUpperCase()}</Tag>
              </div>
              <div className="muted" style={{ fontSize: 11.2, marginTop: 2 }}>{g.region}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid g2">
        <div className="field">
          <label className="fl">Currency</label>
          <select className="f" value={currency} onChange={(e) => setCurrency(e.target.value as "USD" | "INR")}>
            <option value="USD">USD ($) — Global</option>
            <option value="INR">INR (₹) — India (incl. 18% GST)</option>
          </select>
        </div>
        <div className="field">
          <label className="fl">Payment Method</label>
          <select className="f" value={method} onChange={(e) => setMethod(e.target.value)}>
            {(gwObj?.methods || ["Card •••• 4242"]).map((m: string) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid g2">
        <div className="field">
          <label className="fl">Billing Company / Entity</label>
          <input className="f" value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Acme Bank Ltd." />
        </div>
        <div className="field">
          <label className="fl">Billing Email (for receipts)</label>
          <input className="f" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="billing@company.com" />
        </div>
      </div>

      <div className="grid g2">
        <div className="field">
          <label className="fl">{currency === "INR" ? "GSTIN (optional for GST credit)" : "Tax ID / VAT / EIN (optional)"}</label>
          <input className="f" value={taxId} onChange={(e) => setTaxId(e.target.value)} placeholder={currency === "INR" ? "27AABCU9603R1ZM" : "US-12-3456789"} />
        </div>
        <div className="field">
          <label className="fl">Promo Code (try PRAVIA20, STARTUP15, AUDIT10)</label>
          <input className="f" value={promo} onChange={(e) => setPromo(e.target.value)} placeholder="PRAVIA20" />
        </div>
      </div>

      {/* Live Order Summary */}
      <div className="card" style={{ background: "var(--card2)", marginTop: 6 }}>
        <div className="row" style={{ justifyContent: "space-between", fontSize: 13 }}>
          <span>{title}</span>
          <b>{fmtMoney(baseAmount, currency)}</b>
        </div>
        {discount > 0 && (
          <div className="row" style={{ justifyContent: "space-between", fontSize: 12.5, color: "var(--green)", marginTop: 4 }}>
            <span>Promo {promoUpper} (-{promoPct}%)</span>
            <b>-{fmtMoney(discount, currency)}</b>
          </div>
        )}
        {tax > 0 && (
          <div className="row" style={{ justifyContent: "space-between", fontSize: 12.5, color: "var(--muted)", marginTop: 4 }}>
            <span>GST (18%)</span>
            <span>{fmtMoney(tax, currency)}</span>
          </div>
        )}
        <div
          className="row"
          style={{
            justifyContent: "space-between",
            fontSize: 15,
            fontWeight: 800,
            marginTop: 8,
            paddingTop: 8,
            borderTop: "1px solid var(--line)",
          }}
        >
          <span>Total Due {gateway === "invoice" ? "(Net-30 Invoice)" : "Today"}</span>
          <span style={{ color: "var(--teal)" }}>{fmtMoney(total, currency)}</span>
        </div>
      </div>

      <div className="muted" style={{ fontSize: 11.5, marginTop: 8 }}>
        🔒 PCI-DSS safe: PRAVIA never stores raw card numbers or CVV. Checkout tokens are handled via hosted {gwObj?.name || gateway} adapters.
      </div>

      {err && <div className="callout amb mt" style={{ fontSize: 12.5 }}>{err}</div>}

      <div className="row mt" style={{ justifyContent: "flex-end" }}>
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn pri" disabled={busy} onClick={submit}>
          {busy
            ? "Processing..."
            : total === 0
              ? "Activate Free Plan"
              : gateway === "invoice"
                ? `Generate Net-30 Invoice (${fmtMoney(total, currency)})`
                : `Pay ${fmtMoney(total, currency)} & Activate`}
        </button>
      </div>
    </div>
  );
}

export default function Billing() {
  const ui = useUI();
  const nav = useNavigate();
  const { data: overview, error, reload } = useApi<any>("/api/billing/overview");
  const [localOverview, setLocalOverview] = useState<any>(null);
  const [tab, setTab] = useState("plans");
  const [cycle, setCycle] = useState<"monthly" | "annual">("monthly");
  const [currency, setCurrency] = useState<"USD" | "INR">("USD");
  const [refreshing, setRefreshing] = useState(false);

  const data = localOverview || overview;

  useEffect(() => {
    if (overview) {
      setLocalOverview(overview);
      if (overview.subscription?.currency === "INR" || overview.subscription?.currency === "USD") {
        setCurrency(overview.subscription.currency);
      }
      if (overview.subscription?.billing_cycle === "annual" || overview.subscription?.billing_cycle === "monthly") {
        setCycle(overview.subscription.billing_cycle);
      }
    }
  }, [overview]);

  const refreshAll = useCallback((showToast = true) => {
    setRefreshing(true);
    reload();
    setTimeout(() => {
      setRefreshing(false);
      if (showToast) ui.toast("Billing, credits & invoice history refreshed");
    }, 300);
  }, [reload, ui]);

  useEffect(() => {
    const onFocus = () => reload();
    const onVis = () => {
      if (document.visibilityState === "visible") reload();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [reload]);

  const [profileForm, setProfileForm] = useState({
    billing_company: "",
    billing_email: "",
    billing_country: "US",
    tax_id: "",
    gateway: "stripe",
  });

  useEffect(() => {
    if (data?.subscription) {
      setProfileForm({
        billing_company: data.subscription.billing_company || "",
        billing_email: data.subscription.billing_email || "",
        billing_country: data.subscription.billing_country || "US",
        tax_id: data.subscription.tax_id || "",
        gateway: data.subscription.gateway || "stripe",
      });
    }
  }, [data?.subscription?.id, data?.subscription?.tax_id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <div className="callout amb">{error}</div>;
  if (!data) return <p className="muted">Loading billing &amp; plans...</p>;

  const sub = data.subscription;
  const curPlan = data.current_plan;
  const usage = data.usage;
  const refreshedLabel = data.refreshed_at
    ? new Date(data.refreshed_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
    : null;

  const openCheckout = (req: CheckoutRequest) => {
    ui.openModal(
      <CheckoutModal
        req={req}
        overview={data}
        initialCurrency={currency}
        onDone={(next) => setLocalOverview(next)}
        onClose={ui.closeModal}
      />
    );
  };

  const payOpenInvoice = async (invId: string) => {
    try {
      const r = await api<any>(`/api/billing/invoices/${invId}/pay`, { method: "POST" });
      setLocalOverview(r.overview);
      ui.toast(`Invoice ${invId} marked as PAID`);
    } catch (e: any) {
      ui.toast(e.message);
    }
  };

  const saveProfile = async () => {
    try {
      const next = await api<any>("/api/billing/profile", {
        method: "PATCH",
        body: { ...profileForm, currency },
      });
      setLocalOverview(next);
      ui.toast("Billing & tax profile saved");
    } catch (e: any) {
      ui.toast(e.message);
    }
  };

  const creditPct = usage.credits_monthly_allowance
    ? Math.max(0, Math.min(100, (usage.credits_balance / usage.credits_monthly_allowance) * 100))
    : 0;
  const targetPct = usage.targets_limit ? (usage.targets_used / usage.targets_limit) * 100 : 0;

  return (
    <>
      <PageTitle
        title="Billing, Plans & Payment Gateway"
        sub={
          <>
            Hybrid subscription + category-weighted evaluation credits with multi-region checkout (Stripe Global, Razorpay India GST, Enterprise Invoice/PO &amp; Sandbox).
            {refreshedLabel && <span className="muted" style={{ marginLeft: 8, fontSize: 12 }}>· Synced {refreshedLabel}</span>}
          </>
        }
        right={
          <>
            <Chips
              value={currency}
              onChange={(v) => setCurrency(v as "USD" | "INR")}
              items={[
                { v: "USD", l: "USD ($)" },
                { v: "INR", l: "INR (₹ · GST)" },
              ]}
            />
            <button className="btn" disabled={refreshing} onClick={() => refreshAll(true)}>
              {refreshing ? "Refreshing..." : "↻ Refresh"}
            </button>
            <button className="btn pri" onClick={() => setTab("topups")}>
              + Buy Credits
            </button>
          </>
        }
      />

      {/* Live Subscription & Usage Meters */}
      <div className="grid g4">
        <div className="card kpi" style={{ borderTop: "4px solid var(--teal)" }}>
          <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
            <div className="l">Active Plan</div>
            <Tag kind="grn">{sub.status.toUpperCase()}</Tag>
          </div>
          <div className="v" style={{ fontSize: 20, marginTop: 2 }}>{curPlan.name}</div>
          <div className="l" style={{ marginTop: 4 }}>
            {sub.billing_cycle.toUpperCase()} · {sub.gateway.toUpperCase()} · renews{" "}
            {sub.current_period_end ? sub.current_period_end.slice(0, 10) : "—"}
          </div>
        </div>

        <div className="card kpi" style={{ borderTop: "4px solid var(--blue)" }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <div className="l">Evaluation Credits Balance</div>
            <Tag kind="p2">{usage.credits_spent_this_month} spent / mo</Tag>
          </div>
          <div className="v" style={{ color: usage.credits_balance <= 5 ? "var(--red)" : "var(--teal)" }}>
            {usage.credits_balance} <span style={{ fontSize: 13, fontWeight: 500, color: "var(--muted)" }}>/ {usage.credits_monthly_allowance} mo</span>
          </div>
          <div style={{ marginTop: 6 }}><Progress pct={creditPct} /></div>
        </div>

        <div className="card kpi" style={{ borderTop: "4px solid var(--purple)" }}>
          <div className="l">Registered Targets &amp; Jurisdictions</div>
          <div className="v">{usage.targets_used} / {usage.targets_limit}</div>
          <div style={{ marginTop: 6 }}><Progress pct={targetPct} /></div>
          <div className="l" style={{ marginTop: 4 }}>
            Country jurisdictions: <b>{usage.jurisdictions_used.length}</b> / {usage.jurisdictions_limit} (+Global)
          </div>
        </div>

        <div className="card kpi" style={{ borderTop: "4px solid var(--amber)" }}>
          <div className="l">Team Seats &amp; Add-On Modules</div>
          <div className="v">{usage.seats_used} / {usage.seats_limit}</div>
          <div className="row" style={{ gap: 4, marginTop: 6 }}>
            {sub.addon_modules?.length ? (
              sub.addon_modules.map((m: string) => <Tag key={m} kind="p1">{m}</Tag>)
            ) : (
              <span className="muted" style={{ fontSize: 11.5 }}>
                {curPlan.included_addons ? `${curPlan.included_addons} module(s) included` : "No add-on modules"}
              </span>
            )}
            {sub.extra_jurisdictions > 0 && <Tag kind="red">+{sub.extra_jurisdictions} jur</Tag>}
          </div>
        </div>
      </div>

      <div className="mt">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { v: "plans", l: "Plans & Pricing" },
            { v: "topups", l: "Credit Top-Ups & Add-Ons" },
            { v: "invoices", l: `Invoices (${data.invoices.length}) & Credit Ledger` },
            { v: "gateways", l: "Payment Gateways & Tax Profile" },
          ]}
        />
      </div>

      {/* TAB 1: Plans & Category Credit Schedule */}
      {tab === "plans" && (
        <>
          <div className="row" style={{ justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <div className="row" style={{ gap: 8 }}>
              <Chips
                value={cycle}
                onChange={(v) => setCycle(v as "monthly" | "annual")}
                items={[
                  { v: "monthly", l: "Monthly billing" },
                  { v: "annual", l: `Annual billing (Save ${data.annual_discount_pct}%)` },
                ]}
              />
            </div>
            <div className="muted" style={{ fontSize: 12 }}>
              Promo codes available: {(data.promo_hints || []).map((p: any) => <code key={p.code} style={{ marginLeft: 6 }}>{p.code}</code>)}
            </div>
          </div>

          <div className="grid g4">
            {data.plans.map((pl: any) => {
              const isCurrent = pl.id === sub.plan_id;
              const baseMo = currency === "INR" ? pl.price_inr_monthly : pl.price_usd_monthly;
              const shownMo = cycle === "annual" ? Math.round(baseMo * (1 - data.annual_discount_pct / 100)) : baseMo;
              return (
                <div
                  key={pl.id}
                  className="card"
                  style={{
                    borderTop: `4px solid ${isCurrent ? "var(--teal)" : pl.id === "Pro" ? "var(--blue)" : pl.id === "Enterprise" ? "var(--purple)" : "var(--line)"}`,
                    display: "flex",
                    flexDirection: "column",
                  }}
                >
                  <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
                    <h3 style={{ margin: 0 }}>{pl.name}</h3>
                    <Tag kind={isCurrent ? "grn" : pl.id === "Pro" ? "p2" : "gry"}>
                      {isCurrent ? "CURRENT" : pl.badge}
                    </Tag>
                  </div>
                  <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>{pl.tagline}</div>
                  <div style={{ margin: "12px 0 4px" }}>
                    <span style={{ fontSize: 26, fontWeight: 800, color: "var(--ink)" }}>
                      {fmtMoney(shownMo, currency)}
                    </span>
                    <span className="muted" style={{ fontSize: 12 }}> / month</span>
                  </div>
                  <div className="muted" style={{ fontSize: 11.5, marginBottom: 10 }}>
                    {baseMo === 0
                      ? "No credit card required · upgrade anytime"
                      : cycle === "annual"
                        ? `Billed ${fmtMoney(shownMo * 12, currency)} annually (20% off)`
                        : `Overage: ${pl.overage_usd ? fmtMoney(currency === "INR" ? pl.overage_inr : pl.overage_usd, currency) + "/cr" : "Hard stop"}`}
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: 5, flex: 1, fontSize: 12.2, color: "var(--ink2)" }}>
                    {pl.highlights.map((h: string) => (
                      <div key={h}>✓ {h}</div>
                    ))}
                  </div>

                  <div className="mt" style={{ paddingTop: 10, borderTop: "1px solid var(--line)" }}>
                    <button
                      className={`btn ${isCurrent ? "" : "pri"}`}
                      style={{ width: "100%", justifyContent: "center" }}
                      onClick={() => openCheckout({ kind: "plan", plan: pl, billingCycle: cycle })}
                    >
                      {isCurrent
                        ? `Renew / Change ${pl.name}`
                        : baseMo === 0
                          ? `Switch to ${pl.name}`
                          : `Upgrade to ${pl.name} →`}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <ST>Category-Weighted Evaluation Credit Metering</ST>
          <div style={{ overflowX: "auto" }}>
            <table className="t">
              <tbody>
                <tr>
                  <th>Target Category / Evaluation Operation</th>
                  <th>Credit Cost</th>
                  <th>Rationale</th>
                </tr>
                {(data.credit_multipliers || []).map((row: any) => (
                  <tr key={row.scope}>
                    <td><b>{row.scope}</b></td>
                    <td>
                      {row.credits === 0 ? (
                        <Tag kind="grn">0 credits (Free)</Tag>
                      ) : row.credits < 0 ? (
                        <Tag kind="p2">{row.credits}% discount</Tag>
                      ) : (
                        <Tag kind={row.credits >= 3 ? "red" : row.credits === 2 ? "amb" : "p1"}>
                          {row.credits} credit{row.credits > 1 ? "s" : ""}
                        </Tag>
                      )}
                    </td>
                    <td style={{ fontSize: 12.3 }}>{row.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* TAB 2: Credit Top-Ups & Compliance/Capability Add-Ons */}
      {tab === "topups" && (
        <>
          <ST>Prepaid Evaluation Credit Top-Up Packs</ST>
          <div className="grid g3">
            {data.credit_packs.map((pack: any) => {
              const price = currency === "INR" ? pack.price_inr : pack.price_usd;
              const perCredit = Math.round((price / pack.credits) * 100) / 100;
              return (
                <div key={pack.id} className="card" style={{ borderTop: "4px solid var(--teal)" }}>
                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <h3 style={{ margin: 0 }}>{pack.name}</h3>
                    <Tag kind="p1">{pack.badge}</Tag>
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 800, margin: "10px 0 2px", color: "var(--teal)" }}>
                    {fmtMoney(price, currency)}
                  </div>
                  <div className="muted" style={{ fontSize: 11.8, marginBottom: 8 }}>
                    {fmtMoney(perCredit, currency)} / credit · Instant credit delivery
                  </div>
                  <p style={{ fontSize: 12.5 }}>{pack.note}</p>
                  <button
                    className="btn pri mt"
                    style={{ width: "100%", justifyContent: "center" }}
                    onClick={() => openCheckout({ kind: "topup", pack })}
                  >
                    Buy {pack.name} →
                  </button>
                </div>
              );
            })}
          </div>

          <ST>Regulatory Jurisdiction &amp; Specialist Module Add-Ons</ST>
          <div className="grid g3">
            {data.addons.map((addon: any) => {
              const price = currency === "INR" ? addon.price_inr_monthly : addon.price_usd_monthly;
              const active = addon.kind === "module" && (sub.addon_modules || []).includes(addon.id);
              return (
                <div key={addon.id} className="card">
                  <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                    <h3 style={{ margin: 0 }}>{addon.name}</h3>
                    {active ? <Tag kind="grn">ACTIVE</Tag> : <Tag kind="gry">{addon.kind.toUpperCase()}</Tag>}
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 800, margin: "8px 0 4px", color: "var(--ink)" }}>
                    {fmtMoney(price, currency)} <span className="muted" style={{ fontSize: 12, fontWeight: 500 }}>/ month</span>
                  </div>
                  <p style={{ fontSize: 12.4 }}>{addon.summary}</p>
                  <button
                    className={`btn mt ${active ? "" : "pri"}`}
                    disabled={active}
                    style={{ width: "100%", justifyContent: "center" }}
                    onClick={() => openCheckout({ kind: "addon", addon })}
                  >
                    {active ? "Already Active" : `Activate Add-On →`}
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* TAB 3: Invoices & Itemized Credit Ledger */}
      {tab === "invoices" && (
        <>
          <ST>Invoices &amp; Payment Receipts ({data.invoices.length})</ST>
          <div style={{ overflowX: "auto" }}>
            <table className="t">
              <tbody>
                <tr>
                  <th>Invoice ID</th>
                  <th>Date</th>
                  <th>Description</th>
                  <th>Gateway &amp; Method</th>
                  <th>Total</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
                {data.invoices.map((inv: any) => (
                  <tr key={inv.id}>
                    <td><b>{inv.id}</b></td>
                    <td style={{ fontSize: 12, whiteSpace: "nowrap" }}>{(inv.created || "").slice(0, 10)}</td>
                    <td style={{ fontSize: 12.5 }}>{inv.description}</td>
                    <td style={{ fontSize: 12 }}>
                      <Tag kind="gry">{inv.gateway.toUpperCase()}</Tag> {inv.payment_method}
                    </td>
                    <td>
                      <b>{fmtMoney(inv.total_amount, inv.currency)}</b>
                      {inv.tax_amount > 0 && (
                        <div className="muted" style={{ fontSize: 11 }}>incl. {fmtMoney(inv.tax_amount, inv.currency)} tax</div>
                      )}
                    </td>
                    <td>
                      <Tag kind={inv.status === "paid" ? "grn" : inv.status === "open" ? "amb" : "gry"}>
                        {inv.status.toUpperCase()}
                      </Tag>
                    </td>
                    <td>
                      <div className="row" style={{ gap: 5, flexWrap: "nowrap" }}>
                        {inv.status === "open" && (
                          <button className="btn sm pri" onClick={() => payOpenInvoice(inv.id)}>Pay now</button>
                        )}
                        <button
                          className="btn sm"
                          onClick={() => download(`pravia_invoice_${inv.id}.json`, JSON.stringify(inv, null, 2))}
                        >
                          ⇩ Receipt
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!data.invoices.length && (
                  <tr>
                    <td colSpan={7} className="muted">No invoices yet. Upgrade a plan or buy credits to generate your first receipt.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <ST>Itemized Evaluation Credit Ledger (latest {data.ledger.length} entries)</ST>
          <div style={{ overflowX: "auto" }}>
            <table className="t">
              <tbody>
                <tr>
                  <th>Date</th>
                  <th>Event / Iteration</th>
                  <th>Type</th>
                  <th>Credits</th>
                  <th>Balance After</th>
                  <th>Reference</th>
                </tr>
                {data.ledger.map((row: any) => (
                  <tr key={row.id}>
                    <td style={{ fontSize: 12, whiteSpace: "nowrap" }}>{(row.created || "").slice(0, 16).replace("T", " ")}</td>
                    <td style={{ fontSize: 12.5 }}>{row.reason}</td>
                    <td><Tag kind={row.delta >= 0 ? "grn" : "p2"}>{row.category}</Tag></td>
                    <td>
                      <b style={{ color: row.delta >= 0 ? "var(--green)" : "var(--red)" }}>
                        {row.delta >= 0 ? `+${row.delta}` : row.delta}
                      </b>
                    </td>
                    <td><b>{row.balance_after}</b></td>
                    <td>
                      {row.cert_id ? (
                        <button className="btn sm" onClick={() => nav(`/app/scorecards/${row.cert_id}`)}>
                          Open scorecard
                        </button>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* TAB 4: Payment Gateways & Tax Profile */}
      {tab === "gateways" && (
        <div className="grid g2">
          <div>
            <ST>Supported Payment Gateways</ST>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {data.gateways.map((g: any) => (
                <div key={g.id} className="card" style={{ borderLeft: `4px solid ${g.mode === "live" ? "var(--green)" : "var(--teal)"}` }}>
                  <div className="row" style={{ justifyContent: "space-between" }}>
                    <b>{g.name}</b>
                    <div className="row" style={{ gap: 4 }}>
                      <Tag kind="p1">{g.region}</Tag>
                      <Tag kind={g.mode === "live" ? "grn" : "amb"}>{g.mode.toUpperCase()}</Tag>
                    </div>
                  </div>
                  <p style={{ fontSize: 12.4, margin: "6px 0" }}>{g.note}</p>
                  <div className="row" style={{ gap: 4 }}>
                    {g.methods.map((m: string) => <Tag key={m} kind="gry">{m}</Tag>)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <ST>Billing Contact &amp; Tax / GSTIN Profile</ST>
            <div className="card">
              <div className="field">
                <label className="fl">Legal Company Name</label>
                <input
                  className="f"
                  value={profileForm.billing_company}
                  onChange={(e) => setProfileForm({ ...profileForm, billing_company: e.target.value })}
                />
              </div>
              <div className="field">
                <label className="fl">Billing &amp; Invoice Email</label>
                <input
                  className="f"
                  value={profileForm.billing_email}
                  onChange={(e) => setProfileForm({ ...profileForm, billing_email: e.target.value })}
                  placeholder="finance@company.com"
                />
              </div>
              <div className="grid g2">
                <div className="field">
                  <label className="fl">Billing Country</label>
                  <select
                    className="f"
                    value={profileForm.billing_country}
                    onChange={(e) => setProfileForm({ ...profileForm, billing_country: e.target.value })}
                  >
                    <option value="IN">India (INR · 18% GST)</option>
                    <option value="US">United States (USD)</option>
                    <option value="EU">European Union (USD/EUR)</option>
                    <option value="UK">United Kingdom (USD/GBP)</option>
                    <option value="SG">Singapore (USD/SGD)</option>
                    <option value="AE">United Arab Emirates (USD/AED)</option>
                    <option value="BR">Brazil (USD/BRL)</option>
                  </select>
                </div>
                <div className="field">
                  <label className="fl">Default Payment Gateway</label>
                  <select
                    className="f"
                    value={profileForm.gateway}
                    onChange={(e) => setProfileForm({ ...profileForm, gateway: e.target.value })}
                  >
                    {data.gateways.map((g: any) => (
                      <option key={g.id} value={g.id}>{g.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="field">
                <label className="fl">Tax ID / GSTIN / VAT Number</label>
                <input
                  className="f"
                  value={profileForm.tax_id}
                  onChange={(e) => setProfileForm({ ...profileForm, tax_id: e.target.value })}
                  placeholder="27AABCU9603R1ZM"
                />
              </div>
              <button className="btn pri" onClick={saveProfile}>Save Billing Profile</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
