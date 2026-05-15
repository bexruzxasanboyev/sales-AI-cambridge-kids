# Pravkalar Plani — 2026-05-04 yig'ilish

**Manbaa:** `2026-05-04 18-18-21.mp4` (52:21, Yandex deferred STT v2 → 4454 so'z, 172 jumla)
**Mijoz dataları:** 28-aprel sotuv hisoboti (Kunlik To'liq Sotuvlar, Sales Ko'rsatkichlari, KUNLIK KONTROL, [Umumiy Sheet](https://docs.google.com/spreadsheets/d/1AkV0BUy3jvdxQvtdV5COXddjlIO1YfG9HiC6DVwrZIk/edit?gid=1205085106))

---

## Xulosa (executive summary)

Mijoz (Saidahmad + Nurgul) Sotuv Boshqaruv Bo'limi uchun **demo'sini real ishlash sxemasiga moslashtirishni** so'rayapti. Asosiy ehtiyojlar:

1. **Dashboard'ni 2 darajaga ajratish** — tepada "umumiy" (har qanday chek tekshiruvi), pastida "sifatli" (to'liq to'lov). Hozirgi 13% umumiy konversiya (2395 lid → 287 to'liq + 168 qisman) va ~12% sifatli konversiya bir-biridan ajratilmagan.
2. **Manba (potok) bo'yicha filter va saqlanadigan filter preset'lar** — hozir 50-potok yoki 40-potokga filter qilish uchun har safar 5 marta qaytadan o'rnatish kerak.
3. **Avtomatik Telegram bot hisobotlari** — har kun 20:10 atrofida 4 ta skrinshot (Kunlik to'liq sotuvlar / Umumiy ko'rsatkichlar / KUNLIK KONTROL / Sotuvchilar audit) guruhga avtomat.
4. **KUNLIK KONTROL'ni tizimga ulash** — sotuvchi ish vaqti, qo'ng'iroq vaqti, audit ballari, byudjet. Hozir Excelda qo'lda yuritiladi (28-aprel'da Kamola Xodjayeva va Hilolaning ish vaqti 0:00 — bu xato yoki kelmaganlik).
5. **KPI tizimi qurish** — sotuvchining oydagi tushirgan summasi × foiz (4% misol) = KPI summasi + bonus.
6. **Audit baholash kategoriyalari va vaznlari** — 7 etap (8 emas), har biri 15% atrofida, total 100% (Salomlashish 15%, Ehtiyoj 15%, Taqdimot, E'tiroz, Bosim, Aktiv tinglash 15%, Kelishuv).
7. **Audio Search yaxshilash** — telefon raqami + kalit so'zlar bo'yicha qidiruv, Madina Abdullaeva, "Yangi hayot onlayn kursi" kabi mijoz so'zlari.
8. **Voronka va lid manba'sini alohida hujjat sifatida** — hozir hamma narsa "voronka" deb birlashtirilgan.

Bu pravkalar **demo emas, real foydalanish uchun** — sotuv bo'limining 9 nafar menejer'i (Setora Sodiqjonova birinchi o'rinda playlist'da, eng pastida — Lost yetakchi) har kun foydalanadigan ish quroliga aylantirish maqsad qilingan.

---

## A. P0 — Tezkor (Telegram bot avtomatik hisobotlari)

### A1. Har kunlik avtomat skrinshot (soat 20:10 atrofida)
- **[06:39, 12:01]** Hozir qo'lda yuborilayotgan hisobotlarni avtomatga o'tkazish.
- **4 ta alohida skrinshot** guruh chat'ga:
  - **Kunlik To'liq Sotuvlar** (28-aprel misolida: Fazilat 2, Madina 1, Hilola 1, Kamola Gulmatova 3, Kamola Xodjayeva 1, Jahongir 2, Setora 0, Nozima 3 → **Jami 13**)
  - **Umumiy Sales Ko'rsatkichlari** (Konversiya, Umumiy lidlar, To'liq, Qisman, Ishlanayotgan, Lost)
  - **KUNLIK KONTROL** (Ishga kelish/ketish vaqti, Call duration, Kunlik to'liq, Byudjet — per sotuvchi)
  - **Audit hisoboti** (har bitta sotuvchining audit ballari rasm formatida)
- **Backfill:** so'nggi 4 kunlik hisobotlarni ham yuborib qo'yish.
- **Backend:** `scheduler.ts` ichida yangi cron (`screenshot-daily-report`) + Puppeteer/Playwright screenshot pipeline (sahifani render → png → telegram'ga).

### A2. 9 kunlik avtomat xulosa
- **[46:31]** "Har kunlikni o'zi avtomat bitta to'qqiz kunlik xulosa chiqarsinda" — bugungi + so'nggi 9 kunni botga jo'natish.
- **Mazmun:** narx e'lon qilingandan keyin tortib ketgan mijozlar, qayta qo'ng'iroq va'da bergan'lar, bahsdan tortib ketgan'lar.

---

## B. P1 — Dashboard tuzilishi (2 darajali ko'rsatkichlar)

### B1. Yuqori bo'lim — "Umumiy" ko'rsatkichlar
- **[00:04-01:43]** Tepada:
  - **Umumiy litsoni** (jami lidlar — 28.04'da 2395)
  - **Umumiy konversiya** (13%)
  - **Umumiy sotuv** = faqat "chek tekshirildi" etapidagi'lar (to'liq + qisman emas, faqat chek)
  - **O'rtacha chek** — 200 000 so'mlik "membit"larni filter qilib hisoblanadi (ular o'rtacha chekni sun'iy pasaytiryapti)

### B2. Pastki bo'lim — "Sifatli" ko'rsatkichlar
- **[00:32]** Pastida:
  - **Sifatli litsoni** (28-04'da bu 268 ko'rinadi — issiq + ehtiyoji aniqlangan)
  - **Sifatli konversiya**
  - **To'liq to'lov soni** (287)
- Ikkala daraja ham bir xil "chek tekshirildi" etapidan tortadi, lekin filter farq qiladi.

### B3. Sotuv tsikli (Sales cycle) — yangi metrika
- **[01:43, 02:07]** Lid yaratilgandan to aloqaga chiqishgacha o'rtacha kun.
- Hozir 3 kun atrofida — ko'rsatkich sifatida tepada chiqarish.

### B4. Layout taqsimoti
- **[23:48]** "Sotuv mezonlariga rioya etgan qismida vizuall 65% ga qisqartiramiz"
- Ekranning **65%'i** — asosiy sotuv ko'rsatkichlari
- **35%'i** — etaplar tekshiruvi (yo'qotish nuqtalari, voronka oqimi)

---

## C. P2 — Filtrlash va Manba (Lead Source)

### C1. Manba bo'yicha filter
- **[04:20, 04:36]** "Lit manbasi bo'yicha tortadigan qilib bering"
- Filter'ga **"Tag"** yoki **"Ilk manbasi"** maydoni qo'shish — har lidning kelgan joyi.
- Misol: "50-potok", "40-potok", "Kaspiy reklama", "Instagram", etc.

### C2. Saqlanadigan filter preset'lar (self-filter)
- **[04:50]** "Filtrlarni self qilsa bo'ladigan qilib bering — hozir qirqinchi potokka filtr qilish uchun 5 marta qaytadan filtr qivomanu"
- "Saqlangan filtrlar" tugmasi → nomlangan filter to'plamlari (masalan: "40-potok bugungi", "Kaspiy hafta").

### C3. Sana bo'yicha filter
- **[02:17]** "Filtrda misol uchun bugun o'zim belgilasam bugunmi rezultatim ko'rishib so'radim"
- **Bugun / Kecha / Hafta / Oy / Custom range** — har bir dashboard ko'rsatkichida.
- **[40:44]** Hozir "sotuv faqat nyu yorkka xos sana qo'yilmagan ekanda" → sana filter ishlamayapti yoki yo'q.

### C4. Lid manbasini alohida hujjat sifatida ko'rsatish
- **[31:50, 32:07]** "Lit manbaasidan olasiladi mashinani hammasi manda voronka deb hisoblaysilar" — hozir hamma narsa "voronka"ga aralashgan. Lid manbasi alohida tab/page sifatida bo'lishi kerak.

---

## D. P3 — KUNLIK KONTROL (Ish vaqti + Faollik)

Bu yangi bo'lim — 28-04 Excel'dagi "KUNLIK KONTROL" jadvali (Ishga kelish, Ishdan ketish, Call duration, Kunlik to'liq, Byudjet) tizimga ulanishi kerak.

### D1. Ish vaqti
- **[08:30-08:50]** Sotuvchi o'zi kiritadi (Ishga kelish / Ketish vaqti) → avtomat formula `tushgan_vaqt − kelgan_vaqt` ish vaqtini hisoblaydi.
- "Toshkent 9:30 keldi, 18:00 ketdi → 8:30 ishladi"
- **Diqqat:** 28.04'da Kamola Xodjayeva va Hilola Asadova'ning ish vaqti `0:00:00` — Excel'da xato yozilgan yoki kelmagan. Tizim bu holatda **"Kelmagan"** deb ko'rsatishi kerak.

### D2. Qo'ng'iroq vaqti va soni
- **[09:03]** "74 minutda 64 ta odamga" → o'rtacha bir mijoz bilan 1.16 minut.
- Tizim ko'rsatadi: jami call duration, jami unique mijozlar, o'rtacha har mijozga.
- 28.04 misol:
  - Kamola Xodjayeva: 0:27:45 jami / 1:50:00 norm → 25% ishlagan
  - Hilola Asadova: 0:29:36 / 1:00:00 → 49%
  - Kamola Gulmatova: 0:42:59 / 2:26:00 → 29%
  - Sitora Sodiqjonova: 0:33:43 / 1:01:00 → 55%

### D3. Tepada 7:30 norm
- **[08:50]** "Yetti o'ttiz keyingisi kod rejimi" — 7:30 obyazatelno ish vaqti.
- Tizimda **target/norm** kiritilsin (kuniga 7:30) — ko'rsatkich + foiz.

### D4. Jarima (kech qolish uchun)
- **[33:03]** "Bugun kelmadi qancha jarima bo'ladi unga kelib bizga hali qarimadiyam soat o'n minut"
- Kechikkan minut × jarima_rate → "Yig'ilgan jarima" so'm.

---

## E. P4 — KPI tizimi (Bonus hisoblash)

### E1. KPI logikasi
- **[26:22, 26:45]** "Nechtadan nechi puldan nechi pulgacha tushirsa nechi pul kipi ay chiqish"
- Tier-based KPI: misol uchun 200M dan past → 3%, 200-500M → 4%, 500M+ → 5%.
- Foiz × umumiy tushirgan summa = KPI summasi.

### E2. Bonus va devolvash
- **[27:25]** "Boshlang'ich holatida ko'rish kerak keyin yana devol qilamiz" — qo'shimcha bonus boshqacha hisoblanadi.
- Finans summasi + Bonus summasi alohida ko'rsatiladi.

### E3. Finans integratsiyasi
- **[27:42]** "Agarda finansi o'tmaydigan bo'lsa ham shkidsi bilan torta olasizmi danniy shkid bersam shits qilib beramiz" — finans API'si ulanmagan bo'lsa, dataset import bilan.

### E4. Permission (sotuvchi vs admin)
- **[27:54]** "Sotuvchini hamma raqam ko'r ko'rmaslimiz sotuvchiga qaysilarni ko shunaqara vizo ko'ramiz keyinchalik adminda hamma raqam ko'rinar"
- **Sotuvchi:** faqat o'zining tushirgan summasi, o'zining KPI'si, o'zining audit ballari.
- **Admin / ROP:** hammasi.

---

## F. P5 — Audit baholash (7 etap, 100 ball)

### F1. 7 etap (8 emas — ostonani bittaga qo'shdik)
- **[20:33-21:09, 24:52]** Etaplar:
  1. **Salomlashish** — o'zini tanishtirish + korxona nomi + familiya (15%)
  2. **Suhbat uchun ruxsat** — "vaqtizmi", "gaplashsak bo'ladimi" (~5%)
  3. **Mijozni aniqlash** — kimligi, sharoiti
  4. **Ehtiyoj aniqlash** — muammolarini aktiv tinglash, savol berish (15%)
  5. **Taqdimot** — kurs + ekspert + afzalliklar + maqsad/foyda texnikalari
  6. **E'tiroz bilan ishlash** — qimmat, vaqt yo'q, hozir kerakmas (60% vazn)
  7. **Kelishuv + bosim** — to'lov ma'lumoti yuborish + tezroq qaror texnikasi (100% vazn)
- **Aktiv tinglash** — 15% transversal mezon.

### F2. Ball tizimi
- **[16:24-18:52]** Misollar:
  - Salomlashish 80% to'g'ri = ~12 ball
  - Total: Kamoliddin 60%, boshqalari 91%, 71% kabi.
- Score panelda **yo'qotish nuqtalari (gap analysis)** ham ko'rinadi — qaysi etapda eng ko'p ball yo'qotgan.

### F3. Vizualizatsiya
- **[21:52]** "Vizualani antgacha qisqartiriladi yani gel oydan urguncha to'g'ri borib o'rgimchak to'r varianti" — **radar chart** (o'rgimchak to'r) variant.
- 7 etap bo'yicha menejer ballarini radar diagrammasida ko'rsatish.

### F4. Sapronova-stil audit
- **[12:40-13:25]** "Audit hozirgi rezolyutsiyalarmi... saprano bo'yicha qiberishim mumkin tekshirsin ikki minut kutib"
- Audit promptini Sapronova metodologiyasiga moslash (sotuv treningi standartlari).

### F5. Audit ta'limatlari (templates)
- **[15:50]** "Iyi talimatlar i sino o'zingizga moslab eltib qo'ysangiz bo'ladi" — har kompaniya o'z audit checklist'ini saqlay olsin.

---

## G. P6 — Voronka va Lid Jourey

### G1. Voronka alohida tab
- **[31:31-32:19]** Lid manbasi → voronka etaplari → konversiya har etap bo'yicha.
- **"Strake pizzada bo'lish" (bekor qilish) etapi** — alohida ko'rsatkich.
- Sotuvchi boshqa voronkada (40, 50-potok'da) ham ishlashi mumkin — filter saqlanishi.

### G2. Lid yo'qotish nuqtalari
- Har bir voronka etapida nechta yo'qoldi (28.04: 256 lost — qaysi etapda?)
- "Ishlanayotgan 1353" lidlar uchun **followup tracker** — kim qachon qayta qo'ng'iroq qilishi kerak.

---

## H. P7 — Audio Search (gapdan qidirish)

### H1. Kalit so'z bo'yicha qidiruv
- **[33:38-37:35]** Tabiiy tilda qidiruv:
  - Telefon raqami (`+998885588...`)
  - Mijoz nomi (`Madina Abdullaeva`)
  - Kurs nomi (`"Yangi hayot onlayn kursi"`)
  - Viloyat (`Navoiy`)
  - Mijoz iborasi (`"hech qiziqish yo'qligini bildirdi"`)

### H2. Profil chalkashmasi (bug)
- **[36:28]** Sotuvchi o'zining profilini boshqa menejerga berib qo'ygan → suhbat boshqa nom bilan ko'rinadi.
- Profil **autentifikatsiyasi** mustahkamlanishi kerak (telefondan login, 2FA).

---

## I. P8 — Smart Playlists va Awards

### I1. Avtomat playlist'lar
- **[41:39-42:10]** Toifalar:
  - **Eng yaxshi suhbat (issiqlik bilan)**
  - **E'tirozlar bilan eng yaxshi**
  - **Ochiq yakunlangan**
  - **Hafta yutilgan** (won)
  - **Hafta yo'qotilgan** (lost)
  - **Eng yaxshi sotuvchi** (28.04: Setora Sodiqjonova playlist'ning boshida — eng yaxshi gaplashgan)
  - **Eng oxirgisi** (longest losing streak)

### I2. Awards / Tan olish
- **[41:39]** "Awards hey yandex hop qo'ng'iroq tanlangan eng yaxshi" — haftada bir oz oldida ovoz beriladigan medal.

---

## J. P9 — Imtihon va Bilim bazasi (Knowledge Base)

### J1. Darsliklar (currently yo'q)
- **[48:05]** "Yo'q ekanda derslikler bu opa endi o'sha darsliklar mo'g'ullar hammasiga kirishi mumkin"
- Sotuvchi **bankga borishidan oldin** o'qib chiqadi.
- Mavzular: moliyaviy ma'lumot, sud kassi, kurs tafsiloti.

### J2. Imtihon (Voice Exam) yaxshilash
- **[46:41-47:13]** "Vatan optik tahqiq qilingan imtihon va vatan to'rtasida mijozlar aniq qaror qabul qilishdan oldin o'ylab ko'rish maslahatlashmoqda" — narx e'lon qilingandan keyin tortib ketuv senariysi imtihon yangi ssenariyiga qo'shish.
- Avtomat scoring + immediate feedback.

### J3. Knowledge — Klaudio (Claude) bilan tahlil
- **[49:53]** "Klaudio beradi klaviatura muhim tahlillarga ega xulosalari" — Claude'ning audit xulosalarini Knowledge base'ga saqlash.

---

## K. P10 — Lid Reassignment va Manager Handoff

### K1. Lid o'tkazish tarixi
- **[51:27]** Bitta lid bir potokda ishlangan → sotmagan → keyingi potokda boshqa sotuvchi olgan → sotmagan.
- Tizimda **lid journey timeline** ko'rsatish: kim qaysi kuni qaysi natija bilan ishladi.

### K2. Menejer akkaunti hierarchy
- **[51:00]** "Bu menejer akkaunti anonserenga ulanganmi" — ROP (Rop) / Anonser / Manager iyerarxiyasini tizimda aniq ko'rsatish.

---

## L. P11 — Permissions / Profiles

### L1. 2-paroli login
- **[50:32]** "Ikki parol qo'yib qo'yasiz shu parolning o'ziga borasiz o'zim progaga kirish uchun"
- 2FA yoki two-stage login.

### L2. Pasport / Profile huquqlari
- **[50:42]** "Pasportini ko'rish mumkin jamoada shu kun daromadni boshqarish mumkin" — har faylga kim qachon nima qila olishi role-based.

### L3. Faol bo'lmagan menejerni soft-delete
- **[50:57]** "Faol bo'lmagan... mandan ketadigan bo'lsa faol o'chirib qo'yma tamomdir"
- O'chirish emas — faqat `active=false`, ma'lumoti saqlangan.

---

## 28-aprel Data'si bilan Bog'lash (Verifikatsiya)

| Ko'rsatkich        | 28.04 qiymati      | Pravkadagi rol                              |
|--------------------|--------------------|---------------------------------------------|
| Umumiy lidlar      | 2395               | "Umumiy litsoni" — B1                       |
| To'liq to'lov      | 287                | "Sifatli — to'liq to'lov" — B2              |
| Qisman to'lov      | 168                | Tepa "Umumiy sotuv" (chek tekshirildi) — B1 |
| Konversiya         | 13.00%             | Umumiy konversiya — B1                      |
| Ishlanayotgan      | 1353               | Followup tracker — G2                       |
| Lost               | 256                | Yo'qotish nuqtalari — G2                    |
| Kunlik to'liq      | 13 (8 sotuvchi)    | Per-sotuvchi skrinshot — A1                 |
| Setora 0 sotuv     | Lekin call time 33 daqiqa | Audit ball'i past bo'lishi mumkin — F2 |
| Kamola X. 0:00 ish vaqti | KUNLIK KONTROL | "Kelmagan" status — D1               |

Top performer (lid soni): **Nozima O'tkurova 435 lid, 9.89% konv, 3 ta kunlik**
Top performer (konversiya): **Jahongir Norboyev 20.13%, 154 lid**
Eng past konversiya: **Madina Abduliyeva 7.44%, 309 lid** — **playbook kerak**.

---

## Implementatsiya bosqichlari (taklif)

### Sprint 1 (1 hafta) — Avtomat bot + Dashboard 2-darajali
- A1, A2 (telegram bot avtomat skrinshotlar)
- B1, B2 (umumiy / sifatli dashboard)
- C3 (sana filter)

### Sprint 2 (1 hafta) — Filter + KUNLIK KONTROL
- C1, C2 (manba filter, preset'lar)
- D1, D2, D3 (ish vaqti, qo'ng'iroq vaqti, norm)

### Sprint 3 (1.5 hafta) — KPI + Audit
- E1-E4 (KPI tizimi)
- F1-F3 (7 etap audit, radar chart)

### Sprint 4 (1 hafta) — Search + Playlists
- H1, H2 (audio search yaxshilash)
- I1, I2 (playlists, awards)

### Sprint 5 (1 hafta) — Knowledge + Permissions
- J1-J3 (darsliklar, imtihon)
- L1-L3 (permissions, soft-delete)

### Sprint 6 (0.5 hafta) — Voronka + Reassignment
- G1, G2 (voronka tab, lid yo'qotish)
- K1, K2 (lid reassignment timeline)

**Jami:** ~6 hafta to'liq implementatsiya.

---

## Diqqat — STT noise

Transkriptda ba'zi joylar (`[13:25]`, `[20:33]`, `[28:49-30:03]`) Yandex STT modeli o'zbek-rus aralash gapni tushuna olmagan — Turk/Italyan/inglizcha so'zlar kelib chiqqan. Bu joylar **STT xatosi** — mazmunan e'tibordan chetda qoldirildi.

Kelajakda live demo qo'ng'iroqlar uchun **Gemini STT** ishlatilganda aniqligi yaxshi (`call-transcriber.ts`'da). Deferred Yandex STT batch tahlilga (1-5 min kutish maqbul) afzal — ~4x arzon.
