import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownToLine,
  CheckCircle2,
  Download,
  FileText,
  Languages,
  Loader2,
  LogOut,
  MessageCircle,
  Moon,
  Printer,
  ReceiptText,
  Search,
  Shield,
  Sparkles,
  Sun,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import {
  ACCEPTED_FILES,
  COLOR_MODES,
  ORDER_STATUSES,
  PAPER_SIZES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
} from "./lib/constants";
import { translations } from "./lib/i18n";
import { calculateEstimate, formatPeso } from "./lib/pricing";
import {
  buildStorageName,
  createProofSignedDownload,
  createReferenceNumber,
  createSignedDownload,
  uploadToBucket,
  validatePrintFile,
} from "./lib/orders";
import { isSupabaseConfigured, supabase } from "./lib/supabase";

const defaultOrder = {
  name: "",
  contact: "",
  colorMode: "Black and white",
  paperSize: "Short bond",
  pages: 1,
  copies: 1,
  specialInstructions: "",
  paymentMethod: "Cash on Pickup",
};

export default function App() {
  const [route, setRoute] = useState("order");
  const [dark, setDark] = useState(() => localStorage.theme === "dark");
  const [lang, setLang] = useState(() => localStorage.lang || "en");
  const t = translations[lang];

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.theme = dark ? "dark" : "light";
  }, [dark]);

  useEffect(() => {
    localStorage.lang = lang;
  }, [lang]);

  return (
    <main className="min-h-screen text-slate-900 dark:text-white">
      <header className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <button className="flex items-center gap-3 text-left" onClick={() => setRoute("order")}>
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-aqua text-toner shadow-lg shadow-aqua/30">
            <Printer className="h-7 w-7" />
          </span>
          <span>
            <span className="block text-xl font-extrabold tracking-tight">Maque Printing Hub</span>
            <span className="text-sm font-medium text-slate-500 dark:text-slate-300">{t.tagline}</span>
          </span>
        </button>

        <nav className="flex items-center gap-2">
          <button className="button-soft" onClick={() => setRoute("order")}>
            <Sparkles className="h-4 w-4" /> {t.customer}
          </button>
          <button className="button-soft" onClick={() => setRoute("admin")}>
            <Shield className="h-4 w-4" /> {t.admin}
          </button>
          <button className="button-soft" onClick={() => setLang(lang === "en" ? "zh" : "en")} aria-label="Toggle language">
            <Languages className="h-4 w-4" />
          </button>
          <button className="button-soft" onClick={() => setDark(!dark)} aria-label="Toggle dark mode">
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </nav>
      </header>

      {!isSupabaseConfigured && <SetupNotice />}

      {route === "order" ? <CustomerOrder t={t} /> : <AdminDashboard />}

      <a
        className="fixed bottom-4 right-4 z-20 inline-flex h-14 w-14 items-center justify-center rounded-full bg-ink text-white shadow-2xl shadow-ink/30"
        href={import.meta.env.VITE_MESSENGER_URL || "https://m.me/"}
        target="_blank"
        rel="noreferrer"
        aria-label="Contact Maque Printing Hub on Messenger"
      >
        <MessageCircle className="h-6 w-6" />
      </a>
    </main>
  );
}

function SetupNotice() {
  return (
    <section className="mx-auto mb-4 max-w-7xl px-4 sm:px-6">
      <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100">
        Supabase is not configured yet. Copy <code>.env.example</code> to <code>.env</code> and add your project URL and anon key.
      </div>
    </section>
  );
}

