import api from "../api";
import {
	makeApiCall,
	getEndpoint,
	getAdminParams,
	isDesaUser,
} from "../utils/apiHelpers";

// Map slug type to pengurusable_type value (as stored in database)
export const mapTypeToModel = (type) => {
	const map = {
		rw: "rws", // Fixed: use plural form to match database
		rt: "rts", // Fixed: use plural form to match database
		posyandu: "posyandus",
		"karang-taruna": "karang_tarunas",
		lpm: "lpms",
		pkk: "pkks",
		satlinmas: "satlinmas",
		"lembaga-lainnya": "lembaga-lainnya",
	};
	return map[type] || null;
};

export const listPengurus = () => makeApiCall(api, "pengurus", "list");

// Lightweight pengurus list by kelembagaan (only essential data)
export const getPengurusByKelembagaan = (type, id, desaId = null) => {
	const model = mapTypeToModel(type);
	
	const baseParams = {
		pengurusable_type: model,
		pengurusable_id: id,
	};

	// Add desa_id if provided (for superadmin access)
	if (desaId) {
		baseParams.desa_id = desaId;
	}

	const endpoint = getEndpoint("pengurus/by-kelembagaan", "list");
	// FIXED: Pass baseParams as third argument (additionalParams)
	const params = getAdminParams("pengurus", "list", baseParams);

	return api.get(endpoint, { params });
};

// Get pengurus history (inactive)
export const getPengurusHistory = (type, id, desaId = null) => {
	const model = mapTypeToModel(type);
	const baseParams = {
		pengurusable_type: model,
		pengurusable_id: id,
	};

	// Add desa_id if provided (for superadmin access)
	if (desaId) {
		baseParams.desa_id = desaId;
	}

	const endpoint = getEndpoint("pengurus/history", "list");
	// FIXED: Pass baseParams as third argument (additionalParams)
	const params = getAdminParams("pengurus", "list", baseParams);

	return api.get(endpoint, { params });
};

// Get detailed pengurus data
export const getPengurusDetail = (id, desaId = null) => {
	const baseParams = desaId ? { desa_id: desaId } : {};
	return makeApiCall(api, "pengurus", "show", id, null, { params: baseParams });
};

// Update pengurus status
export const updatePengurusStatus = (
	id,
	status,
	endDate = null,
	desaId = null
) => {
	const baseParams = desaId ? { desa_id: desaId } : {};
	// FIXED: Pass baseParams as third argument
	const params = getAdminParams("pengurus", "update", baseParams);

	// Status update always uses desa endpoint
	return api.put(
		`/desa/pengurus/${id}/status`,
		{
			status_jabatan: status,
			tanggal_akhir_jabatan: endDate,
		},
		{ params }
	);
};

// Legacy function - kept for compatibility but now uses new endpoint
export const getPengurusByKelembagaanLegacy = async (type, id) => {
	const model = mapTypeToModel(type);
	const res = await api.get("/desa/pengurus");
	const items = res?.data?.data || [];
	const filtered = items.filter(
		(p) =>
			p.pengurusable_type === model && String(p.pengurusable_id) === String(id)
	);

	// Return in the same format as the original API response
	return {
		data: {
			data: filtered,
		},
	};
};

export const addPengurus = (data, opts = {}) => {
	const isMultipart = data instanceof FormData || opts.multipart;
	const { desaId } = opts;

	// Add desa_id for superadmin access
	const baseParams = desaId ? { desa_id: desaId } : {};
	// FIXED: Pass baseParams as third argument
	const params = getAdminParams("pengurus", "create", baseParams);

	const config = {
		params,
		...(isMultipart && { headers: { "Content-Type": "multipart/form-data" } }),
	};

	return makeApiCall(api, "pengurus", "create", null, data, config);
};

export const updatePengurus = (id, data, opts = {}) => {
	const isMultipart = data instanceof FormData || opts.multipart;
	const { desaId } = opts;

	// Add desa_id for superadmin access
	const baseParams = desaId ? { desa_id: desaId } : {};
	// FIXED: Pass baseParams as third argument
	const params = getAdminParams("pengurus", "update", baseParams);

	if (isMultipart) {
		// For multipart, use proper PUT request with FormData
		const endpoint = getEndpoint("pengurus", "update");
		const fd = data instanceof FormData ? data : new FormData();
		if (!(data instanceof FormData)) {
			Object.entries(data || {}).forEach(([k, v]) => fd.append(k, v));
		}

		return api.put(`${endpoint}/${id}`, fd, {
			headers: { "Content-Type": "multipart/form-data" },
			params,
		});
	}

	return makeApiCall(api, "pengurus", "update", id, data, { params });
};

export const deletePengurus = (id, desaId = null) => {
	const baseParams = desaId ? { desa_id: desaId } : {};
	return makeApiCall(api, "pengurus", "delete", id, null, { params: baseParams });
};

// Get pengurus by ID
export const getPengurusById = (id, desaId = null) => {
	const baseParams = desaId ? { desa_id: desaId } : {};
	return makeApiCall(api, "pengurus", "show", id, null, { params: baseParams });
};

// Update pengurus verification status (admin only)
export const updatePengurusVerifikasi = (id, status_verifikasi, desaId = null, catatan_verifikasi = null, extra = {}) => {
	const baseParams = desaId ? { desa_id: desaId } : {};
	const params = getAdminParams("pengurus", "update", baseParams);

	const endpoint = getEndpoint("pengurus", "update");
	const body = { status_verifikasi, ...extra };
	if (catatan_verifikasi) body.catatan_verifikasi = catatan_verifikasi;
	return api.put(
		`${endpoint}/${id}/verifikasi`,
		body,
		{ params }
	);
};

// Ajukan ulang verifikasi pengurus (desa resubmit after ditolak → unverified)
export const ajukanUlangPengurusVerifikasi = (id, desaId = null) => {
	const baseParams = desaId ? { desa_id: desaId } : {};
	const params = getAdminParams("pengurus", "update", baseParams);
	return api.put(`/desa/pengurus/${id}/ajukan-ulang`, {}, { params });
};

// Transfer pengurus antar-lembaga. Akun desa lewat /desa (dikunci ke desanya
// oleh backend); staf DPMD & superadmin lewat /kelembagaan.
const transferPrefix = () => (isDesaUser() ? "/desa" : "/kelembagaan");

export const getPengurusTransferTargets = (targetDesaId = null) =>
	api.get(`${transferPrefix()}/pengurus/transfer-targets`, {
		params: targetDesaId ? { target_desa_id: targetDesaId } : {},
	});

export const transferPengurus = (id, payload) =>
	api.put(`${transferPrefix()}/pengurus/${id}/transfer`, payload);

// Status BPJS bulan berjalan (khusus Ketua RT/RW; selain itu eligible=false)
export const getPengurusBpjs = (id) => api.get(`/kelembagaan/pengurus/${id}/bpjs`);
