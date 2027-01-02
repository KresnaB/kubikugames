import { CAT } from './party.js'
import dor from '../assets/games/dor.svg'
import guess from '../assets/games/guess.svg'
import chain from '../assets/games/chain.svg'
import impostor from '../assets/games/impostor.svg'
import story from '../assets/games/story.svg'
import bluff from '../assets/games/bluff.svg'
import werewolf from '../assets/games/werewolf.svg'
import tod from '../assets/games/tod.svg'
import habis from '../assets/games/habis.svg'
// glob: aman walau file belum ada
const ludo = Object.values(import.meta.glob('../assets/games/ludo.svg', { eager: true, query: '?url', import: 'default' }))[0]
const tangga = Object.values(import.meta.glob('../assets/games/tangga.svg', { eager: true, query: '?url', import: 'default' }))[0]
const jarah = Object.values(import.meta.glob('../assets/games/jarah.svg', { eager: true, query: '?url', import: 'default' }))[0]
const goat = Object.values(import.meta.glob('../assets/games/goatup.svg', { eager: true, query: '?url', import: 'default' }))[0]
const monster = Object.values(import.meta.glob('../assets/games/monster.svg', { eager: true, query: '?url', import: 'default' }))[0]
const ular = Object.values(import.meta.glob('../assets/games/ular.svg', { eager: true, query: '?url', import: 'default' }))[0]
const golf = Object.values(import.meta.glob('../assets/games/golf.svg', { eager: true, query: '?url', import: 'default' }))[0]
const bohongIcon = Object.values(import.meta.glob('../assets/games/bohong.svg', { eager: true, query: '?url', import: 'default' }))[0]
const cangkulIcon = Object.values(import.meta.glob('../assets/games/cangkul.svg', { eager: true, query: '?url', import: 'default' }))[0]
const pokerIcon = Object.values(import.meta.glob('../assets/games/poker.svg', { eager: true, query: '?url', import: 'default' }))[0]
const blackjackIcon = Object.values(import.meta.glob('../assets/games/blackjack.svg', { eager: true, query: '?url', import: 'default' }))[0]
const sudokuIcon = Object.values(import.meta.glob('../assets/games/sudoku.svg', { eager: true, query: '?url', import: 'default' }))[0]
const kartIcon = Object.values(import.meta.glob('../assets/games/kart.svg', { eager: true, query: '?url', import: 'default' }))[0]
const hokiIcon = Object.values(import.meta.glob('../assets/games/hoki.svg', { eager: true, query: '?url', import: 'default' }))[0]
const biliarIcon = Object.values(import.meta.glob('../assets/games/biliar.svg', { eager: true, query: '?url', import: 'default' }))[0]
const bowlingIcon = Object.values(import.meta.glob('../assets/games/bowling.svg', { eager: true, query: '?url', import: 'default' }))[0]
const dapurIcon = Object.values(import.meta.glob('../assets/games/dapur.svg', { eager: true, query: '?url', import: 'default' }))[0]
const serudukIcon = Object.values(import.meta.glob('../assets/games/seruduk.svg', { eager: true, query: '?url', import: 'default' }))[0]
const mancingIcon = Object.values(import.meta.glob('../assets/games/mancing.svg', { eager: true, query: '?url', import: 'default' }))[0]
const tarkamIcon = Object.values(import.meta.glob('../assets/games/tarkam.svg', { eager: true, query: '?url', import: 'default' }))[0]
const gunduIcon = Object.values(import.meta.glob('../assets/games/gundu.svg', { eager: true, query: '?url', import: 'default' }))[0]
const mahyongIcon = Object.values(import.meta.glob('../assets/games/mahyong.svg', { eager: true, query: '?url', import: 'default' }))[0]
const pasar = Object.values(import.meta.glob('../assets/games/pasar.svg', { eager: true, query: '?url', import: 'default' }))[0]

// mode tim: 2 tim sampai max/2 tim (minimal 2 orang per tim). Tim diacak saat mulai, kawan duduk berselang.
const teamsOpt = (max) => ({ k: 'teams', label: 'Mode tim', def: '0', options: [['0', 'Sendiri-sendiri'], ...Array.from({ length: Math.floor(max / 2) - 1 }, (_, i) => [String(i + 2), `${i + 2} tim`])] })

