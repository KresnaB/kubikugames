# Kubiku Games

Platform game party multiplayer: tanpa login, cukup isi nama, buat party, lalu bagikan link atau kode 6 karakter.

- **Backend:** Rust (Axum + Tokio, WebSocket) dengan SQLite (rusqlite). Satu binary sekitar 3 MB yang sudah berisi frontend.
- **Frontend:** Svelte 5 + Vite + Tailwind v4 (sekitar 40 KB JS setelah gzip).

## Game

| Game | Pemain | Ringkasan |
|---|---|---|
| Jawab atau Dor! | 2–12 | Topik muncul, pemain menjawab bergiliran dengan timer. Kalau waktu habis, penjaga menembak dan nyawa berkurang 1. Topik ganti setelah N kali gagal. Salah ketik tetap diterima asal jawabannya benar. |
| Tebak Coretan | 2–12 | Satu orang menggambar, yang lain menebak. Petunjuk huruf terbuka bertahap. |
| Bisik Gambar | 3–12 | Rantai tulis → gambar → tebak. Album disimpan di riwayat party. |
| Siapa Penyusup | 4–12 | Satu orang dapat kata berbeda. Pemain memberi petunjuk, lalu voting. |
| Cerita Berantai | 3–10 | Tiap pemain melanjutkan cerita orang lain dengan hanya melihat kalimat terakhirnya. Ceritanya tersimpan di riwayat. |
| Bual-bualan | 3–8 | Panggung teater 3D (Three.js; tampilan datar kalau tanpa WebGL). Fakta aneh dengan jawaban kosong: karang jawaban palsu, lalu tebak yang asli. +2 kalau benar, +1 untuk tiap orang yang tertipu. |
| Desa & Serigala | 6–15 | Ada peran serigala, peramal, dokter, dan warga. Malam: memangsa, mengintip, melindungi. Siang: diskusi lalu voting. |
| Pasar Penyamar | 2–8 | Hidden identity di papan 12x12 sampai 20x20: tiap pemain diam-diam menyamar jadi salah satu warga pasar. Dadu menentukan aksi: pindahkan warga masuk/keluar distrik berwarna dari lokasi sebelahnya, pindah bebas ke lokasi sebelahnya, atau wajib menyerang warga di lokasi yang sama (sendirian = bunuh diri). Garis kuning menandai gerakan terakhir dan warga yang diserang meninggalkan jejak di petaknya. Yang terakhir selamat menang. |
| Habisin! | 2–10 | Game kartu warna-angka: cocokkan warna/angka, Lewati, Balik, +2, Bebas, Bebas +4 (bisa ditantang), teriak "Tinggal satu!" (lupa = +2), satu ronde = satu game, pemenang dapat poin dari sisa kartu lawan. Mode Tanpa Ampun: 168 kartu, tumpuk sampai +10, Rolet Warna, Lewati Semua, Buang Semua, 0 oper tangan, 7 tukar tangan, gugur di 25 kartu. Opsi Buang angka kembar: kartu angka yang sama dibuang sekaligus. Bisa diisi bot. |
| Awas Dijarah! | 3–8 | Semua memilih diam-diam dan serentak: lompat ke pulau harta (sendirian = dapat semua, rebutan = bentrok, 0), rampok markas lawan, atau bertahan (koin masuk brankas + bom jebakan). Jumlah pulau = 0,7 x pemain. Bisa diisi bot. |
| Tangga Kartu | 2–6 | Game kartu rummy 10 tahap (mekanik mengikuti aturan resmi Phase 10): kumpulan, urutan, satu warna; tempel kartu ke tahap lawan, Bebas & Lewati, poin penalti sisa kartu. Bisa diisi bot. |
| Ludo | 2–10 | Papan segi-4 (2–4 pemain), segi-5 s/d segi-10 sesuai jumlah pemain. Opsi 2 dadu: keluar kandang dengan jumlah ≥ 10, maju sebanyak jumlah dadu, giliran lagi kalau kembar. Mode 1 dadu: butuh 6 untuk keluar kandang, makan bidak lawan (kecuali di petak ⭐/start), dapat giliran lagi saat lempar 6, makan, atau finis; tiga kali 6 berturut-turut hangus. Jumlah bidak 1–4 bisa diatur host. |
| Truth or Dare | 2–12 | Truth berupa pertanyaan sesuai topik pilihan host, dare berupa tantangan yang aman. Pemain lain menilai sah atau tidak. |
| Bola Hamster | 1–8 | Petualangan bola 3D (three.js) kerja sama: hamster dan kawan-kawannya dalam bola bening menuruni 30 papan balok dan menara (10 mudah, 10 sedang, 10 sulit), pakai waktu atau santai. Fisika satu sumber di `src/games/gundu_fisika.rs` untuk server dan browser (WASM); setelah mengubahnya jalankan `node web/wasm/build.mjs`. Papan baru cukup taruh JSON di `src/games/gundu_peta/`, lalu `node web/wasm/cek.mjs --tulis <berkas>` membuktikan papan bisa ditamatkan sendiri dan berdua. |
| Golf Bersama | 2–12 | Mini golf 3D (three.js) yang dimainkan bersamaan: 200 lubang di 20 lapangan, 16 macam item, bola saling senggol, kursi kosong diisi bot. Fisika di `src/games/golf_fisika.rs` (menumpang `gundu_fisika.rs`) dipakai server dan browser (WASM); setelah mengubahnya jalankan `node web/wasm/build.mjs`. Lubang baru cukup taruh JSON di `src/games/golf_peta/`, lalu `node web/wasm/golf.mjs --tulis <berkas>` mengukur sulitnya dan mengisi par. Kalau lubangnya memakai meriam atau pegas, cek juga `node web/wasm/lontar.mjs <id>`. |
| Air Hockey 3D | 2–8 | Meja angin neon 3D (three.js), dua tim, bisa bergiliran 1 lawan 1 atau 2 lawan 2, kejutan (dua keping, pemukul besar, gawang melebar, tameng), dan bot. Fisika 60 kali per detik di server (`src/games/hoki_fisika.rs`, aturan dan bot di `src/games/hoki.rs`); browser menebak keping dengan cerminannya (`hokiFisika.js`) supaya pukulan terasa langsung. Setelah mengubah fisika: ubah keduanya, `HOKI_TULIS=1 cargo test lintasan_baku`, lalu `node test/hoki.mjs`. Yang terlihat di layar (meredam jaringan, mengakui pukulan pemain) dihitung `hokiSim.js`; setelah mengubahnya jalankan `node test/hoki-jaringan.mjs wifi`. |
| Biliar 3D | 2–8 | Meja biliar 3D (three.js): Bola 8 dua pihak atau beregu, Bola 9, dan Bola 15. Fisika bola (luncur, gulir, efek, karet) dihitung server di `src/games/biliar_fisika.rs`, aturan dan bot di `src/games/biliar.rs`; klien hanya memutar lintasannya. |
| Bowling 3D | 1–8 | Arena bowling 3D (three.js): 10 pin dengan hitungan resmi (3, 5, atau 10 babak) atau Tantangan Spare, melempar bersamaan di jalur masing-masing atau bergiliran, 25 desain bola, 12 arena, dan bot. Fisika bola dan pin dihitung server di `src/games/bowling_fisika.rs`, aturan dan bot di `src/games/bowling.rs`; klien hanya memutar rekamannya. Garis bantu dicerminkan di `web/src/games/bowlingFisika.js`: ubah keduanya, e2e memeriksanya. Desain bola baru di `bowlingBola.js`, arena baru di `bowlingArena.js` dan `catalog.js`. |
| Dapur Ngebul | 1–6 | Masak kerja sama 3D (three.js): potong, rebus, goreng, tata di piring, sajikan sebelum pembelinya pergi; 10 dapur dengan gangguannya sendiri (kucing, listrik padam, kereta, ombak, jembatan, lantai licin, lahar), 13 koki, dan bot. Benda, api, pesanan, dan uang ditentukan server (`src/games/dapur.rs`); letak koki dihitung browsernya sendiri (`dapurAturan.js`) dan server hanya menolak yang tidak masuk akal. Denah, bahan, resep, dan menu ada di `src/games/dapur_peta.rs`: dapur baru juga perlu tema di `dapurTema.js` dan pilihan di `catalog.js`; bahan atau resep baru juga perlu `OLAH`/`NAMA` di `dapurAturan.js` dan model di `dapurBahan.js` (`node test/dapur.mjs` dan `node test/audio.mjs` memeriksanya). Ukur tingkat kesulitannya dengan `cargo test --release ukur_dapur -- --ignored --nocapture`. |
| Seruduk! | 2–8 | Adu seruduk 3D (three.js) di arena ubin yang runtuh: isi tenaga lalu melesat, kuda-kuda untuk menangkis, 16 hewan dengan angka dan keahlian berbeda, 12 arena dengan bahayanya sendiri, 5 item, mode Terakhir bertahan atau Rebut Tengah, beregu, dan bot. Fisika satu sumber di `src/games/seruduk_fisika.rs` untuk server dan browser (WASM); setelah mengubahnya jalankan `node web/wasm/build.mjs seruduk`, lalu `node test/seruduk.mjs` (gerakan di jaringan buruk) dan `cargo test --release seruduk::t::ukur_bot -- --ignored --nocapture` (lama ronde) dan `N=6 LV=3 K=300 cargo test --release ukur_karakter -- --ignored --nocapture` (keseimbangan hewan; 1,00 = seimbang, angkanya di `SIFAT`). Aturan, item, dan bot di `src/games/seruduk.rs`; tampilan arena di `serudukArena.js`, hewan dan penjelasan keahliannya di `serudukHewan.js`, bahan dan perakit bentuk bersama di `serudukRupa.js`. |
| Tarkam | 1–8 | Sepak bola antarkampung 3D (three.js): duel, turnamen gugur atau liga kalau lebih dari dua pemain, atau main bareng sampai 4 lawan 4. 5, 7, atau 11 pemain per tim; 16 klub dengan empat angka yang jumlahnya sama; 8 lapangan dengan sifat bola sendiri; pelanggaran, kartu, penalti, adu penalti, dan tayangan ulang gol. Fisika, aturan, dan otak pemain satu sumber di `src/games/tarkam_fisika.rs` untuk server dan browser (WASM); setelah mengubahnya jalankan `node web/wasm/build.mjs tarkam`, lalu `node test/tarkam.mjs` (gerakan di jaringan buruk) dan `cargo test --release tarkam`. Keseimbangan klub: `cargo test --release ukur_klub -- --ignored --nocapture`. Turnamen dan jadwal laga di `src/games/tarkam.rs`; tampilan di `tarkamLapangan.js` (lapangan), `tarkamOrang.js` (pemain dan geraknya), `tarkamKlub.js` (nama dan seragam; urutannya sama dengan `KLUB`), dan `tarkamEngine.js`. |
| Mancing Mania | 1–8 | Mancing 3D (three.js) di 8 lokasi: 144 jenis ikan dalam 8 tingkat (Common sampai Monster), 16 joran, 16 bober, 8 perahu. Harga ditentukan tingkatnya dulu, baru beratnya; alat yang lebih bagus menaikkan peluang ikan langka. Uang, alat, dan buku ikan tersimpan per pemain di tabel `tabungan`. Semua angka ada di `web/src/games/mancing.json`, dibaca server dan browser. Ikan, peluang, uang, dan toko ditentukan server (`src/games/mancing.rs`); adu tarik dihitung browser (`mancingTarung.js`) dan server menolak yang terlalu cepat. Urutan ikan, alat, dan lokasi dipakai sebagai nomor di tabungan pemain: jangan diacak atau disisipi, tambahkan di belakang saja. Ikan baru perlu bentuk di `mancingIkan.js`, lokasi baru perlu tema di `mancingLokasi.js`, joran, bober, dan perahu baru di `mancingAlat.js`. Setelah mengubah angka: `node test/mancing.mjs`, lalu `cargo test --release ukur_mancing -- --ignored --nocapture` (menit sampai tiap tingkat joran). |
| Mahyong | 4 | Mahyong Hong Kong di meja otomatis 3D (three.js): 144 ubin, bunga, kong dan rampok kong, nilai 0–10 faan, minimum faan bisa diatur, kursi kosong diisi bot. Aturan dan bot di `src/games/mahyong.rs`; server tidak pernah mengirim ubin lawan, jadi mesin 3D (`mahyongEngine.js`) mencocokkan ubin per tempat lalu menganimasikannya. |

