//! Isi "Dapur Ngebul": bahan, cara mengolah, menu, dan denah tiap dapur. Menambah menu atau dapur cukup di sini,
//! ditambah gambarnya di `web/src/games/dapurBahan.js` dan `dapurTema.js` (diperiksa `test/audio.mjs`).

/// huruf kotak bahan di denah -> bahan mentah
pub const BAHAN: &[(char, &str)] = &[
    ('b', "beras"), ('a', "ayam"), ('t', "telur"), ('e', "tempe"), ('c', "cabai"), ('u', "timun"), ('d', "daging"), ('m', "mi"),
    ('s', "sayur"), ('h', "tahu"), ('i', "ikan"), ('p', "pisang"), ('l', "lontong"), ('r', "kerupuk"), ('j', "jagung"),
];
/// di talenan
pub const POTONG: &[(&str, &str)] = &[
    ("ayam", "ayam_p"), ("tempe", "tempe_p"), ("cabai", "sambal"), ("timun", "timun_p"), ("daging", "daging_p"), ("sayur", "sayur_p"),
    ("tahu", "tahu_p"), ("ikan", "ikan_p"), ("pisang", "pisang_p"), ("lontong", "lontong_p"),
];
/// di kompor: (bahan, alat, hasil, detik sampai matang)
pub const MASAK: &[(&str, char, &str, f32)] = &[
    ("beras", 'K', "nasi", 9.0), ("mi", 'K', "mi_m", 6.0), ("daging_p", 'K', "bakso", 8.0),
    ("ayam_p", 'W', "ayam_g", 8.0), ("telur", 'W', "telur_c", 5.0), ("tempe_p", 'W', "tempe_g", 6.0), ("tahu_p", 'W', "tahu_g", 6.0),
    ("pisang_p", 'W', "pisang_g", 6.0), ("kerupuk", 'W', "kerupuk_g", 4.0), ("nasi", 'W', "nasgor", 6.0),
    ("daging_p", 'B', "sate", 8.0), ("ikan_p", 'B', "ikan_b", 9.0), ("jagung", 'B', "jagung_b", 6.0),
];
/// (id, nama, isi piring, harga dalam ribu rupiah)
pub const MENU: &[(&str, &str, &[&str], i64)] = &[
    ("nasi_telur", "Nasi Telur", &["nasi", "telur_c"], 12),
    ("nasi_ayam", "Nasi Ayam Goreng", &["nasi", "ayam_g"], 16),
    ("geprek", "Ayam Geprek", &["nasi", "ayam_g", "sambal"], 22),
    ("nasi_kucing", "Nasi Kucing", &["nasi", "sambal"], 10),
    ("penyet", "Tempe Penyet", &["nasi", "tempe_g", "sambal"], 20),
    ("bakso", "Mi Bakso", &["mi_m", "bakso"], 18),
    ("bakso_sayur", "Mi Bakso Sayur", &["mi_m", "bakso", "sayur_p"], 23),
    ("mi_telur", "Mi Telur", &["mi_m", "telur_c"], 13),
    ("sate", "Sate Lontong", &["sate", "lontong_p"], 20),
    ("sate_pedas", "Sate Pedas", &["sate", "lontong_p", "sambal"], 25),
    ("ikan_bakar", "Ikan Bakar", &["nasi", "ikan_b", "sambal"], 25),
    ("gado", "Gado-gado", &["lontong_p", "sayur_p", "tahu_g", "telur_c"], 28),
    ("tahu_telur", "Tahu Telur", &["tahu_g", "telur_c", "timun_p"], 21),
    ("nasgor", "Nasi Goreng", &["nasgor", "telur_c"], 21),
    ("nasgor_spesial", "Nasgor Spesial", &["nasgor", "telur_c", "kerupuk_g"], 26),
    ("pisang", "Pisang Goreng", &["pisang_g"], 9),
    ("jagung", "Jagung Bakar", &["jagung_b"], 7),
    ("rames", "Nasi Rames", &["nasi", "ayam_g", "tempe_g", "timun_p"], 32),
];

