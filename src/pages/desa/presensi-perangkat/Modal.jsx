// Modal responsif: bottom-sheet di mobile, dialog terpusat di desktop.
import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FiX } from "react-icons/fi";

const SIZES = {
	sm: "sm:max-w-md",
	md: "sm:max-w-lg",
	lg: "sm:max-w-2xl",
	xl: "sm:max-w-4xl",
};

const Modal = ({ open, onClose, title, description, icon: Icon, size = "md", footer, children }) => {
	React.useEffect(() => {
		if (!open) return undefined;

		const onKeyDown = (event) => {
			if (event.key === "Escape") onClose?.();
		};
		const previousOverflow = document.body.style.overflow;

		document.body.style.overflow = "hidden";
		window.addEventListener("keydown", onKeyDown);

		return () => {
			document.body.style.overflow = previousOverflow;
			window.removeEventListener("keydown", onKeyDown);
		};
	}, [open, onClose]);

	return (
		<AnimatePresence>
			{open && (
				<motion.div
					className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/50 backdrop-blur-sm sm:items-center sm:p-4"
					initial={{ opacity: 0 }}
					animate={{ opacity: 1 }}
					exit={{ opacity: 0 }}
					transition={{ duration: 0.18 }}
					onMouseDown={(event) => {
						if (event.target === event.currentTarget) onClose?.();
					}}
				>
					<motion.div
						role="dialog"
						aria-modal="true"
						aria-label={title}
						className={`flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl ${SIZES[size]}`}
						initial={{ y: 32, opacity: 0, scale: 0.98 }}
						animate={{ y: 0, opacity: 1, scale: 1 }}
						exit={{ y: 24, opacity: 0, scale: 0.98 }}
						transition={{ type: "spring", stiffness: 380, damping: 32 }}
					>
						<header className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
							<div className="flex min-w-0 items-center gap-3">
								{Icon && (
									<span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-slate-900 to-[#112642] text-white">
										<Icon className="h-5 w-5" />
									</span>
								)}
								<div className="min-w-0">
									<h2 className="truncate text-base font-bold text-slate-900">{title}</h2>
									{description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
								</div>
							</div>
							<button
								type="button"
								onClick={onClose}
								aria-label="Tutup"
								className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
							>
								<FiX className="h-5 w-5" />
							</button>
						</header>

						<div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>

						{footer && (
							<footer className="border-t border-slate-100 bg-slate-50/70 px-5 py-4">{footer}</footer>
						)}
					</motion.div>
				</motion.div>
			)}
		</AnimatePresence>
	);
};

export default Modal;
