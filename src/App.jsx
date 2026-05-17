import { useState, useEffect, useRef } from "react";

// ── Utility ────────────────────────────────────────────────────────────────
function calcAttendance(attended, total) {
  if (!total) return 0;
  return (attended / total) * 100;
}

function calcSafeBunks(attended, total, required) {
  // max x where (attended / (total + x)) * 100 >= required
  let x = 0;
  while (((attended / (total + x + 1)) * 100) >= required) x++;
  return x;
}

function calcRecovery(attended, total, required) {
  // min x where ((attended + x) / (total + x)) * 100 >= required
  if (required <= 0) return 0;
  if (required >= 100) return Infinity;
  // algebraic: x >= (required * total - 100 * attended) / (100 - required)
  const num = required * total - 100 * attended;
  const den = 100 - required;
  if (den <= 0) return Infinity;
  return Math.max(0, Math.ceil(num / den));
}

// Feature 6: Remaining Lectures Recovery Predictor
// Find min x lectures to attend from remaining, so (attended+x)/totalPlanned >= required%
function calcFutureRecovery(attended, totalPlanned, required) {
  // min x where ((attended + x) / totalPlanned) * 100 >= required
  if (required <= 0) return 0;
  const needed = Math.ceil((required / 100) * totalPlanned);
  return Math.max(0, needed - attended);
}

function getZone(pct, required) {
  if (pct >= Math.max(85, required + 5)) return "safe";
  if (pct >= required) return "risk";
  return "critical";
}

const ZONES = {
  safe:     { emoji: "😎", label: "Safe Zone",     bg: "from-emerald-400 to-teal-500",    pill: "bg-emerald-100 text-emerald-700 ring-emerald-200" },
  risk:     { emoji: "⚠️",  label: "Risk Zone",     bg: "from-amber-400 to-orange-500",    pill: "bg-amber-100  text-amber-700  ring-amber-200" },
  critical: { emoji: "💀", label: "Critical Zone", bg: "from-rose-500  to-red-600",       pill: "bg-rose-100   text-rose-700   ring-rose-200" },
};

// ── Animated Ring ─────────────────────────────────────────────────────────
function Ring({ pct, zone }) {
  const r = 54;
  const circ = 2 * Math.PI * r;
  const dash = circ * (Math.min(pct, 100) / 100);
  const gradId = `grad-${zone}`;
  const colors = {
    safe:     ["#34d399","#14b8a6"],
    risk:     ["#fbbf24","#f97316"],
    critical: ["#f43f5e","#dc2626"],
  };
  const [c1, c2] = colors[zone] || colors.safe;

  return (
    <svg viewBox="0 0 128 128" className="w-40 h-40 drop-shadow-xl">
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={c1} />
          <stop offset="100%" stopColor={c2} />
        </linearGradient>
      </defs>
      {/* Track */}
      <circle cx="64" cy="64" r={r} fill="none" stroke="currentColor"
        strokeWidth="10" className="text-slate-200 dark:text-slate-700" />
      {/* Progress */}
      <circle cx="64" cy="64" r={r} fill="none"
        stroke={`url(#${gradId})`} strokeWidth="10"
        strokeLinecap="round"
        strokeDasharray={`${dash} ${circ}`}
        strokeDashoffset={circ / 4}   /* start at top */
        style={{ transition: "stroke-dasharray 0.8s cubic-bezier(.4,0,.2,1)" }}
      />
      {/* Label */}
      <text x="64" y="60" textAnchor="middle"
        className="font-bold" fontSize="22" fill={c1} fontWeight="700">
        {pct.toFixed(1)}%
      </text>
      <text x="64" y="80" textAnchor="middle" fontSize="11" fill="#94a3b8">
        attendance
      </text>
    </svg>
  );
}