/// Kejutan tiap dapur. Yang berkala: aktif selama `d` detik mulai detik ke-`m`, berulang tiap `p` detik, diberi peringatan `w` detik sebelumnya.
/// Rumusnya (`fase`) sama dengan di `web/src/games/dapurAturan.js`.
pub struct Acara { pub k: &'static str, pub p: f32, pub m: f32, pub d: f32, pub w: f32 }
const TANPA: Acara = Acara { k: "", p: 1.0, m: 1e9, d: 0.0, w: 0.0 };

/// Denah: `.` lantai, angka tempat mulai, `-` meja, `#` tembok, ` ` jurang atau air, `=` jembatan, `|` rel, `<` `>` lantai berjalan.
/// T talenan, K panci, W wajan, B bakaran, P rak piring, D piring kotor, C wastafel, S jendela saji, X tempat sampah, F alat pemadam,
/// G lubang kucing; huruf kecil kotak bahan.
/// `renggang`: pengali jarak antar pesanan (1 = biasa)
pub struct Dapur {
    pub id: &'static str, pub nama: &'static str, pub sulit: u8, pub renggang: f32, pub acara: Acara, pub menu: &'static [&'static str], pub tips: &'static str, pub peta: &'static [&'static str],
}
pub const DAPUR: &[Dapur] = &[
    Dapur {
        id: "tenda", nama: "Warung Tenda", sulit: 1, renggang: 0.85, acara: TANPA, menu: &["nasi_telur", "nasi_ayam", "geprek"],
        tips: "Piring di sini langsung bersih lagi. Bagi tugas: satu memotong, satu menjaga kompor.",
        peta: &[
            "-b-K-K-W-W--",
            "T.........1S",
            "T.2......3.S",
            "-..--FP--..-",
            "-..--X---..-",
            "T.4......5.-",
            "-....6.....-",
            "-a-c-t------",
        ],
    },
    Dapur {
        id: "angkringan", nama: "Angkringan Tugu", sulit: 1, renggang: 0.88, acara: Acara { k: "kucing", p: 1.0, m: 1e9, d: 0.0, w: 0.0 }, menu: &["nasi_kucing", "nasi_telur", "penyet"],
        tips: "Kucing kampung mengincar makanan yang ditinggal di meja. Dekati untuk mengusirnya!",
        peta: &[
            "-K-K---W-W-W-",
            "b.....1.....-",
            "c..2.....3..S",
            "T..--FP--...S",
            "T..--C-D-...-",
            "-..4.....5..-",
            "e.....6.....X",
            "-t---------G-",
        ],
    },
    Dapur {
        id: "kantin", nama: "Kantin Sekolah", sulit: 2, renggang: 0.95, acara: Acara { k: "lampu", p: 34.0, m: 20.0, d: 9.0, w: 1.5 }, menu: &["mi_telur", "bakso", "bakso_sayur"],
        tips: "Listriknya sering padam. Hafalkan letak kompor sebelum gelap.",
        peta: &[
            "-m-d-s-t-X---",
            "-.....1.....-",
            "T..2.....3..S",
            "T..-K-K-K-..S",
            "-..-W-F-K-..-",
            "T..4.....5..-",
            "-.....6.....P",
            "-...........D",
            "----C--------",
        ],
    },
    Dapur {
        id: "stasiun", nama: "Stasiun Lama", sulit: 3, renggang: 1.2, acara: Acara { k: "kereta", p: 21.0, m: 15.0, d: 1.8, w: 3.5 }, menu: &["sate", "sate_pedas"],
        tips: "Kereta lewat di tengah dapur! Dengar peluitnya, atau lempar bahannya menyeberangi rel.",
        peta: &[
            "-l-d-T-|-B-B-B-",
            "c.....1|......-",
            "-..2...|...3..S",
            "T..--..|..--..S",
            "T..--..|..--..-",
            "-..4...|...5..-",
            "-.....6|......F",
            "-......|......D",
            "-X---T-|-C-P---",
        ],
    },
    Dapur {
        id: "kapal", nama: "Kapal Nelayan", sulit: 3, renggang: 0.95, acara: Acara { k: "oleng", p: 13.0, m: 9.0, d: 4.0, w: 1.5 }, menu: &["nasi_telur", "ikan_bakar"],
        tips: "Ombak besar membuat semua orang tergelincir. Lawan arahnya!",
        peta: &[
            "--K-K-B-B-W--",
            "i.....1.....S",
            "-..2.....3..S",
            "-..T-F-T-...-",
            "b..--P---...-",
            "-..4.....5..X",
            "c.....6.....D",
            "-t-------C---",
        ],
    },
    Dapur {
        id: "terapung", nama: "Pasar Terapung", sulit: 4, renggang: 1.5, acara: Acara { k: "jembatan", p: 20.0, m: 12.0, d: 7.0, w: 2.5 }, menu: &["tahu_telur", "gado"],
        tips: "Perahunya merenggang dan jembatannya putus sebentar. Lempar bahan ke perahu sebelah!",
        peta: &[
            "-l-s-h- -W-W-W-",
            "-.....1 ......-",
            "T..2...=...3..S",
            "T..--.. ..--..S",
            "t..--.. ..--..-",
            "T..4...=...5..X",
            "-.....6 ......F",
            "u...... ......D",
            "------- -C-P---",
        ],
    },
    Dapur {
        id: "pabrik", nama: "Pabrik Kerupuk", sulit: 3, renggang: 0.95, acara: TANPA, menu: &["nasi_kucing", "nasgor", "nasgor_spesial"],
        tips: "Nasi goreng: tanak nasinya dulu, ambil, lalu masukkan ke wajan. Ban berjalan bisa jadi jalan pintas.",
        peta: &[
            "-b-K-K-K-W-W-W-",
            "-.....1.......S",
            "r..2.......3..S",
            "t..>>>>>>>>>..-",
            "T..---FP---...-",
            "T..<<<<<<<<<..-",
            "-..4.......5..X",
            "c.....6.......D",
            "-----C---------",
        ],
    },
    Dapur {
        id: "puncak", nama: "Kedai Puncak", sulit: 2, renggang: 0.85, acara: Acara { k: "licin", p: 1.0, m: 1e9, d: 0.0, w: 0.0 }, menu: &["jagung", "mi_telur", "pisang"],
        tips: "Lantainya berembun dan licin. Mulai mengerem sebelum sampai.",
        peta: &[
            "-m-K-K-W-W-W-",
            "-.....1.....S",
            "t..2.....3..S",
            "-...--F--...-",
            "p...P----...-",
            "T...-B-B-...-",
            "-..4.....5..X",
            "j.....6.....D",
            "----C--------",
        ],
    },
    Dapur {
        id: "hajatan", nama: "Hajatan Kampung", sulit: 4, renggang: 1.0, acara: Acara { k: "lampu", p: 40.0, m: 30.0, d: 8.0, w: 1.5 }, menu: &["nasi_ayam", "penyet", "geprek", "rames"],
        tips: "Tamunya banyak dan menunya paling rumit. Cocok untuk tim yang sudah kompak.",
        peta: &[
            "-b-K-K-K-W-W-W-W-",
            "e.......1.......S",
            "a..2.........3..S",
            "-..--T--.--T--..-",
            "-..--P--.--F--..-",
            "c...............-",
            "u..4....6....5..X",
            "-...............D",
            "-T-T---C-C-------",
        ],
    },
    Dapur {
        id: "kawah", nama: "Dapur Kawah", sulit: 5, renggang: 1.15, acara: Acara { k: "percik", p: 26.0, m: 20.0, d: 0.1, w: 2.5 }, menu: &["sate", "ikan_bakar", "sate_pedas"],
        tips: "Percikan lahar membakar meja. Siapkan alat pemadam, dan jangan jatuh ke kawah.",
        peta: &[
            "-i-d-B-B-B-K-K-",
            "b......1......S",
            "c..2.......3..S",
            "T..-   =   -..-",
            "T..-   =   F..-",
            "-..-   =   -..-",
            "l..4.......5..X",
            "-......6......D",
            "---C---P-T-----",
        ],
    },
];

pub fn potong(b: &str) -> Option<&'static str> { POTONG.iter().find(|p| p.0 == b).map(|p| p.1) }
pub fn masak(b: &str, alat: char) -> Option<(&'static str, f32)> { MASAK.iter().find(|m| m.0 == b && m.1 == alat).map(|m| (m.2, m.3)) }
/// langkah terakhir yang menghasilkan `b`: (bahan sebelumnya, 'T' untuk talenan atau huruf kompornya)
pub fn asal(b: &str) -> Option<(&'static str, char)> {
    POTONG.iter().find(|p| p.1 == b).map(|p| (p.0, 'T')).or_else(|| MASAK.iter().find(|m| m.2 == b).map(|m| (m.0, m.1)))
}
/// (aktif, sedang diperingatkan, putaran ke-)
pub fn fase(a: &Acara, t: f32) -> (bool, bool, i32) {
    let u = t - a.m;
    let n = (u / a.p).floor();
    let r = u - n * a.p;
    (u >= 0.0 && r < a.d, u > -a.w && r > a.p - a.w, n as i32)
}
