# Video editlar — Plan va xulosa
**Manba:** `2026-05-04 18-18-21.mp4` (52 daq 32 sek), transkripti `docs/videotexts.md` (171 qator).
**Sana:** 28-aprel 2026 hisoboti asosida o'tkazilgan suhbat.
**Ishtirokchilar:** mijoz (Saidahmad) + dasturchi.
**STT eslatma:** Yandex deferred STT 30-50% adashtiradi (ismlar, brend so'zlar, ba'zi joylarda "z z z..." shovqin). Quyidagi editlar konteksti tushunilib qayta tuzildi — aniq emas joylar `?` bilan belgilangan.

---

## 1. KONTEKST — 28-APREL 2026 HOLATI

### 1.1. Sotuv ko'rsatkichlari (Sales Sheets'dan)

| Menejer | Konversiya | Umumiy lid | To'liq | Qisman | Ishlanayotgan | Lost |
|---|---|---|---|---|---|---|
| Fazilat To'rayeva | 14.91% | 228 | 34 | 13 | 171 | 4 |
| **Madina Abdualiyeva** | **7.44%** ⚠️ | 309 | 23 | 17 | 136 | 25 |
| Hilola Asadova | 14.52% | 248 | 36 | 21 | 116 | 41 |
| Komola Gulmatova | 12.89% | 419 | 54 | 33 | 247 | 55 |
| Komola Xodjayeva | 16.20% | 216 | 35 | 12 | 119 | 11 |
| **Jahongir Norboyev** | **20.13%** 🏆 | 154 | 31 | 22 | 87 | 21 |
| **Setora Sodiqjonova** | **8.03%** ⚠️ | 386 | 31 | 18 | 227 | 46 |
| Nozima O'tkurova | 9.89% | 435 | 43 | 32 | 250 | 53 |
| **JAMI** | **13.00%** | **2395** | **287** | **168** | **1353** | **256** |

### 1.2. 28-aprel kunlik to'liq sotuvlar (13 ta jami)
Fazilat 2 · Madina 1 · Hilola 1 · K.Gulmatova 3 · K.Xodjayeva 1 · Jahongir 2 · **Setora 0** ⚠️ · Nozima 3

### 1.3. Kunlik kontrol — 28-aprel (4 menejer ko'rsatkichlari)

| Menejer | Ish vaqti | Call duration | Calls | Kunlik to'liq | Byudjet |
|---|---|---|---|---|---|
| Kamola Xodjayeva | 9:30–18:30 (9:00) | 1:50:00 🔴 | 22 | 1 | 1,995,000 |
| Hilola Asadova | 10:30–19:00 (8:30) | 1:00:00 🔴 | 18 | 0 | 1,694,900 |
| Kamola Gulmatova | 9:40–18:30 (8:50) | 2:26:00 | 39 | 0 | 6,097,000 |
| Sitora Sodiqjonova | 10:00–18:30 (8:30) | 2:00:00 | 30 | 0 | **67,000** 🔴 |

