// Primitif UI bersama untuk halaman presensi perangkat desa (operator).
// Gaya disalin dari proyek KB, diwarnai ulang ke tema DPMD (slate/navy).
import React from "react";

/* ── Kartu dasar ───────────────────────────────────────────── */
export const Card = ({ className = "", children, ...rest }) => (
	<div
		className={`rounded-2xl border border-slate-200/70 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-16px_rgba(15,23,42,0.12)] transition-[box-shadow,border-color,transform] duration-300 ease-out ${className}`}
		{...rest}
	>
		{children}
	</div>
);

export const CardHeader = ({ title, description, icon: Icon, action }) => (
	<div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
		<div className="flex min-w-0 items-center gap-3">
			{Icon && (
				<span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
					<Icon className="h-4 w-4" />
				</span>
			)}
			<div className="min-w-0">
				<h2 className="text-sm font-semibold leading-tight text-slate-900">{title}</h2>
				{description && <p className="mt-0.5 text-xs leading-tight text-slate-500">{description}</p>}
			</div>
		</div>
		{action}
	</div>
);

/* ── Tombol ────────────────────────────────────────────────── */
const BUTTON_VARIANTS = {
	primary: "bg-slate-900 text-white shadow-sm shadow-slate-900/20 hover:bg-slate-800",
	secondary: "border border-slate-200 bg-white text-slate-700 shadow-sm shadow-slate-900/[0.03] hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900",
	ghost: "text-slate-500 hover:bg-slate-100 hover:text-slate-900",
	danger: "bg-rose-600 text-white hover:bg-rose-700",
	subtle: "bg-slate-100 text-slate-700 hover:bg-slate-200",
};

const BUTTON_SIZES = {
	sm: "h-8 gap-1.5 rounded-lg px-2.5 text-[13px]",
	md: "h-9 gap-2 rounded-lg px-3.5 text-[13px]",
	lg: "h-11 gap-2 rounded-xl px-5 text-sm",
	icon: "h-9 w-9 rounded-lg",
	iconSm: "h-8 w-8 rounded-lg",
};

export const Button = React.forwardRef(
	({ variant = "primary", size = "md", className = "", children, ...rest }, ref) => (
		<button
			ref={ref}
			className={`inline-flex shrink-0 select-none items-center justify-center font-medium transition-all duration-200 ease-out active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45 disabled:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 focus-visible:ring-offset-2 ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`}
			{...rest}
		>
			{children}
		</button>
	),
);
Button.displayName = "Button";

/* ── Field form ────────────────────────────────────────────── */
const CONTROL_BASE =
	"w-full rounded-lg border border-slate-200 bg-white text-[13px] text-slate-900 outline-none transition-colors placeholder:text-slate-400 hover:border-slate-300 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 disabled:bg-slate-50 disabled:text-slate-500";

export const Field = ({ label, hint, required, className = "", children }) => (
	<label className={`block ${className}`}>
		<span className="mb-1.5 flex items-center gap-1 text-xs font-medium text-slate-700">
			{label}
			{required && <span className="text-rose-500">*</span>}
		</span>
		{children}
		{hint && <span className="mt-1 block text-[11px] text-slate-400">{hint}</span>}
	</label>
);

export const Input = React.forwardRef(({ className = "", ...rest }, ref) => (
	<input ref={ref} className={`${CONTROL_BASE} h-9 px-3 ${className}`} {...rest} />
));
Input.displayName = "Input";

export const Select = React.forwardRef(({ className = "", children, ...rest }, ref) => (
	<select ref={ref} className={`${CONTROL_BASE} h-9 cursor-pointer px-2.5 ${className}`} {...rest}>
		{children}
	</select>
));
Select.displayName = "Select";

/* ── Badge ─────────────────────────────────────────────────── */
const BADGE_TONES = {
	slate: "bg-slate-100 text-slate-700 ring-slate-500/15",
	blue: "bg-sky-50 text-sky-700 ring-sky-600/20",
	indigo: "bg-indigo-50 text-indigo-700 ring-indigo-600/15",
	pink: "bg-brand-50 text-brand-700 ring-brand-600/20",
	green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
	amber: "bg-amber-50 text-amber-700 ring-amber-600/20",
	rose: "bg-rose-50 text-rose-700 ring-rose-600/15",
};