export const GAMES = {
  dor: {
    name: 'Jawab atau Dor!', icon: dor, min: 2, max: 12, color: 'from-amber-400 to-pink-500', bots: true,
    cat: 'kata', tag: 'Sebut jawaban sebelum waktu habis, atau kena tembak.',
    desc: 'Topik muncul, sebut jawabannya bergiliran. Kalau waktu habis, penjaga di tengah langsung menembak!',
    how: ["Topik muncul di tengah, misalnya \"Kata yang diawali ber-\".", "Sebut jawaban yang belum pernah disebut sebelum waktumu habis. Salah ketik sedikit masih diterima.", "Kalau waktu habis kamu kena tembak dan nyawa berkurang. Makin banyak jawaban disebut, makin pendek waktunya.", "Yang terakhir kena tembak memilih satu dari tiga topik berikutnya. Mulai topik kedua bisa muncul kejutan.", "Yang terakhir bertahan menang."],
    settings: [
      teamsOpt(12),
      { k: 'lives', label: 'Nyawa', def: 3, min: 1, max: 9 },
      { k: 'turn', label: 'Waktu per giliran', unit: 'dtk', def: 10, min: 5, max: 60 },
      { k: 'fails', label: 'Ganti topik setelah gagal', unit: 'x', def: 2, min: 1, max: 5 },
      { k: 'level', label: 'Tingkat topik', def: 'santai', options: [['santai', 'Santai (semua bisa ikut)'], ['campur', 'Campur'], ['sulit', 'Sulit (buat yang jago)']] },
      { k: 'cat', label: 'Kategori', def: 'campur', options: [['campur', 'Semua kategori'], ...['umum', 'nusantara', 'dunia', 'hewan', 'tumbuhan', 'makanan', 'sehari', 'bahasa', 'ilmu', 'olahraga', 'hiburan'].map((k) => [k, CAT[k][1]])] },
      { k: 'twist', label: 'Babak kejutan', def: '1', options: [['1', 'Ada (kilat, putar balik, emas, peluru ganda)'], ['0', 'Tidak ada']] },
    ],
  },
  guess: {
    name: 'Tebak Coretan', icon: guess, min: 2, max: 12, color: 'from-cyan-400 to-violet-500',
    cat: 'kata', tag: 'Satu menggambar, yang lain berebut menebak.',
    desc: 'Satu orang menggambar, yang lain berebut menebak. Makin cepat tebakanmu, makin besar poinnya.',
    how: ["Penggambar memilih kata mudah (×1), sedang (×1,5), atau sulit (×2), lalu menggambarnya di kanvas.", "Pemain lain mengetik tebakan. Makin cepat benar, makin besar poinnya.", "Sebagian giliran membawa kejutan: waktu kilat, satu warna saja, goresan dibatasi, atau poin dobel.", "Semua dapat giliran menggambar. Poin tertinggi di akhir menang."],
    settings: [
      teamsOpt(12),
      { k: 'rounds', label: 'Ronde', def: 2, min: 1, max: 5 },
      { k: 'draw', label: 'Waktu menggambar', unit: 'dtk', def: 80, min: 30, max: 180 },
      { k: 'twist', label: 'Giliran kejutan', def: '1', options: [['1', 'Ada (kilat, satu warna, hemat goresan, dobel)'], ['0', 'Tidak ada']] },
    ],
  },
  chain: {
    name: 'Bisik Gambar', icon: chain, min: 3, max: 12, color: 'from-emerald-400 to-cyan-500',
    cat: 'kata', tag: 'Tulis, gambar, tebak berantai. Hasilnya kacau.',
    desc: 'Tulis kalimat, gambar, tebak, lalu gambar lagi secara berantai. Di akhir, album kekacauannya dibuka bareng.',
    how: ["Semua menulis kalimat lucu atau aneh.", "Kalimat temanmu digambar, gambar temanmu ditebak, begitu terus bergantian.", "Di akhir, album tiap rantai dibuka bareng. Beri hati ke yang terbaik: tiap hati = 1 poin."],
    settings: [
      { k: 'write', label: 'Waktu menulis', unit: 'dtk', def: 40, min: 15, max: 120 },
      { k: 'draw', label: 'Waktu menggambar', unit: 'dtk', def: 90, min: 30, max: 240 },
    ],
  },
  impostor: {
    name: 'Siapa Penyusup', icon: impostor, min: 4, max: 12, color: 'from-violet-500 to-fuchsia-500',
    cat: 'siasat', tag: 'Cari penyusup dari petunjuk satu kata.',
    desc: 'Warga dapat kata yang sama, Penyusup dapat kata mirip, Mr. White tidak dapat kata. Beri petunjuk satu kata, diskusi, lalu voting siapa yang mencurigakan.',
    how: [
      "Warga dapat kata rahasia yang sama, Penyusup dapat kata mirip. Keduanya tidak tahu perannya. Mr. White tidak dapat kata dan tahu dirinya Mr. White.",
      "Bergiliran beri SATU kata petunjuk. Dilarang menyebut kata rahasia, mengeja, memberi huruf awal, jumlah huruf, terjemahan langsung, atau mengulang petunjuk di ronde yang sama.",
      "Setelah semua memberi petunjuk, diskusi di obrolan: boleh menuduh, berbohong, dan membela diri. Lalu wajib voting satu pemain. Suara terbanyak tereliminasi, seri = voting ulang.",
      "Peran yang tereliminasi diungkap. Mr. White yang tereliminasi dapat satu kesempatan menebak kata Warga: benar = Mr. White langsung menang.",
      "Warga menang kalau semua Penyusup & Mr. White tersingkir. Penyusup / Mr. White yang masih hidup menang kalau Warga tinggal satu. Poin menang: Warga 2, Penyusup 10, Mr. White 6.",
      "Pemain tereliminasi tidak boleh memberi petunjuk, diskusi, voting, atau membocorkan katanya. Dilarang memperlihatkan layar, memberi kode, atau mencari di internet.",
    ],
    settings: [
      { k: 'under', label: 'Jumlah Penyusup', def: 'auto', options: [['auto', 'Otomatis (disarankan)'], ['1', '1 Penyusup'], ['2', '2 Penyusup'], ['3', '3 Penyusup']] },
      { k: 'white', label: 'Jumlah Mr. White', def: 'auto', options: [['auto', 'Otomatis (disarankan)'], ['0', 'Tanpa Mr. White'], ['1', '1 Mr. White'], ['2', '2 Mr. White']] },
      { k: 'clue', label: 'Waktu memberi petunjuk', unit: 'dtk', def: 30, min: 10, max: 90 },
      { k: 'talk', label: 'Waktu diskusi', unit: 'dtk', def: 60, min: 15, max: 300 },
      { k: 'vote', label: 'Waktu voting', unit: 'dtk', def: 45, min: 15, max: 180 },
    ],
  },
  story: {
    name: 'Cerita Berantai', icon: story, min: 3, max: 10, color: 'from-sky-400 to-emerald-400',
    cat: 'kata', tag: 'Lanjutkan cerita dari kalimat terakhirnya saja.',
    desc: 'Tulis kalimat pembuka, lalu lanjutkan cerita orang lain dengan hanya melihat kalimat terakhirnya. Di akhir, cerita utuhnya dibacakan.',
    how: ["Tiap pemain menulis kalimat pembuka cerita sesuai genre yang didapat.", "Lanjutkan cerita orang lain hanya dengan melihat genre dan kalimat terakhirnya. Selipkan kata wajibmu untuk +1 poin.", "Di akhir, setiap cerita utuh dibacakan. Beri hati ke kalimat terbaik: tiap hati = 1 poin."],
    settings: [{ k: 'write', label: 'Waktu menulis', unit: 'dtk', def: 60, min: 15, max: 180 }],
  },
  bluff: {
    name: 'Bual-bualan', icon: bluff, min: 3, max: 8, color: 'from-amber-400 to-orange-500',
    cat: 'kata', tag: 'Karang jawaban palsu, tebak mana yang asli.',
    desc: 'Muncul fakta aneh yang bagian jawabannya kosong. Karang jawaban palsu yang meyakinkan, lalu tebak mana jawaban yang asli.',
    how: ["Muncul fakta unik dengan satu bagian yang dikosongkan.", "Karang jawaban palsu yang meyakinkan untuk menipu pemain lain.", "Pilih jawaban yang kamu kira asli. Menebak benar +2, setiap orang yang tertipu jawabanmu +1.", "Setelah semua dibuka, beri hati ke bualan paling lucu (+1 untuk pengarangnya). Ronde terakhir poinnya dobel."],
    settings: [
      { k: 'rounds', label: 'Ronde', def: 5, min: 1, max: 10 },
      { k: 'write', label: 'Waktu mengarang', unit: 'dtk', def: 45, min: 15, max: 120 },
      { k: 'vote', label: 'Waktu memilih', unit: 'dtk', def: 30, min: 10, max: 90 },
    ],
  },
  werewolf: {
    name: 'Desa & Serigala', icon: werewolf, min: 6, max: 15, color: 'from-indigo-500 to-slate-700',
    cat: 'siasat', tag: 'Malam serigala memangsa, siang desa berdebat.',
    desc: 'Malam hari serigala memangsa, peramal mengintip, dokter melindungi. Siang hari semua berdebat dan voting siapa serigalanya.',
    how: ["Tiap pemain diam-diam dapat peran: warga, serigala, peramal, atau dokter. 7+ pemain: ada Pemburu yang menembak satu orang saat mati. 8+ pemain: ada Badut yang menang kalau diusir desa.", "Malam: serigala memilih mangsa, peramal mengintip satu peran, dokter melindungi satu orang.", "Siang: semua berdebat dan voting. Desa menang kalau semua serigala tersingkir.", "Yang sudah mati tidak bisa mengobrol sampai game selesai."],
    settings: [
      { k: 'night', label: 'Waktu malam', unit: 'dtk', def: 40, min: 15, max: 120 },
      { k: 'day', label: 'Waktu diskusi siang', unit: 'dtk', def: 120, min: 30, max: 300 },
      { k: 'extra', label: 'Peran tambahan', def: '1', options: [['1', 'Pemburu (7+) dan Badut (8+)'], ['0', 'Klasik saja']] },
    ],
  },
  tod: {
    name: 'Truth or Dare', icon: tod, min: 2, max: 12, color: 'from-rose-500 to-cyan-500',
    cat: 'kata', tag: 'Jawab jujur atau jalani tantangan lucu.',
    desc: 'Pilih truth (jawab jujur sesuai topik) atau dare (tantangan aman dan lucu). Pemain lain menilai sah atau tidak.',
    how: ["Pemain yang mendapat giliran memilih Truth atau Dare.", "Truth: jawab pertanyaan dengan jujur. Dare: lakukan tantangan yang aman dan lucu.", "Pemain lain menilai sah atau tidak. Kartu yang tidak cocok boleh ditukar sekali per game.", "Tiap beberapa giliran muncul kartu bersama 'siapa yang paling mungkin…': pilihanmu sama dengan suara terbanyak = +1. Putaran terakhir poinnya dobel."],
    settings: [
      { k: 'topic', label: 'Topik truth', def: 'semua', options: [['semua', 'Semua topik'], ['umum', 'Umum'], ['masa_kecil', 'Masa kecil'],
        ['sekolah_kerja', 'Sekolah & kerja'], ['hobi', 'Hobi & hiburan'], ['makanan', 'Makanan'], ['cinta', 'Cinta (ringan)'], ['andai', 'Andai-andai']] },
      { k: 'rounds', label: 'Putaran', def: 2, min: 1, max: 5 },
      { k: 'task', label: 'Waktu menjawab/tantangan', unit: 'dtk', def: 90, min: 30, max: 300 },
      { k: 'punish', label: 'Hukuman kalau melewati / tidak sah', def: '1', options: [['1', 'Ada hukuman (mis. push up 5 kali)'], ['0', 'Tanpa hukuman']] },
      { k: 'group', label: 'Kartu bersama', def: '1', options: [['1', 'Ada (3+ pemain)'], ['0', 'Tidak ada']] },
    ],
  },
  pasar: {
    name: 'Pasar Penyamar', icon: pasar, min: 2, max: 8, color: 'from-fuchsia-500 to-amber-400', bots: true,
    cat: 'siasat', tag: 'Menyamar di pasar malam, tebak siapa jadi siapa.',
    desc: 'Kamu diam-diam menyamar jadi salah satu warga pasar malam. Lempar dadu, pindahkan warga antar-distrik, serang warga di distrikmu, dan tebak siapa menyamar jadi siapa dari gerak-geriknya. Yang terakhir selamat menang!',
    how: ["Tiap pemain diam-diam menyamar sebagai salah satu warga pasar di papan.", "Dadu 6 muka: 2 Serang, 1 Bebas, 3 Warna (distrik acak). Dadu warna: pindahkan warga masuk atau keluar distrik itu dari lokasi sebelahnya. Sisi Serang: serang warga di lokasi penyamaranmu, sendirian berarti bunuh diri.", "Amati gerak-gerik untuk menebak penyamaran lawan, serang di saat yang tepat, dan jadilah yang terakhir selamat."],
    settings: [
      { k: 'turn', label: 'Waktu per giliran', unit: 'dtk', def: 45, min: 15, max: 120 },
      { k: 'crowd', label: 'Warga per pemain (papan 12×12 s/d 20×20 ikut jumlah pemain)', unit: 'orang', def: 5, min: 3, max: 5 },
    ],
  },
  ludo: {
    name: 'Ludo', icon: ludo, min: 2, max: 10, color: 'from-red-500 via-yellow-400 to-blue-500', bots: true,
    cat: 'papan', tag: 'Ludo klasik, sekarang sampai 10 pemain.',
    desc: 'Ludo sampai 10 pemain! Papan segi-4 untuk 2-4 pemain, segi-5 sampai segi-10 untuk lebih banyak. Makan bidak lawan dan bawa semua bidak ke finis duluan.',
    how: ["Lempar dadu, keluarkan bidak dari kandang, lalu jalankan mengelilingi papan.", "Mendarat di petak bidak lawan = bidak lawan kembali ke kandang.", "Bawa semua bidak ke finis duluan untuk menang. Papan menyesuaikan jumlah pemain sampai 10."],
    settings: [
      teamsOpt(10),
      { k: 'dice', label: 'Dadu', def: '1', options: [['1', '1 dadu (keluar kandang dengan 6)'], ['2', '2 dadu (keluar kandang dengan jumlah ≥ 10)']] },
      { k: 'tokens', label: 'Bidak per pemain', def: 4, min: 1, max: 4 },
      { k: 'turn', label: 'Waktu per giliran', unit: 'dtk', def: 15, min: 5, max: 60 },
    ],
  },
  habis: {
    name: 'Habisin!', icon: habis, min: 2, max: 10, color: 'from-red-500 via-amber-400 to-blue-500', bots: true,
    cat: 'kartu', tag: 'Buang kartu sewarna, jebak lawan dengan +2 dan +4.',
    desc: 'Buang kartu yang cocok warna atau angkanya, jebak lawan dengan +2 dan +4, dan jangan lupa teriak "Tinggal satu!". Ada mode Tanpa Ampun: tumpuk sampai +10, tukar tangan, dan gugur di 25 kartu.',
    how: ["Buang kartu yang sama warna atau angka/simbolnya dengan kartu teratas.", "Pakai Lewati, Balik, +2, dan Bebas +4 untuk menjegal lawan. Sisa 2 kartu? Teriak \"Tinggal satu!\".", "Habiskan kartu duluan untuk menang. Ada mode Tanpa Ampun dan opsi buang angka kembar."],
    settings: [
      teamsOpt(10),
      { k: 'mode', label: 'Mode', def: 'classic', options: [['classic', 'Klasik (108 kartu)'], ['nm', 'Tanpa Ampun (168 kartu)']] },
      { k: 'stack', label: 'Tumpuk +2/+4 (mode klasik)', def: '0', options: [['0', 'Tidak (aturan resmi, +4 bisa ditantang)'], ['1', 'Boleh ditumpuk']] },
      { k: 'multi', label: 'Buang angka kembar', def: '0', options: [['0', 'Tidak (aturan resmi)'], ['1', 'Boleh, 2 kartu atau lebih sekaligus']] },
      { k: 'turn', label: 'Waktu per giliran', unit: 'dtk', def: 20, min: 10, max: 60 },
    ],
  },
  jarah: {
    name: 'Awas Dijarah!', icon: jarah, min: 3, max: 8, color: 'from-cyan-400 via-sky-500 to-amber-400', bots: true,
    cat: 'papan', tag: 'Rebut pulau harta, rampok markas, pasang bom.',
    desc: 'Semua memilih diam-diam: lompat ke pulau harta, rampok markas lawan, atau bertahan sambil memasang bom. Rebutan pulau yang sama = bentrok, tidak ada yang dapat!',
    how: ["Setiap ronde, semua pemain memilih diam-diam: lompat ke pulau harta, rampok markas lawan, atau bertahan.", "Pulau yang diperebutkan dua orang atau lebih = bentrok, tidak ada yang dapat. Bertahan memasang bom untuk perampok.", "Simpan koin di markas. Koin terbanyak setelah ronde terakhir menang."],
    settings: [],
  },
  tangga: {
    name: 'Tangga Kartu', icon: tangga, min: 2, max: 6, color: 'from-indigo-500 via-violet-500 to-amber-400', bots: true,
    cat: 'kartu', tag: 'Susun kartu dan naik 10 tahap paling dulu.',
    desc: 'Susun kumpulan, urutan, dan kartu satu warna untuk naik dari tahap 1 ke tahap 10. Tempel kartu ke tahap lawan, lewati giliran mereka, dan habiskan kartu duluan!',
    how: ["Ada 10 tahap, misalnya dua kumpulan 3 kartu atau urutan 7 kartu. Kerjakan berurutan.", "Ambil kartu, turunkan tahap kalau sudah lengkap, tempel kartu ke tahap pemain lain, lalu buang satu kartu.", "Habiskan kartu untuk mengakhiri ronde. Yang pertama menyelesaikan tahap terakhir menang."],
    settings: [
      { k: 'goal', label: 'Menang di tahap (resmi: 10)', def: 10, min: 3, max: 10 },
      { k: 'turn', label: 'Waktu per giliran', unit: 'dtk', def: 45, min: 15, max: 120 },
    ],
  },
  goat: {
    name: 'Goat Up', icon: goat, min: 3, max: 8, color: 'from-lime-400 via-emerald-500 to-amber-400', bots: true,
    cat: 'papan', tag: 'Balap kambing tumpuk-tumpukan, plus taruhan.',
    desc: 'Balap kambing yang saling tumpuk dan bawa-membawa! Bertaruh siapa juara tiap etape, pasang penonton yang bersorak atau mencemooh, dan awas dua kambing gila yang berlari mundur.',
    how: ["Lima kambing balap berlari di lintasan 16 petak. Kambing yang mendarat di petak berisi kambing lain naik ke punggungnya dan ikut terbawa.", "Giliranmu, pilih satu: ambil tiket taruhan etape (5, 3, 2, 2), pasang penonton (+1/−1), kocok bumbung untuk menggerakkan kambing, atau tebak juara & juru kunci akhir.", "Etape selesai setelah 5 dadu keluar. Balapan selesai saat ada kambing melewati garis finis. Koin terbanyak menang."],
    settings: [{ k: 'turn', label: 'Waktu per giliran', unit: 'dtk', def: 30, min: 10, max: 120 }],
  },
  monster: {
    name: 'Lari dari Monster', icon: monster, min: 2, max: 8, color: 'from-purple-500 via-indigo-500 to-teal-400', bots: true,
    cat: 'papan', tag: 'Lari dari monster lumpur, jangan paling belakang.',
    desc: 'Monster lumpur mengejar dari belakang! Pilih kartu angka diam-diam, kartu unik lari duluan, dan yang paling belakang diserang. HP habis? Kamu berubah jadi monster lumpur.',
    how: ["Semua pemain punya kartu angka dan 5 HP. Tiap ronde pilih satu kartu diam-diam, lalu dibuka bersamaan.", "Kartu unik lari ke depan (angka besar lebih depan), kartu kembar berkelompok di belakangnya. Kalau semua punya pasangan, urutan tidak berubah.", "Monster menyerang yang paling belakang: −1 HP, lalu dia kabur ke depan dengan kartu pulih. HP habis = tertangkap. Yang terakhir selamat menang."],
    settings: [
      { k: 'cards', label: 'Jumlah kartu per pemain', def: 5, min: 2, max: 9 },
      { k: 'pick', label: 'Waktu memilih kartu', unit: 'dtk', def: 10, min: 5, max: 60 },
    ],
  },
  ular: {
    name: 'Ular Tangga', icon: ular, min: 2, max: 10, color: 'from-green-500 via-lime-400 to-amber-400', bots: true,
    cat: 'papan', tag: 'Ular tangga sampai 10 pemain, papan diacak.',
    desc: 'Ular tangga sampai 10 pemain! Papan dan jumlah dadu ikut membesar sesuai jumlah pemain, letak ular dan tangga diacak tiap main, dan ada 5 tema map.',
    how: ["Lempar dadu dan jalankan pion dari petak 1 di kiri bawah, berkelok naik sampai finis.", "Berhenti di kaki tangga = naik. Berhenti di kepala ular = meluncur turun ke ekornya.", "Yang pertama sampai finis menang. 2-3 pemain main di 10×10 dengan 1 dadu, sampai 13×13 dengan 4 dadu untuk 8-10 pemain."],
    settings: [
      teamsOpt(10),
      { k: 'map', label: 'Map', def: 'acak', options: [['acak', 'Acak'], ['hutan', 'Hutan'], ['laut', 'Dasar Laut'], ['permen', 'Negeri Permen'], ['angkasa', 'Luar Angkasa'], ['gurun', 'Gurun']] },
      { k: 'turn', label: 'Waktu per giliran', unit: 'dtk', def: 10, min: 3, max: 60 },
    ],
  },
  golf: {
    name: 'Golf Bersama', icon: golf, min: 2, max: 12, color: 'from-emerald-400 via-lime-300 to-sky-400', bots: true,
    cat: 'papan', tag: 'Mini golf 3D rame-rame, semua memukul bersamaan.',
    desc: 'Mini golf 3D sampai 12 pemain, semua memukul bersamaan. Ada 200 lubang yang tidak gampang di 20 lapangan, dari taman bermain sampai pangkalan bulan: loop tegak, feri, kincir, meriam, medan gravitasi, gerbang searah, dan lubang yang bergeser. Bola bisa saling senggol, dan 16 macam item siap mengerjai lawan.',
    how: [
      'Semua memukul bersamaan, tidak perlu menunggu giliran. Tarik bolamu ke belakang lalu lepas; makin jauh tarikannya, makin kencang.',
      'Seret di tempat lain untuk memutar kamera, cubit atau roda mouse untuk mendekat. Tombol Peta memperlihatkan seluruh lubang.',
      'Pakai papan ketik juga bisa: panah memutar kamera, tahan Spasi untuk mengisi tenaga, lepas untuk memukul.',
      'Masukkan bola ke lubang berbendera dengan pukulan sesedikit mungkin. Terlalu kencang, bolanya melompati lubang.',
      'Jatuh ke jurang, kecebur, atau kena benda tajam: tambah 1 pukulan dan bola kembali ke tempat terakhir. Batasnya 12 pukulan per lubang.',
      'Kincir, feri, dan gawang bergerak sama untuk semua pemain, jadi tunggu saat yang pas. Bola boleh berhenti di atas feri.',
      'Lewati kotak ? untuk dapat item acak, paling banyak 2 disimpan. Ada 16 macam: penolong seperti Bola Pegas dan Teropong, sampai item usil seperti Kabut dan Tukar Tempat. Tidak ada yang berulang sebelum semuanya keluar.',
      'Setelah setengah pemain selesai, sisanya punya 50 detik. Total pukulan paling sedikit menang.',
    ],
    settings: [
      teamsOpt(12),
      { k: 'course', label: 'Lapangan', def: 'acak', options: [['acak', 'Acak'], ['campur', 'Campuran semua'], ['taman', 'Taman Kacau'], ['pantai', 'Teluk Ombak'], ['rimba', 'Candi Rimba'], ['salju', 'Puncak Beku'], ['malam', 'Pasar Malam'], ['kawah', 'Kawah Garang'], ['pabrik', 'Pabrik Pegas'], ['dapur', 'Dapur Raksasa'], ['langit', 'Negeri Awan'], ['gua', 'Gua Kristal'], ['bulan', 'Pangkalan Bulan'], ['angker', 'Rumah Angker'], ['kue', 'Kota Kue'], ['selancar', 'Taman Selancar'], ['gurun', 'Gurun Pusaran'], ['keraton', 'Taman Keraton'], ['kota', 'Atap Kota'], ['tambang', 'Tambang Tua'], ['karang', 'Dasar Laut'], ['pantul', 'Arena Pantul']] },
      { k: 'holes', label: 'Jumlah lubang', def: 9, min: 3, max: 18 },
      { k: 'items', label: 'Item usil', def: '1', options: [['1', 'Nyala'], ['0', 'Mati']] },
      { k: 'tabrak', label: 'Bola saling senggol', def: '1', options: [['1', 'Ya'], ['0', 'Tidak']] },
      { k: 'time', label: 'Waktu per lubang', unit: 'dtk', def: 150, min: 60, max: 300 },
    ],
  },
  bohong: {
    name: 'Bohong!', icon: bohongIcon, min: 3, max: 12, color: 'from-rose-500 to-orange-400', bots: true,
    cat: 'kartu', tag: 'Buang kartu tertutup. Boleh bohong, asal tak ketahuan.',
    desc: 'Buang kartu tertutup sambil mengaku angkanya. Boleh bohong! Curiga? Teriak "Bohong!": yang ketahuan bohong, atau penuduh yang salah, mengambil seluruh tumpukan.',
    how: [
      "Semua kartu dibagi habis (2 dek kalau lebih dari 6 pemain). Angka yang wajib diaku berurutan: A, 2, 3, ... K, lalu kembali ke A.",
      "Di giliranmu buang 1-4 kartu tertutup dan akui sebagai angka saat itu. Kartunya boleh bohong.",
      "Setelah kartu dibuang, pemain lain punya beberapa detik untuk teriak \"Bohong!\". Kartu dibuka: kalau ada yang bukan angka itu, pembuang mengambil seluruh tumpukan; kalau jujur, penuduh yang mengambilnya.",
      "Pertama yang kartunya habis (dan lolos dari tuduhan) menang.",
    ],
    settings: [
      { k: 'turn', label: 'Waktu per giliran', unit: 'dtk', def: 25, min: 10, max: 60 },
      { k: 'call', label: 'Waktu untuk menuduh', unit: 'dtk', def: 6, min: 3, max: 15 },
    ],
  },
  cangkul: {
    name: 'Cangkulan', icon: cangkulIcon, min: 2, max: 7, color: 'from-emerald-500 to-lime-400', bots: true,
    cat: 'kartu', tag: 'Kartu klasik Indonesia: ikuti jenis atau mencangkul.',
    desc: 'Game kartu klasik Indonesia: ikuti jenis kartu yang dimainkan pertama. Tidak punya? Mencangkul dari tumpukan sampai dapat! Habiskan kartumu, jangan sampai jadi yang terakhir.',
    how: [
      "Tiap pemain dapat 7 kartu, sisanya jadi tumpukan cangkulan. Urutan kartu: A tertinggi, lalu K, Q, J, 10 sampai 2.",
      "Pemimpin meja membuka kartu apa saja. Pemain lain wajib mengikuti jenis kartunya (♠ ♥ ♦ ♣).",
      "Tidak punya jenis yang sama? Mencangkul satu per satu dari tumpukan sampai dapat, lalu mainkan. Kalau tumpukan habis, kamu lewat dan mengambil kartu-kartu di meja.",
      "Kartu tertinggi dari jenis yang dibuka memenangkan meja dan membuka meja berikutnya.",
      "Yang kartunya habis selamat. Pemain terakhir yang masih memegang kartu kalah.",
    ],
    settings: [
      { k: 'goal', label: 'Tujuan', def: 'loser', options: [['loser', 'Cari yang kalah (main sampai tersisa satu)'], ['winner', 'Cari pemenang (selesai saat ada yang habis)']] },
      { k: 'turn', label: 'Waktu per giliran', unit: 'dtk', def: 20, min: 10, max: 60 },
    ],
  },
  poker: {
    name: "Texas Hold'em", icon: pokerIcon, min: 2, max: 10, color: 'from-green-600 to-emerald-400', bots: true,
    cat: 'kartu', tag: 'Gertak, naikkan taruhan, atau lipat.',
    desc: "Poker paling populer sampai 10 pemain. Dua kartu di tangan, lima kartu di meja, dan chip (bukan uang sungguhan). Gertak, naikkan taruhan, atau lipat!",
    how: [
      "Semua mulai dengan chip yang sama. Tiap tangan, dua pemain di kiri dealer memasang small blind dan big blind.",
      "Tiap pemain dapat 2 kartu tertutup. Lalu 5 kartu meja dibuka bertahap: flop (3), turn (1), river (1), dengan putaran taruhan di setiap tahap.",
      "Saat giliranmu: check, call, bet/raise, all-in, atau fold (lipat).",
      "Di akhir, kombinasi 5 kartu terbaik dari 2 kartumu + 5 kartu meja memenangkan pot. Blind naik berkala.",
      "Game selesai saat satu pemain memegang semua chip atau jumlah tangan habis. Chip terbanyak menang.",
    ],
    settings: [
      { k: 'chips', label: 'Chip awal', def: 1000, min: 200, max: 10000, step: 100 },
      { k: 'hands', label: 'Jumlah tangan maksimal', def: 30, min: 5, max: 100 },
      { k: 'blind_up', label: 'Blind naik tiap', unit: 'tangan', def: 6, min: 2, max: 20 },
      { k: 'show', label: 'Kartu saat tangan selesai', def: '0', options: [['0', 'Hanya yang showdown (aturan resmi)'], ['1', 'Buka kartu semua pemain']] },
      { k: 'turn', label: 'Waktu per giliran', unit: 'dtk', def: 30, min: 10, max: 90 },
    ],
  },
  blackjack: {
    name: 'Blackjack', icon: blackjackIcon, min: 1, max: 12, color: 'from-slate-700 to-emerald-600', bots: true,
    cat: 'kartu', tag: 'Dekati 21 melawan bandar, tanpa menunggu giliran.',
    desc: 'Semua pemain melawan bandar sekaligus, tanpa menunggu giliran! Pasang taruhan, ambil kartu mendekati 21 tanpa lewat. Chip terbanyak di akhir ronde menang.',
    how: [
      "Tiap ronde semua pasang taruhan bersamaan, lalu dapat 2 kartu terbuka. Bandar dapat 1 kartu terbuka dan 1 tertutup.",
      "Nilai kartu: 2-10 sesuai angka, J/Q/K = 10, A = 1 atau 11. Dekati 21 tanpa lewat.",
      "Pilih Hit (ambil kartu), Stand (berhenti), Double (gandakan taruhan, ambil tepat 1 kartu), atau Split (pisah kartu kembar jadi 2 tangan).",
      "Bandar wajib mengambil kartu sampai minimal 17. Lebih dekat ke 21 dari bandar = menang 1:1. Blackjack (A + kartu bernilai 10) dibayar 3:2.",
      "Setelah semua ronde selesai, chip terbanyak menang.",
    ],
    settings: [
      { k: 'rounds', label: 'Jumlah ronde', def: 10, min: 3, max: 30 },
      { k: 'chips', label: 'Chip awal', def: 1000, min: 100, max: 10000, step: 100 },
      { k: 'turn', label: 'Waktu bertaruh & bermain', unit: 'dtk', def: 20, min: 8, max: 60 },
      { k: 'hide', label: 'Taruhan pemain lain', def: '0', options: [['0', 'Terlihat (aturan asli)'], ['1', 'Disembunyikan sampai ronde dibayar']] },
    ],
  },
  sudoku: {
    name: 'Sudoku Balap', icon: sudokuIcon, min: 1, max: 15, color: 'from-violet-500 to-sky-400', bots: true,
    cat: 'siasat', tag: 'Balapan mengisi sudoku yang sama.',
    desc: 'Semua mengerjakan puzzle sudoku yang sama bersamaan. Paling cepat mengisi kotak dengan benar dapat poin terbanyak, salah isi kena potong!',
    how: [
      'Isi kotak kosong dengan angka 1-9: tiap baris, kolom, dan blok 3×3 tanpa angka kembar.',
      'Semua pemain mengerjakan puzzle yang sama di papan masing-masing. Angka pemain lain tidak terlihat, hanya warnanya.',
      'Mode Balap: kotak benar pertama +10, kedua +6, ketiga +3, sisanya +1. Salah isi −5 dan kotak itu terkunci.',
      'Mode Hardcore: tanpa poin dan tanpa tanda salah. Yang pertama benar semua menang.',
    ],
    settings: [
      { k: 'mode', label: 'Mode', def: 'race', options: [['race', 'Balap (poin per kotak)'], ['hard', 'Hardcore (tanpa poin & tanda salah)']] },
      { k: 'diff', label: 'Kesulitan', def: 'medium', options: [['easy', 'Mudah'], ['medium', 'Sedang'], ['hard', 'Sulit']] },
      { k: 'time', label: 'Batas waktu', unit: 'menit', def: 20, min: 3, max: 90 },
    ],
  },
  kart: {
    name: 'Kubiku Kart', icon: kartIcon, min: 2, max: 8, color: 'from-rose-500 via-amber-400 to-sky-400', bots: true,
    cat: 'papan', tag: 'Rakit kartmu, terbang, dan adu senjata energi!',
    desc: 'Balap kart 3D sampai 8 pemain. Rakit kendaraanmu dari 8 mobil dan motor, 6 roda, dan 5 glider, lalu drift, terbang di atas jurang, dan pakai 16 senjata energi dengan 2 slot sekaligus, untuk menyerang atau bertahan. Ada mode Tur 3 balapan, 33 lintasan dari gua kristal sampai stasiun luar angkasa, dan 5 kelas mesin dari 50cc sampai 250cc.',
    how: [
      'Rakit kartmu: pembalap, kendaraan (mobil atau motor), roda, dan glider. Kendaraan, roda, dan glider menentukan laju, akselerasi, kendali, traksi, bobot, dan turbo. Pembalap hanya penampilan.',
      'Laju = kecepatan puncak. Akselerasi = cepat pulih setelah terkena serangan. Kendali = tajamnya belokan. Traksi = tidak melambat di lumpur, pasir, dan es. Bobot = tidak mudah terdorong saat bertabrakan. Turbo = percikan drift lebih cepat penuh dan dorongannya lebih lama.',
      'Desktop: WASD / Panah untuk setir dan gas, Shift untuk drift, Spasi untuk memakai senjata, F untuk layar penuh. HP: geser jempol kiri untuk setir, gas berjalan otomatis.',
      'Belok biasa mengurangi laju, drift tidak. Tahan DRIFT sambil menikung: percikan berubah hijau, kuning, lalu merah muda, dan makin tinggi warnanya makin panjang dorongan saat dilepas. Setir ke dalam tikungan membuat percikan lebih cepat penuh, setir ke luar melebarkan jalur.',
      'Tekan DRIFT saat melayang dari tanjakan untuk trik dan dorongan saat mendarat. Tekan gas tepat setelah angka 1 muncul untuk start turbo.',
      'Di landasan biru bertanda TERBANG, glider terbuka sendiri. Setir untuk menembus cincin dorongan, tahan rem untuk menukik lebih cepat.',
      'Kado ungu berisi senjata dan kamu bisa membawa 2 sekaligus; yang kedua maju setelah yang pertama habis. Isinya mengikuti jarak dari pemimpin: di depan dapat alat bertahan, di belakang dapat alat mengejar. Kapsul Meteor hanya mungkin untuk yang tertinggal jauh.',
      'Bertahan: tahan tombol senjata untuk menyeret slime, bola energi, atau bola pengejar di belakang kart. Benda itu menahan satu tembakan dari belakang. Lepas tombol untuk memakainya. Tiga slime atau bola akan mengelilingi kart dan ikut menahan serangan.',
      'Tiap lintasan punya bahaya sendiri: lubang di jalan, tepi tanpa pagar, semburan, pemantul, arus samping, sampai gravitasi rendah. Yang jatuh diangkat kembali, tapi kehilangan waktu dan 3 Kubik. Kubik emas menambah kecepatan puncak (maksimal 10).',
      'Kelas mesin (cc) mengatur kecepatan semua kart. Di 200cc ke atas, rem atau drift sebelum tikungan tajam. Selesaikan semua lap paling cepat untuk menang.',
      'Mode Tur: 3 balapan di 3 lintasan berbeda dengan rakitan yang sama. Finis urutan 1 sampai 8 mendapat 10, 8, 6, 5, 4, 3, 2, dan 1 poin. Total poin terbanyak menjadi juara tur; kalau seri, yang finis lebih depan di balapan terakhir yang menang.',
    ],
    settings: [
      { k: 'mode', label: 'Mode', def: 'satu', options: [['satu', 'Satu balapan'], ['tur', 'Tur: 3 balapan, adu total poin']] },
      { k: 'track', label: 'Lintasan (tur: balapan pertama)', def: 'acak', options: [['acak', 'Acak'], ['sirkuit', 'Taman Kubiku'], ['pantai', 'Pantai Tropis'], ['jungle', 'Rimba Candi'], ['dirt', 'Reli Sawah'], ['desert', 'Gurun Piramida'], ['salju', 'Puncak Salju'], ['kue', 'Negeri Kue Lapis'], ['neon', 'Pasar Malam'], ['langit', 'Negeri Awan'], ['gua', 'Gua Kristal'], ['tambang', 'Tambang Emas'], ['kawah', 'Kawah Lahar'], ['karang', 'Taman Karang'], ['bakau', 'Rawa Kunang'], ['apung', 'Pasar Terapung'], ['kota', 'Kota Layang'], ['bandara', 'Bandara Kilat'], ['stasiun', 'Stasiun Sepur'], ['bulan', 'Pangkalan Bulan'], ['orbit', 'Stasiun Orbit'], ['mars', 'Kebun Mars'], ['teh', 'Kebun Teh'], ['danau', 'Danau Tiga Warna'], ['savana', 'Padang Savana'], ['keraton', 'Keraton Senja'], ['benteng', 'Benteng Karang'], ['angker', 'Hutan Angker'], ['pabrik', 'Pabrik Mainan'], ['meja', 'Meja Belajar'], ['dapur', 'Dapur Raksasa'], ['stadion', 'Stadion Juara'], ['buah', 'Kebun Buah'], ['waterpark', 'Taman Air']] },
      { k: 'laps', label: 'Jumlah lap', def: 3, min: 1, max: 5 },
      { k: 'speed', label: 'Kelas mesin (cc)', def: '150', options: [['50', '50cc (Pemula)'], ['100', '100cc (Santai)'], ['150', '150cc (Cepat)'], ['200', '200cc (Turbo)'], ['250', '250cc (Ekstrem)']] },
      { k: 'items', label: 'Senjata', def: '1', options: [['1', 'Nyala'], ['0', 'Mati (balap murni)']] },
    ],
  },
  gundu: {
    name: 'Bola Hamster', icon: gunduIcon, min: 1, max: 8, color: 'from-teal-400 via-cyan-400 to-amber-300', bots: false,
    cat: 'papan', tag: 'Hamster dalam bola bening meluncur menuruni menara dan perosotan, sendiri atau bareng.',
    desc: 'Petualangan bola 3D untuk 1 sampai 8 pemain. Pilih hamster atau kawannya, masuk ke bola bening, lalu jaga momentum menuruni balok dan menara tanpa pagar: tanjakan, bukit bergelombang, perosotan melingkar, pipa kaca, ubin runtuh, palu ayun, gergaji, dan durian galak. Main bareng berarti kerja sama: tahan pelat, buka gerbang, dan dorong batu supaya semua sampai ke lubang finis.',
    how: [
      'Gelindingkan bolamu dari awal papan sampai masuk lubang finis bercincin emas. Tidak ada tombol lompat: semuanya soal momentum, tanjakan, dan pantulan. Bolanya licin dan meluncur jauh, jadi mengeremlah lebih awal dengan menekan arah sebaliknya.',
      'Kendali: WASD atau panah (Shift untuk pelan), mouse (klik papan, lalu geser seperti memutar trackball), gamepad, atau sentuh dan geser di HP. Papan dilihat dari sudut, jadi untuk lurus di lintasan tekan dua tombol sekaligus (misalnya S dan D), atau putar kamera sekali dengan Q atau E.',
      'Jatuh pendek membuat hewanmu pusing dan bola sulit dikendalikan sebentar. Jatuh tinggi, keluar lintasan, atau kena benda tajam membuat bola pecah, lalu muncul lagi di titik simpan (bendera) terakhir. Tertinggal sendirian? Tekan R: setelah tiga kali kembali di tempat yang sama, kamu menyusul ke bendera teman terdepan.',
      'Mode waktu: tiap papan menambah jatah waktu, dan sisa waktu dibawa ke papan berikutnya. Kalau habis, papan terakhir bisa diulang tapi skor kembali ke nol. Mode santai: tanpa batas waktu dan papan boleh dilewati.',
      'Main bareng: semua pemain harus masuk lubang finis. Bola bisa saling bertabrakan, jadi awas mendorong teman ke jurang.',
      'Pelat berwarna membuka gerbang atau jembatan yang sewarna selama ada bola di atasnya. Titik putih di pelat = jumlah bola yang dibutuhkan. Kalau main sendiri, pelat tetap menyala beberapa detik setelah ditinggal.',
      'Batu abu-abu bisa didorong ke atas pelat sebagai pengganti teman. Jungkat-jungkit dan katrol bergerak mengikuti bobot bola.',
      'Yang terputus atau lama diam tidak mengunci papan: bolanya disingkirkan dan kembali di titik simpannya saat bergerak lagi.',
    ],
    settings: [
      { k: 'tingkat', label: 'Tingkat', def: 'mudah', options: [['mudah', 'Mudah'], ['sedang', 'Sedang'], ['sulit', 'Sulit']] },
      { k: 'waktu', label: 'Mode', def: 'waktu', options: [['waktu', 'Pakai waktu'], ['santai', 'Santai, tanpa waktu']] },
      { k: 'main', label: 'Papan', def: 'tur', options: [['tur', 'Lanjut sampai papan terakhir'], ['satu', 'Satu papan saja']] },
    ],
  },
  hoki: {
    name: 'Air Hockey 3D', icon: hokiIcon, min: 2, max: 8, color: 'from-rose-500 via-fuchsia-600 to-sky-400', bots: true,
    cat: 'papan', tag: 'Meja angin neon: pukul kepingnya, jaga gawangmu!',
    desc: 'Air hockey 3D yang cepat untuk 2 sampai 8 pemain. Gerakkan pemukulmu, pantulkan keping lewat dinding, dan bobol gawang lawan. Main satu lawan satu atau beregu, bisa juga lawan bot.',
    how: [
      'Gerakkan tetikus atau geser jari di meja: pemukulmu mengikutinya. Bisa juga dengan W A S D atau tombol panah. Gawangmu selalu di sisi bawah, dan pemukul tidak bisa melewati garis tengah.',
      'Makin cepat pemukulmu bergerak saat menyentuh keping, makin keras pukulannya. Keping memantul di dinding, jadi tembakan miring sering lebih sulit ditahan.',
      'Pemain dibagi dua tim: Merah dan Biru. Yang pertama mencapai jumlah gol target menang. Kalau waktunya habis, skor tertinggi menang. Kalau seri, gol berikutnya yang menentukan.',
      'Keping hanya boleh berada di satu sisi selama 7 detik. Lewat dari itu, angin meja meniupnya ke seberang.',
      'Kejutan: arahkan keping ke lingkaran berlambang untuk mengambilnya. Dua keping sekaligus, pemukul besar, gawang lawan melebar, atau tameng yang menahan satu gol.',
      'Lebih dari 2 pemain: semua turun bersamaan, atau pilih bergiliran 1 lawan 1 atau 2 lawan 2 tiap reli. Kalau jumlah tim tidak sama, tim yang lebih sedikit mendapat pemukul lebih besar.',
    ],
    settings: [
      { k: 'target', label: 'Gol untuk menang', def: 7, min: 1, max: 15 },
      { k: 'menit', label: 'Waktu (0 = tanpa batas)', def: 5, min: 0, max: 15, unit: 'menit' },
      { k: 'serentak', label: 'Yang turun bersamaan', def: 'semua', options: [['semua', 'Semua pemain'], ['1', 'Bergiliran 1 lawan 1'], ['2', 'Bergiliran 2 lawan 2']] },
      { k: 'kejutan', label: 'Kejutan', def: '1', options: [['1', 'Ada'], ['0', 'Tanpa kejutan']] },
    ],
  },
  bowling: {
    name: 'Bowling 3D', icon: bowlingIcon, min: 1, max: 8, color: 'from-orange-500 via-rose-500 to-violet-600', bots: true,
    cat: 'papan', tag: 'Gelindingkan bola, jatuhkan sepuluh pin. Strike!',
    desc: 'Bowling 3D untuk 1 sampai 8 pemain, semua melempar bersamaan di jalurnya sendiri. Pinnya benar-benar jatuh dan saling menabrak. Pilih dari 25 desain bola dan 12 arena, dari dermaga senja sampai kawah lahar. Kurang orang? Isi dengan bot.',
    how: [
      'Geser bola ke kiri atau kanan untuk mengatur letaknya, lalu geser papan untuk mengatur arahnya. Garis di papan menunjukkan jalur bolanya, dan jendela kecil di kanan memperlihatkan pin dari dekat.',
      'Lempar dengan menahan tombol merah lalu melepasnya: di bagian hijau bola lurus persis bidikanmu, di luar itu bolanya melenceng. Bisa juga menggesek bola ke depan. Keyboard: tahan Spasi, lepas.',
      '"Lengkung" memutar bola ke samping. Papan bagian depan berminyak jadi bolanya lurus dulu, lalu berbelok di dekat pin. Strike paling mudah didapat lewat celah di samping pin depan, bukan tepat di tengahnya.',
      'Tiap babak ada dua lemparan. Semua pin jatuh di lemparan pertama = strike (X): 10 ditambah dua lemparan berikutnya. Habis di lemparan kedua = spare (/): 10 ditambah satu lemparan berikutnya. Di babak terakhir, strike atau spare memberi lemparan tambahan.',
      'Skor tertinggi 30 dikali jumlah babak: 300 untuk permainan penuh 10 babak.',
      'Tantangan Spare: tiap soal menyisakan beberapa pin, makin lama makin sulit, dan hanya ada satu lemparan. Tiap pin bernilai 1, ditambah bonus kalau semuanya jatuh.',
      'Tombol Bola mengganti desain dan beratnya: ringan lebih kencang, berat lebih kuat mendorong pin. Tombol Arena mengganti pemandangan di layarmu saja, jadi tiap pemain boleh berbeda.',
    ],
    settings: [
      { k: 'jenis', label: 'Permainan', def: 'klasik', options: [['klasik', 'Bowling 10 pin'], ['spare', 'Tantangan Spare']] },
      { k: 'babak', label: 'Jumlah babak', def: '5', options: [['3', '3 babak, cepat'], ['5', '5 babak'], ['10', '10 babak, resmi']] },
      { k: 'serentak', label: 'Cara main', def: '1', options: [['1', 'Semua melempar bersamaan'], ['0', 'Bergiliran']] },
      { k: 'arena', label: 'Arena', def: 'acak', options: [['acak', 'Acak'], ['klasik', 'Retro 70-an'], ['neon', 'Neon Malam'], ['pantai', 'Dermaga Senja'], ['angkasa', 'Stasiun Orbit'], ['candi', 'Pelataran Candi'], ['laut', 'Terowongan Laut'], ['salju', 'Gua Aurora'], ['permen', 'Negeri Permen'], ['lahar', 'Kawah Lahar'], ['sakura', 'Taman Sakura'], ['kota', 'Atap Kota'], ['gurun', 'Oase Gurun']] },
      { k: 'bantuan', label: 'Garis bantu', def: 'sedang', options: [['penuh', 'Sampai pin'], ['sedang', 'Setengah jalan'], ['mati', 'Mati']] },
      { k: 'pagar', label: 'Pagar selokan', def: '0', options: [['0', 'Tanpa pagar'], ['1', 'Ada, untuk pemula']] },
      { k: 'waktu', label: 'Waktu per lemparan', def: 30, min: 10, max: 90, unit: 'dtk' },
    ],
  },
  dapur: {
    name: 'Dapur Ngebul', icon: dapurIcon, min: 1, max: 6, color: 'from-amber-400 via-orange-500 to-red-600', bots: true,
    cat: 'papan', tag: 'Masak bareng sebelum pembelinya kabur. Awas gosong!',
    desc: 'Masak bareng di dapur 3D untuk 1 sampai 6 koki. Potong bahan, rebus, goreng, tata di piring, lalu sajikan sebelum pembelinya pergi. Ada 10 dapur dengan kejutannya sendiri, dari tenda kaki lima dan pasar terapung sampai stasiun yang dilewati kereta. Kurang orang? Isi dengan bot.',
    how: [
      'Semua pemain satu tim. Kumpulkan uang sebanyak mungkin sebelum waktunya habis, lalu dapatkan sampai 3 bintang di tiap dapur.',
      'Pesanan ada di kartu atas: gambar piring jadi, bahan mentahnya, dan alat yang dipakai berurutan. Ambil bahan dari kotak, olah, tata semuanya di satu piring, lalu antar ke loket kuning.',
      'Kendali: W A S D atau panah untuk jalan, Spasi untuk mengambil dan menaruh, E untuk memotong atau mencuci, Shift untuk melesat. Di HP, geser di layar untuk jalan dan pakai tombol di kanan bawah. Gamepad juga bisa.',
      'Panci, wajan, dan bakaran bekerja sendiri. Tanda centang berarti matang: angkat dengan piring atau tangan kosong. Kalau dibiarkan, masakannya gosong lalu terbakar. Ambil alat pemadam, tahan E, dan arahkan ke apinya.',
      'Bahan bisa dilempar: pegang bahannya, tahan E untuk membidik, lalu lepas. Lemparan bisa mendarat di meja, talenan, kompor, atau tangan teman yang kosong.',
      'Piring bekas pembeli kembali dalam keadaan kotor. Bawa ke wastafel dan cuci, kalau tidak, piring bersihnya habis.',
      'Menyajikan berurutan sesuai antrean memberi tip yang makin besar. Pesanan yang kedaluwarsa mengurangi uang dan memutus tipnya.',
      'Tiap dapur punya gangguan: kucing pencuri, listrik padam, kereta lewat, ombak, jembatan putus, lantai licin, atau percikan lahar. Tombol 1 sampai 6 (atau Sapa di HP) memanggil teman.',
    ],
    settings: [
      { k: 'dapur', label: 'Dapur pertama', def: 'acak', options: [['acak', 'Acak'], ['tenda', 'Warung Tenda'], ['angkringan', 'Angkringan Tugu'], ['kantin', 'Kantin Sekolah'], ['puncak', 'Kedai Puncak'], ['stasiun', 'Stasiun Lama'], ['kapal', 'Kapal Nelayan'], ['pabrik', 'Pabrik Kerupuk'], ['terapung', 'Pasar Terapung'], ['hajatan', 'Hajatan Kampung'], ['kawah', 'Dapur Kawah']] },
      { k: 'ronde', label: 'Jumlah dapur', def: '3', options: [['1', '1 dapur'], ['2', '2 dapur'], ['3', '3 dapur'], ['5', '5 dapur'], ['10', 'Semua, 10 dapur']] },
      { k: 'ramai', label: 'Pembeli', def: '1', options: [['0', 'Sabar'], ['1', 'Biasa'], ['2', 'Ramai dan tidak sabaran']] },
      { k: 'waktu', label: 'Waktu tiap dapur', def: 180, min: 60, max: 420, unit: 'dtk' },
    ],
  },
  tarkam: {
    name: 'Tarkam', icon: tarkamIcon, min: 1, max: 8, color: 'from-green-600 via-lime-500 to-yellow-400', bots: true,
    cat: 'papan', tag: 'Sepak bola antarkampung: duel, turnamen, atau main setim!',
    desc: 'Sepak bola antarkampung 3D untuk 1 sampai 8 pemain. Berdua langsung duel, lebih dari dua otomatis jadi turnamen gugur atau liga, atau main setim 2 lawan 2 sampai 4 lawan 4. Ada 16 klub kampung dengan kelebihan masing-masing dan 8 lapangan, dari Sawah Kering sampai Stadion Kecamatan, lengkap dengan penonton, tayangan ulang gol, dan adu penalti.',
    how: [
      'Lari dengan W A S D atau panah, Shift untuk lari kencang. Di HP, sentuh sisi kiri lalu geser; geser lebih jauh untuk lari kencang. Lari kencang menghabiskan napas, dan bolanya lebih mudah direbut.',
      'Menyerang: J oper ke kawan di arah larimu, K tembak, L umpan lambung, I terobosan ke ruang kosong di depan kawan. Tahan lalu lepas untuk mengatur tenaganya. Tembakan yang ditahan kepenuhan akan melambung.',
      'Bertahan: J merebut bola, K seluncur, I memanggil kawan ikut menekan, Q atau L ganti pemain. Pemain bertanda segitiga kuning adalah yang kamu kendalikan, dan kendalinya pindah sendiri ke penerima operan.',
      'Seluncur yang mengenai kaki lawan dihitung pelanggaran. Dua kartu kuning berarti keluar lapangan, dan pelanggaran di kotak penalti berbuah penalti.',
      'Stik gim bisa dipakai: A oper, B umpan, X tembak, Y terobosan, RB lari, LB ganti pemain.',
      'Tiap klub punya empat angka (laju, tendang, oper, tahan) yang jumlahnya sama. Pilih yang cocok dengan gaya mainmu.',
      'Tiap lapangan berbeda: pasir menahan bola, lapangan becek licin dan punya genangan, angin Kebun Teh membelokkan bola tinggi, sedangkan di Kandang Futsal dan Atap Ruko bola memantul dari dinding.',
      'Lebih dari dua pemain yang main sendiri-sendiri: turnamen gugur (bagan dipenuhi klub komputer) atau liga (semua bertemu sekali, menang 3 poin, seri 1). Laga berjalan bersamaan, dan yang sudah selesai bisa menonton laga lain.',
      'Main bareng: tiap orang memegang pemain yang berbeda di tim yang sama. Kalau seri di laga gugur, lanjut ke adu penalti: tiga tendangan masing-masing, lalu satu-satu.',
    ],
    settings: [
      { k: 'teams', label: 'Permainan', def: '0', options: [['0', 'Duel, atau turnamen kalau lebih dari 2'], ['2', 'Main bareng: 2 tim'], ['1', 'Main bareng: semua lawan komputer']] },
      { k: 'format', label: 'Kalau turnamen', def: 'gugur', options: [['gugur', 'Sistem gugur'], ['liga', 'Liga, semua bertemu']] },
      { k: 'per', label: 'Pemain di lapangan', def: '7', options: [['5', '5 lawan 5'], ['7', '7 lawan 7'], ['11', '11 lawan 11']] },
      { k: 'menit', label: 'Lama laga', def: '4', options: [['2', '2 menit, cepat'], ['4', '4 menit'], ['6', '6 menit'], ['10', '10 menit']] },
      { k: 'lapangan', label: 'Lapangan', def: 'acak', options: [['acak', 'Acak, berganti tiap babak'], ['kelurahan', 'Lapangan Kelurahan'], ['sawah', 'Sawah Kering'], ['pantai', 'Pantai Nelayan'], ['becek', 'Lapangan Becek'], ['futsal', 'Kandang Futsal'], ['stadion', 'Stadion Kecamatan'], ['atap', 'Atap Ruko'], ['kebun', 'Kebun Teh']] },
      { k: 'wasit', label: 'Wasit', def: '1', options: [['1', 'Ada pelanggaran dan kartu'], ['0', 'Bebas, tanpa pelanggaran']] },
    ],
  },
  mancing: {
    name: 'Mancing Mania', icon: mancingIcon, min: 1, max: 8, color: 'from-sky-500 via-cyan-400 to-emerald-400', bots: true,
    cat: 'papan', tag: 'Dari wader sampai paus biru. Siapa dapat monster duluan?',
    desc: 'Mancing 3D santai untuk 1 sampai 8 pemain. Ada 144 jenis ikan dalam 8 tingkat kelangkaan, dari wader di Danau Desa sampai Kraken di Palung Bintang. Jual tangkapanmu untuk membeli joran, bober, dan perahu, lalu buka lokasi baru. Uang, alat, dan buku ikanmu tersimpan, jadi besok tinggal lanjut.',
    how: [
      'Jalan dengan W A S D atau panah. Tahan klik atau Spasi untuk mengisi tenaga, lepas untuk melempar kail. Di HP, geser sisi kiri untuk jalan dan tahan tombol Lempar.',
      'Tunggu pelampungnya tenggelam, lalu cepat tarik. Goyangan kecil itu baru icip-icip: menarik terlalu cepat membuat ikannya kabur. Tarikan yang sigap mengurangi tenaga ikan.',
      'Saat adu tarik, tahan untuk menggulung dan lepas untuk mengendurkan. Gulungan paling cepat saat tegangannya hijau. Terlalu lama di merah, talinya putus; terlalu kendur, ikannya lepas.',
      'Kalau ikannya lari ke samping, miringkan joran ke arah panah (A dan D, atau geser) supaya ia cepat lelah.',
      'Tingkat ikan: Common, Uncommon, Rare, Epik, Legendary, Deluxe, Supreme, dan Monster. Makin langka makin kecil peluangnya dan makin kuat tarikannya.',
      'Harga ditentukan tingkatnya dulu, baru beratnya. Ikan Rare yang paling ringan tetap lebih mahal daripada ikan Uncommon yang paling berat.',
      'Joran, bober, perahu, dan lokasi yang bagus menaikkan keberuntungan. Peluang tiap tingkat terlihat saat kamu melempar.',
      'Air makin ke tengah makin gelap dan makin beruntung. Monster hanya ada di air dalam, jadi siapkan lemparan jauh atau perahu. Naik dan turun perahu dengan E.',
      'Lempar ke kawanan ikan (bayangan yang berputar) supaya cepat digigit. Kalau bayangan raksasa muncul, lempar ke dekatnya: peluang monsternya naik berkali lipat selama 50 detik.',
      'Kalau bermain bersama, pemenangnya dihitung dari tangkapan di permainan itu saja, bukan dari tabungan. Pilih "Mulai dari nol" kalau ingin semua orang mulai dengan alat yang sama.',
    ],
    settings: [
      { k: 'waktu', label: 'Waktu', def: '15', options: [['5', '5 menit'], ['10', '10 menit'], ['15', '15 menit'], ['30', '30 menit'], ['60', '1 jam']] },
      { k: 'cara', label: 'Juaranya', def: 'harga', options: [['harga', 'Nilai tangkapan terbesar'], ['berat', 'Ikan terberat'], ['ragam', 'Jenis ikan terbanyak']] },
      { k: 'modal', label: 'Uang dan alat', def: 'simpan', options: [['simpan', 'Lanjutkan tabunganku'], ['nol', 'Mulai dari nol, uang 4x lipat']] },
    ],
  },
  seruduk: {
    name: 'Seruduk!', icon: serudukIcon, min: 2, max: 8, color: 'from-orange-500 via-amber-400 to-lime-400', bots: true,
    cat: 'papan', tag: 'Hewan gempal saling seruduk. Yang terakhir bertahan menang!',
    desc: 'Adu seruduk 3D untuk 2 sampai 8 pemain. Dorong lawanmu sampai jatuh dari arena yang lantainya runtuh sedikit demi sedikit. Ada 16 hewan gempal dengan kelebihan dan kekurangannya masing-masing, 12 arena dengan aturan sendiri, dan item usil. Main sendiri-sendiri, beregu, atau rebutan tengah, dan kursi kosong bisa diisi bot.',
    how: [
      'Bergerak dengan W A S D atau panah. Di HP, sentuh arena lalu geser. Berjalan menempel ke lawan sudah cukup untuk mendorongnya pelan-pelan.',
      'Tiap hewan punya empat angka (laju, tenaga, tahan, lincah) dan satu keahlian khas. Tidak ada yang paling kuat: kelinci lincah tetapi ringan, gajah keras tetapi lambat. Tekan C atau tombol hewan untuk melihat dan menggantinya; di tengah ronde, gantinya berlaku mulai ronde berikutnya.',
      'Seruduk: tahan Spasi (atau tombol merah) untuk mengisi tenaga, lalu lepas untuk melesat. Makin lama ditahan, makin jauh dan makin keras. Kalau meleset, kamu kelelahan sebentar.',
      'Kuda-kuda: tahan Shift (atau tombol biru) untuk menangkis. Yang menyeruduk dari depan malah terpental. Lamanya paling lama 1 detik, jedanya 3 detik, dan samping serta belakangmu tetap terbuka.',
      'Tiap kena seruduk, angka olengmu naik dan kamu makin mudah terpental. Di ronde baru angkanya kembali nol.',
      'Lantai tepi mulai runtuh di detik 25. Ubin yang memerah akan jatuh 2 detik lagi.',
      'Poin: yang terakhir bertahan 3, urutan kedua 1 (kalau bertiga atau lebih), dan 1 untuk tiap lawan yang kamu jatuhkan. Dua orang terakhir yang jatuh bersamaan mendapat 2 masing-masing. Kalau juaranya seri, ada ronde penentuan.',
      'Sudah jatuh? Ketuk arena untuk melempar bantal ke yang masih bertahan, tiap 8 detik.',
      'Rebut Tengah: diam di lingkaran tanpa lawan untuk mendapat 1 poin per detik selama 60 detik. Yang jatuh muncul lagi setelah 3 detik.',
      'Item langsung aktif saat diambil: jamur (badan besar), sepatu lengket (sulit didorong), sarung tinju (satu serudukan super), pisang (jatuh di belakangmu), dan klakson (mendorong semua lawan di dekatmu).',
      'Beregu: kawan setim hanya terdorong setengahnya, dan poin dijumlahkan per tim.',
    ],
    settings: [
      { k: 'mode', label: 'Permainan', def: 'akhir', options: [['akhir', 'Terakhir bertahan'], ['tengah', 'Rebut Tengah']] },
      teamsOpt(8),
      { k: 'arena', label: 'Arena', def: 'acak', options: [['acak', 'Acak, berganti tiap ronde'], ['tatami', 'Ring Tatami'], ['es', 'Kolam Es'], ['atap', 'Atap Gedung'], ['piring', 'Piring Putar'], ['jembatan', 'Jembatan Kembar'], ['kawah', 'Kawah'], ['kapal', 'Geladak Kapal'], ['permen', 'Pabrik Permen'], ['gurun', 'Reruntuhan Gurun'], ['jamur', 'Kebun Jamur'], ['panggung', 'Panggung Dangdut'], ['antariksa', 'Stasiun Antariksa']] },
      { k: 'ronde', label: 'Jumlah ronde', def: '5', options: [['3', '3 ronde, cepat'], ['5', '5 ronde'], ['7', '7 ronde']] },
      { k: 'item', label: 'Item', def: '1', options: [['1', 'Ada'], ['0', 'Tanpa item']] },
      { k: 'bantal', label: 'Yang jatuh melempar bantal', def: '1', options: [['1', 'Ya'], ['0', 'Tidak']] },
    ],
  },
  biliar: {
    name: 'Biliar 3D', icon: biliarIcon, min: 2, max: 8, color: 'from-emerald-600 via-green-500 to-amber-300', bots: true,
    cat: 'papan', tag: 'Meja biliar sungguhan: Bola 8, Bola 9, atau Bola 15.',
    desc: 'Biliar 3D untuk 2 sampai 8 pemain, sendiri-sendiri atau beregu. Bidik dari belakang stik, atur tenaga dan efek bola putih, lalu lihat bolanya memantul dan jatuh ke lubang. Kurang orang? Isi dengan bot.',
    how: [
      'Saat giliranmu, geser meja untuk membidik. Lingkaran putih menunjukkan di mana bola putih akan berhenti menyentuh, garis kuning arah bola sasaran. Tombol panah menggeser halus. Tombol "Dari atas" mengganti kamera.',
      'Tarik tuas tenaga ke bawah lalu lepas untuk memukul (keyboard: tahan Spasi, lepas). Lingkaran "Efek" mengatur titik pukul: bawah = mundur setelah kena, atas = terus maju, kiri dan kanan = mengubah pantulan di karet.',
      'Memasukkan bola yang sah berarti memukul lagi. Kalau tidak, giliran pindah.',
      'Bola 8: dua pihak. Lebih dari 2 pemain otomatis jadi dua regu yang memukul bergantian. Bola sah pertama setelah pecah menentukan kelompokmu: polos (1-7) atau belang (9-15). Habiskan kelompokmu, lalu masukkan bola 8. Bola 8 masuk terlalu cepat, atau bersama pelanggaran, berarti kalah.',
      'Bola 9: sendiri-sendiri. Bola bernomor terendah harus disentuh lebih dulu, tapi bola mana pun yang masuk tetap sah. Siapa pun yang memasukkan bola 9 dengan sah langsung menang.',
      'Bola 15: sentuh bola terendah lebih dulu; tiap bola bernilai sebesar angkanya. Ronde selesai saat poin teratas tidak bisa dikejar lagi.',
      'Pelanggaran: bola putih masuk, tidak menyentuh bola, menyentuh bola yang salah lebih dulu, tidak ada bola yang mengenai karet setelah sentuhan, atau waktu habis. Pemain berikutnya mendapat bola di tangan: seret bola putih ke tempat yang diinginkan.',
    ],
    settings: [
      { k: 'mode', label: 'Permainan', def: '8', options: [['8', 'Bola 8 (dua pihak)'], ['9', 'Bola 9 (sendiri-sendiri)'], ['15', 'Bola 15 (poin)']] },
      { k: 'menang', label: 'Menang ronde', def: '1', options: [['1', '1 ronde'], ['2', '2 ronde'], ['3', '3 ronde'], ['5', '5 ronde']] },
      { k: 'bantuan', label: 'Garis bantu', def: 'penuh', options: [['penuh', 'Panjang'], ['pendek', 'Pendek'], ['mati', 'Mati']] },
      { k: 'waktu', label: 'Waktu per pukulan', def: 45, min: 15, max: 120, unit: 'dtk' },
    ],
  },
  mahyong: {
    name: 'Mahyong', icon: mahyongIcon, min: 4, max: 4, color: 'from-emerald-700 to-teal-400', bots: true,
    cat: 'papan', tag: 'Mahyong Hong Kong sungguhan di meja otomatis 3D.',
    desc: 'Mahyong 4 pemain dengan aturan Hong Kong lengkap: chow, pung, kong, bunga, dan nilai faan. Meja otomatis 3D mengocok, menumpuk, dan membagikan 144 ubin untukmu. Kurang orang? Isi dengan bot.',
    how: [
      'Tujuan: susun 14 ubin menjadi 4 set dan 1 pasang. Set = chow (3 angka berurutan, jenis sama), pung (3 ubin sama), atau kong (4 ubin sama).',
      'Tiap giliran kamu mengambil satu ubin dari tembok lalu membuang satu. Giliran berjalan berlawanan arah jarum jam.',
      'Buangan orang lain boleh diambil: pung dan kong dari siapa saja, chow hanya dari pemain sebelum kamu. Kalau berebut, menang didahulukan, lalu pung atau kong, lalu chow.',
      'Kong diumumkan di giliranmu (4 ubin sama di tangan, atau menambah pung yang sudah terbuka) atau dari buangan. Kamu mendapat satu ubin pengganti. Kong tambahan bisa dirampok lawan yang menunggu ubin itu.',
      'Bunga dan musim langsung dibuka dan diganti. Nilainya bertambah kalau nomornya cocok dengan kursimu: Timur 1, Selatan 2, Barat 3, Utara 4.',
      'Menang butuh faan minimum sesuai pengaturan. Daftar faan ada di bawah. Pembuang ubin kemenangan membayar semuanya; kalau ambil sendiri, ketiga lawan membayar.',
      'Kalau dua orang bisa menang dari buangan yang sama, yang gilirannya paling dekat dengan pembuang yang menang. Tembok habis tanpa pemenang = seri.',
      'Pemain Timur adalah bandar. Bandar bertahan kalau menang atau seri, selain itu pindah ke pemain berikutnya. Satu ronde selesai setelah semua pernah jadi bandar.',
    ],
    settings: [
      { k: 'panjang', label: 'Panjang permainan', def: 'timur', options: [['satu', 'Satu tangan saja'], ['timur', 'Ronde Timur (4 tangan atau lebih)'], ['dua', 'Ronde Timur dan Selatan'], ['penuh', 'Penuh, 4 ronde angin']] },
      { k: 'min', label: 'Faan minimum untuk menang', def: '1', options: [['0', '0 faan, paling mudah'], ['1', '1 faan'], ['3', '3 faan, klasik Hong Kong']] },
      { k: 'waktu', label: 'Waktu berpikir', unit: 'dtk', def: 20, min: 5, max: 60 },
      { k: 'bantu', label: 'Petunjuk ubin yang ditunggu', def: '1', options: [['1', 'Nyala'], ['0', 'Mati']] },
    ],
  },
}

// kategori untuk tab di daftar game
export const CATS = [['kartu', 'Kartu'], ['papan', 'Papan & balap'], ['kata', 'Kata & gambar'], ['siasat', 'Siasat & otak']]

export const AVATARS = ['😎', '🤠', '🥳', '🤖', '👽', '🐱', '🐶', '🦊', '🐼', '🐸', '🐵', '🦄', '🐙', '🦖', '🐧', '🍕', '🌶️', '🍩', '⚡', '👾']

export const settingsOf = (id, s) => Object.fromEntries(GAMES[id].settings.map((x) => [x.k, s?.[x.k] ?? x.def]))
