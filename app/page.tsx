"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { getSupabase } from "@/lib/supabase";

type Role = "admin" | "editor" | "viewer";
type Bot = {
  id: string;
  phone: string;
  owner_name: string;
  service_type: string;
  start_date: string;
  end_date: string;
  notes: string | null;
  created_at: string;
};
type Profile = { id: string; email: string | null; role: Role };

const supabase = getSupabase();
const today = () => new Date().toISOString().slice(0, 10);

function getStatus(endDate: string) {
  const now = new Date(today() + "T00:00:00");
  const end = new Date(endDate + "T00:00:00");
  const days = Math.ceil((end.getTime() - now.getTime()) / 86400000);
  if (days < 0) return { label: "Expired", className: "expired", days };
  if (days <= 3) return { label: "Segera expired", className: "warning", days };
  return { label: "Active", className: "active", days };
}
function formatDate(value: string) {
  return new Date(value + "T00:00:00").toLocaleDateString("id-ID", {
    day: "2-digit", month: "short", year: "numeric",
  });
}

export default function Home() {
  const [session, setSession] = useState<any>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [bots, setBots] = useState<Bot[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Bot | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [form, setForm] = useState({
    phone: "", owner_name: "", service_type: "Jadibot",
    start_date: today(), end_date: "", notes: "",
  });

  const canEdit = profile?.role === "admin" || profile?.role === "editor";
  const isAdmin = profile?.role === "admin";

  const loadBots = useCallback(async () => {
    const { data, error } = await supabase.from("bots").select("*").order("created_at", { ascending: false });
    if (error) setMessage(error.message);
    else setBots((data ?? []) as Bot[]);
  }, []);

  const loadProfile = useCallback(async (userId: string) => {
    const { data, error } = await supabase.from("profiles").select("id,email,role").eq("id", userId).single();
    if (error) {
      setMessage("Akun ditemukan, tetapi profil belum tersedia. Jalankan SQL setup Supabase.");
      setProfile(null);
    } else setProfile(data as Profile);
  }, []);

  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return;
      setSession(data.session);
      if (data.session?.user) {
        await loadProfile(data.session.user.id);
        await loadBots();
      }
      setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession) {
        setProfile(null);
        setBots([]);
        setLoading(false);
      } else {
        setTimeout(async () => {
          await loadProfile(nextSession.user.id);
          await loadBots();
          setLoading(false);
        }, 0);
      }
    });
    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, [loadBots, loadProfile]);

  const stats = useMemo(() => {
    const statuses = bots.map((b) => getStatus(b.end_date).label);
    return {
      total: bots.length,
      active: statuses.filter((s) => s === "Active").length,
      soon: statuses.filter((s) => s === "Segera expired").length,
      expired: statuses.filter((s) => s === "Expired").length,
    };
  }, [bots]);

  const visibleBots = useMemo(() => bots.filter((bot) => {
    const q = search.toLowerCase();
    const matches = [bot.phone, bot.owner_name, bot.service_type, bot.notes ?? ""].some((v) => v.toLowerCase().includes(q));
    const status = getStatus(bot.end_date).label;
    return matches && (filter === "all" || status === filter);
  }), [bots, search, filter]);

  async function signIn(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMessage("");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) setMessage("Login gagal: " + error.message);
  }
  async function signOut() {
    await supabase.auth.signOut();
    setMessage("");
  }
  function openNew() {
    setEditing(null);
    setForm({ phone: "", owner_name: "", service_type: "Jadibot", start_date: today(), end_date: "", notes: "" });
    setShowForm(true);
  }
  function openEdit(bot: Bot) {
    setEditing(bot);
    setForm({
      phone: bot.phone, owner_name: bot.owner_name, service_type: bot.service_type,
      start_date: bot.start_date, end_date: bot.end_date, notes: bot.notes ?? "",
    });
    setShowForm(true);
  }
  async function saveBot(e: FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    if (form.end_date < form.start_date) { setMessage("Tanggal berakhir tidak boleh sebelum tanggal mulai."); return; }
    setBusy(true); setMessage("");
    const payload = { ...form, notes: form.notes.trim() || null };
    let error: any = null;
    if (editing) {
      const result = await supabase.from("bots").update(payload).eq("id", editing.id);
      error = result.error;
      if (!error && editing.end_date !== form.end_date) {
        const history = await supabase.from("bot_history").insert({
          bot_id: editing.id, action: "Perpanjangan/perubahan durasi",
          details: `Tanggal berakhir diubah dari ${editing.end_date} menjadi ${form.end_date}`,
        });
        if (history.error) setMessage("Data tersimpan, tetapi riwayat gagal dicatat: " + history.error.message);
      }
    } else {
      const result = await supabase.from("bots").insert(payload).select("id").single();
      error = result.error;
      if (!error && result.data?.id) {
        const history = await supabase.from("bot_history").insert({
          bot_id: result.data.id, action: "Nomor bot ditambahkan", details: "Data bot baru dibuat.",
        });
        if (history.error) setMessage("Data tersimpan, tetapi riwayat gagal dicatat: " + history.error.message);
      }
    }
    setBusy(false);
    if (error) setMessage("Gagal menyimpan: " + error.message);
    else { setShowForm(false); await loadBots(); }
  }
  async function deleteBot(bot: Bot) {
    if (!canEdit || !window.confirm(`Hapus nomor ${bot.phone}? Riwayat terkait juga akan dihapus.`)) return;
    const { error } = await supabase.from("bots").delete().eq("id", bot.id);
    if (error) setMessage("Gagal menghapus: " + error.message);
    else { setMessage("Data berhasil dihapus."); await loadBots(); }
  }
  function exportCsv() {
    const rows = [["Nomor bot", "Pemilik", "Layanan", "Mulai", "Berakhir", "Status", "Keterangan"],
      ...visibleBots.map((b) => [b.phone, b.owner_name, b.service_type, b.start_date, b.end_date, getStatus(b.end_date).label, b.notes ?? ""])];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob); const a = document.createElement("a");
    a.href = url; a.download = "kim-dohoon-md-database.csv"; a.click(); URL.revokeObjectURL(url);
  }

  if (loading) return <main className="center-screen"><div className="loader" /><p>Memuat database...</p></main>;

  if (!session) return (
    <main className="login-shell">
      <section className="login-card">
        <div className="brand-mark">KD</div>
        <p className="eyebrow">PRIVATE MANAGEMENT SYSTEM</p>
        <h1>Kim Dohoon-Md<br /><span>Database</span></h1>
        <p className="muted login-copy">Masuk untuk mengelola data nomor bot dan jadibot.</p>
        <form onSubmit={signIn} className="stack">
          <label>Email akun<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@email.com" /></label>
          <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Masukkan password" /></label>
          <button className="primary full" disabled={busy}>{busy ? "Memproses..." : "Masuk ke dashboard"}</button>
        </form>
        {message && <p className="notice">{message}</p>}
        <p className="login-foot">Akses terbatas untuk akun yang telah diundang.</p>
      </section>
    </main>
  );

  if (!profile) return <main className="center-screen"><p>{message || "Memeriksa hak akses..."}</p><button className="secondary" onClick={signOut}>Keluar</button></main>;

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand-row"><div className="brand-mark small">KD</div><div><strong>Kim Dohoon-Md</strong><span>DATABASE</span></div></div>
        <div className="side-label">WORKSPACE</div>
        <div className="side-link selected"><span>▦</span> Overview</div>
        <div className="side-link"><span>◉</span> Data Nomor Bot</div>
        <div className="side-bottom"><div className="avatar">{(profile.email ?? "U").slice(0,1).toUpperCase()}</div><div className="user-meta"><strong>{profile.email}</strong><span>{profile.role.toUpperCase()}</span></div><button className="icon-button" title="Keluar" onClick={signOut}>↪</button></div>
      </aside>

      <section className="main-area">
        <header className="topbar"><div><p className="eyebrow">BOT MANAGEMENT</p><h1>Dashboard</h1></div><div className="top-actions"><span className="secure-pill">● Secure workspace</span><button className="secondary" onClick={loadBots}>↻ Refresh</button></div></header>
        <div className="content">
          {message && <div className="notice">{message}<button onClick={() => setMessage("")}>×</button></div>}
          <div className="welcome-row"><div><h2>Ringkasan database</h2><p className="muted">Pantau seluruh nomor bot dan masa aktif layanan.</p></div>{canEdit && <button className="primary" onClick={openNew}>＋ Tambah nomor</button>}</div>
          <div className="stats-grid">
            <Stat title="Total nomor bot" value={stats.total} hint="Semua data tersimpan" icon="▦" />
            <Stat title="Bot aktif" value={stats.active} hint="Masa aktif berjalan" icon="✓" />
            <Stat title="Segera expired" value={stats.soon} hint="Sisa maksimal 3 hari" icon="◷" />
            <Stat title="Bot expired" value={stats.expired} hint="Masa aktif berakhir" icon="!" />
          </div>
          <section className="panel">
            <div className="panel-head"><div><h2>Database nomor bot</h2><p className="muted">Daftar nomor, pemilik, durasi, dan keterangan.</p></div><button className="secondary" onClick={exportCsv}>↓ Export CSV</button></div>
            <div className="toolbar"><div className="search-box"><span>⌕</span><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nomor, pemilik, layanan..." /></div><select value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">Semua status</option><option value="Active">Active</option><option value="Segera expired">Segera expired</option><option value="Expired">Expired</option></select></div>
            <div className="table-wrap"><table><thead><tr><th>NOMOR BOT</th><th>PEMILIK</th><th>LAYANAN</th><th>MASA AKTIF</th><th>SISA DURASI</th><th>STATUS</th>{canEdit && <th>AKSI</th>}</tr></thead>
              <tbody>{visibleBots.map((bot) => { const status = getStatus(bot.end_date); return <tr key={bot.id}>
                <td><strong className="phone">{bot.phone}</strong><small>{bot.notes || "Tidak ada keterangan"}</small></td><td>{bot.owner_name}</td><td><span className="service-tag">{bot.service_type}</span></td><td><span>{formatDate(bot.start_date)}</span><small>s/d {formatDate(bot.end_date)}</small></td><td><strong>{status.days < 0 ? "Lewat " + Math.abs(status.days) + " hari" : status.days + " hari"}</strong></td><td><span className={`status ${status.className}`}>{status.label}</span></td>
                {canEdit && <td><div className="row-actions"><button onClick={() => openEdit(bot)} title="Edit">✎</button><button onClick={() => deleteBot(bot)} title="Hapus">⌫</button></div></td>}
              </tr>; })}
              {visibleBots.length === 0 && <tr><td colSpan={canEdit ? 7 : 6} className="empty">Belum ada data yang cocok. {canEdit ? "Tambahkan nomor bot pertama." : ""}</td></tr>}</tbody></table></div>
            <div className="table-foot"><span>Menampilkan {visibleBots.length} dari {bots.length} data</span><span>Database tersinkronisasi dengan Supabase</span></div>
          </section>
          <p className="footer-note">Kim Dohoon-Md Database <span>•</span> Private Bot Management</p>
        </div>
      </section>

      {showForm && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setShowForm(false); }}>
        <section className="modal"><div className="modal-head"><div><p className="eyebrow">DATABASE ENTRY</p><h2>{editing ? "Edit data bot" : "Tambah nomor bot"}</h2></div><button className="icon-button" onClick={() => setShowForm(false)}>×</button></div>
          <form onSubmit={saveBot} className="form-grid">
            <label>Nomor bot<input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/[^\d+]/g, "") })} placeholder="628xxxxxxxxxx" /></label>
            <label>Nama pemilik<input required value={form.owner_name} onChange={(e) => setForm({ ...form, owner_name: e.target.value })} placeholder="Nama pemilik bot" /></label>
            <label>Jenis layanan<select value={form.service_type} onChange={(e) => setForm({ ...form, service_type: e.target.value })}><option>Jadibot</option><option>Sewa bot</option><option>Bot pribadi</option><option>Lainnya</option></select></label>
            <label>Tanggal mulai<input type="date" required value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} /></label>
            <label>Tanggal berakhir<input type="date" required min={form.start_date} value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} /></label>
            <label className="span-two">Keterangan<textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Catatan tambahan (opsional)" /></label>
            <div className="form-actions span-two"><button type="button" className="secondary" onClick={() => setShowForm(false)}>Batal</button><button className="primary" disabled={busy}>{busy ? "Menyimpan..." : editing ? "Simpan perubahan" : "Simpan nomor"}</button></div>
          </form>
        </section>
      </div>}
    </main>
  );
}

function Stat({ title, value, hint, icon }: { title: string; value: number; hint: string; icon: string }) {
  return <article className="stat-card"><div className="stat-top"><span>{title}</span><b>{icon}</b></div><strong>{value}</strong><small>{hint}</small></article>;
}