// ── Input Field ───────────────────────────────────────────────────────────
function Field({ label, value, onChange, min = 0, max, placeholder, hint }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-xs font-semibold tracking-widest uppercase text-slate-400 dark:text-slate-500">
        {label}
      </label>
      <input
        type="number" min={min} max={max}
        value={value} onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="
          w-full rounded-2xl border-2 border-slate-200 dark:border-slate-700
          bg-white dark:bg-slate-800
          px-4 py-3 text-base font-semibold text-slate-800 dark:text-slate-100
          placeholder-slate-300 dark:placeholder-slate-600
          focus:outline-none focus:border-violet-400 dark:focus:border-violet-500
          transition-colors duration-200
        "
      />
      {hint && <p className="text-[11px] text-slate-400">{hint}</p>}
    </div>
  );
}

// ── Stat Tile ─────────────────────────────────────────────────────────────
function Tile({ icon, label, value, sub, accent }) {
  return (
    <div className={`
      rounded-2xl p-4 flex flex-col gap-1
      bg-white dark:bg-slate-800 shadow-sm border border-slate-100 dark:border-slate-700
      ${accent ? "ring-2 ring-violet-300 dark:ring-violet-700" : ""}
    `}>
      <span className="text-xl">{icon}</span>
      <p className="text-[11px] font-semibold tracking-widest uppercase text-slate-400">{label}</p>
      <p className="text-2xl font-black text-slate-800 dark:text-white leading-none">{value}</p>
      {sub && <p className="text-[11px] text-slate-400">{sub}</p>}
    </div>
  );
}

// ── Slider Preview ────────────────────────────────────────────────────────
function SliderPreview({ attended, total, required, zone }) {
  const [extra, setExtra] = useState(0);
  const newPct = calcAttendance(attended, total + extra);
  const newZone = getZone(newPct, required);
  const z = ZONES[newZone];

  return (
    <div className="bg-white dark:bg-slate-800 rounded-3xl p-5 shadow-sm border border-slate-100 dark:border-slate-700 space-y-3">
      <p className="text-xs font-semibold tracking-widest uppercase text-slate-400">
        🎚️ What if I bunk {extra} more?
      </p>
      <input type="range" min={0} max={Math.max(calcSafeBunks(attended, total, required) + 10, 20)}
        value={extra} onChange={e => setExtra(Number(e.target.value))}
        className="w-full accent-violet-500"
      />
      <div className="flex items-center justify-between">
        <span className="text-sm text-slate-500">+{extra} lectures skipped</span>
        <span className={`text-sm font-bold px-3 py-1 rounded-full ring-1 ${z.pill}`}>
          {z.emoji} {newPct.toFixed(1)}%
        </span>
      </div>
    </div>
  );
}

