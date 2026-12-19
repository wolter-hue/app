import { CodeColorPalette, Project } from '../types/qualitative';

export const CODE_COLORS: CodeColorPalette[] = [
  {
    id: 'amber',
    name: 'Amber Emas',
    bg: '#FEF3C7',
    bgHover: '#FDE68A',
    swatch: '#D97706',
    border: '#F59E0B',
    text: '#92400E',
  },
  {
    id: 'emerald',
    name: 'Zamrud',
    bg: '#D1FAE5',
    bgHover: '#A7F3D0',
    swatch: '#059669',
    border: '#10B981',
    text: '#065F46',
  },
  {
    id: 'sky',
    name: 'Biru Langit',
    bg: '#DBEAFE',
    bgHover: '#BFDBFE',
    swatch: '#2563EB',
    border: '#3B82F6',
    text: '#1E40AF',
  },
  {
    id: 'rose',
    name: 'Mawar',
    bg: '#FFE4E6',
    bgHover: '#FECDD3',
    swatch: '#E11D48',
    border: '#F43F5E',
    text: '#9F1239',
  },
  {
    id: 'violet',
    name: 'Ungu Lavender',
    bg: '#EDE9FE',
    bgHover: '#DDD6FE',
    swatch: '#7C3AED',
    border: '#8B5CF6',
    text: '#5B21B6',
  },
  {
    id: 'teal',
    name: 'Teal',
    bg: '#CCFBF1',
    bgHover: '#99F6E4',
    swatch: '#0D9488',
    border: '#14B8A6',
    text: '#115E59',
  },
  {
    id: 'orange',
    name: 'Oranye',
    bg: '#FFEDD5',
    bgHover: '#FED7AA',
    swatch: '#EA580C',
    border: '#F97316',
    text: '#9A3412',
  },
  {
    id: 'slate',
    name: 'Abu Batu',
    bg: '#E2E8F0',
    bgHover: '#CBD5E1',
    swatch: '#475569',
    border: '#64748B',
    text: '#1E293B',
  },
];

export function getColorPalette(colorId: string): CodeColorPalette {
  return CODE_COLORS.find((c) => c.id === colorId) ?? CODE_COLORS[0];
}

// Daftar kata sambung, kata depan, kata ganti, dan partikel umum Bahasa Indonesia
export const INDONESIAN_STOPWORDS: string[] = [
  'yang', 'dan', 'di', 'ke', 'dari', 'ini', 'itu', 'pada', 'untuk', 'dengan',
  'adalah', 'atau', 'juga', 'karena', 'tidak', 'ada', 'bisa', 'dapat', 'sudah',
  'telah', 'akan', 'dalam', 'sebagai', 'oleh', 'agar', 'supaya', 'saat', 'ketika',
  'bahwa', 'seperti', 'tersebut', 'jika', 'kalau', 'bila', 'namun', 'tetapi',
  'tapi', 'melainkan', 'sedangkan', 'sementara', 'lalu', 'kemudian', 'serta',
  'maupun', 'hingga', 'sampai', 'sejak', 'selama', 'sebelum', 'sesudah', 'setelah',
  'saya', 'aku', 'kami', 'kita', 'kamu', 'anda', 'engkau', 'dia', 'ia', 'beliau',
  'mereka', 'nya', 'ku', 'mu', 'sendiri', 'masing', 'para', 'semua', 'seluruh',
  'beberapa', 'banyak', 'sedikit', 'lebih', 'kurang', 'paling', 'sangat', 'sekali',
  'cukup', 'terlalu', 'hanya', 'saja', 'cuma', 'pun', 'lah', 'kah', 'tah',
  'jadi', 'sehingga', 'maka', 'apabila', 'meskipun', 'walaupun', 'kendati',
  'tentang', 'mengenai', 'terhadap', 'antara', 'tanpa', 'melalui', 'lewat',
  'atas', 'bawah', 'depan', 'belakang', 'luar', 'sini', 'situ', 'sana', 'mana',
  'apa', 'siapa', 'kapan', 'mengapa', 'kenapa', 'bagaimana', 'berapa', 'apakah',
  'harus', 'wajib', 'perlu', 'boleh', 'mungkin', 'masih', 'belum', 'pernah',
  'selalu', 'sering', 'kadang', 'jarang', 'terus', 'lagi', 'pula', 'memang',
  'tentu', 'pasti', 'sebenarnya', 'sesungguhnya', 'biasanya', 'umumnya',
  'misalnya', 'contohnya', 'yakni', 'yaitu', 'ialah', 'merupakan', 'menjadi',
  'membuat', 'melakukan', 'memberikan', 'memiliki', 'mempunyai', 'mengatakan',
  'bilang', 'kata', 'ujar', 'jelas', 'tanya', 'jawab', 'pewawancara', 'narasumber',
  'responden', 'peneliti', 'ya', 'iya', 'nggak', 'gak', 'engga', 'tidaklah',
  'sih', 'dong', 'kok', 'deh', 'nih', 'tuh', 'gitu', 'gini', 'kayak', 'seperti',
  'sama', 'lain', 'lainnya', 'satu', 'dua', 'tiga', 'hal', 'cara', 'kali',
  'buat', 'biar', 'soalnya', 'padahal', 'asal', 'kalo', 'pas', 'waktu', 'orang',
];