function CustomerOrder({ t }) {
  const [form, setForm] = useState(defaultOrder);
  const [file, setFile] = useState(null);
  const [proof, setProof] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [trackingRef, setTrackingRef] = useState("");
  const [trackedOrder, setTrackedOrder] = useState(null);
  const [trackingError, setTrackingError] = useState("");

  const fileType = file ? ACCEPTED_FILES[file.type] : "";
  const estimate = useMemo(() => calculateEstimate({ ...form, fileType }), [form, fileType]);
  const needsProof = ["GCash", "Maya", "Bank Transfer", "Credit/Debit Card"].includes(form.paymentMethod);

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function handleFileChange(selected) {
    const nextFile = selected?.[0];
    const validationError = validatePrintFile(nextFile);
    setError(validationError);
    setFile(validationError ? null : nextFile);
    setPreviewUrl((old) => {
      if (old) URL.revokeObjectURL(old);
      return validationError || !nextFile ? "" : URL.createObjectURL(nextFile);
    });
  }

  async function submitOrder(event) {
    event.preventDefault();
    setError("");

    const validationError = validatePrintFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (!isSupabaseConfigured) {
      setError("Connect Supabase before accepting live orders.");
      return;
    }

    setSubmitting(true);
    setProgress(12);

    try {
      const referenceNumber = createReferenceNumber();
      const filePath = buildStorageName(referenceNumber, file);
      setProgress(38);
      await uploadToBucket("print-files", filePath, file);

      let proofPath = null;
      if (proof) {
        setProgress(68);
        proofPath = buildStorageName(referenceNumber, proof);
        await uploadToBucket("payment-proofs", proofPath, proof);
      }

      const paymentStatus = proof ? "Payment Verification Pending" : form.paymentMethod === "Cash on Pickup" ? "Unpaid" : "Unpaid";
      const payload = {
        customer_name: form.name.trim(),
        contact_number: form.contact.trim(),
        file_name: file.name,
        file_type: fileType,
        file_path: filePath,
        proof_path: proofPath,
        color_mode: form.colorMode,
        paper_size: form.paperSize,
        pages: Number(form.pages),
        copies: Number(form.copies),
        special_instructions: form.specialInstructions.trim(),
        payment_method: form.paymentMethod,
        payment_status: paymentStatus,
        order_status: "Pending",
        estimated_cost: estimate,
        reference_number: referenceNumber,
      };

      setProgress(88);
      const { data, error: insertError } = await supabase.from("orders").insert(payload).select().single();
      if (insertError) throw insertError;
      supabase.functions.invoke("new-order-email", { body: { order: data } }).catch(() => {});

      setReceipt(data);
      setProgress(100);
      setForm(defaultOrder);
      setFile(null);
      setProof(null);
      setPreviewUrl("");
    } catch (submitError) {
      setError(submitError.message || "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function trackOrder(event) {
    event.preventDefault();
    setTrackingError("");
    setTrackedOrder(null);
    if (!isSupabaseConfigured) {
      setTrackingError("Supabase is not configured yet.");
      return;
    }
    const { data, error: lookupError } = await supabase.rpc("get_order_status", {
      lookup_reference: trackingRef.trim(),
    });
    const result = Array.isArray(data) ? data[0] : data;
    if (lookupError || !result) {
      setTrackingError("Order not found. Please check your reference number.");
      return;
    }
    setTrackedOrder(result);
  }

  return (
    <section className="mx-auto grid max-w-7xl gap-6 px-4 pb-16 sm:px-6 lg:grid-cols-[1.1fr_0.9fr]">
      <form className="app-card space-y-5" onSubmit={submitOrder}>
        <div>
          <p className="chip mb-3 inline-flex">Fast upload, clear pricing</p>
          <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">Maque Printing Hub</h1>
          <p className="mt-3 max-w-2xl text-slate-600 dark:text-slate-300">
            Send print-ready files, choose your paper and payment method, then keep the receipt for pickup.
          </p>
        </div>

        <FileUploader file={file} previewUrl={previewUrl} onChange={handleFileChange} />

        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Name" value={form.name} onChange={(value) => updateField("name", value)} required />
          <Input label="Contact number" value={form.contact} onChange={(value) => updateField("contact", value)} required />
          <Select label="Color" value={form.colorMode} options={COLOR_MODES} onChange={(value) => updateField("colorMode", value)} />
          <Select label="Paper" value={form.paperSize} options={PAPER_SIZES} onChange={(value) => updateField("paperSize", value)} />
          <Input label="Pages" type="number" min="1" value={form.pages} onChange={(value) => updateField("pages", value)} required />
          <Input label="Copies" type="number" min="1" value={form.copies} onChange={(value) => updateField("copies", value)} required />
        </div>

        <label className="block space-y-2">
          <span className="label">{t.instructions}</span>
          <textarea
            className="field min-h-28"
            value={form.specialInstructions}
            onChange={(event) => updateField("specialInstructions", event.target.value)}
            placeholder="Example: print page 2 only, staple top-left, fit to page..."
          />
        </label>

        <div className="grid gap-4 lg:grid-cols-[1fr_240px]">
          <Select label="Payment method" value={form.paymentMethod} options={PAYMENT_METHODS} onChange={(value) => updateField("paymentMethod", value)} />
          <div className="rounded-2xl bg-lemon/70 p-4 text-toner dark:bg-lemon">
            <p className="text-xs font-bold uppercase">Estimated total</p>
            <p className="text-3xl font-extrabold">{formatPeso(estimate)}</p>
          </div>
        </div>

        {["GCash", "Maya"].includes(form.paymentMethod) && <PaymentQr method={form.paymentMethod} />}

        {needsProof && (
          <label className="block space-y-2">
            <span className="label">{t.proof}</span>
            <input
              className="field"
              type="file"
              accept="image/jpeg,image/png,application/pdf"
              onChange={(event) => setProof(event.target.files?.[0] || null)}
            />
          </label>
        )}

        {progress > 0 && (
          <div className="h-3 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div className="h-full rounded-full bg-aqua transition-all duration-500" style={{ width: `${progress}%` }} />
          </div>
        )}

        {error && <p className="rounded-2xl bg-coral/15 px-4 py-3 text-sm font-semibold text-red-700 dark:text-red-200">{error}</p>}

        <button className="button-primary w-full" disabled={submitting}>
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
          {t.submit}
        </button>
      </form>

      <aside className="space-y-6">
        <ReceiptPanel receipt={receipt} t={t} />
        <section className="app-card">
          <h2 className="flex items-center gap-2 text-xl font-extrabold">
            <Search className="h-5 w-5 text-ink" /> {t.tracking}
          </h2>
          <form className="mt-4 flex gap-2" onSubmit={trackOrder}>
            <input className="field" value={trackingRef} onChange={(event) => setTrackingRef(event.target.value)} placeholder="MPH-20260510-ABC123" />
            <button className="button-primary px-4" aria-label="Track order">
              <Search className="h-4 w-4" />
            </button>
          </form>
          {trackingError && <p className="mt-3 text-sm font-semibold text-red-600">{trackingError}</p>}
          {trackedOrder && (
            <div className="mt-4 rounded-2xl bg-aqua/15 p-4">
              <p className="font-bold">{trackedOrder.reference_number}</p>
              <p className="text-sm text-slate-600 dark:text-slate-300">Order: {trackedOrder.order_status}</p>
              <p className="text-sm text-slate-600 dark:text-slate-300">Payment: {trackedOrder.payment_status}</p>
            </div>
          )}
        </section>
      </aside>
    </section>
  );
}

function FileUploader({ file, previewUrl, onChange }) {
  return (
    <div className="rounded-3xl border-2 border-dashed border-aqua/70 bg-aqua/10 p-4">
      <label className="grid cursor-pointer place-items-center gap-3 rounded-2xl bg-white/70 px-4 py-8 text-center dark:bg-slate-900/70">
        <UploadCloud className="h-10 w-10 text-ink" />
        <span className="font-extrabold">Upload JPG, PNG, PDF, or DOCX</span>
        <span className="text-sm text-slate-500 dark:text-slate-300">Maximum 50MB per file</span>
        <input className="hidden" type="file" accept=".jpg,.jpeg,.png,.pdf,.docx" onChange={(event) => onChange(event.target.files)} />
      </label>
      {file && (
        <div className="mt-4 overflow-hidden rounded-2xl bg-white p-3 dark:bg-slate-900">
          <p className="mb-3 flex items-center gap-2 text-sm font-bold">
            <FileText className="h-4 w-4 text-ink" /> {file.name}
          </p>
          {file.type.startsWith("image/") && <img className="max-h-80 w-full rounded-xl object-contain" src={previewUrl} alt="Uploaded print preview" />}
          {file.type === "application/pdf" && <iframe className="h-80 w-full rounded-xl" src={previewUrl} title="PDF preview" />}
          {file.type.includes("wordprocessingml") && (
            <div className="rounded-xl bg-slate-100 p-8 text-center dark:bg-slate-800">
              <FileText className="mx-auto h-12 w-12 text-ink" />
              <p className="mt-2 font-bold">DOCX selected</p>
              <p className="text-sm text-slate-500">Word document previews are shown as file details before upload.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PaymentQr({ method }) {
  const value = method === "GCash" ? import.meta.env.VITE_GCASH_QR_VALUE : import.meta.env.VITE_MAYA_QR_VALUE;
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-3xl bg-white p-4 dark:bg-slate-900">
      <QRCodeCanvas value={value || `${method} payment for Maque Printing Hub`} size={128} includeMargin />
      <div>
        <p className="text-lg font-extrabold">{method} QR payment</p>
        <p className="max-w-sm text-sm text-slate-500 dark:text-slate-300">
          Scan the QR code, complete payment, then upload your proof so the admin can verify it.
        </p>
      </div>
    </div>
  );
}

function ReceiptPanel({ receipt, t }) {
  if (!receipt) {
    return (
      <section className="app-card">
        <ReceiptText className="h-8 w-8 text-ink" />
        <h2 className="mt-3 text-xl font-extrabold">{t.receipt}</h2>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-300">Your printable receipt appears here after checkout.</p>
      </section>
    );
  }

  return (
    <section className="app-card print:bg-white print:text-black" id="receipt">
      <CheckCircle2 className="h-9 w-9 text-emerald-500" />
      <h2 className="mt-3 text-2xl font-extrabold">{t.success}</h2>
      <dl className="mt-4 space-y-2 text-sm">
        <ReceiptRow label="Reference" value={receipt.reference_number} />
        <ReceiptRow label="Name" value={receipt.customer_name} />
        <ReceiptRow label="File" value={receipt.file_name} />
        <ReceiptRow label="Payment" value={`${receipt.payment_method} - ${receipt.payment_status}`} />
        <ReceiptRow label="Status" value={receipt.order_status} />
        <ReceiptRow label="Total" value={formatPeso(receipt.estimated_cost)} />
      </dl>
      <button className="button-primary mt-5 w-full print:hidden" onClick={() => window.print()}>
        <Download className="h-4 w-4" /> Download or print receipt
      </button>
    </section>
  );
}

function ReceiptRow({ label, value }) {
  return (
    <div className="flex justify-between gap-4 border-b border-slate-100 pb-2 dark:border-white/10">
      <dt className="font-semibold text-slate-500 dark:text-slate-300">{label}</dt>
      <dd className="text-right font-bold">{value}</dd>
    </div>
  );
}

function AdminDashboard() {
  const [session, setSession] = useState(null);
  const [login, setLogin] = useState({ email: "", password: "" });
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [filters, setFilters] = useState({ search: "", fileType: "All", paymentStatus: "All" });

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session) fetchOrders();
  }, [session]);

  async function signIn(event) {
    event.preventDefault();
    setMessage("");
    if (!isSupabaseConfigured) {
      setMessage("Configure Supabase first.");
      return;
    }
    const { error } = await supabase.auth.signInWithPassword(login);
    if (error) setMessage(error.message);
  }

  async function fetchOrders() {
    setLoading(true);
    const { data, error } = await supabase.from("orders").select("*").order("created_at", { ascending: false });
    setMessage(error ? error.message : "");
    setOrders(data || []);
    setLoading(false);
  }

  async function updateOrder(id, patch) {
    const { error } = await supabase.from("orders").update(patch).eq("id", id);
    if (error) {
      setMessage(error.message);
      return;
    }
    if (patch.payment_status === "Paid") {
      const order = orders.find((item) => item.id === id);
      supabase.functions.invoke("payment-confirmation", { body: { order: { ...order, ...patch } } }).catch(() => {});
    }
    setOrders((current) => current.map((order) => (order.id === id ? { ...order, ...patch } : order)));
  }

  async function downloadFile(path) {
    const url = await createSignedDownload(path);
    window.open(url, "_blank", "noopener,noreferrer");
  }

  async function downloadProof(path) {
    const url = await createProofSignedDownload(path);
    window.open(url, "_blank", "noopener,noreferrer");
  }

  async function deleteOrder(order) {
    if (order.order_status !== "Completed") {
      setMessage("Only completed orders can be deleted.");
      return;
    }
    const { error } = await supabase.from("orders").delete().eq("id", order.id);
    if (error) {
      setMessage(error.message);
      return;
    }
    setOrders((current) => current.filter((item) => item.id !== order.id));
  }

  const visibleOrders = orders.filter((order) => {
    const haystack = `${order.customer_name} ${order.contact_number} ${order.file_name} ${order.reference_number}`.toLowerCase();
    const matchesSearch = haystack.includes(filters.search.toLowerCase());
    const matchesType = filters.fileType === "All" || order.file_type === filters.fileType;
    const matchesPayment = filters.paymentStatus === "All" || order.payment_status === filters.paymentStatus;
    return matchesSearch && matchesType && matchesPayment;
  });

  if (!session) {
    return (
      <section className="mx-auto max-w-md px-4 pb-16 sm:px-6">
        <form className="app-card space-y-4" onSubmit={signIn}>
          <Shield className="h-9 w-9 text-ink" />
          <h1 className="text-2xl font-extrabold">Admin login</h1>
          <Input label="Email" type="email" value={login.email} onChange={(value) => setLogin({ ...login, email: value })} required />
          <Input label="Password" type="password" value={login.password} onChange={(value) => setLogin({ ...login, password: value })} required />
          {message && <p className="text-sm font-semibold text-red-600">{message}</p>}
          <button className="button-primary w-full">Sign in</button>
        </form>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
      <div className="app-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="chip mb-2 inline-flex">Newest first</p>
            <h1 className="text-3xl font-extrabold">Admin dashboard</h1>
          </div>
          <button className="button-soft" onClick={() => supabase.auth.signOut()}>
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-[1fr_180px_240px_auto]">
          <input className="field" placeholder="Search orders..." value={filters.search} onChange={(event) => setFilters({ ...filters, search: event.target.value })} />
          <select className="field" value={filters.fileType} onChange={(event) => setFilters({ ...filters, fileType: event.target.value })}>
            {["All", "JPG", "PNG", "PDF", "DOCX"].map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
          <select className="field" value={filters.paymentStatus} onChange={(event) => setFilters({ ...filters, paymentStatus: event.target.value })}>
            {["All", ...PAYMENT_STATUSES].map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
          <button className="button-soft" onClick={fetchOrders}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} Refresh
          </button>
        </div>

        {message && <p className="mt-4 rounded-2xl bg-coral/15 px-4 py-3 text-sm font-semibold text-red-700 dark:text-red-200">{message}</p>}

        <div className="mt-6 overflow-x-auto">
          <table className="w-full min-w-[1100px] border-separate border-spacing-y-3 text-left text-sm">
            <thead className="text-xs uppercase text-slate-500 dark:text-slate-300">
              <tr>
                <th className="px-3">Customer</th>
                <th className="px-3">File</th>
                <th className="px-3">Instructions</th>
                <th className="px-3">Payment</th>
                <th className="px-3">Status</th>
                <th className="px-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleOrders.map((order) => (
                <tr key={order.id} className="rounded-2xl bg-white shadow-sm dark:bg-slate-900">
                  <td className="rounded-l-2xl px-3 py-4 align-top">
                    <p className="font-extrabold">{order.customer_name}</p>
                    <p className="text-slate-500">{order.contact_number}</p>
                    <p className="mt-2 text-xs font-bold text-ink">{order.reference_number}</p>
                    <p className="text-xs text-slate-500">{new Date(order.created_at).toLocaleString()}</p>
                  </td>
                  <td className="px-3 py-4 align-top">
                    <p className="font-bold">{order.file_name}</p>
                    <p className="chip mt-2 inline-flex">{order.file_type}</p>
                  </td>
                  <td className="max-w-xs px-3 py-4 align-top">
                    <p>{order.color_mode}, {order.paper_size}</p>
                    <p>{order.pages} pages x {order.copies} copies</p>
                    <p className="mt-2 text-slate-500">{order.special_instructions || "No special instructions"}</p>
                  </td>
                  <td className="px-3 py-4 align-top">
                    <p className="font-bold">{order.payment_method}</p>
                    <p>{formatPeso(order.estimated_cost)}</p>
                    <select className="field mt-2" value={order.payment_status} onChange={(event) => updateOrder(order.id, { payment_status: event.target.value })}>
                      {PAYMENT_STATUSES.map((status) => <option key={status}>{status}</option>)}
                    </select>
                  </td>
                  <td className="px-3 py-4 align-top">
                    <select className="field" value={order.order_status} onChange={(event) => updateOrder(order.id, { order_status: event.target.value })}>
                      {ORDER_STATUSES.map((status) => <option key={status}>{status}</option>)}
                    </select>
                  </td>
                  <td className="rounded-r-2xl px-3 py-4 align-top">
                    <div className="flex flex-wrap gap-2">
                      <button className="button-soft" onClick={() => downloadFile(order.file_path)}>
                        <ArrowDownToLine className="h-4 w-4" /> File
                      </button>
                      {order.proof_path && (
                        <button className="button-soft" onClick={() => downloadProof(order.proof_path)}>
                          <ReceiptText className="h-4 w-4" /> Proof
                        </button>
                      )}
                      <button className="button-soft text-red-600" onClick={() => deleteOrder(order)}>
                        <Trash2 className="h-4 w-4" /> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!visibleOrders.length && <p className="py-10 text-center text-slate-500">No orders match the current filters.</p>}
        </div>
      </div>
    </section>
  );
}

function Input({ label, value, onChange, ...props }) {
  return (
    <label className="block space-y-2">
      <span className="label">{label}</span>
      <input className="field" value={value} onChange={(event) => onChange(event.target.value)} {...props} />
    </label>
  );
}

function Select({ label, value, options, onChange }) {
  return (
    <label className="block space-y-2">
      <span className="label">{label}</span>
      <select className="field" value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </label>
  );
}