export const Badge = ({ tone = "slate", className = "", children }) => (
	<span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${BADGE_TONES[tone] || BADGE_TONES.slate} ${className}`}>
		{children}
	</span>
);

/* ── Kartu statistik ───────────────────────────────────────── */
const STAT_ACCENTS = {
	blue: "bg-slate-900/5 text-slate-900",
	indigo: "bg-indigo-50 text-indigo-600",
	pink: "bg-brand-50 text-brand-600",
	green: "bg-emerald-50 text-emerald-600",
	slate: "bg-slate-100 text-slate-600",
};

export const StatCard = ({ label, value, hint, icon: Icon, accent = "blue", loading, className = "" }) => {
	const warna = STAT_ACCENTS[accent] || STAT_ACCENTS.blue;
	return (
		<Card className={`group relative overflow-hidden p-5 hover:-translate-y-0.5 hover:border-slate-200 hover:shadow-[0_12px_32px_-16px_rgba(15,23,42,0.22)] ${className}`}>
			{/* Pendar lembut di sudut, warnanya mengikuti aksen */}
			<span className={`pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full opacity-70 blur-2xl transition-transform duration-500 group-hover:scale-125 ${warna}`} />
			<div className="relative flex items-center justify-between gap-3">
				<p className="min-w-0 truncate text-[13px] font-medium text-slate-500">{label}</p>
				{Icon && (
					<span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-105 ${warna}`}>
						<Icon className="h-[18px] w-[18px]" />
					</span>
				)}
			</div>
			{loading ? (
				<div className="relative mt-3 h-8 w-20 animate-pulse rounded-lg bg-slate-100" />
			) : (
				<p className="relative mt-3 text-[30px] font-bold leading-none tracking-tight tabular-nums text-slate-900">{value}</p>
			)}
			{hint && <p className="relative mt-2 truncate text-xs text-slate-400">{hint}</p>}
		</Card>
	);
};

/* ── Status kosong ─────────────────────────────────────────── */
export const EmptyState = ({ icon: Icon, title, description, action }) => (
	<div className="flex flex-col items-center justify-center px-6 py-14 text-center">
		{Icon && (
			<span className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
				<Icon className="h-5 w-5" />
			</span>
		)}
		<p className="text-sm font-semibold text-slate-800">{title}</p>
		{description && <p className="mt-1 max-w-sm text-xs leading-5 text-slate-500">{description}</p>}
		{action && <div className="mt-5">{action}</div>}
	</div>
);

/* ── Kerangka muat ─────────────────────────────────────────── */
export const Skeleton = ({ className = "" }) => (
	<div className={`animate-pulse rounded-lg bg-slate-100 ${className}`} />
);

/* ── Avatar inisial ────────────────────────────────────────── */
const initialsOf = (name = "") =>
	name
		.trim()
		.split(/\s+/)
		.slice(0, 2)
		.map((word) => word[0] || "")
		.join("")
		.toUpperCase() || "?";

// Warna lembut tetap per nama, supaya daftar panjang mudah dipindai.
const AVATAR_TONES = [
	"bg-sky-100 text-sky-700", "bg-violet-100 text-violet-700", "bg-emerald-100 text-emerald-700",
	"bg-rose-100 text-rose-700", "bg-indigo-100 text-indigo-700", "bg-teal-100 text-teal-700", "bg-brand-100 text-brand-700",
];
const toneAvatar = (name = "") => AVATAR_TONES[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % AVATAR_TONES.length];

export const Avatar = ({ name, src, size = "md", className = "" }) => {
	const sizes = { sm: "h-8 w-8 text-[11px]", md: "h-9 w-9 text-xs", lg: "h-12 w-12 text-sm" };
	if (src) return <img src={src} alt="" className={`shrink-0 rounded-full object-cover ring-1 ring-slate-200 ${sizes[size]} ${className}`} />;

	return (
		<span className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${toneAvatar(name)} ${sizes[size]} ${className}`}>
			{initialsOf(name)}
		</span>
	);
};
