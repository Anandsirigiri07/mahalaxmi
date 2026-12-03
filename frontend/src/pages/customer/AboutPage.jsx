import React from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  Store,
  Sparkles,
  QrCode,
  Database,
  Globe,
  MapPin,
  ArrowRight,
  CheckCircle2,
  XCircle,
  Layers,
  Mail
} from 'lucide-react';

const PROBLEMS_SOLVED = [
  {
    number: '01',
    title: 'Zero-Middleman Wholesale Pricing Transparency',
    problem: 'Local retail jewellers in Kalaburagi & North Karnataka depended on traveling sales agents adding 15–30% commissions with no transparent bulk rates.',
    solution: 'Dual-tier pricing built directly into the database displays transparent Retail MRP alongside verified Wholesale Dealer bulk rates without any middleman.',
    icon: Store
  },
  {
    number: '02',
    title: 'Preventing Festive Stock Overselling',
    problem: 'Manual paper registers and ad-hoc WhatsApp bookings during wedding & festival seasons led to double-selling limited Bridal Harams and Patli Bangles.',
    solution: 'Atomic SQL transactions lock reserved stock at order placement (available = physical - reserved), deduct on dispatch, and restore immediately on cancellation.',
    icon: Layers
  },
  {
    number: '03',
    title: 'Instant UPI QR & Payment Verification',
    problem: 'Reconciling bank alerts against handwritten bills and scattered payment screenshots wasted hours every evening for the proprietor.',
    solution: 'Dynamic UPI QR payment (9481242188@okbizaxis) captures the 12-digit UTR reference number per order with one-click Admin verification.',
    icon: QrCode
  },
  {
    number: '04',
    title: 'Bilingual Discovery & AI Jewellery Styling',
    problem: 'First-time buyers and rural shopkeepers needed guidance choosing matching bridal sets and struggled with English-only catalogues.',
    solution: 'Full English + Kannada (ಕನ್ನಡ) interface switching paired with a Google Gemini 2.5 Flash AI Jewellery Stylist that recommends in-stock sets by occasion and budget.',
    icon: Sparkles
  },
  {
    number: '05',
    title: 'Hyperlocal PIN Code Delivery & Multi-Channel Alerts',
    problem: 'Buyers lacked clear delivery ETAs across Kalaburagi wards and didn’t receive automated confirmation alerts after placing orders.',
    solution: 'Hyperlocal PIN Code serviceability engine (585101–585105) computes ward delivery fees & ETAs alongside automated Email + SMS + WhatsApp notifications.',
    icon: Mail
  }
];