**Asosiy kuzatuvlar:**
- Jahongir Norboyev — top performer (20.13% konversiya, 154 lid bilan).
- Madina Abdualiyeva va Setora Sodiqjonova — eng past konversiya (7-8%), eng ko'p ishlanayotgan lid (227-250 ta).
- 28-aprel kuni 3 ta menejer (Hilola, K.Gulmatova, Sitora) kunlik 0 to'liq sotuv — kontrol kerak.
- Sitora 67k byudjet (kun) — 28 marta past, alarm.
- Call duration (umumiy o'rtacha) Kamola Xodjayeva 27 min, Hilola 30 min — past (qizil) — gaplashuv vaqti yetarli emas.

---

## 2. SO'RALGAN EDITLAR — FUNKSIONALLAR BO'YICHA GURUH

### 2.1. DASHBOARD / UMUMIY HISOBOT

#### EDIT-001 — Dashboard tepasi: umumiy bloklar tuzilmasi
- **Holat hozir:** tepada bitta "umumiy litso" bor, lekin tuzilma chalkash.
- **Talab:**
  - Tepada bitta umumiy blok: "Umumiy konversiya" + "Umumiy sotuv" (= To'liq to'lov + Qisman to'lov, FAQAT "chek tekshirildi" etapidan boshlab).
  - Pastida: 3 ta o'xshash bloklar — "Umumiy sifat", "Sifatli konversiya", "To'liq to'lov" (yana "chek tekshiruvidan" hisob).
- **Kontekst:** [00:04–00:44]

#### EDIT-002 — Umumiy tushimda filtr (potok bo'yicha)
- **Bug:** admin'da umumiy tushim ko'rilganda raqamlar farq qilyapti (774 vs 566) — filtr boshqa joylardan ham hisoblanyapti.
- **Talab:** admin'da munipalfiltr qo'shish — masalan "50-potok" tanlasa, faqat shu potok lidlari ko'rsatilsin.
- **Bug 2:** o'rtacha chek hisoblashda 774 dan filtr ishlamayapti — 200 ming so'mlik "mambit" yotibdi, o'rtacha chekni pastga tortyapti.
- **Kontekst:** [00:44–01:29]

#### EDIT-003 — Sotuv tsikli ko'rsatkichi
- **Talab:** "Sotuv tsikli" — lid kelgandan keyin necha kun ichida sotuv bo'lganini ko'rsatish (o'rtacha kun soni).
- **Bug:** hozir bu noto'g'ri hisoblanyapti — uchchalik (3 kunlik) lid bilan birinchi aloqa hisoblanyapti, lekin to'g'risi: birinchi aloqa = 3 kun, keyin yana hisob.
- **Talab 2:** filtrda bugungi kunni belgilash → bugungi rezultatlar ko'rinishi (hozir umumiy chiqyapti).
- **Kontekst:** [01:29–02:50]

#### EDIT-004 — Sifatli lid / konversiya farqi
- **Bug:** "sifatli lid" 95% darajadagi "issiq" lid noto'g'ri aniqlanyapti — suhbatdan kelib chiqib bo'lmagan.
- **Talab:** Sifat darajalari (sovuq/iliq/issiq) suhbatdan kelib chiqib hisoblansin:
  - "To'lov qobiliyatiga ega" + "telefon ko'tardi, qiziqish bildirdi" = issiq.
  - Yana lid o'zgartirilsa — sifati ham qayta hisoblansin.
- **Kontekst:** [02:50–04:36]

#### EDIT-005 — Lid manbasi (manba) bo'yicha filtr
- **Talab:** lid manbasi (kanal: bot, formani, manual ...) plus yoniga "manba" filtri qo'shing.
- **Talab 2:** birinchi filtrdan keyin uning ichida yana filtr (self/cascade filter) — masalan "40-potok ichidagi formada kelgan lidlar".
- **Kontekst:** [04:20–05:00]

---

### 2.2. TELEGRAM BOT — AVTOMAT HISOBOTLAR

#### EDIT-006 — Kunlik avtomat screenshot (umumiy)
- **Holat:** Saidahmad qo'lda screenshot yuboryapti har kuni (28-aprel uchun 8 marta).
- **Talab:** Telegram bot avtomat har kun **soat 20:10 da** umumiy ekran screenshot'ini guruhga tashlasin.
- **Format:** screenshot mavzusi — umumiy ko'rsatkichlar (konversiya, to'liq sotuv, kunlik tushgan summa).
- **Eslatma:** ma'lumotlar 4 kunlik darajaga ham qo'shilishi mumkin.
- **Kontekst:** [06:39–07:40, 26:10–26:22]

#### EDIT-007 — Har sotuvchi uchun alohida screenshot
- **Talab:** Telegram botda har sotuvchi uchun alohida hisobot rasmi har kuni 20:10 da.
- **Tarkibi:** kunlik to'liq to'lov soni, kunlik qisman to'lov, ishlanayotgan, lost, kunlik tushgan summa.
- **Format:** Hilola misol — "2 ta oldi, 2 tasi noldan to'lov qilgan, 2 tasi qisman to'lov 300k so'lagan, 1 ta otonoga o'tdi → screenshot tashlash".
- **Kontekst:** [07:40–08:30, 26:22–26:45]

#### EDIT-008 — Auditi avtomat hisobot rasm
- **Talab:** Auditor hisobotini har sotuvchi uchun rasm formatida guruhga tashlash. Bonusni hozir tashlamagan — endi qo'shing.
- **Kontekst:** [25:22–26:10]

---

### 2.3. KUNLIK KONTROL — SOTUVCHILAR

#### EDIT-009 — Ishga kelish / ketish vaqti + ish vaqti formulasi
- **Talab:**
  - Har sotuvchi ishga kelish vaqti / ketish vaqtini kiritsin (yoki avtomat olinsin).
  - Avtomat formula: Toshkent vaqti bo'yicha "9:30 keldi, 18:00 ketdi → 8:30 ishladi".
  - 1 soat obed olib tashlanmaydi (faqat hisoblash uchun).
- **Kontekst:** [08:30–08:50, 11:17–11:46]

#### EDIT-010 — Call duration + nechta odam bilan gaplashdi
- **Talab:** har sotuvchi uchun: "74 minutda 64 odamga bo'ldi → 1 odam bilan 1.1 daqiqa gaplashdi" ko'rsatkichi.
- **Kontekst:** [08:50–09:14]

#### EDIT-011 — Kunlik to'liq to'lov soni + summa
- **Talab:** "Kunligi to'liq to'lov soni" + "Bugun tushirgan summasi" alohida ko'rsatish.
- **Misol:** "Haydovchi 2 yillik kursi, 300k to'lov qilgan edi. Bugun gaplashdik, qolgan 1.7 mln so'mni to'lash o'rniga qisman to'g'ridan to'g'ri to'lovga o'tqizdi → asl to'liq to'lov summasi 6 mln ko'rsatilsin."
- **Talab 2:** kunlik (27-aprel uchun) — shu kun tushadi va umumiy o'rtachasi chiqadi (ham kunlik, ham umumiy hisob).
- **Kontekst:** [09:14–11:17]

#### EDIT-012 — Vizual: sotuvchi o'rtacha holati
- **Talab:** sotuvchi o'rtacha qaerda kelyapti / ketyapti — chiroyli vizual ko'rinishda (telegram botga ham, dashboard'ga ham).
- **Kontekst:** [11:17–11:46]

---

### 2.4. AUDIT BAHOLASH MEZONI (SOPRANO)

#### EDIT-013 — Etap tartibi va galochkalar
- **Talab:** Audit baholash mezonida har etapni alohida tekshirib, galochka ko'rsatish:
  1. **Salomlashish:** o'zini tanishtirdi + korxona nomini + familiyasini aytdi?
  2. **Tanishuv etaplari (mayda qadamlar):** "suhbat uchun vaqtiz bormi", "gaplashsak bo'ladimi" — galochka.
  3. **Mijozni kim ekanligini aniqlashdi:** "kim haqida ma'lumot bera olasizmi?"
  4. **Ehtiyoj aniqlash:** "ortiqcha vazndan qiynalvotgan ekansiz to'g'rimi?" — aniq sozlangan.
  5. **Mijoz muammolarini aktiv tinglash:** so'chma, "aha" lar.
  6. **Kursni taqdimot:** to'g'ri haqida to'laqonli ma'lumot.
  7. **Maqsad va foyda texnikalarini qo'llash:** "ozsez unaqa bunaqa bo'ladi".
  8. **E'tirozlar bilan ishlash:** "qimmat ekan", "kividan yozishim kerak" — javoblar.
  9. **Kelishuv:** to'liq to'lov / qisman to'lovga kelishuv.
  10. **Kerakli to'lov ma'lumotlarini yuborish.**
  11. **Tezroq qaror qabul qilish texnikasi:** "bo'pti mayli salomat bo'ling" bilan tugatmaslik.
- **Talab 2:** Har etap o'z vaznida (masalan 15 ball) baholanadi → jami = sum.
- **Vizual:** etap tartibi xuddi shu ko'rinishda (mijoz menejer suhbatining maxsus tasviri).
- **Kontekst:** [13:25–22:42]

#### EDIT-014 — Vizual qisqartirish (65/35 ekran taqsimoti)
- **Holat:** hozirgi vizual katta, ekranga sig'maydi.
- **Talab:**
  - To'liq ekranning **65%** — hozirgi anaqa ko'rsatish (transkript/menejer ovozi va h.k.).
  - Qolgan **35%** — etaplarni xuddi shu ko'rinishda (poyezd tekshiruvchidagi etaplar) — auditi hisobot kabi.
- **Kontekst:** [22:42–24:36]

#### EDIT-015 — Etaplar soni (7 → 8)
- **Bug:** sakkiztaligi sababi — 7 ta qilgan, ostonasi yetmay qolgan.
- **Talab:** 8-etap qo'shish (bonus etapi avval tashlangandi, hozir kerak emas degandik — endi qo'shamiz).
- **Kontekst:** [24:36–25:36]

#### EDIT-016 — Mezon vazni (% baholash bug)
- **Bug:** "auditi nizolari" 60% xato baholanyapti — Kamoliddin 60% kategoriya bo'yicha baholar berilgan, mezon bug'i bor.
- **Talab:** Sotuv kategoriyalarini qayta sozlash, har kategoriya og'irligini DB'dan boshqaruvchidan olib kelish.
- **Kontekst:** [37:12–37:53]

---

### 2.5. KPI MODULI

#### EDIT-017 — KPI logikasi (bosqichli foiz)
- **Talab:** Har sotuvchi uchun KPI logikasi — necha puldan nechi pulgacha tushirsa nechi pul KPI olinishi.
- **Misol:** "4% o'tganmiz" (firma bo'yicha) — umumiy tushirgan summa yozilsin, undan olayotgan foizi (KPI summasi) chiqadigan summa.
- **Boshlang'ich holatda:** KPI ko'rinishi.
- **Kontekst:** [26:45–27:54]

#### EDIT-018 — KPI summasi + bonus summasi
- **Talab:**
  - KPI summasi (fiks).
  - Bonus summasi (agar finans o'tmaydigan bo'lsa, shu yo'l bilan).
  - Sheets (Google Sheets) bilan integratsiya — danniylarni tortish (data sync).
- **Talab 2:** Sotuvchiga qaysi raqamlar ko'rinadi — sozlash. Adminda hamma raqam ko'rinadi.
- **Kontekst:** [27:54–28:49]

#### EDIT-019 — KPI plan summa bo'yicha
- **Talab:** Plan **sotuv soni emas, summasi bo'yicha** qo'yiladi.
- **Misol:** 245 mln sotgan bo'lsa ham, 490 mln qilib ko'ring (tekshirish uchun).
- **Vizual:** 50% degan progress bar holatida ko'rsatish ("8 reyti", to'rtdan).
- **Kontekst:** [38:30–39:36]

---

### 2.6. VORONKA / LIDLAR BAZASI

#### EDIT-020 — Voronka — lid manbasi bo'yicha alohida hisobot
- **Talab:** "Voronka" → lit manbasidan olish (alohida hujjat sifatida).
- **Misol:** "zapravkasidan ketadigan litlar — necha yil tushyapti, necha kam, sotilgan/sotilmagani" — belgilangan.
- **Talab 2:** lit manbasini ololasimi → eski baza ham "voronka" deb hisoblansin, chiqarib bersin.
- **Kontekst:** [31:31–32:19]

#### EDIT-021 — Dashboard'da soat ko'rsatkichi
- **Talab:** Dashboard'da har sotuvchi uchun: "soat nechchida keldi/ketyapti" to'la ko'rsatiladi.
- **Bug:** hozir kiritilmagan, ish vaqti ko'rinmayapti.
- **Kontekst:** [32:19–32:37]

#### EDIT-022 — Jarima va to'lov
- **Talab:** kuniga alohida "dash" — qo'shimcha dars ko'rilsa, jarima/to'lov hisoblash.
- **Misol:** "Bugun kelmadi → qancha jarima" + "soat 10:00 da peyzaj dina aparat" (kech kelgani uchun).
- **Kontekst:** [32:37–33:38]

---

### 2.7. LID QIDIRUV (search)

#### EDIT-023 — Telefon nomer bo'yicha lid topish
- **Talab:** har bitta audio uchun emas — barcha audiolardan aniq mijozni qidirib topish.
- **Mexanizm:** telefon nomer bo'yicha (masalan "+998 ... 388 558") — qidiruv natijasida shu raqamdan kelgan barcha aloqalarni ko'rsatish.
- **Kontekst:** [33:38–34:11]

#### EDIT-024 — Profil-bazaviy chalkashlik (bir profilni boshqa menejer ishlatdi)
- **Bug:** Nurgul akkauntida boshqa sotuvchi gaplashganday ko'rinadi — chunki profil bir menejerga bog'lab qo'yilgan, lekin boshqa menejer suhbatlashdi.
- **Talab:** profil → menejer bog'lash aniqligini tekshirish. Agar boshqa menejer suhbat o'tkazgan bo'lsa, lid o'sha menejerga biriktirilsin yoki suhbat aloqasini ko'rsatish.
- **Kontekst:** [36:28–37:01]

#### EDIT-025 — Cross-potok lid (oldingi potok → keyingi potok)
- **Holat:** lid bir potokda kelyapti, boshqa potokda boshqa sotuvchi ishlayapti → kim "qaytarib oladi" (vaychat olamiz?).
- **Talab:** lid resultantlari — eski tarixni (eski "badiiy'arifat") ko'rsatish yoki alohida profilometriya.
- **Talab 2:** Yangi portal qilish? Yoki ustiga gaplashib ketadimi? (akantozun ucuz biter — danniy yo'qotmaslik uchun, masalan "Madina Abdullaeva" akkaunti ko'chirilsa, ma'lumot yo'qolmasin).
- **Kontekst:** [51:15–52:00]

---

### 2.8. AWARDS / EXAM / AUDIT YANGI MODULLAR

#### EDIT-026 — Awards (haftalik nominatsiyalar)
- **Talab:** Awards moduli — eng yaxshi qo'ng'iroqlar tanlovi:
  - "Eng yaxshi gaplash"
  - "Issiqliklar bilan eng yaxshi suhbat"
  - "O'ylab ko'raman" e'tirozlar bilan eng yaxshi suhbat
  - "Ochiq yakunlangan" eng yaxshi
  - **Bu hafta yutilgan / yo'qotilgan**
  - **Eng yaxshi sotuvchi** (Sitora Sodiqjonova 1-o'rinda misol?)
- **Talab:** "Playlist" — eng yaxshi qo'ng'iroqlar ro'yxati (treyning materiali).
- **Talab 2:** "Eng oxirgi avliyo'ning ko'p ketgani" — eng zaif sotuvchi bu hafta nima ketgan.
- **Kontekst:** [41:24–42:10]

#### EDIT-027 — Imtihon / Trening (test sotuvchi bilan)
- **Talab:** "Test sotuvchi" qo'shish — yangi sotuvchini ishga olishdan oldin trening uchun.
- **Eslatma:** "Bunaqa sotuvchi yo'q-ku" — biz "kursaklarga" (training mode) kiramiz.
- **Kontekst:** [47:13–48:05]

#### EDIT-028 — Imtihon boshqaruvi / chatishlar
- **Talab:** "Imtihon boshqaruvi chatishlar" — imtihon o'tkazish (audio yozish + audit).
- **Eslatma:** mijozlar aniq qaror qabul qilishdan oldin o'ylab ko'rish/maslahatlash → narx e'lon qilingandan keyin 5 suhbatdan o'zilar (drop) — qayta qo'ng'iroq vadasi (callback follow-up tracking).
- **Kontekst:** [46:13–47:13]

#### EDIT-029 — Kunlik avtomat xulosa (9 kunlik trend)
- **Talab:** Telegram bot kunlik xulosa avtomat tashlasin — 9 kunlik xulosa chiqarsin, bugungi kunning xulosasi alohida.
- **Kontekst:** [45:51–46:31]

---

### 2.9. ONLAYN KURS / KONSULTANT MODULI

#### EDIT-030 — Onlayn kursant tarif sozlash
- **Holat:** "Konsultant tarifi" — yangi tarif tizimi joriy etish kerak.
- **Kontekst:** mijoz "anvarga chiqar ekanda, tarifni o'rnatamiz" — yangi kanal/tarif tizimi.
- **Misol narxi:** 2,200,000 so'm, lekin bugun ro'yxatdan o'tsangiz bepul (chegirma logikasi).
- **Talab:** "3 oy ichidan boshlab danniy yechish" — kurs trayektoriyasi.
- **Talab 2:** "100% chiqadi balki to'lov miqdori — qolgan foizini 2% yetmayapti" — to'lov balansi ko'rsatkichi.
- **Talab 3:** SMS yetib boradimi? — SMS notification status.
- **Kontekst:** [42:35–45:21]

#### EDIT-031 — Mijoz manzil va ofis (geo)
- **Talab:** mijoz Toshkent / Samarqand / Navoiy — qaysi viloyatda ekanligi — "ofisimiz Toshkentda" → onlayn taklif berilsin.
- **Kontekst:** [44:02–44:34]

---

### 2.10. ACCOUNT / RUXSAT / SECURITY

#### EDIT-032 — Manager soft-delete (faol/nofaol)
- **Holat:** "Faol bo'lmagan — Mayklm tizimi qiroli soch" — deaktivatsiya qilingan menejerlar.
- **Talab:** "Mandan ketadigan bo'lsa, faol o'chirib qo'yma, tamomdir" — soft delete (faolligini "false" qiling, ma'lumotni saqlang, audiolar yo'qolmasin).
- **Kontekst:** [50:42–50:57]

#### EDIT-033 — Menejer akkaunti — AmoCRM bog'lanish
- **Talab:** "Bu menejer akkaunti anonserenga ulanganmi?" — har menejer AmoCRM akkauntiga bog'lanish status.
- **Talab 2:** "L harfi nisbatan kim plaka..." — STT noise, ehtimoli "License" yoki "Limitlar" haqida.
- **Kontekst:** [50:57–51:15]

#### EDIT-034 — Kirish parol (2-factor / mahkam parol)
- **Talab:** "2 ta parol qo'yib qo'yasiz — shu parolning o'ziga borasiz progaga kirish uchun" — 2-factor authentication yoki parol himoya.
- **Talab 2:** "Kirish huquqlari, o'z pasportini ko'rish mumkin" — ruxsatlar va o'z profilini ko'rish.
- **Talab 3:** "Jamoada shu kun daromadni boshqarish mumkin" — jamoa darajasidagi daromad ko'rishi.
- **Kontekst:** [50:32–50:42]

---

### 2.11. SUHBAT XULOSA / "ENG YAXSHI" QIDIRUV

#### EDIT-035 — Audio'da suhbat xulosasi alohida ko'rinadi
- **Talab:** Hammasining o'zida o'sha suhbat xulosasini ko'rib turish (har audio uchun).
- **Kontekst:** [51:15–51:27]

#### EDIT-036 — Avliyo (eng yaxshi audio) qidiruv
- **Talab:** "Avliyoni qanaqa qidirib topish mumkin" — eng yaxshi audiolarni qidiruv mexanizmi.
- **Filtr:** matn (so'z), telefon nomer, sotuvchi bo'yicha.
- **Kontekst:** [33:38–34:11]

---

## 3. PRIORITET (oddiy → muhim)

### 🔴 KRITIK (haftalik)
1. **EDIT-006/007/029** — Telegram bot avtomat hisobotlar (qo'lda yuborish to'xtaydi).
2. **EDIT-002** — Filtr potok bo'yicha bug'ni tuzatish (raqamlar farq qilyapti).
3. **EDIT-016** — Audit kategoriya vaznlari (Kamoliddin 60% bug).
4. **EDIT-032** — Menejer soft-delete (ma'lumot yo'qolmasin).

### 🟡 MUHIM (2-3 hafta)
5. **EDIT-001/003** — Dashboard tuzilma + sotuv tsikli.
6. **EDIT-009/010/011** — Kunlik kontrol modul (ish vaqti, call duration, kunlik summa).
7. **EDIT-013/014/015** — Audit etap tartibi + 65/35 vizual + 8-etap.
8. **EDIT-017/018/019** — KPI moduli (logika, summa, plan).
9. **EDIT-023/024** — Lid qidiruv + profil-bazaviy chalkashlik.

### 🟢 KEYINGI (1 oy+)
10. **EDIT-004/005** — Sifatli lid logikasi + manba filtri.
11. **EDIT-008** — Auditi avtomat rasm bot.
12. **EDIT-020/021/022** — Voronka + jarima.
13. **EDIT-025** — Cross-potok lid (akkaunt ko'chirish).
14. **EDIT-026/027/028** — Awards + Test sotuvchi + Imtihon.
15. **EDIT-030/031** — Onlayn kursant tarif + geo.
16. **EDIT-033/034** — Akkaunt limitlari + 2-factor.
17. **EDIT-035/036** — Suhbat xulosa + avliyo qidiruv.

---

## 4. SOTUV JAMOASI HOLATI (28-aprel datadan)

### 4.1. Top performer
- **Jahongir Norboyev — 20.13% konversiya, 154 lidlik.** Eng yuqori sifat.
  - Top performer playbookni o'rganib chiqish kerak (audit hisobot orqali).
  - Boshqalar uchun benchmark sifatida ishlatish.

### 4.2. Past konversiyali menejerlar (treyning kerak)
- **Madina Abdualiyeva: 7.44%** (309 lid, 23 to'liq) — eng past konversiya. Suhbat sifatini audit qilish kerak.
- **Setora Sodiqjonova: 8.03%** (386 lid, 31 to'liq) — yana past, 28-aprel kunida **0 ta sotuv** + **67k byudjet** (kritik past). Alohida coaching kerak.
- **Nozima O'tkurova: 9.89%** (435 lid — eng ko'p lid, lekin past konversiya).

### 4.3. Call duration alarmlari (Kunlik kontroldan)
- **Kamola Xodjayeva** — o'rtacha call duration 27:45 (qizil — past). Gaplashuv vaqti yetarli emas.
- **Hilola Asadova** — 29:56 (qizil). Shu sabab konversiya pasayyapti.

### 4.4. 28-aprel kuni 0 to'liq sotuv qilganlar
- Setora Sodiqjonova (eng havfli — 0 sotuv + 67k byudjet)
- Hilola Asadova
- Kamola Gulmatova (lekin 39 ta call qilgan, 0 ta yopilgan — chuqur kashfiyot kerak)

---

## 5. PROGRAM EDITLARI DASTLABKI HUJJAT (UMUMIY XULOSA)

Suhbat asosan **dashboard'ni mijozning real iste'mol qatoriga moslashtirish** atrofida bo'ldi. Asosiy uchta yo'nalish:

1. **Hisobot avtomatlashtirish** — qo'lda screenshot tashlash o'rniga telegram botda har kuni 20:10 da avtomat ko'rsatkichlar (umumiy + per-sotuvchi + auditi). Bu eng tez impact beradi.

2. **Audit baholash mexanizmi qayta sozlash** — 7 etap → 8 etap, vizual 65/35 taqsimot, kategoriya vaznlari to'g'rilash, etaplar tartibi va galochkalar. Hozir konversiya hisobi bug'lar bilan, baholar to'g'ri chiqmayapti.

3. **KPI moduli yangidan qurish** — summa bo'yicha plan, bosqichli foizlar, bonus summasi, Sheets bilan integratsiya. Sotuvchi/admin uchun alohida ko'rinishlar.

Ikkilamchi: voronka kengaytirish (manba bo'yicha), lid qidiruv (telefon, cross-potok), menejer soft-delete, parol himoya, awards moduli.

Suhbatdagi data (28-aprel) shuni ko'rsatadi:
- **Jamoaning umumiy konversiyasi 13%** — Jahongir 20% bilan etalon, Madina/Setora 7-8% bilan kritik.
- **28-aprel kuni 3 ta sotuvchi 0 ta to'liq sotuv** qildi — kunlik kontrol moduli aniq shu holatlarni topishi kerak.
- **Setora 67k byudjet** — alarmlar tizimi shunday holatlarni avtomat aniqlashi kerak.

Editlar real ehtiyojga asoslangan — har biri "audit qilingan sotuv jamoasi ish jarayonidan" kelib chiqqan.

---

## 6. TEXNIK ESLATMA — STT SIFATI

Yandex deferred STT 52-min video uchun ishladi, lekin:
- **Ko'p joylar shovqin/silence:** masalan 168-qator `[51:15] z z z z z z z...` — bu yerda real audio'ni qayta tinglash kerak.
- **Adashtirilgan so'zlar:** "vichat olamiz" (qaytarib olamiz?), "vaychat" (qaytarib?), "Mayklm tizimi qiroli soch" (deactivate qilish?).
- **Mediumlar arab/turk/rus aralash:** STT ba'zan turk yoki rus tilini ham aralashtirib qaytaryapti.
- **Tavsiya:** kritik EDITlarni mijoz bilan og'zaki tasdiqlash — ayniqsa EDIT-015 (8-etap), EDIT-019 (plan summasi misoli), EDIT-025 (cross-potok lid).