export function createInitialDemoProject(): Project {
  const now = new Date().toISOString();

  const t1Text = `Pewawancara: Terima kasih Ibu Sari sudah meluangkan waktu. Bagaimana pengalaman Ibu selama mendampingi implementasi sistem pembelajaran digital di sekolah semester ini?

Ibu Sari (Guru Matematika): Awalnya kami cukup kewalahan karena jaringan internet di ruang kelas bagian belakang sering terputus saat jam sibuk. Selain itu, beberapa siswa belum memiliki perangkat yang memadai di rumah, sehingga tugas berbasis video sering terlambat dikumpulkan.

Pewawancara: Lalu langkah apa yang Ibu dan tim sekolah lakukan untuk mengatasi situasi tersebut?

Ibu Sari (Guru Matematika): Kami akhirnya berinisiatif membuat modul ringkas dalam format PDF ringan yang bisa diunduh sekali lewat Wi-Fi sekolah sebelum pulang. Kami juga membuka sesi klinik belajar tatap muka selama 30 menit setiap Jumat untuk siswa yang kesulitan memahami materi secara mandiri.

Pewawancara: Apa harapan Ibu ke depannya terkait dukungan infrastruktur dan pelatihan guru?

Ibu Sari (Guru Matematika): Harapan terbesar kami adalah adanya penguatan bandwidth internet secara merata di seluruh area sekolah serta pelatihan rutin pembuatan bahan ajar interaktif yang praktis, bukan sekadar teori.`;

  const t2Text = `Pewawancara: Selamat pagi Pak Budi. Sebagai koordinator kurikulum, tantangan apa yang paling terasa selama masa transisi sistem evaluasi berbasis proyek?

Pak Budi (Koordinator Kurikulum): Kendala utama yang kami hadapi adalah beban administrasi penilaian rubrik yang memakan waktu cukup panjang bagi para guru. Guru merasa kesulitan membagi waktu antara mengajar di kelas dan mendokumentasikan portofolio setiap siswa secara rinci.

Pewawancara: Bagaimana strategi yang sudah dicoba untuk meringankan beban tersebut?

Pak Budi (Koordinator Kurikulum): Solusi yang mulai berjalan efektif adalah penyederhanaan format lembar observasi menjadi daftar periksa digital yang bisa diisi langsung lewat ponsel saat pendampingan di kelas berlangsung. Kami juga membentuk kelompok kerja guru mingguan untuk saling berbagi templat rubrik.

Pewawancara: Bagaimana pandangan Bapak mengenai target pengembangan program ini tahun depan?

Pak Budi (Koordinator Kurikulum): Kami berharap sistem pelaporan hasil belajar bisa terintegrasi otomatis dengan rapor semester sehingga guru dapat lebih fokus pada pendampingan karakter dan kreativitas siswa.`;

  const seg1Text =
    'jaringan internet di ruang kelas bagian belakang sering terputus saat jam sibuk. Selain itu, beberapa siswa belum memiliki perangkat yang memadai di rumah';
  const seg1Start = t1Text.indexOf(seg1Text);

  const seg2Text =
    'berinisiatif membuat modul ringkas dalam format PDF ringan yang bisa diunduh sekali lewat Wi-Fi sekolah sebelum pulang. Kami juga membuka sesi klinik belajar tatap muka selama 30 menit setiap Jumat';
  const seg2Start = t1Text.indexOf(seg2Text);

  const seg3Text =
    'adanya penguatan bandwidth internet secara merata di seluruh area sekolah serta pelatihan rutin pembuatan bahan ajar interaktif yang praktis';
  const seg3Start = t1Text.indexOf(seg3Text);

  const seg4Text =
    'beban administrasi penilaian rubrik yang memakan waktu cukup panjang bagi para guru. Guru merasa kesulitan membagi waktu antara mengajar di kelas dan mendokumentasikan portofolio setiap siswa';
  const seg4Start = t2Text.indexOf(seg4Text);

  const seg5Text =
    'penyederhanaan format lembar observasi menjadi daftar periksa digital yang bisa diisi langsung lewat ponsel saat pendampingan di kelas berlangsung';
  const seg5Start = t2Text.indexOf(seg5Text);

  const seg6Text =
    'sistem pelaporan hasil belajar bisa terintegrasi otomatis dengan rapor semester sehingga guru dapat lebih fokus pada pendampingan karakter dan kreativitas siswa';
  const seg6Start = t2Text.indexOf(seg6Text);

  return {
    id: 'proj-demo-1',
    name: 'Evaluasi Pembelajaran Digital Sekolah',
    description:
      'Studi kualitatif mengenai kendala implementasi, strategi adaptasi guru, dan harapan pengembangan infrastruktur pendidikan.',
    codes: [
      {
        id: 'code-kendala',
        name: 'Kendala',
        colorId: 'rose',
        description: 'Hambatan teknis, waktu, maupun sumber daya di lapangan.',
        createdAt: now,
      },
      {
        id: 'code-solusi',
        name: 'Solusi',
        colorId: 'emerald',
        description: 'Inisiatif adaptasi dan strategi penyelesaian masalah.',
        createdAt: now,
      },
      {
        id: 'code-harapan',
        name: 'Harapan',
        colorId: 'sky',
        description: 'Saran perbaikan dan kebutuhan dukungan ke depan.',
        createdAt: now,
      },
    ],
    transcripts: [
      {
        id: 'tr-demo-1',
        title: 'Ibu Sari — Guru Matematika',
        roleOrContext: 'Wawancara Mendalam · SMAN 4',
        dateLabel: '12 Nov 2026',
        content: t1Text,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'tr-demo-2',
        title: 'Pak Budi — Koordinator Kurikulum',
        roleOrContext: 'Wawancara Mendalam · SMAN 4',
        dateLabel: '14 Nov 2026',
        content: t2Text,
        createdAt: now,
        updatedAt: now,
      },
    ],
    segments: [
      {
        id: 'seg-1',
        transcriptId: 'tr-demo-1',
        codeId: 'code-kendala',
        startOffset: seg1Start,
        endOffset: seg1Start + seg1Text.length,
        text: seg1Text,
        memo: 'Hambatan ganda: koneksi internal sekolah dan akses perangkat di rumah.',
        createdAt: now,
      },
      {
        id: 'seg-2',
        transcriptId: 'tr-demo-1',
        codeId: 'code-solusi',
        startOffset: seg2Start,
        endOffset: seg2Start + seg2Text.length,
        text: seg2Text,
        memo: 'Kombinasi materi luring ringan dan klinik tatap muka.',
        createdAt: now,
      },
      {
        id: 'seg-3',
        transcriptId: 'tr-demo-1',
        codeId: 'code-harapan',
        startOffset: seg3Start,
        endOffset: seg3Start + seg3Text.length,
        text: seg3Text,
        createdAt: now,
      },
      {
        id: 'seg-4',
        transcriptId: 'tr-demo-2',
        codeId: 'code-kendala',
        startOffset: seg4Start,
        endOffset: seg4Start + seg4Text.length,
        text: seg4Text,
        createdAt: now,
      },
      {
        id: 'seg-5',
        transcriptId: 'tr-demo-2',
        codeId: 'code-solusi',
        startOffset: seg5Start,
        endOffset: seg5Start + seg5Text.length,
        text: seg5Text,
        createdAt: now,
      },
      {
        id: 'seg-6',
        transcriptId: 'tr-demo-2',
        codeId: 'code-harapan',
        startOffset: seg6Start,
        endOffset: seg6Start + seg6Text.length,
        text: seg6Text,
        createdAt: now,
      },
    ],
    customStopwords: [],
    createdAt: now,
    updatedAt: now,
  };
}