const COMPARISON_ROWS = [
  { aspect: 'Ordering Channel', before: 'In-person market visit or unorganized WhatsApp chats', after: '24×7 Mobile PWA + Desktop B2B/B2C Web Storefront' },
  { aspect: 'Pricing Visibility', before: 'Negotiated verbally via middlemen/sales agents', after: 'Direct-from-dealer Retail & GST Wholesale Tiers' },
  { aspect: 'Stock Control', before: 'Paper ledger; frequent stockouts after commitment', after: 'Real-time physical vs. reserved SQL inventory lock' },
  { aspect: 'Language Access', before: 'Single-language billing slips', after: 'Bilingual English & ಕನ್ನಡ (Kannada) UI toggle' },
  { aspect: 'Order Confirmation', before: 'Manual phone calls for confirmation & UTR check', after: 'Automated Email, SMS, UPI UTR Audit & Account Tracking' }
];

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#280812] text-ivory pb-24 pt-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Hero Problem Statement Card */}
        <section className="rounded-3xl bg-gradient-to-br from-[#3B0D1D] via-[#2B0813] to-[#1D050D] border border-gold/40 p-6 sm:p-10 shadow-deep-3d relative overflow-hidden">
          <div className="relative z-10 space-y-4">
            <span className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-gold/15 border border-gold/40 text-gold-light text-[11px] font-mono uppercase tracking-widest">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Business Problem &amp; Digital Solution</span>
            </span>

            <h1 className="font-serif text-2xl sm:text-4xl font-bold text-ivory leading-tight gold-text-glow">
              Solving Direct Wholesale &amp; Retail Jewellery Commerce in Kalaburagi
            </h1>

            <p className="text-sm sm:text-base text-ivory/85 max-w-3xl leading-relaxed">
              <strong className="text-gold-light">Mahalaxmi Novelties</strong> (Sangam Talkies Complex, S.B. Temple Road, Kalaburagi — 585 101;
              Proprietor: <span className="text-gold-light font-semibold">Manoharsingh P. Rathore</span>) operates on a strict{' '}
              <span className="underline decoration-gold/60 font-semibold">“Wholesale Dealers — No Sales Representative”</span> philosophy.
              This full-stack web &amp; PWA platform eliminates middleman markups, prevents festive inventory overselling, digitizes GST wholesale onboarding,
              and automates customer orders across desktop and mobile devices.
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <div className="rounded-2xl bg-black/30 border border-gold/25 p-3">
                <p className="font-mono text-lg font-bold text-gold-light">0%</p>
                <p className="text-[11px] text-ivory/70">Sales Agent Commission</p>
              </div>
              <div className="rounded-2xl bg-black/30 border border-gold/25 p-3">
                <p className="font-mono text-lg font-bold text-gold-light">19</p>
                <p className="text-[11px] text-ivory/70">Relational SQL Tables</p>
              </div>
              <div className="rounded-2xl bg-black/30 border border-gold/25 p-3">
                <p className="font-mono text-lg font-bold text-gold-light">EN / ಕ</p>
                <p className="text-[11px] text-ivory/70">Bilingual Accessibility</p>
              </div>
              <div className="rounded-2xl bg-black/30 border border-gold/25 p-3">
                <p className="font-mono text-lg font-bold text-gold-light">5 PINs</p>
                <p className="text-[11px] text-ivory/70">Kalaburagi Fast Dispatch</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to="/catalogue"
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-gold to-gold-light text-wine-950 font-bold text-xs uppercase tracking-wider flex items-center space-x-2 shadow-floating-gold hover:scale-[1.02] transition"
              >
                <span>Browse Jewellery Catalogue</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/database"
                className="px-5 py-2.5 rounded-xl bg-wine-950/90 border border-gold/45 text-gold-light font-bold text-xs uppercase tracking-wider flex items-center space-x-2 hover:bg-wine-900 transition"
              >
                <Database className="w-4 h-4" />
                <span>Inspect Live Database &amp; APIs</span>
              </Link>
            </div>
          </div>
        </section>

        {/* 5 Core Problems & Solutions */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-serif text-xl sm:text-2xl font-bold text-ivory">
                Five Real-World Problems &amp; Engineered Solutions
              </h2>
              <p className="text-xs text-ivory/65 mt-0.5">
                How every software module directly addresses operational bottlenecks at Mahalaxmi Novelties
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {PROBLEMS_SOLVED.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.number}
                  className="rounded-2xl bg-[#32101a]/95 border border-gold/30 p-5 space-y-3 shadow-lg hover:border-gold/55 transition"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2.5">
                      <div className="w-9 h-9 rounded-xl bg-gold/15 border border-gold/40 flex items-center justify-center text-gold-light">
                        <Icon className="w-4 h-4" />
                      </div>
                      <h3 className="font-serif text-base font-bold text-ivory">{item.title}</h3>
                    </div>
                    <span className="font-mono text-xs text-gold/70 font-bold">#{item.number}</span>
                  </div>

                  <div className="rounded-xl bg-red-950/40 border border-red-500/25 p-3 text-xs space-y-1">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-red-300 flex items-center space-x-1">
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Old Offline Problem</span>
                    </p>
                    <p className="text-ivory/80 leading-relaxed">{item.problem}</p>
                  </div>

                  <div className="rounded-xl bg-emerald-950/35 border border-emerald-500/30 p-3 text-xs space-y-1">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-emerald-300 flex items-center space-x-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Platform Solution</span>
                    </p>
                    <p className="text-ivory/90 leading-relaxed">{item.solution}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Before vs After Table */}
        <section className="rounded-3xl bg-[#32101a]/95 border border-gold/35 p-5 sm:p-6 shadow-deep-3d space-y-4">
          <h2 className="font-serif text-xl font-bold text-ivory flex items-center space-x-2">
            <Globe className="w-5 h-5 text-gold-light" />
            <span>Digital Transformation: Before vs. After</span>
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-gold/30 text-gold-light font-mono text-[11px] uppercase">
                  <th className="py-2.5 pr-4">Operation Area</th>
                  <th className="py-2.5 pr-4">Traditional Manual Process</th>
                  <th className="py-2.5">Mahalaxmi Novelties Digital Platform</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gold/15">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.aspect} className="hover:bg-gold/5 transition">
                    <td className="py-3 pr-4 font-semibold text-gold-light whitespace-nowrap">{row.aspect}</td>
                    <td className="py-3 pr-4 text-ivory/65">{row.before}</td>
                    <td className="py-3 text-ivory font-medium">{row.after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Store Location & Direct Contact Footer Callout */}
        <section className="rounded-2xl bg-[#1D050D] border border-gold/30 p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start space-x-3">
            <MapPin className="w-5 h-5 text-gold-light shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-serif text-sm font-bold text-ivory">
                Showroom &amp; Wholesale Counter — Kalaburagi
              </p>
              <p className="text-ivory/75">
                Shop No. 8-713/13, Ground Floor, Sangam Talkies Complex, S.B. Temple Road, Kalaburagi — 585 101, Karnataka
              </p>
              <p className="font-mono text-gold-light">
                Phone: +91 94812 42188 · WhatsApp: +91 98800 42188
              </p>
            </div>
          </div>

          <Link
            to="/register"
            className="px-4 py-2.5 rounded-xl bg-gold text-wine-950 font-bold text-xs uppercase tracking-wider shrink-0 hover:bg-gold-light transition"
          >
            Create Username &amp; Account
          </Link>
        </section>
      </div>
    </div>
  );
}