## Development

```bash
cargo run                      # server di 127.0.0.1:8080 (butuh web/dist; jalankan build web dulu sekali)
cd web && npm i && npm run dev # Vite di :5173, /api dan /ws di-proxy ke :8080
cargo test                     # uji fuzzy matcher + kebersihan bank soal
node test/e2e.mjs http://127.0.0.1:8080   # simulasi 2–4 pemain memainkan keempat game
```

## Deploy ke Debian dengan cloudflared

```bash
# sekali saja
sudo apt install -y build-essential curl git
curl https://sh.rustup.rs -sSf | sh            # Rust
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo bash - && sudo apt install -y nodejs

# build (bisa diulang tiap update)
./build.sh
sudo useradd -r -s /usr/sbin/nologin kubiku || true
sudo mkdir -p /opt/kubiku-games && sudo cp target/release/kubiku-games /opt/kubiku-games/
sudo chown -R kubiku: /opt/kubiku-games
sudo cp deploy/kubiku-games.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now kubiku-games
```

Untuk cloudflared, salin `deploy/cloudflared.yml` ke `/etc/cloudflared/config.yml`, isi ID tunnel dan hostname-mu, lalu jalankan `cloudflared tunnel route dns <tunnel> games.domainmu.com` dan restart cloudflared. WebSocket langsung jalan; server mengirim ping tiap 25 detik supaya koneksi tidak diputus.

