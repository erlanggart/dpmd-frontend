// src/components/landingpage/NewsSection.jsx
import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useInView } from 'react-intersection-observer';
import axios from 'axios';
import JudulBagian from './JudulBagian';
import BeritaTerbaru from './BeritaTerbaru';

const API_CONFIG = {
  BASE_URL: import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:3001/api'
};

// Hanya berita sungguhan yang ditampilkan: bila API gagal, tampilkan pesan, bukan berita contoh.
const NewsSection = () => {
  const [beritaList, setBeritaList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const { ref, inView } = useInView({ threshold: 0.1, triggerOnce: true });

  useEffect(() => {
    fetchBerita();
  }, []);

  const fetchBerita = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await axios.get(`${API_CONFIG.BASE_URL}/berita/public`, {
        params: { limit: 10, status: 'published' }
      });
      setBeritaList(response.data?.status === 'success' && Array.isArray(response.data.data) ? response.data.data : []);
    } catch {
      setError('Berita belum bisa dimuat.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section ref={ref} className="relative overflow-hidden border-t border-[#1e293b] bg-[#0a1220] py-20 md:pb-8 md:pt-24">
      <div className="container max-w-7xl mx-auto px-4 relative z-10">
        <JudulBagian className="mb-10 md:mb-8" judul="Berita terbaru" keterangan="Kabar kegiatan dan program DPMD Kabupaten Bogor, langsung dari tim kami." />

        {loading && (
          <div className="flex justify-center py-16">
            <div className="w-10 h-10 border-3 border-white/20 border-t-[#e3b23c] rounded-full animate-spin" />
          </div>
        )}

        {error && !loading && (
          <div className="py-12 text-center">
            <p className="mb-4 text-white/60">{error}</p>
            <button
              onClick={fetchBerita}
              className="rounded-md border border-white/15 px-5 py-2.5 text-[14px] font-semibold text-[#eef2f7] transition-colors hover:border-[#e3b23c]/60 hover:text-[#e3b23c]"
            >
              Coba lagi
            </button>
          </div>
        )}

        {!loading && !error && (
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={inView ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 0.7, delay: 0.2 }}
          >
            {beritaList.length > 0 ? (
              <BeritaTerbaru beritaList={beritaList} />
            ) : (
              <p className="py-16 text-center text-lg text-white/40">Belum ada berita.</p>
            )}
          </motion.div>
        )}
      </div>
    </section>
  );
};

export default NewsSection;
