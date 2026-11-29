// Halaman WhatsApp AI (menu sidebar superadmin, khusus akun pengelola).
// Isinya tab yang dulu ada di Manajemen Server; gaya kartunya dari kali.css.

import React from "react";
import { FiMessageCircle } from "react-icons/fi";
import WhatsAppTab from "./server/tabs/WhatsAppTab";
import "./server/kali.css";

const WhatsAppAiPage = () => (
	<div className="space-y-4 p-4 sm:p-6">
		<header className="flex items-center gap-3">
			<span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
				<FiMessageCircle className="h-5 w-5" />
			</span>
			<div className="min-w-0">
				<h1 className="text-xl font-bold text-slate-900">WhatsApp AI</h1>
				<p className="text-sm text-slate-500">Balasan AI untuk WhatsApp pribadi lewat WAHA: sesi, siapa yang dibalas, persona, dan jejak aktivitas.</p>
			</div>
		</header>
		<WhatsAppTab />
	</div>
);

export default WhatsAppAiPage;