Variabel environment:
- `ADDR`: alamat bind (default `127.0.0.1:8080`, cukup untuk cloudflared). Isi `0.0.0.0:8080` kalau mau diakses juga dari LAN.
- `DB_PATH`: lokasi file database (default `kubiku.db`).

## Menambah topik, kata, dan pasangan kata

Bank soal diisi dari `seed.json` saat database masih kosong. Setelah itu, edit langsung di SQLite tanpa perlu rebuild. Perubahan berlaku di game berikutnya.

```bash
sqlite3 /opt/kubiku-games/kubiku.db
-- tiap jawaban: "Nama" atau ["Nama tampil", "alias", ...]; decoys = jawaban salah yang mirip
INSERT INTO topics(title, answers, decoys) VALUES ('Negara ASEAN', '["Indonesia", ["Malaysia","Malay"]]', '["Papua Nugini"]');
INSERT INTO words(word) VALUES ('kapal pinisi');          -- Tebak Coretan
INSERT INTO pairs(a, b) VALUES ('nasi uduk', 'nasi kuning');  -- Siapa Penyusup
INSERT INTO bluffs(q, a) VALUES ('Hewan nasional Indonesia adalah ____.', 'komodo');  -- Bual-bualan, wajib ada ____
INSERT INTO tod(kind, topic, text) VALUES ('truth', 'hobi', 'Apa hobimu yang paling mahal?');  -- topik: umum, masa_kecil, sekolah_kerja, hobi, makanan, cinta, andai
INSERT INTO tod(kind, topic, text) VALUES ('dare', 'umum', 'Tirukan suara {pemain} saat tertawa.');  -- {pemain} = nama pemain lain secara acak
```

Aturan pencocokan jawaban di *Jawab atau Dor!*:
- Jawaban 4 huruf ke bawah harus persis.
- 5–6 huruf boleh 1 typo.
- 7 huruf ke atas boleh 2 typo.
- Awalan minimal 60% juga diterima, misalnya `malay` → Malaysia.
- Kalau tebakan sama dekatnya dengan dua kandidat, atau lebih dekat ke *decoy*, jawaban ditolak. Contohnya `Niger` ditolak untuk topik negara Afrika berpantai. Tambahkan decoy untuk topik yang punya jebakan seperti itu.
