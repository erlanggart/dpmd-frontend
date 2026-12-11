import { useState } from "react";
import { getAvatarUrl } from "../../../utils/avatarUtils";

/** Foto bulat seseorang; jatuh ke huruf awal bila fotonya tidak ada. */
export default function Wajah({ user }) {
	const url = getAvatarUrl(user.avatar);
	const [gagal, setGagal] = useState(null);
	return (
		<span className="sd-wajah">
			{url && gagal !== url ? (
				<img src={url} alt="" loading="lazy" onError={() => setGagal(url)} />
			) : (
				(user.name || "?").charAt(0).toUpperCase()
			)}
		</span>
	);
}