// ── Recovery Predictor Card ───────────────────────────────────────────────
function RecoveryPredictor({ defaultReqPct = "75" }) {
  const [totalPlanned,   setTotalPlanned]   = useState("");
  const [conducted,      setConducted]      = useState("");
  const [attended,       setAttended]       = useState("");
  const [reqPct,         setReqPct]         = useState(defaultReqPct);
  const [rpResult,       setRpResult]       = useState(null);
  const [shake,          setShake]          = useState(false);

  function handleCalc() {
    const tp = parseFloat(totalPlanned);
    const co = parseFloat(conducted);
    const at = parseFloat(attended);
    const r  = parseFloat(reqPct);

    const valid =
      tp > 0 && co >= 0 && at >= 0 &&
      !isNaN(tp) && !isNaN(co) && !isNaN(at) && !isNaN(r) &&
      at <= co && co <= tp && r > 0 && r <= 100;

    if (!valid) {
      setShake(true);
      setTimeout(() => setShake(false), 500);
      return;
    }

    const remaining      = tp - co;
    const minToAttend    = calcFutureRecovery(at, tp, r);
    const currentPct     = calcAttendance(at, co);
    const achievable     = minToAttend <= remaining;
    const finalPct       = achievable
      ? ((at + minToAttend) / tp) * 100
      : ((at + remaining) / tp) * 100;

    setRpResult({ tp, co, at, r, remaining, minToAttend, currentPct, achievable, finalPct });
  }

  return (
    <section className="space-y-4">
      {/* Section header */}
      <div className="flex items-center gap-3 pt-2">
        <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
        <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 text-xs font-semibold ring-1 ring-indigo-200 dark:ring-indigo-800 whitespace-nowrap">
          🔮 Feature 6: Recovery Predictor
        </div>
        <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
      </div>

      <div className="space-y-1">
        <h2 className="text-xl font-black text-slate-800 dark:text-white">
          Remaining Lectures <span className="text-indigo-500">Planner</span>
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
          Know your semester's lecture plan? Find out exactly how many of the remaining lectures you <em>must</em> attend to hit your target by the end.
        </p>
      </div>

      {/* Input card */}
      <div className={`
        bg-white dark:bg-slate-900 rounded-3xl shadow-md shadow-slate-200/60 dark:shadow-slate-900
        border border-slate-100 dark:border-slate-800 p-6 space-y-5
        ${shake ? "animate-[shake_0.4s_ease-in-out]" : ""}
      `}>
        <div className="grid grid-cols-2 gap-4">
          <Field
            label="Total Planned Lectures" value={totalPlanned} onChange={setTotalPlanned}
            placeholder="e.g. 40" min={1}
            hint="Full semester lecture count"
          />
          <Field
            label="Lectures Conducted" value={conducted} onChange={setConducted}
            placeholder="e.g. 30" min={0}
            hint="Held so far this semester"
          />
        </div>
        <Field
          label="Lectures Attended" value={attended} onChange={setAttended}
          placeholder="e.g. 20" min={0}
          hint="Lectures you personally attended"
        />
        <Field
          label="Required Attendance %" value={reqPct} onChange={setReqPct}
          placeholder="75" min={1} max={100}
          hint="Your institution's minimum requirement"
        />

        <button onClick={handleCalc}
          className="
            w-full py-4 rounded-2xl font-bold text-base text-white
            bg-gradient-to-r from-indigo-500 to-violet-500
            hover:from-indigo-600 hover:to-violet-600
            active:scale-[0.98] transition-all duration-200
            shadow-lg shadow-indigo-200 dark:shadow-indigo-900/40
          ">
          Predict Recovery Plan →
        </button>
      </div>

      {/* Result */}
      {rpResult && (
        <div className="space-y-3 animate-[fadeUp_0.5s_ease-out]">

          {/* Progress bar visual */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between text-xs font-semibold tracking-widest uppercase text-slate-400">
              <span>Semester Progress</span>
              <span>{rpResult.co}/{rpResult.tp} conducted</span>
            </div>

            {/* Conducted bar */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-500">
                <span>Lectures conducted</span><span>{rpResult.co} of {rpResult.tp}</span>
              </div>
              <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-violet-400 transition-all duration-700"
                  style={{ width: `${(rpResult.co / rpResult.tp) * 100}%` }}
                />
              </div>
            </div>

            {/* Attended bar */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-500">
                <span>Your attendance</span><span>{rpResult.at} attended · {rpResult.currentPct.toFixed(1)}% current</span>
              </div>
              <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-400 transition-all duration-700"
                  style={{ width: `${(rpResult.at / rpResult.tp) * 100}%` }}
                />
              </div>
            </div>

            {/* Target line */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-500">
                <span>Target ({rpResult.r}% of {rpResult.tp})</span>
                <span>{Math.ceil((rpResult.r / 100) * rpResult.tp)} lectures needed total</span>
              </div>
              <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden relative">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-300 to-orange-400 transition-all duration-700"
                  style={{ width: `${rpResult.r}%` }}
                />
                <div className="absolute inset-y-0 border-r-2 border-dashed border-slate-400 dark:border-slate-500"
                  style={{ left: `${rpResult.r}%` }} />
              </div>
            </div>
          </div>

          {/* Stats row */}
          <div className="grid grid-cols-3 gap-3">
            <Tile icon="📆" label="Remaining" value={rpResult.remaining}
              sub="lectures left" />
            <Tile icon="✅" label="Must Attend"
              value={rpResult.achievable ? rpResult.minToAttend : "∞"}
              sub={rpResult.achievable ? `of ${rpResult.remaining} left` : "not possible"}
              accent />
            <Tile icon="🏁" label="Final %"
              value={`${rpResult.finalPct.toFixed(1)}%`}
              sub={rpResult.achievable ? "if you do it" : "best case"} />
          </div>

          {/* Main verdict banner */}
          {rpResult.achievable ? (
            <div className="rounded-2xl p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-800 space-y-1">
              <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                ✅ Achievable!
              </p>
              <p className="text-sm text-emerald-700 dark:text-emerald-400">
                You must attend at least <strong>{rpResult.minToAttend}</strong> out of the remaining <strong>{rpResult.remaining}</strong> lecture{rpResult.remaining !== 1 ? "s" : ""} to reach <strong>{rpResult.r}%</strong> attendance by the end of the semester.
              </p>
              {rpResult.minToAttend === rpResult.remaining && (
                <p className="text-xs text-emerald-600 dark:text-emerald-500 mt-1">
                  ⚠️ That means attending <em>every single</em> remaining lecture. No room to bunk!
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-2xl p-4 bg-rose-50 dark:bg-rose-950/40 border border-rose-100 dark:border-rose-800 space-y-1">
              <p className="text-sm font-bold text-rose-700 dark:text-rose-400">
                💀 Not Achievable
              </p>
              <p className="text-sm text-rose-700 dark:text-rose-400">
                Required attendance cannot be achieved even if you attend all remaining <strong>{rpResult.remaining}</strong> lecture{rpResult.remaining !== 1 ? "s" : ""}. Best possible final attendance: <strong>{rpResult.finalPct.toFixed(1)}%</strong>.
              </p>
              <p className="text-xs text-rose-600 dark:text-rose-500 mt-1">
                Talk to your professor or institution about a medical/special exemption.
              </p>
            </div>
          )}

          {/* Example breakdown */}
          <div className="bg-slate-50 dark:bg-slate-900/60 rounded-2xl p-4 border border-slate-100 dark:border-slate-800 space-y-2">
            <p className="text-xs font-semibold tracking-widest uppercase text-slate-400">How we calculated this</p>
            <div className="space-y-1 text-xs text-slate-500 dark:text-slate-400 font-mono">
              <p>Remaining = {rpResult.tp} − {rpResult.co} = <strong className="text-slate-700 dark:text-slate-300">{rpResult.remaining}</strong></p>
              <p>Target lectures = ⌈{rpResult.r}% × {rpResult.tp}⌉ = <strong className="text-slate-700 dark:text-slate-300">{Math.ceil((rpResult.r / 100) * rpResult.tp)}</strong></p>
              <p>Already attended = <strong className="text-slate-700 dark:text-slate-300">{rpResult.at}</strong></p>
              <p>Must still attend = {Math.ceil((rpResult.r / 100) * rpResult.tp)} − {rpResult.at} = <strong className="text-slate-700 dark:text-slate-300">{rpResult.achievable ? rpResult.minToAttend : `${rpResult.minToAttend} (impossible)`}</strong></p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

// ── Main App ──────────────────────────────────────────────────────────────
export default function BunkBuddy() {
  const [dark, setDark] = useState(false);
  const [total,    setTotal]    = useState("");
  const [attended, setAttended] = useState("");
  const [reqPct,   setReqPct]   = useState("75");
  const [result,   setResult]   = useState(null);
  const [shake,    setShake]    = useState(false);
  const resultRef = useRef(null);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  function handleCalc() {
    const t = parseFloat(total);
    const a = parseFloat(attended);
    const r = parseFloat(reqPct);

    if (!t || !a || isNaN(t) || isNaN(a) || isNaN(r) || a > t || t <= 0 || r <= 0 || r > 100) {
      setShake(true);
      setTimeout(() => setShake(false), 500);
      return;
    }

    const pct      = calcAttendance(a, t);
    const zone     = getZone(pct, r);
    const bunks    = zone !== "critical" ? calcSafeBunks(a, t, r) : 0;
    const recovery = zone === "critical" ? calcRecovery(a, t, r)  : 0;

    setResult({ pct, zone, bunks, recovery, t, a, r });

    setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
  }

  const z = result ? ZONES[result.zone] : null;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 transition-colors duration-300 font-sans">

      {/* ── Header ── */}
      <header className="sticky top-0 z-20 backdrop-blur-md bg-white/80 dark:bg-slate-950/80 border-b border-slate-100 dark:border-slate-800">
        <div className="max-w-lg mx-auto px-5 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xl">🎓</span>
            <span className="font-black text-lg tracking-tight text-slate-800 dark:text-white">
              Bunk<span className="text-violet-500">Buddy</span>
            </span>
          </div>
          <button onClick={() => setDark(d => !d)}
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-sm transition hover:scale-110">
            {dark ? "☀️" : "🌙"}
          </button>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-5 pb-16 space-y-6">

        {/* ── Hero ── */}
        <section className="pt-10 pb-2 space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-100 dark:bg-violet-950 text-violet-600 dark:text-violet-400 text-xs font-semibold ring-1 ring-violet-200 dark:ring-violet-800">
            ✨ Student attendance calculator
          </div>
          <h1 className="text-4xl font-black text-slate-900 dark:text-white leading-tight">
            Track attendance.<br />
            <span className="text-violet-500">Bunk smarter.</span>
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-sm leading-relaxed">
            Instantly calculate your attendance percentage, safe bunk count, and recovery lectures — no math needed.
          </p>
        </section>

        {/* ── Input Card ── */}
        <section className={`
          bg-white dark:bg-slate-900 rounded-3xl shadow-md shadow-slate-200/60 dark:shadow-slate-900
          border border-slate-100 dark:border-slate-800 p-6 space-y-5
          ${shake ? "animate-[shake_0.4s_ease-in-out]" : ""}
        `}>
          <Field
            label="Total Lectures" value={total} onChange={setTotal}
            placeholder="e.g. 60" min={1}
            hint="Total lectures conducted so far"
          />
          <Field
            label="Lectures Attended" value={attended} onChange={setAttended}
            placeholder="e.g. 42" min={0} max={total || undefined}
            hint="How many lectures you actually attended"
          />
          <Field
            label="Required Attendance %" value={reqPct} onChange={setReqPct}
            placeholder="75" min={1} max={100}
            hint="Minimum % your institution requires (usually 75%)"
          />

          <button onClick={handleCalc}
            className="
              w-full py-4 rounded-2xl font-bold text-base text-white
              bg-gradient-to-r from-violet-500 to-indigo-500
              hover:from-violet-600 hover:to-indigo-600
              active:scale-[0.98] transition-all duration-200
              shadow-lg shadow-violet-200 dark:shadow-violet-900/40
            ">
            Calculate Attendance →
          </button>
        </section>

        {/* ── Results ── */}
        {result && (
          <section ref={resultRef} className="space-y-4 animate-[fadeUp_0.5s_ease-out]">

            {/* Status badge */}
            <div className={`
              rounded-3xl bg-gradient-to-br ${z.bg}
              p-6 flex flex-col items-center gap-4 text-white shadow-lg
            `}>
              <Ring pct={result.pct} zone={result.zone} />
              <span className={`
                text-base font-bold px-5 py-1.5 rounded-full
                bg-white/25 backdrop-blur-sm ring-2 ring-white/30
              `}>
                {z.emoji} {z.label}
              </span>
            </div>

            {/* Stats grid */}
            <div className="grid grid-cols-2 gap-3">
              <Tile icon="📊" label="Your Attendance"
                value={`${result.pct.toFixed(1)}%`}
                sub={`${result.a} of ${result.t} lectures`} />
              <Tile icon="🎯" label="Required"
                value={`${result.r}%`}
                sub="minimum threshold" />

              {result.zone !== "critical" ? (
                <Tile icon="🛋️" label="Safe Bunks Left"
                  value={result.bunks}
                  sub={result.bunks === 0 ? "Don't skip any more!" : "lectures you can skip"}
                  accent />
              ) : (
                <Tile icon="🏃" label="Lectures to Recover"
                  value={result.recovery === Infinity ? "∞" : result.recovery}
                  sub={result.recovery === Infinity ? "impossible to recover" : "consecutive to attend"}
                  accent />
              )}

              <Tile icon="📅" label="After Recovery"
                value={result.zone !== "critical"
                  ? `${calcAttendance(result.a, result.t + result.bunks).toFixed(1)}%`
                  : result.recovery === Infinity ? "N/A"
                  : `${calcAttendance(result.a + result.recovery, result.t + result.recovery).toFixed(1)}%`}
                sub="projected attendance"
              />
            </div>

            {/* Insight banner */}
            <div className={`
              rounded-2xl px-4 py-3 text-sm font-medium
              ${result.zone === "safe"     ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-800" : ""}
              ${result.zone === "risk"     ? "bg-amber-50  dark:bg-amber-950/40  text-amber-700  dark:text-amber-400  border border-amber-100  dark:border-amber-800" : ""}
              ${result.zone === "critical" ? "bg-rose-50   dark:bg-rose-950/40   text-rose-700   dark:text-rose-400   border border-rose-100   dark:border-rose-800" : ""}
            `}>
              {result.zone === "safe" && `👍 You're in good shape! You can skip up to ${result.bunks} more lecture${result.bunks !== 1 ? "s" : ""} and still stay above ${result.r}%.`}
              {result.zone === "risk" && `⚠️ You're above ${result.r}% but cutting it close. Only ${result.bunks} bunk${result.bunks !== 1 ? "s" : ""} left — tread carefully!`}
              {result.zone === "critical" && result.recovery !== Infinity && `🚨 You're below ${result.r}%! Attend the next ${result.recovery} lecture${result.recovery !== 1 ? "s" : ""} without skipping to recover.`}
              {result.zone === "critical" && result.recovery === Infinity && `💀 Recovery is mathematically impossible with the current required %. Talk to your institution.`}
            </div>

            {/* Slider preview */}
            <SliderPreview
              attended={result.a} total={result.t}
              required={result.r} zone={result.zone}
            />
          </section>
        )}

        {/* ── Recovery Predictor ── */}
        <RecoveryPredictor defaultReqPct={reqPct} />

        {/* ── How it works ── */}
        <section className="pt-2 space-y-3">
          <p className="text-xs font-semibold tracking-widest uppercase text-slate-400">How it works</p>
          <div className="grid grid-cols-1 gap-2">
            {[
              ["📐", "Attendance %",    "(Attended ÷ Total) × 100"],
              ["🛋️", "Safe Bunks",      "Max lectures you can skip while staying ≥ required %"],
              ["🏃", "Recovery Needed", "Min lectures to attend to reach required %"],
              ["🔮", "Recovery Predictor", "Min remaining lectures to attend so final % ≥ required, based on full semester plan"],
            ].map(([icon, title, desc]) => (
              <div key={title} className="flex gap-3 items-start bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-100 dark:border-slate-800">
                <span className="text-xl mt-0.5">{icon}</span>
                <div>
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">{title}</p>
                  <p className="text-xs text-slate-400 leading-relaxed">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* ── Footer ── */}
      <footer className="border-t border-slate-100 dark:border-slate-800 py-6 text-center text-xs text-slate-400 dark:text-slate-600">
        Made for students, by students · BunkBuddy 🎓
      </footer>

      <style>{`
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(16px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes shake {
          0%,100% { transform: translateX(0); }
          20%     { transform: translateX(-8px); }
          40%     { transform: translateX(8px); }
          60%     { transform: translateX(-5px); }
          80%     { transform: translateX(5px); }
        }
      `}</style>
    </div>
  );
}
