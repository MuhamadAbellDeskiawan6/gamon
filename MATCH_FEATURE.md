# Balikan Mantan

Balikan Mantan adalah produk terpisah dari form curhat. Form `submit.html`
tetap hanya menyimpan curhat ke koleksi `gamon`; data curhat tidak ditautkan
ke profil atau match Balikan Mantan.

## Alur dan privasi

Pengguna masuk dengan email terverifikasi atau Google, lalu mendaftarkan nama,
nomor WhatsApp sendiri, dan nomor target. Email profil berasal dari klaim akun.
Pengguna menyatakan berusia minimal 18 tahun dan menyetujui secara jelas bahwa
nama serta nomor WhatsApp akan langsung dibuka kepada pihak lain jika match.
Pengguna juga menyatakan hanya mendaftarkan nomor yang dimilikinya. Layanan
tidak memverifikasi kepemilikan nomor, jadi identitas pasangan harus dipastikan
secara langsung sebelum mempercayai nomor yang tampil.

Nomor target dinormalisasi ke format `62...`, lalu disimpan sebagai
HMAC-SHA256 menggunakan `BALIKAN_SECRET`; nomor target mentah tidak disimpan.
Nomor sendiri dinormalisasi dari body request dan diklaim sebagai satu akun
aktif di `balikan_limits.activeUid` dalam transaction; nomor dari satu akun
tidak dapat dipakai untuk mengaktifkan profil akun lain. Pencocokan hanya
terjadi jika dua profil aktif saling menargetkan. Sebelum match, respons dan
status pengguna tetap “Menunggu” dan tidak memberi petunjuk apakah target telah
mendaftar. Teks dashboard saat menunggu: “Belum ada match. Biarkan ajuanmu
tetap aktif. Kami kirim email jika ada match. Simpan
muhamadabelldeskiawan@gmail.com ke kontak dan cek folder Spam.” Saat match
tercipta, kedua dashboard langsung menampilkan nama dan nomor WhatsApp pasangan.
Notifikasi email hanya dikirim kepada profil yang sudah menunggu (candidate),
bukan kepada profil pemicu match karena pemicu langsung melihat hasilnya di
dashboard. Email memakai subject netral, sapaan penerima, pemberitahuan ajuan,
tautan teks biasa ke dashboard, dan alasan pengiriman; versi HTML dan teks
memuat isi yang sama. Email tidak menyertakan data pasangan; peringatan nomor
tidak diverifikasi hanya ditampilkan di dashboard. Status email diklaim dalam transaction agar pemuatan dashboard
berulang tidak mengirim email dobel. Jika pengiriman gagal, status match tetap
aktif, kegagalan dicatat di log server, dan notifikasi dicoba kembali saat salah
satu peserta memuat dashboard. Status “Diterima penyedia email” berarti SMTP
atau Resend menerima pesan, bukan konfirmasi bahwa pesan telah masuk ke inbox.

Pengguna dapat menghapus profil dan data match kapan saja. Profil kedaluwarsa
setelah 12 bulan. Perubahan target dibatasi satu kali per 30 hari, dengan
catatan berbasis HMAC nomor sendiri agar batas tidak dapat dihindari dengan
menghapus lalu mendaftar ulang. Action pengguna selain penghapusan profil
diberi rate limit.

## Data server

Seluruh koleksi Balikan Mantan hanya dapat diakses melalui Admin SDK di API.
Firestore rules menolak akses langsung dari browser.

- `balikan_profiles/{uid}` menyimpan satu profil per akun: nama, email
  terverifikasi, nomor WhatsApp sendiri untuk kontak, HMAC nomor sendiri,
  HMAC nomor target, status, persetujuan, masa berlaku, dan waktu aktivasi.
- `balikan_matches/{matchId}` menyimpan dua peserta, status match, dan status
  email hanya untuk peserta yang sudah menunggu saat match tercipta. Nomor
  kontak tidak ada di dokumen match.
- `balikan_limits/{ownHash}` menyimpan klaim nomor aktif, catatan perubahan
  target, dan penghitung percobaan/rate limit. Nomor mentah tidak disimpan.

`BALIKAN_SECRET` wajib berisi secret acak minimal 32 karakter. Jangan
menggantinya setelah data Balikan dibuat karena HMAC yang tersimpan bergantung
pada secret tersebut.

## API actions

Semua action menggunakan router fungsi yang sudah ada,
`/api/admin/{action}`; perubahan ini tidak menambah serverless function.

Pengguna:

- `balikan-register`
- `balikan-status`
- `balikan-change-target`
- `balikan-withdraw`

Pengguna dapat masuk memakai email/password atau Google. Akun email/password
harus memverifikasi tautan email; akun Google dengan email terverifikasi dapat
langsung melanjutkan. Semua action pengguna memerlukan Firebase ID token valid
dan email terverifikasi; UID diambil dari klaim token, sedangkan nomor sendiri
divalidasi dari formulir dan tidak diverifikasi kepemilikannya.
Pencocokan dan perubahan status match menggunakan Firestore transaction.

Admin:

- `balikan-admin-matches`
- `balikan-admin-delete-match`
- `balikan-admin-delete-by-phone`

Action admin memerlukan sesi yang lolos `requireAdmin`. Admin hanya menerima
daftar match satu baris per pasangan (nama, tanggal, status email) dan jumlah
profil yang belum match. Data ini tidak menyertakan nomor telepon maupun target.
Admin dapat menghapus pendaftaran berdasarkan nomor setelah memastikan secara
manual bahwa pemohon adalah pemiliknya; nomor dihitung sebagai HMAC di server,
dan respons penghapusan tidak menyatakan apakah pendaftaran ditemukan.
Penghapusan match oleh admin menghapus kedua profil pasangan dan match dalam
satu transaction.

## Profil dan data lama

Profil lama berstatus `pending_verification` dapat diaktifkan kembali dengan
mengirim ulang formulir berisi nomor sendiri dan nomor target. Nomor tetap tidak
diverifikasi oleh layanan. Nomor target lama hanya tersimpan sebagai HMAC.
Data lama tidak dimigrasikan otomatis.

`matchRequests`, `matches`, dan `matchContacts` telah ditutup dari akses
browser. Writer lama di form curhat dilepas; `match-confirm.html` tidak lagi
dipakai untuk konfirmasi dan mengarahkan ke `/user/balikan/`. Endpoint admin
pembaca data legacy juga sudah dilepas.

Koleksi `gamon` tidak diubah. Rules-nya tetap mengikuti kebutuhan halaman
curhat dan peta yang masih membacanya.
