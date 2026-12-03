import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import {
  Database,
  Table2,
  Send,
  Mail,
  MessageSquare,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  ExternalLink,
  Server,
  KeyRound,
  Layers,
  AlertCircle
} from 'lucide-react';

const ROW_TABLE_TABS = [
  { key: 'users', label: 'users (Accounts)' },
  { key: 'products', label: 'products' },
  { key: 'categories', label: 'categories' },
  { key: 'orders', label: 'orders' },
  { key: 'notifications', label: 'notifications (Email/SMS)' },
  { key: 'delivery_pincodes', label: 'delivery_pincodes' },
  { key: 'business_settings', label: 'business_settings' }
];

export default function DatabaseExplorerPage() {
  const { user, isAuthenticated } = useAuth();
  const [activeMainTab, setActiveMainTab] = useState('database');
  const [dbData, setDbData] = useState(null);
  const [intData, setIntData] = useState(null);
  const [selectedSchemaTable, setSelectedSchemaTable] = useState('users');
  const [selectedRowTable, setSelectedRowTable] = useState('users');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Email / SMS API test form state
  const [channel, setChannel] = useState('both');
  const [testEmail, setTestEmail] = useState(user?.email || 'demo@mahalaxminovelties.com');
  const [testPhone, setTestPhone] = useState(user?.phone || '9880042188');
  const [testMessage, setTestMessage] = useState(
    'Namaskara! Your Mahalaxmi Novelties jewellery account & Email/SMS notification API is active.'
  );
  const [sending, setSending] = useState(false);
  const [sendResult, setSendResult] = useState(null);
  const [sendError, setSendError] = useState('');

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [dbRes, intRes] = await Promise.all([
        api.get('/system/database'),
        api.get('/system/integrations')
      ]);
      if (dbRes.data?.success) setDbData(dbRes.data);
      if (intRes.data?.success) setIntData(intRes.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load database and API telemetry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [isAuthenticated]);

  useEffect(() => {
    if (user?.email) setTestEmail(user.email);
    if (user?.phone) setTestPhone(String(user.phone).replace(/\D/g, '').slice(-10));
  }, [user?.email, user?.phone]);

  const handleDispatchTest = async (e) => {
    e.preventDefault();
    setSending(true);
    setSendError('');
    setSendResult(null);
    try {
      const res = await api.post('/system/test-notification', {
        channel,
        email: testEmail,
        phone: testPhone,
        message: testMessage
      });
      if (res.data?.success) {
        setSendResult(res.data);
        await loadAll();
      } else {
        setSendError(res.data?.message || 'Dispatch failed.');
      }
    } catch (err) {
      setSendError(err.response?.data?.message || err.message || 'API request failed.');
    } finally {
      setSending(false);
    }
  };

  const selectedTableObj = dbData?.tables?.find((t) => t.table_name === selectedSchemaTable) || dbData?.tables?.[0];
  const sampleRows = dbData?.sample_data?.[selectedRowTable] || [];
  const sampleColumns = sampleRows.length > 0 ? Object.keys(sampleRows[0]) : [];

  return (
    <div className="min-h-screen bg-[#280812] text-ivory pb-24 pt-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Header */}
        <div className="rounded-3xl bg-gradient-to-br from-[#3B0D1D] via-[#2B0813] to-[#1D050D] border border-gold/40 p-5 sm:p-8 shadow-deep-3d flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <span className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-gold/15 border border-gold/40 text-gold-light text-[11px] font-mono uppercase tracking-wider">
              <Database className="w-3.5 h-3.5" />
              <span>Live SQL Schema, Rows &amp; API Integration Hub</span>
            </span>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-ivory gold-text-glow">
              Database Tables, Rows &amp; Email / SMS Integrations
            </h1>
            <p className="text-xs sm:text-sm text-ivory/75 max-w-2xl">
              Inspect all {dbData?.total_tables || 19} relational database tables (`CREATE TABLE` schemas + live rows) and test live Email, SMS, WhatsApp &amp; Gemini API endpoints.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={loadAll}
              disabled={loading}
              className="px-4 py-2 rounded-xl bg-wine-950 border border-gold/45 text-gold-light text-xs font-bold flex items-center space-x-1.5 hover:bg-wine-900 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh Live Data</span>
            </button>
            {!isAuthenticated ? (
              <Link
                to="/register"
                className="px-4 py-2 rounded-xl bg-gold text-wine-950 text-xs font-bold flex items-center space-x-1.5 shadow-floating-gold"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Create Username</span>
              </Link>
            ) : (
              <Link
                to="/account"
                className="px-4 py-2 rounded-xl bg-emerald-950/80 border border-emerald-500/45 text-emerald-200 text-xs font-bold flex items-center space-x-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Signed in: @{user?.username || user?.email?.split('@')[0]}</span>
              </Link>
            )}
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-[#32101a]/95 border border-gold/30 p-4">
            <p className="text-[11px] font-mono uppercase text-ivory/60">SQL Tables Created</p>
            <p className="text-2xl font-serif font-bold text-gold-light mt-1">{dbData?.total_tables ?? 19}</p>
            <p className="text-[11px] text-ivory/70 mt-0.5 truncate">{dbData?.engine || 'MySQL / Relational JSON'}</p>
          </div>
          <div className="rounded-2xl bg-[#32101a]/95 border border-gold/30 p-4">
            <p className="text-[11px] font-mono uppercase text-ivory/60">Live Saved Rows</p>
            <p className="text-2xl font-serif font-bold text-gold-light mt-1">{dbData?.total_rows ?? '—'}</p>
            <p className="text-[11px] text-ivory/70 mt-0.5">Across all 19 schema tables</p>
          </div>
          <div className="rounded-2xl bg-[#32101a]/95 border border-gold/30 p-4">
            <p className="text-[11px] font-mono uppercase text-ivory/60">Email &amp; SMS APIs</p>
            <p className="text-lg font-serif font-bold text-emerald-300 mt-1">Active &amp; Logged</p>
            <p className="text-[11px] text-ivory/70 mt-0.5 truncate">
              {intData?.integrations?.email?.provider || 'Nodemailer + Ethereal Relay'}
            </p>
          </div>
          <div className="rounded-2xl bg-[#32101a]/95 border border-gold/30 p-4">
            <p className="text-[11px] font-mono uppercase text-ivory/60">AI &amp; WhatsApp API</p>
            <p className="text-lg font-serif font-bold text-gold-light mt-1">Gemini 2.5 + WA</p>
            <p className="text-[11px] text-ivory/70 mt-0.5 truncate">
              {intData?.integrations?.ai?.provider || 'Gemini Flash REST API'}
            </p>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-2xl bg-red-950/70 border border-red-500/40 text-red-200 text-xs flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Section Mode Switcher */}
        <div className="flex flex-wrap gap-2 border-b border-gold/25 pb-2">
          <button
            onClick={() => setActiveMainTab('database')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center space-x-2 transition ${
              activeMainTab === 'database'
                ? 'bg-gradient-to-r from-gold to-gold-light text-wine-950 shadow-floating-gold'
                : 'bg-[#32101a]/80 text-ivory/75 border border-gold/25 hover:text-gold-light'
            }`}
          >
            <Table2 className="w-4 h-4" />
            <span>1. Database Tables &amp; Live Rows ({dbData?.total_tables || 19})</span>
          </button>

          <button
            onClick={() => setActiveMainTab('integrations')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center space-x-2 transition ${
              activeMainTab === 'integrations'
                ? 'bg-gradient-to-r from-gold to-gold-light text-wine-950 shadow-floating-gold'
                : 'bg-[#32101a]/80 text-ivory/75 border border-gold/25 hover:text-gold-light'
            }`}
          >
            <Send className="w-4 h-4" />
            <span>2. Email / SMS / API Integrations ({intData?.notifications?.length || 0} Logs)</span>
          </button>
        </div>

        {/* TAB 1: DATABASE TABLES & ROWS */}
        {activeMainTab === 'database' && (
          <div className="space-y-6">
            {/* Table Grid + SQL CREATE TABLE Inspector */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: 19 Tables Inventory */}
              <div className="lg:col-span-5 rounded-2xl bg-[#32101a]/95 border border-gold/30 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-serif text-base font-bold text-ivory flex items-center space-x-2">
                    <Layers className="w-4 h-4 text-gold-light" />
                    <span>All 19 Database Tables</span>
                  </h2>
                  <span className="font-mono text-[10px] text-gold-light bg-gold/15 px-2 py-0.5 rounded-full">
                    schema.sql
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5 max-h-[380px] overflow-y-auto pr-1">
                  {(dbData?.tables || []).map((t) => {
                    const active = selectedSchemaTable === t.table_name;
                    return (
                      <button
                        key={t.table_name}
                        onClick={() => setSelectedSchemaTable(t.table_name)}
                        className={`w-full text-left px-3 py-2 rounded-xl border text-xs flex items-center justify-between transition ${
                          active
                            ? 'bg-gold/20 border-gold text-gold-light font-bold'
                            : 'bg-[#1D050D]/70 border-gold/15 text-ivory/80 hover:border-gold/40'
                        }`}
                      >
                        <span className="font-mono truncate">{t.table_name}</span>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-black/40 border border-gold/25 shrink-0">
                          {t.row_count} rows · {t.column_count} cols
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right: CREATE TABLE DDL + Columns */}
              <div className="lg:col-span-7 rounded-2xl bg-[#32101a]/95 border border-gold/30 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-serif text-base font-bold text-ivory">
                    SQL Definition: <span className="font-mono text-gold-light">{selectedTableObj?.table_name || 'users'}</span>
                  </h2>
                  <span className="font-mono text-[11px] text-emerald-300">
                    {selectedTableObj?.row_count ?? 0} live rows
                  </span>
                </div>

                {selectedTableObj?.columns?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedTableObj.columns.map((c) => (
                      <span
                        key={c.name}
                        className="px-2 py-0.5 rounded-lg bg-[#1D050D] border border-gold/25 font-mono text-[10px] text-ivory/85"
                        title={c.definition}
                      >
                        <span className="text-gold-light font-bold">{c.name}</span>
                      </span>
                    ))}
                  </div>
                )}

                <pre className="rounded-xl bg-[#140308] border border-gold/25 p-3 text-[11px] font-mono text-emerald-200/95 overflow-x-auto max-h-[300px] leading-relaxed">
                  {selectedTableObj?.ddl || 'Loading SQL DDL...'}
                </pre>
              </div>
            </div>

            {/* Live Rows Viewer */}
            <div className="rounded-2xl bg-[#32101a]/95 border border-gold/35 p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif text-lg font-bold text-ivory">
                    Live Database Table Rows
                  </h2>
                  <p className="text-xs text-ivory/65">
                    Live records stored in the active database engine (bcrypt hashes &amp; third-party PII masked for safety)
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ROW_TABLE_TABS.map((tab) => (
                    <button
                      key={tab.key}
                      onClick={() => setSelectedRowTable(tab.key)}
                      className={`px-3 py-1.5 rounded-lg font-mono text-[11px] border transition ${
                        selectedRowTable === tab.key
                          ? 'bg-gold text-wine-950 border-gold font-bold'
                          : 'bg-[#1D050D] text-ivory/75 border-gold/25 hover:border-gold/60'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {sampleRows.length > 0 ? (
                <div className="overflow-x-auto rounded-xl border border-gold/25 bg-[#160409]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-wine-950/90 border-b border-gold/30 text-gold-light font-mono text-[10px] uppercase">
                        {sampleColumns.map((col) => (
                          <th key={col} className="py-2.5 px-3 whitespace-nowrap">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gold/10">
                      {sampleRows.map((row, idx) => (
                        <tr
                          key={row.id || idx}
                          className={`${
                            row.is_current_user
                              ? 'bg-emerald-950/45 border-l-2 border-emerald-400'
                              : 'hover:bg-gold/5'
                          } transition`}
                        >
                          {sampleColumns.map((col) => {
                            const val = row[col];
                            let display = val === null || val === undefined ? '—' : String(val);
                            if (typeof val === 'boolean') display = val ? 'true' : 'false';
                            if (col === 'username' && val) display = `@${val}`;
                            return (
                              <td
                                key={col}
                                className="py-2 px-3 font-mono text-[11px] text-ivory/85 max-w-[240px] truncate"
                                title={display}
                              >
                                {col === 'is_current_user' && val ? (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold">
                                    YOU (Active)
                                  </span>
                                ) : (
                                  display
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="rounded-xl bg-[#1D050D] border border-gold/20 p-6 text-center text-xs text-ivory/65">
                  No rows recorded in <span className="font-mono text-gold-light">{selectedRowTable}</span> yet.
                  Try registering a username, placing an order, or sending a test Email/SMS!
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: EMAIL / SMS / API INTEGRATIONS */}
        {activeMainTab === 'integrations' && (
          <div className="space-y-6">
            {/* Live Provider Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-2xl bg-[#32101a]/95 border border-gold/30 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <Mail className="w-5 h-5 text-gold-light" />
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono text-[10px]">
                    ACTIVE
                  </span>
                </div>
                <h3 className="font-serif text-base font-bold text-ivory">Email Notification API</h3>
                <p className="text-xs text-ivory/75">
                  Provider: <span className="text-gold-light font-mono">{intData?.integrations?.email?.provider || 'Nodemailer'}</span>
                </p>
                <p className="text-[11px] text-ivory/60">
                  Dispatches account welcome emails &amp; order confirmations via Resend / SMTP / Nodemailer Ethereal Relay.
                </p>
              </div>

              <div className="rounded-2xl bg-[#32101a]/95 border border-gold/30 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <MessageSquare className="w-5 h-5 text-gold-light" />
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono text-[10px]">
                    ACTIVE
                  </span>
                </div>
                <h3 className="font-serif text-base font-bold text-ivory">SMS &amp; WhatsApp Alert API</h3>
                <p className="text-xs text-ivory/75">
                  Provider: <span className="text-gold-light font-mono">{intData?.integrations?.sms?.provider || 'Fast2SMS / WhatsApp'}</span>
                </p>
                <p className="text-[11px] text-ivory/60">
                  Sends order &amp; registration SMS alerts (Fast2SMS / Twilio ready) with instant WhatsApp Business handoff.
                </p>
              </div>

              <div className="rounded-2xl bg-[#32101a]/95 border border-gold/30 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <Sparkles className="w-5 h-5 text-gold-light" />
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono text-[10px]">
                    ACTIVE
                  </span>
                </div>
                <h3 className="font-serif text-base font-bold text-ivory">Gemini AI &amp; REST APIs</h3>
                <p className="text-xs text-ivory/75">
                  Provider: <span className="text-gold-light font-mono">{intData?.integrations?.ai?.provider || 'Gemini 2.5 Flash'}</span>
                </p>
                <p className="text-[11px] text-ivory/60">
                  Powers AI Jewellery Stylist recommendations, Kalaburagi PIN checking, and live database endpoints.
                </p>
              </div>
            </div>

            {/* Live Dispatch Tester + Recent Notification Logs */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <form
                onSubmit={handleDispatchTest}
                className="lg:col-span-5 rounded-2xl bg-[#32101a]/95 border border-gold/35 p-5 space-y-4"
              >
                <h3 className="font-serif text-lg font-bold text-ivory flex items-center space-x-2">
                  <Send className="w-4 h-4 text-gold-light" />
                  <span>Send Test Email &amp; SMS Alert</span>
                </h3>

                <div>
                  <label className="text-[11px] font-mono uppercase text-ivory/70 block mb-1">Channel</label>
                  <select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value)}
                    className="w-full bg-[#1D050D] border border-gold/35 rounded-xl px-3 py-2 text-xs text-ivory"
                  >
                    <option value="both">Both Email + SMS Notification</option>
                    <option value="email">Email Notification Only (Nodemailer / Resend)</option>
                    <option value="sms">SMS Notification Only (Fast2SMS / Twilio / WA)</option>
                  </select>
                </div>

                {(channel === 'both' || channel === 'email') && (
                  <div>
                    <label className="text-[11px] font-mono uppercase text-ivory/70 block mb-1">Recipient Email</label>
                    <input
                      type="email"
                      required
                      value={testEmail}
                      onChange={(e) => setTestEmail(e.target.value)}
                      className="w-full bg-[#1D050D] border border-gold/35 rounded-xl px-3 py-2 text-xs text-ivory"
                    />
                  </div>
                )}

                {(channel === 'both' || channel === 'sms') && (
                  <div>
                    <label className="text-[11px] font-mono uppercase text-ivory/70 block mb-1">Recipient Mobile (10-Digit India)</label>
                    <input
                      type="tel"
                      required
                      maxLength={10}
                      value={testPhone}
                      onChange={(e) => setTestPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      className="w-full bg-[#1D050D] border border-gold/35 rounded-xl px-3 py-2 text-xs text-ivory font-mono"
                    />
                  </div>
                )}

                <div>
                  <label className="text-[11px] font-mono uppercase text-ivory/70 block mb-1">Notification Message</label>
                  <textarea
                    rows={3}
                    value={testMessage}
                    onChange={(e) => setTestMessage(e.target.value)}
                    className="w-full bg-[#1D050D] border border-gold/35 rounded-xl px-3 py-2 text-xs text-ivory"
                  />
                </div>

                {sendError && (
                  <div className="p-2.5 rounded-xl bg-red-950/70 border border-red-500/40 text-red-200 text-xs">
                    {sendError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={sending}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-gold to-gold-light text-wine-950 font-bold text-xs uppercase tracking-wider flex items-center justify-center space-x-2 shadow-floating-gold disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sending ? 'Dispatching via API...' : 'Send Notification via API'}</span>
                </button>

                {sendResult && (
                  <div className="rounded-xl bg-emerald-950/45 border border-emerald-500/40 p-3 space-y-2 text-xs">
                    <p className="font-bold text-emerald-300 flex items-center space-x-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{sendResult.message}</span>
                    </p>
                    {(sendResult.results || []).map((r, i) => (
                      <div key={i} className="rounded-lg bg-black/35 p-2 space-y-1 font-mono text-[11px]">
                        <div className="flex justify-between text-gold-light">
                          <span className="uppercase">{r.channel}</span>
                          <span>{r.status}</span>
                        </div>
                        <p className="text-ivory/80 truncate">Provider: {r.provider}</p>
                        <p className="text-ivory/65 truncate">To: {r.recipient}</p>
                        {r.previewUrl && (
                          <a
                            href={r.previewUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center space-x-1 text-emerald-300 hover:underline pt-0.5"
                          >
                            <span>Open Live {r.channel === 'email' ? 'Email Preview' : 'WhatsApp SMS'}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </form>

              {/* Right: Saved Notification Audit Log + API Endpoints */}
              <div className="lg:col-span-7 space-y-5">
                <div className="rounded-2xl bg-[#32101a]/95 border border-gold/30 p-5 space-y-3">
                  <h3 className="font-serif text-base font-bold text-ivory">
                    Recent Email / SMS / Order Notification Logs (`notifications` table)
                  </h3>
                  <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                    {(intData?.notifications || []).length > 0 ? (
                      intData.notifications.map((n) => (
                        <div
                          key={n.id}
                          className="rounded-xl bg-[#1D050D] border border-gold/20 p-3 text-xs space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-gold-light">{n.title}</span>
                            <div className="flex items-center space-x-1.5 font-mono text-[10px]">
                              <span className="px-2 py-0.5 rounded-full bg-gold/15 text-gold-light uppercase">
                                {n.channel || n.type}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                                {n.status}
                              </span>
                            </div>
                          </div>
                          <p className="text-ivory/75">{n.message}</p>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-ivory/55">
                            <span>Provider: {n.provider} {n.recipient ? `· To: ${n.recipient}` : ''}</span>
                            {n.preview_url && (
                              <a
                                href={n.preview_url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-gold-light hover:underline inline-flex items-center space-x-1"
                              >
                                <span>Preview</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-ivory/60 py-4 text-center">
                        No notifications logged yet. Send a test Email/SMS on the left or register a user!
                      </p>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#32101a]/95 border border-gold/30 p-5 space-y-3">
                  <h3 className="font-serif text-base font-bold text-ivory flex items-center space-x-2">
                    <Server className="w-4 h-4 text-gold-light" />
                    <span>Integrated REST API Endpoints ({intData?.endpoints?.length || 11})</span>
                  </h3>
                  <div className="space-y-1.5 max-h-[220px] overflow-y-auto pr-1 text-xs">
                    {(intData?.endpoints || []).map((ep) => (
                      <div
                        key={ep.path}
                        className="flex items-center justify-between gap-3 rounded-lg bg-[#1D050D] border border-gold/15 px-3 py-2"
                      >
                        <div className="flex items-center space-x-2 min-w-0">
                          <span
                            className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold shrink-0 ${
                              ep.method === 'POST'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-emerald-500/20 text-emerald-300'
                            }`}
                          >
                            {ep.method}
                          </span>
                          <span className="font-mono text-gold-light truncate">{ep.path}</span>
                        </div>
                        <span className="text-[11px] text-ivory/65 hidden sm:inline truncate">{ep.description}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
