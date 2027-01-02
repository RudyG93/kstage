import { CONTACT_EMAIL } from '@/lib/site'

export const title = 'Kebijakan Privasi'
export const updated = 'Januari 2027'

export function Text() {
  return (
    <>
      <p>
        Halaman ini menjelaskan data apa yang dikumpulkan KStage dan untuk apa. Kami berusaha
        mengumpulkan sesedikit mungkin.
      </p>
      <h2>Data yang kami kumpulkan</h2>
      <ul>
        <li>
          <strong>Akun</strong>: alamat email, nama pengguna, dan foto profil jika kamu mau.
        </li>
        <li>
          <strong>Masuk dengan Google, Discord, atau X</strong>: jika kamu memilih salah satunya,
          kami menerima emailmu dan profil dasar yang dibagikan layanan itu (nama, foto, ID akun).
          Data ini hanya dipakai untuk masuk: nama dan fotomu tidak pernah tampil di KStage. Kami
          tidak pernah menerima kata sandimu, dan tidak mengakses hal lain di akun itu.
        </li>
        <li>
          <strong>Aktivitas</strong>: grup yang kamu ikuti, komentar, nilai, dan suka darimu,
          masukan yang kamu kirim, bahasa yang kamu pilih, serta zona waktumu.
        </li>
        <li>
          <strong>Masukan tanpa akun</strong>: pesanmu dan, selama 24 jam, sidik acak dari alamat
          jaringanmu. Ini hanya untuk membatasi spam dan tidak bisa dilacak kembali kepadamu.
        </li>
      </ul>
      <h2>Untuk apa datanya</h2>
      <p>
        Hanya untuk menjalankan layanan: membuatmu masuk, menampilkan aktivitas dan grupmu, mengirim
        notifikasi yang kamu aktifkan, dan menampilkan profil publikmu (nama pengguna, foto,
        komentar). Datamu tidak dijual dan tidak dibagikan untuk iklan.
      </p>
      <h2>Hosting dan penyedia</h2>
      <ul>
        <li>
          <strong>Supabase</strong> menyimpan basis data dan mengurus proses masuk.
        </li>
        <li>
          <strong>Vercel</strong> menjalankan situs ini dan menyediakan statistik anonim, tanpa
          cookie atau pengenal pribadi.
        </li>
        <li>
          <strong>Have I Been Pwned</strong> memberi tahu apakah kata sandi baru pernah bocor.
          Layanan ini hanya menerima lima karakter pertama dari sidik acak, bukan kata sandi, email,
          atau nama penggunamu.
        </li>
        <li>
          <strong>YouTube</strong>, <strong>Spotify</strong>, dan <strong>Apple Music</strong>{' '}
          memutar MV dan rilisan. Pemutarnya baru dimuat saat kamu membukanya. Saat itu mereka
          melihat alamat jaringanmu dan bisa memasang cookie mereka sendiri.
        </li>
      </ul>
      <h2>Cookie</h2>
      <p>
        KStage hanya memakai cookie miliknya sendiri: sesi masukmu, zona waktumu, grup yang kamu
        ikuti tanpa akun, beberapa pilihan tampilan seperti bahasa, dan ID acak untuk menghitung
        kunjungan. Tidak ada yang untuk iklan. YouTube, Spotify, dan Apple Music baru memasang
        cookie mereka jika kamu membuka pemutarnya.
      </p>
      <h2>Pilihanmu</h2>
      <p>
        Kamu bisa mengubah profil dan notifikasimu kapan saja. “Hapus akunku”, di bagian bawah
        pengaturanmu, langsung menghapus akun beserta semua isinya. Untuk permintaan lain tentang
        datamu, tulis ke <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
      <h2>Kontak</h2>
      <p>
        Ada pertanyaan tentang halaman ini? Tulis ke{' '}
        <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>
    </>
  )
}
