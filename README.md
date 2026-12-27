<p align="center"><img src="./assets/readme/hero.svg" width="100%" alt="Photo.AI, editor foto dan video gratis yang berjalan di browser"></p>

## Kenapa ini dibuat

Banyak aplikasi editor mengunci efek, kualitas HD, atau hasil tanpa tanda air di balik langganan. Photo.AI memberi semuanya gratis, tanpa akun dan tanpa tanda air.

![Halaman Video: timeline, beat lagu, dan slow motion](./assets/readme/video.webp)

## Yang Anda dapat

- **Upscale** foto HD dan 4K, dengan pilihan menghaluskan wajah.
- **314 efek** dalam 11 kelompok, termasuk Hangat dan Dingin. Warna tiap efek bisa diubah.
- **40 polaroid** yang terpisah dari efek. Fotonya bisa digeser di dalam bingkai.
- **Video**: pangkas, slow motion otomatis, musik dari file atau diambil dari video, pembaca beat, 257 transisi, 96 animasi.
- **83 susunan kolase**, 12 di antaranya menyambung untuk Instagram dan TikTok.
- **Tidak hilang saat reload**: file dan hasil edit tersimpan di browser sampai 7 hari.
- **Export** dengan ukuran asli Instagram, TikTok, dan WhatsApp supaya hasilnya tetap tajam.

## Alur kerja

![File diedit di browser. Hanya upscale yang dikirim ke server](./assets/readme/alur.svg)

## Teknologi

| Bagian | Dipakai |
|---|---|
| Tampilan | Svelte 5, Vite 8 |
| Efek, transisi, slow motion | WebGL2 (shader sendiri, optical flow) |
| Pembaca pemandangan | ONNX Runtime Web, BiSeNet |
| Video dan suara | Mediabunny, WebCodecs, Web Audio |
| Upscale | GFPGAN, Real-ESRGAN, Gradio di Hugging Face ZeroGPU |
| Hosting | Cloudflare Pages dan Functions |

## Menjalankan

    npm install
    npm run dev      # coba di komputer
    npm run build    # hasilnya di dist/

| Folder | Isi |
|---|---|
| `src/components` | Tampilan. Tiap alat punya satu file `...Panel.svelte` |
| `src/engine` | Mesin gambar: efek, polaroid, transisi, dan frame antara. Dipakai preview dan ekspor |
| `src/data` | Efek, polaroid, transisi, susunan kolase, ukuran media sosial. Tambah isi = tambah satu baris |
| `src/lib` | Data edit (`edit.js`), pusat aplikasi (`store.svelte.js`), waktu video (`movie.js`), beat, suara, ekspor, server |
| `functions` | Berjalan di Cloudflare: jalur cadangan yang memakai token pemilik (`HF_TOKEN`) |
| `public` | `config.js` (alamat server), `_headers` (keamanan), model AI |

## Tombol pintas

E Efek, A Atur, C Potong, B Kuas, J Noda, W Warna, M Matahari, O Objek, T Layer, P Polaroid, X Export.
Ctrl+Z urungkan, Ctrl+Shift+Z ulangi, `[` dan `]` ukuran kuas, `+` `-` `0` zoom, tahan spasi untuk menggeser, tahan `\` untuk melihat aslinya. F layar penuh. Di halaman Video, spasi untuk putar dan jeda.

## Pihak ketiga

BiSeNet (MIT, CoinCheung; bobot dilatih pada COCO-Stuff), ONNX Runtime Web (MIT), Mediabunny (MPL-2.0), Archivo dan Caveat (OFL-1.1), Svelte dan Vite (MIT).

## Lisensi

[MIT dengan Commons Clause](./LICENSE). Siapa saja boleh memakai, mempelajari, mengubah, dan membagikan Photo.AI secara gratis, asalkan pemberitahuan lisensinya disertakan. Photo.AI dan versi ubahannya **tidak boleh dijual**, termasuk sebagai layanan berbayar. Foto dan video yang Anda buat dengannya sepenuhnya milik Anda.

Bagian pihak ketiga di atas tetap mengikuti lisensinya masing-masing.
