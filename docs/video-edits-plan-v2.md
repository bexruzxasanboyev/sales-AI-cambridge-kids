# Video Editlar Plani v2 — 2026-05-04 yig'ilish

**Manba:** `2026-05-04 18-18-21.mp4` (52:21), transkript `docs/videotexts.md` (172 jumla, Yandex deferred STT v2).
**Sana:** 28-aprel 2026 hisoboti asosida.
**Ishtirokchilar:** mijoz (Saidahmad + Nurgul) + dasturchi.
**Versiya 2:** Birlashtirilgan plan — `video-edits-plan.md` (EDIT-ID strukturasi) + `meeting-2026-05-04-plan.md` (sprintlar, texnik integratsiya, audit vaznlari) + data tuzatishlari.

**STT eslatma:** Yandex deferred STT ~30-40% adashtiradi (ismlar, brend so'zlar; ba'zi joyda Turk/Italyan/Inglizcha so'zlar fonidagi shovqindan kelib chiqqan). Aniq emas joylar `?` bilan belgilangan.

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

### 1.2. 28-aprel kunlik to'liq sotuvlar (jami 13)

| Menejer | To'liq sotuv | Status |
|---|---|---|
| Fazilat | 2 | ✓ |
| Madina | 1 | ✓ |
| Hilola | 1 | ✓ |
| K.Gulmatova | **3** 🏆 | ✓ |
| K.Xodjayeva | 1 | ✓ |
| Jahongir | 2 | ✓ |
| **Setora** | **0** ⚠️ | 0 sotuv |
| Nozima | **3** 🏆 | ✓ |
| **JAMI** | **13** | |

> **Diqqat (v1 plan'da xato edi):** Gulmatova 3 ta sotgan (0 emas), Hilola 1 ta (0 emas). Faqat **Setora 0** to'liq sotuvda.

### 1.3. Kunlik kontrol — 28-aprel (4 ta menejer ko'rsatkichlari)

| Menejer | Ish vaqti (TOTAL AVG / 28-Apr) | Call duration | Calls 28-Apr | Kunlik to'liq | Byudjet 28-Apr |
|---|---|---|---|---|---|
| Kamola Xodjayeva | 9:00 / 9:30→9:00 (1:50:00?) 🔴 | 0:27:45 / **1:50:00** | 1 | 1 | 1,995,000 |
| Hilola Asadova | 10:30 / (n/a) | 0:29:36 / **1:00:00** 🔴 | 18 | 1 | 1,694,900 |
| Kamola Gulmatova | 9:30→18:30 (8:50) | 0:42:59 / **2:26:00** | 39 | 3 | 6,097,000 |
| Sitora Sodiqjonova | 10:30 / 9:00 (8:30) | 0:33:43 / **1:01:00** | 30 | **0** ⚠️ | (verify rasmdan) |

> **TOTAL AVERAGE byudjet (oylik average):** K.Xodjayeva 78,665,450 / Hilola 82,677,800 / Sitora 69,698,700.
> **28-April byudjet:** rasmdagi raqamlar to'liq aniq ko'rinmaydi — mijoz bilan tasdiqlash kerak (v1 plan'da Sitora 67,000 deb yozilgan, lekin bu raqam to'g'rilash kerak).

### 1.4. Asosiy kuzatuvlar

- **Top performer (konversiya):** Jahongir Norboyev — **20.13%** (154 lid, 31 to'liq, 22 qisman). Eng kam lid, eng yuqori sifat. → `top-performer.ts` playbook generation manbasi.
- **Top performer (kunlik):** K.Gulmatova va Nozima O'tkurova — **3 ta** to'liq sotuv.
- **Top lid (volume):** Nozima — 435 lid. Lekin konversiya 9.89% past.
- **Eng past konversiya:** Madina 7.44%, Setora 8.03%. **Playbook coaching** kerak.
- **28-aprel kun kritik:** Setora — 0 to'liq sotuv + 30 ta qo'ng'iroq → nima uchun yopilmagan? Audit shu kun bo'yicha tahlil kerak.
- **Call duration alarmlari (qizil):** K.Xodjayeva TOTAL AVG 27:45 va Hilola 29:36 — past. Gaplashuv vaqti yetarli emas.

---

## 2. SO'RALGAN EDITLAR — FUNKSIONALLAR BO'YICHA GURUH

### 2.1. DASHBOARD / UMUMIY HISOBOT

#### EDIT-001 — Dashboard tepasi: 2-darajali tuzilma
- **Holat hozir:** Tepada bitta "umumiy litso" bor, lekin tuzilma chalkash.
- **Talab:**
  - **Tepada (umumiy bloki):** "Umumiy litsoni" + "Umumiy konversiya" + "Umumiy sotuv"
    - Umumiy sotuv = **faqat "chek tekshirildi" etapidan boshlab** (to'liq + qisman emas, faqat chek)
  - **Pastida (sifatli bloki):** "Sifatli litsoni" + "Sifatli konversiya" + "To'liq to'lov"
    - Yana **"chek tekshiruvidan"** hisoblanadi, lekin filter "sifatli" lidlar bilan
- **Kontekst:** [00:04–00:44]
- **Texnik:** `frontend/src/pages/audit/` yoki `frontend/src/pages/sales/` ichida 2-zona layout.

#### EDIT-002 — Umumiy tushimda filtr (potok bo'yicha) + raqamlar bug'i
- **Bug:** Admin'da umumiy tushim ko'rilganda raqamlar farq qilyapti (774 vs 566) — filtr boshqa joylardan ham hisoblanyapti.
- **Talab:** Admin'da munipalfiltr qo'shish — masalan "50-potok" tanlasa, faqat shu potok lidlari ko'rsatilsin.
- **Bug 2 (o'rtacha chek):** 200 ming so'mlik "mambit" (test/kichik sotuv) yotibdi, o'rtacha chekni pastga tortyapti.
  - Yechim: o'rtacha chek hisoblashda **summa < X** bo'lganlarni filter qilish (X — sozlanadigan threshold, default 500k so'm).
- **Kontekst:** [00:44–01:29]

#### EDIT-003 — Sotuv tsikli ko'rsatkichi
- **Talab:** "Sotuv tsikli" — lid kelgandan keyin to sotuv bo'lguncha o'rtacha kun soni.
- **Bug:** Hozir noto'g'ri hisoblanyapti — lid bilan birinchi aloqa 3 kun deb ko'rilyapti, lekin to'g'risi: 3 kun keyin yana hisob.
- **Talab 2 (sana filteri):** Filtrda bugungi kunni belgilash → bugungi rezultatlar (hozir umumiy chiqyapti).
- **Kontekst:** [01:29–02:50]
- **Texnik:** Prisma — `Lead.createdAt` va `Lead.firstSaleAt` (yangi field) o'rtasidagi farq.

#### EDIT-004 — Sifatli lid / konversiya farqi
- **Bug:** "Sifatli lid" 95% "issiq" lid noto'g'ri aniqlanyapti — suhbat mazmunidan kelib chiqib emas, statik ravishda.
- **Talab:** Sifat darajalari (sovuq/iliq/issiq) **suhbatdan kelib chiqib** hisoblansin:
  - "To'lov qobiliyatiga ega" + "telefon ko'tardi, qiziqish bildirdi" → **issiq**
  - Lid o'zgartirilsa → sifat darajasi qayta hisoblansin (recompute on update)
- **Kontekst:** [02:50–04:36]
- **Texnik:** `call-analyzer.ts` ichida Claude'dan sifat darajasini chiqarish va `Lead.qualityScore`'ga yozish.

#### EDIT-005 — Lid manbasi (manba) bo'yicha filtr + self-filter
- **Talab 1:** Lid manbasi (kanal: bot, forma, manual ...) "Tag" yoki "Ilk manbasi" deb nomlangan filter qo'shish.
- **Talab 2:** Saqlanadigan filter preset'lar (self-filter) — masalan "40-potok bugungi formada kelganlar".
  - **Hozir bug:** Saidahmad qirqinchi potokka filter qilish uchun har safar 5 marta qaytadan filter o'rnatyapti.
- **Kontekst:** [04:20–05:00]
- **Texnik:** `FilterPreset` Prisma modeli (userId, name, criteria JSON).

---

### 2.2. TELEGRAM BOT — AVTOMAT HISOBOTLAR

#### EDIT-006 — Kunlik avtomat screenshot (umumiy)
- **Holat:** Saidahmad qo'lda har kuni 4-8 marta screenshot yuboryapti.
- **Talab:** Telegram bot avtomat **soat 20:10 da** umumiy ekran screenshot'ini guruhga tashlasin.
- **Format:** Konversiya, to'liq sotuv, kunlik tushgan summa.
- **Eslatma:** So'nggi 4 kunlik backfill ham qo'shilishi mumkin.
- **Kontekst:** [06:39–07:40, 26:10–26:22]
- **Texnik:** `scheduler.ts` ichida yangi cron (`screenshot-daily-report`), Puppeteer/Playwright bilan sahifa renderi → png → Telegram API.

#### EDIT-007 — Har sotuvchi uchun alohida screenshot
- **Talab:** Telegram botda har sotuvchi uchun alohida hisobot rasmi har kuni 20:10 da.
- **Tarkibi:** Kunlik to'liq, kunlik qisman, ishlanayotgan, lost, kunlik tushgan summa.
- **Misol (Hilola):** "2 ta oldi, 2 tasi noldan to'lov qilgan, 2 tasi qisman 300k so'm to'lagan, 1 tasi otonoga o'tdi → screenshot tashlash"
- **Kontekst:** [07:40–08:30, 26:22–26:45]

#### EDIT-008 — Auditi avtomat hisobot rasm (re-enable)
- **Holat:** Bu funksiya **avval o'chirilgan ekan** (kullanılmadığı için bonusda tashlangan).
- **Talab:** Auditor hisobotini har sotuvchi uchun rasm formatida guruhga tashlash — qayta yoqish.
- **Kontekst:** [25:22–26:10]

#### EDIT-009 — 9 kunlik avtomat xulosa (yangi)
- **Talab:** Telegram bot har kuni avtomat **9 kunlik xulosa** chiqarsin — bugungi kunning xulosasi alohida.
- **Mazmun:** Narx e'lon qilingandan keyin tortib ketgan mijozlar, qayta qo'ng'iroq va'da berganlar, bahsdan tortib ketganlar.
- **Kontekst:** [45:51–46:31]
- **Texnik:** Claude orqali so'nggi 9 kun audiolari xulosasini umumlashtirish.

---

### 2.3. KUNLIK KONTROL — SOTUVCHILAR

#### EDIT-010 — Ishga kelish / ketish vaqti + ish vaqti formulasi
- **Talab:**
  - Har sotuvchi ishga kelish vaqti / ketish vaqtini kiritsin (yoki avtomat — Telegram bot orqali "/keldim", "/ketdim" buyrug'i).
  - **Avtomat formula:** Toshkent vaqti bo'yicha "9:30 keldi, 18:00 ketdi → 8:30 ishladi".
  - Norm: **7:30 obyazatelno**.
  - 1 soat tushlik olib tashlanmaydi (hisoblash uchun emas, faqat ko'rsatkich uchun).
- **Kontekst:** [08:30–08:50, 11:17–11:46]
- **Texnik:** Yangi `WorkSession` Prisma modeli (managerId, checkIn, checkOut, totalMinutes).
- **28-aprel diqqat:** K.Xodjayeva va Hilola TOTAL AVERAGE 0:00:00 ko'rsatdi — Excel'da xato yoki kelmagan kunlar. Tizim "**Kelmagan**" statusini ko'rsatishi kerak.

#### EDIT-011 — Call duration + nechta odam bilan gaplashdi
- **Talab:** Har sotuvchi uchun:
  - **Jami call duration** (28-Apr: Sitora 1:01:00)
  - **Unique mijozlar soni** (28-Apr: Sitora 30 ta)
  - **O'rtacha har mijozga** ("74 minutda 64 odamga → 1 mijoz = 1.16 min")
- **Kontekst:** [08:50–09:14]
- **28-aprel diqqat:** Sitora 1:01:00 call / 30 calls = 2.03 min average — boshqalardan past emas, lekin 0 ta sotuv → audit ball'i past bo'lishi mumkin.

#### EDIT-012 — Kunlik to'liq to'lov soni + summa
- **Talab:**
  - "Kunligi to'liq to'lov soni" + "Bugun tushirgan summasi" alohida ko'rsatish.
  - **Asl to'liq summa**ni ko'rsata bilish.
- **Misol:** "Haydovchi 2 yillik kursi, 300k to'lov qilgan edi. Bugun gaplashdik, qolgan 1.7 mln so'mni qisman to'g'ridan to'g'ri to'lovga o'tqizdi → **asl to'liq summa 6 mln** ko'rsatilsin"
- **Talab 2:** Kunlik (masalan 27-aprel uchun) shu kun tushadi + umumiy o'rtachasi alohida ko'rsatiladi.
- **Kontekst:** [09:14–11:17]
- **Texnik:** `Lead.fullPriceAmount` (asl to'liq) vs `Payment.partial`/`Payment.full` farqlash.

#### EDIT-013 — Vizual: sotuvchining o'rtacha kelish/ketish
- **Talab:** Sotuvchi o'rtacha qachon keladi / qachon ketadi — chiroyli vizual (telegram bot + dashboard).
- **Misol:** "Sitora o'rtacha 10:30 keladi, 19:00 ketadi → 8:30 ish vaqti"
- **Kontekst:** [11:17–11:46]

#### EDIT-014 — Jarima (kech qolish uchun)
- **Talab:** Kuniga alohida "dash"/"qo'shimcha dars" — jarima/to'lov hisoblash.
- **Misol:** "Bugun kelmadi → qancha jarima boʻladi" + "Soat 10:00 da kelgan = 30 minut kech → X so'm jarima"
- **Kontekst:** [32:37–33:38]
- **Texnik:** `JarimaRule` (delayThresholdMin, ratePerMin) + cron har kun jarima hisoblab `WorkSession`'ga yozadi.

---

### 2.4. AUDIT BAHOLASH MEZONI (7 ETAP — SAPRONOVA)

#### EDIT-015 — Etap tartibi va galochkalar (7 etap)
- **Talab:** Har etapni alohida tekshirib galochka ko'rsatish:

| # | Etap | Vazn (taxminan) |
|---|---|---|
| 1 | **Salomlashish** — o'zini tanishtirdi + korxona nomi + familiya | 15% |
| 2 | **Tanishuv etaplari** (mayda qadamlar): "vaqtiz bormi?", "gaplashsak bo'ladimi?" | ~5-10% |
| 3 | **Mijozni aniqlashdi** — "Kim haqida ma'lumot bera olasizmi?" | ~10% |
| 4 | **Ehtiyoj aniqlash** — "Ortiqcha vazndan qiynalvotgan ekansiz to'g'rimi?" + Aktiv tinglash ("aha"-lar, sochma) | 15% |
| 5 | **Kursni taqdimot** — Kurs + Ekspert + Afzalliklar + Maqsad va foyda texnikalari | ~15% |
| 6 | **E'tirozlar bilan ishlash** — "Qimmat ekan", "Kividan yozishim kerak" | 60% (kritik!) |
| 7 | **Kelishuv + Bosim** — To'liq/qisman to'lovga kelishuv + To'lov ma'lumotini yuborish + Tezroq qaror texnikasi | 100% (kritik!) |

- **Bonusda:** Aktiv tinglash 15% transversal mezon (har etapda mavjud bo'lishi mumkin).
- **Kontekst:** [13:25–22:42, 16:24–18:52]
- **Texnik:** `CriteriaCategory` Prisma modelida `weight` field — har category vazni DB'dan boshqariladi (admin paneldan sozlanadi).

#### EDIT-016 — Vizual qisqartirish (65/35 layout)
- **Holat:** Hozirgi vizual katta, ekranga sig'maydi.
- **Talab:**
  - **65%** — hozirgi anaqa ko'rsatish (transkript, menejer ovozi va h.k.)
  - **35%** — etaplar (poyezd tekshiruvchidagi etaplar) — audit hisobot kabi
- **Kontekst:** [22:42–24:36]

#### EDIT-017 — Radar chart (O'rgimchak to'r) vizualizatsiyasi
- **Talab:** 7 etap bo'yicha menejer ballarini **radar diagrammasida** ko'rsatish.
- **Sabab:** "Vizualani antgacha qisqartiriladi yani gel oydan urguncha to'g'ri borib o'rgimchak to'r varianti" [21:52]
- **Texnik:** `recharts` library — RadarChart komponent.

#### EDIT-018 — Etaplar soni (7 → 8, ostona qo'shish)
- **Bug:** Hozir 8 ta etap qilingan, lekin 1 ta ostonani yetmay qoldi — biri 7+ostonali bo'lishi kerak.
- **Talab:** Audit oxiriga 8-etap ("Ostona" — finalizatsiya, follow-up scheduling) qo'shish. Avval tashlangan edi — endi qaytarish.
- **Kontekst:** [24:36–25:36]

#### EDIT-019 — Mezon vazni bug'i (Kamoliddin 60% misoli)
- **Bug:** Auditi nizolari 60% xato baholanyapti — Kamoliddin misolida 60% kategoriya bo'yicha noto'g'ri ball.
- **Talab:** Sotuv kategoriyalarini qayta sozlash, har kategoriya og'irligini DB'dan boshqaruvchidan olib kelish (admin sozlay olishi kerak).
- **Kontekst:** [37:12–37:53]

#### EDIT-020 — Yo'qotish nuqtalari (Gap Analysis)
- **Talab:** Score panelda menejer qaysi etapda eng ko'p ball yo'qotganini ko'rsatish.
- **Misol:** "Setora 91 ball oldi, lekin E'tiroz etapida 71% → 30% gap"
- **Diagrama:** Diagram bilan ko'rsatish.
- **Kontekst:** [19:03]

#### EDIT-021 — Audit ta'limatlari (templates)
- **Talab:** Audit checklist'ini kompaniya o'ziga moslab eltib qo'yishi mumkin (sozlanadigan template).
- **Kontekst:** [15:50]
- **Texnik:** Yangi `AuditTemplate` Prisma modeli (companyId, name, criteria JSON).

---

### 2.5. KPI MODULI (YANGI)

#### EDIT-022 — KPI logikasi (bosqichli foiz)
- **Talab:** Har sotuvchi uchun KPI logikasi — necha puldan nechi pulgacha tushirsa nechi pul KPI olinishi.
- **Misol firmada:** 4% o'tganmiz → umumiy tushirgan summa yozilsin, undan olayotgan foizi (KPI summasi) ko'rsatiladi.
- **Tier-based misol:**
  - < 200M → 3%
  - 200-500M → 4%
  - > 500M → 5%
- **Kontekst:** [26:45–27:54]
- **Texnik:** `KpiRule` Prisma model (companyId, minAmount, maxAmount, percentage).

#### EDIT-023 — KPI summasi + bonus summasi
- **Talab:**
  - **KPI summasi (fiks):** foiz × umumiy tushirgan summa
  - **Bonus summasi:** boshqacha hisoblanadi (devolvash)
  - **Boshlang'ich holatda:** ko'rinishi kerak
- **Talab 2:** Agar finans ulanmagan bo'lsa, Sheets (Google Sheets) bilan integratsiya — danniylarni tortish (data sync).
- **Talab 3:** Sotuvchiga qaysi raqamlar ko'rinishini sozlash. Admin'da hamma raqam ko'rinadi.
- **Kontekst:** [27:54–28:49]
- **Texnik:** `FeaturePermission` modelidan foydalanish — sotuvchi rolida KPI summa ko'rinmas, bonus ko'rinmas.

#### EDIT-024 — KPI plan: summa bo'yicha (sotuv soni emas)
- **Talab:** Plan **sotuv soni emas, summasi bo'yicha** qo'yiladi.
- **Misol:** "245 mln sotgan bo'lsa ham, 490 mln qilib ko'ring (50% progress)"
- **Vizual:** Progress bar — "8/16 reyti" yoki "50% degan narsani mamrat egda ko'rsatadi"
- **Kontekst:** [38:30–39:36]

---

### 2.6. VORONKA / LIDLAR BAZASI

#### EDIT-025 — Voronka — lid manbasi bo'yicha alohida hujjat
- **Talab:** "Voronka" → lit manbasidan olish (alohida tab/hujjat).
- **Misol:** "Zapravkasidan ketadigan litlar — necha yil tushyapti, necha kam, sotilgan/sotilmagani"
- **Talab 2:** Lid manbasini ololasimi → eski baza ham "voronka" deb hisoblansin, chiqarib bersin.
- **Kontekst:** [31:31–32:19]
- **Texnik:** `frontend/src/pages/voronka/` yangi tab — "Lid Manbasi" view.

#### EDIT-026 — Voronka filter va potok'larda ishlash
- **Talab:** Sotuvchi boshqa potokda (40, 50-potok) ham ishlashi mumkin → filter preset'lar saqlanadi.
- **Kontekst:** [39:36–40:23]

#### EDIT-027 — Dashboard'da soat ko'rsatkichi
- **Talab:** Dashboard'da har sotuvchi uchun: "Soat nechchida keldi/ketyapti" to'la ko'rsatiladi.
- **Bug:** Hozir kiritilmagan, ish vaqti ko'rinmayapti dashboard'da.
- **Kontekst:** [32:19–32:37]

#### EDIT-028 — Lid yo'qotish nuqtalari (followup tracker)
- **Talab:** Har voronka etapida nechta lid yo'qoldi — 28-aprel'da 256 lost, qaysi etapda eng ko'p?
- **Talab 2:** "Ishlanayotgan 1353" lidlar uchun **followup tracker** — kim qachon qayta qo'ng'iroq qilishi kerak.
- **Texnik:** `followup-tracker.ts` mavjud — kengaytirish.

---

### 2.7. LID QIDIRUV (Audio Search)

#### EDIT-029 — Telefon raqami bo'yicha lid topish
- **Talab:** Hamma audiolardan aniq mijozni qidirib topish.
- **Mexanizm:** Telefon raqami (masalan +998885588...) — natijada shu raqamdan kelgan **barcha aloqalar** ko'rsatiladi.
- **Kontekst:** [33:38–34:11]
- **Texnik:** `conversation-search.ts` mavjud — telefon raqami indekslash.

#### EDIT-030 — Tabiiy tilda qidiruv (kalit so'z)
- **Talab:**
  - Mijoz ismi: "Madina Abdullaeva"
  - Kurs nomi: "Yangi hayot onlayn kursi"
  - Viloyat: "Navoiy"
  - Mijoz iborasi: "hech qiziqish yo'qligini bildirdi"
- **Kontekst:** [33:38–37:35]

#### EDIT-031 — Profil-bazaviy chalkashlik (bug)
- **Bug:** Nurgul akkauntida boshqa sotuvchi gaplashganday ko'rinadi — profil bir menejerga bog'lab qo'yilgan, lekin boshqa menejer suhbatlashdi.
- **Talab:** Profil → menejer bog'lash aniqligini tekshirish. Agar boshqa menejer suhbat o'tkazgan bo'lsa, lid o'sha menejerga biriktirilsin yoki suhbat aloqasini ko'rsatish.
- **Talab 2:** Profil autentifikatsiyasini mustahkamlash (telefondan login, 2FA).
- **Kontekst:** [36:28–37:01]

#### EDIT-032 — Cross-potok lid (oldingi potok → keyingi potok)
- **Holat:** Lid bir potokda kelyapti, boshqa potokda boshqa sotuvchi ishlayapti.
- **Talab:** Lid resultantlari — eski tarixni (eski sotuvchining audit ma'lumotini) ko'rsatish + alohida profil sahifasi.
- **Talab 2:** Madina Abdullaeva misol — akkaunti ko'chirilsa ma'lumot yo'qolmasin (data retention).
- **Kontekst:** [51:15–52:00]
- **Texnik:** `Lead.assignmentHistory` JSON field — qaysi sotuvchi qachon ishlatgan.

---

### 2.8. AWARDS / PLAYLISTS / EXAM

#### EDIT-033 — Smart Playlists (haftalik nominatsiyalar)
- **Talab:** Avtomat playlist'lar:
  - "Eng yaxshi gaplash"
  - "Issiqliklar bilan eng yaxshi suhbat"
  - "O'ylab ko'raman" e'tirozlar bilan eng yaxshi
  - "Ochiq yakunlangan" eng yaxshi
  - **Bu hafta yutilgan / yo'qotilgan**
  - **Eng yaxshi sotuvchi** (haftalik) — 28.04'da Setora playlist'da 1-o'rin lekin 0 to'liq sotuv → playlist mantiq tekshirish kerak
  - **Eng yaqin avliyo** (eng zaif sotuvchi bu hafta)
- **Kontekst:** [41:24–42:10]
- **Texnik:** `smart-playlists.ts` mavjud — kengaytirish.

#### EDIT-034 — Awards (haftalik medallar)
- **Talab:** Hafta oxirida ovoz beriladigan medal (Voice Award).
- **Kontekst:** [41:39]

#### EDIT-035 — Imtihon / Trening (Test sotuvchi)
- **Talab:** "Test sotuvchi" qo'shish — yangi sotuvchini ishga olishdan oldin trening uchun.
- **Eslatma:** "Bunaqa sotuvchi yo'q-ku, biz kursaklarga (training mode) kiramiz"
- **Kontekst:** [47:13–48:05]

#### EDIT-036 — Imtihon boshqaruvi / chatishlar
- **Talab:** "Imtihon boshqaruvi chatishlar" — imtihon o'tkazish (audio yozish + audit).
- **Eslatma:** Mijozlar aniq qaror qabul qilishdan oldin o'ylab ko'rish / maslahatlash → narx e'lon qilingandan keyin 5 suhbatdan o'zilar (drop) → qayta qo'ng'iroq va'dasi (callback follow-up tracking).
- **Kontekst:** [46:13–47:13]
- **Texnik:** `voice-exam` mavjud — kengaytirish.

#### EDIT-037 — Knowledge Base / Darsliklar
- **Holat:** Darsliklar yo'q.
- **Talab:** Sotuvchi bankga borishidan oldin o'qib chiqadi.
- **Mavzular:** Moliyaviy ma'lumot, sud kassi, kurs tafsiloti.
- **Talab 2:** Claude bilan tahlil — audit xulosalarini Knowledge base'ga saqlash.
- **Kontekst:** [48:05–49:53]
- **Texnik:** `knowledge` page mavjud — kengaytirish.

---

### 2.9. ONLAYN KURS / KONSULTANT MODULI

#### EDIT-038 — Onlayn kursant tarif sozlash
- **Holat:** "Konsultant tarifi" — yangi tarif tizimi joriy etish kerak.
- **Misol:** "Anvarga chiqar ekanda, tarifni o'rnatamiz" — yangi kanal/tarif tizimi.
- **Misol narxi:** 2,200,000 so'm, lekin bugun ro'yxatdan o'tsangiz bepul (chegirma logikasi).
- **Talab:** "3 oy ichidan boshlab danniy yechish" — kurs trayektoriyasi.
- **Talab 2:** "100% chiqadi balki to'lov miqdori — qolgan foizini 2% yetmayapti" — to'lov balansi ko'rsatkichi.
- **Talab 3:** SMS yetib boradimi? — SMS notification status.
- **Kontekst:** [42:35–45:21]

#### EDIT-039 — Mijoz manzil va ofis (geo)
- **Talab:** Mijoz Toshkent / Samarqand / Navoiy — qaysi viloyatda ekanligi → "Ofisimiz Toshkentda" yoki onlayn taklif.
- **Kontekst:** [44:02–44:34]

---

### 2.10. ACCOUNT / RUXSAT / SECURITY

#### EDIT-040 — Manager soft-delete (faol/nofaol)
- **Holat:** "Faol bo'lmagan menejer" — deaktivatsiya qilingan.
- **Talab:** "Mandan ketadigan bo'lsa, faol o'chirib qo'yma, tamomdir" — soft delete (`active=false`), ma'lumot/audio saqlanadi.
- **Kontekst:** [50:42–50:57]
- **Texnik:** `Manager.active` Boolean + hard delete'ni o'chirish.

#### EDIT-041 — Menejer akkaunti — AmoCRM bog'lanish
- **Talab:** "Bu menejer akkaunti anonserenga ulanganmi?" — har menejer AmoCRM akkauntiga bog'lanish status.
- **Kontekst:** [50:57–51:15]
- **Texnik:** `AmoCredential.managerId` field — ulanganlar/ulanmaganlar list.

#### EDIT-042 — Kirish parol (2-factor)
- **Talab:** "2 ta parol qo'yib qo'yasiz — shu parolning o'ziga borasiz progaga kirish uchun" — 2-factor authentication.
- **Talab 2:** "Kirish huquqlari, o'z pasportini ko'rish mumkin" — ruxsatlar.
- **Talab 3:** "Jamoada shu kun daromadni boshqarish mumkin" — jamoa darajasidagi daromad ko'rishi.
- **Kontekst:** [50:32–50:42]

---

### 2.11. SUHBAT XULOSA / "ENG YAXSHI" QIDIRUV

#### EDIT-043 — Audio'da suhbat xulosasi alohida ko'rinadi
- **Talab:** Hammasining o'zida o'sha suhbat xulosasini ko'rib turish (har audio uchun).
- **Kontekst:** [51:15–51:27]

#### EDIT-044 — Avliyo (eng yaxshi audio) qidiruv
- **Talab:** "Avliyoni qanaqa qidirib topish mumkin" — eng yaxshi audiolarni qidiruv mexanizmi.
- **Filter:** Matn (so'z), telefon raqami, sotuvchi bo'yicha.
- **Kontekst:** [33:38–34:11]

---

## 3. PRIORITET (oddiy → muhim)

### 🔴 KRITIK (1-hafta)
1. **EDIT-006/007/009** — Telegram bot avtomat hisobotlar (qo'lda yuborish to'xtaydi).
2. **EDIT-002** — Filter potok bo'yicha bug'ni tuzatish (raqamlar farq qilyapti).
3. **EDIT-019** — Audit kategoriya vaznlari bug'i (Kamoliddin 60% misoli).
4. **EDIT-040** — Menejer soft-delete (ma'lumot yo'qolmasin).
5. **EDIT-008** — Auditi avtomat rasm bot (qayta yoqish).

### 🟡 MUHIM (2-3 hafta)
6. **EDIT-001/003** — Dashboard 2-darajali tuzilma + sotuv tsikli.
7. **EDIT-010/011/012/013** — Kunlik kontrol modul (ish vaqti, call duration, kunlik summa, vizual).
8. **EDIT-015/016/017/018** — Audit etap tartibi + 65/35 vizual + radar chart + 8-etap.
9. **EDIT-022/023/024** — KPI moduli (logika, summa, plan).
10. **EDIT-029/030/031** — Lid qidiruv + profil chalkashlik.

### 🟢 KEYINGI (1 oy+)
11. **EDIT-004/005** — Sifatli lid logikasi + manba filter + saqlanadigan preset'lar.
12. **EDIT-020/021** — Yo'qotish nuqtalari + Audit templates.
13. **EDIT-025/026/027/028** — Voronka kengaytirish + jarima + followup tracker.
14. **EDIT-032** — Cross-potok lid (akkaunt ko'chirish).
15. **EDIT-033/034/035/036/037** — Awards + Playlists + Test sotuvchi + Imtihon + Knowledge.
16. **EDIT-038/039** — Onlayn kursant tarif + geo.
17. **EDIT-041/042** — AmoCRM bog'lanish + 2-factor.
18. **EDIT-043/044** — Suhbat xulosa + avliyo qidiruv.

---

## 4. SPRINT ROADMAP (6 hafta to'liq implementatsiya)

### Sprint 1 (1 hafta) — Telegram bot + Filter bug fix
**Maqsad:** Mijoz qo'lda screenshot tashlashni to'xtatadi, raqam bug'lari tuzatiladi.
- EDIT-006, EDIT-007, EDIT-008, EDIT-009 — Telegram bot avtomat hisobotlar
- EDIT-002 — Filter potok bug'ni tuzatish
- EDIT-019 — Audit kategoriya vaznlari bug'i
- EDIT-040 — Menejer soft-delete

**Backend o'zgarishlar:** `scheduler.ts` — `screenshot-daily-report` cron, Puppeteer screenshot. `Manager.active` migration.

### Sprint 2 (1 hafta) — Dashboard + KUNLIK KONTROL
**Maqsad:** Dashboard 2-darajali bo'ladi, ish vaqti tizim ichida.
- EDIT-001 — Dashboard 2-darajali tuzilma
- EDIT-003 — Sotuv tsikli
- EDIT-010, EDIT-011, EDIT-012, EDIT-013 — Kunlik kontrol (ish vaqti, calls, kunlik summa)
- EDIT-014 — Jarima logikasi

**Backend:** `WorkSession`, `JarimaRule` Prisma modellari + migrations.

### Sprint 3 (1 hafta) — Audit + Radar Chart + 7 etap
**Maqsad:** Audit baholash to'liq qayta tuzatiladi.
- EDIT-015 — 7 etap (8-ostona)
- EDIT-016 — 65/35 layout
- EDIT-017 — Radar chart
- EDIT-018 — Ostona etap qo'shish
- EDIT-020 — Yo'qotish nuqtalari
- EDIT-021 — Audit templates

**Backend:** `CriteriaCategory.weight`, `AuditTemplate` modellari.

### Sprint 4 (1 hafta) — KPI + Filter Presets
**Maqsad:** KPI tizimi va saqlanadigan filterlar.
- EDIT-022, EDIT-023, EDIT-024 — KPI logikasi + summa + plan
- EDIT-005 — Manba filter + self-filter
- EDIT-027 — Dashboard'da soat ko'rsatkichi

**Backend:** `KpiRule`, `FilterPreset` modellari.

### Sprint 5 (1 hafta) — Search + Profil + Playlists
**Maqsad:** Audio qidiruv va playlist'lar.
- EDIT-029, EDIT-030 — Audio search (telefon, ism, ibora)
- EDIT-031 — Profil bog'lash bug
- EDIT-033, EDIT-034 — Smart playlists + Awards

**Backend:** `conversation-search.ts` kengaytirish.

### Sprint 6 (1 hafta) — Voronka + Knowledge + Permissions
**Maqsad:** Qolgan modullar — voronka, darsliklar, security.
- EDIT-025, EDIT-026, EDIT-028 — Voronka + followup tracker
- EDIT-032 — Cross-potok lid
- EDIT-035, EDIT-036, EDIT-037 — Imtihon + Knowledge
- EDIT-038, EDIT-039 — Tarif + geo
- EDIT-041, EDIT-042 — AmoCRM bog'lanish + 2FA
- EDIT-043, EDIT-044 — Suhbat xulosa + avliyo qidiruv

**Backend:** `Lead.assignmentHistory`, `AuditTemplate`, knowledge base CRUD.

---

## 5. SOTUV JAMOASI HOLATI (28-aprel datadan)

### 5.1. Top performer
- **Jahongir Norboyev — 20.13% konversiya, 154 lidlik, 31 to'liq, 22 qisman.** Eng yuqori sifat.
  - **Action:** `top-performer.ts` orqali playbook generate qilish, boshqalarga benchmark.

### 5.2. Past konversiyali menejerlar (treyning kerak)
- **Madina Abdualiyeva: 7.44%** (309 lid, 23 to'liq) — eng past konversiya. Suhbat sifati audit kerak.
- **Setora Sodiqjonova: 8.03%** (386 lid, 31 to'liq) — yana past, **28-aprel kunida 0 ta sotuv**. Alohida coaching kerak.
- **Nozima O'tkurova: 9.89%** (435 lid — eng ko'p lid, lekin past konversiya).

### 5.3. Call duration alarmlari (TOTAL AVG dan)
- **Kamola Xodjayeva** — o'rtacha call duration **27:45** (qizil — past). Gaplashuv vaqti yetarli emas.
- **Hilola Asadova** — **29:36** (qizil). Shu sabab konversiya pasayyapti.

### 5.4. 28-aprel kuni kritik holat
- **Setora Sodiqjonova:** 0 to'liq sotuv, 30 ta qo'ng'iroq, 1:01:00 jami call. → Audit darhol kerak: nima uchun yopilmagan?
- **K.Xodjayeva:** 1 ta to'liq sotuv, lekin 1:50:00 call duration tushgan kunda — yaxshi. TOTAL AVG (27:45) past — coaching foydali.

### 5.5. Sotuvchi-darajali audit Tavsiyalar

| Menejer | Konversiya | Asosiy muammo | Yechim |
|---|---|---|---|
| Jahongir 🏆 | 20.13% | Yo'q | Playbook manbasi |
| K.Xodjayeva | 16.20% | Call duration past | E'tiroz texnikasi training |
| Fazilat | 14.91% | – | Holicha davom etsin |
| Hilola | 14.52% | Call duration past | Aktiv tinglash training |
| K.Gulmatova | 12.89% | Lid juda ko'p (419) | Filter — prioritet lidlar |
| Nozima | 9.89% | Eng ko'p lid (435), past konversiya | Lid kvalifikatsiyasi |
| Setora ⚠️ | 8.03% | 28-Apr 0 sotuv | Darhol coaching |
| Madina ⚠️ | 7.44% | Eng past konversiya | E'tiroz + Taqdimot training |

---

## 6. TEXNIK ESLATMA — STT VA INTEGRATSIYA

### 6.1. STT sifati
Yandex deferred STT v2 (longRunningRecognize) 52-min audio uchun 246 sekundda ishladi (4454 so'z, 172 jumla). Lekin:
- **Aniqlik:** ~60-70% (o'zbek-rus aralash, fonda boshqa ovozlar shovqin chiqaradi).
- **Adashtirilgan so'zlar:** "vichat olamiz" (qaytarib olamiz?), "Mayklm tizimi qiroli soch" (soft-delete?), "z z z z..." (silence noise).
- **Live qo'ng'iroq segmentlari** [13:25], [20:33], [28:49-30:03] — Turk/Italyan/Inglizcha so'zlar kelib chiqqan (STT mishearings).
- **Tavsiya:** Kritik EDITlarni mijoz bilan og'zaki tasdiqlash — ayniqsa EDIT-018 (8-etap), EDIT-024 (plan summasi), EDIT-032 (cross-potok lid), 28-April Sitora byudjet raqami.

### 6.2. STT taqqoslash (kelajak uchun)
| Provider | Aniqlik | Narx | Joriy ishlatish |
|---|---|---|---|
| Yandex deferred v2 | ~60-70% | Arzon (~$0.5/soat) | Batch (call analytics) ✓ |
| Gemini STT + diarization | ~85-90% | O'rta | Live (exam, trainer) ✓ |
| Yandex streaming v3 | ~70-75% | Qimmat (4x deferred) | Hozir yoq | 

### 6.3. Backend kengaytirish — yangi modellar
```prisma
// Sprint 2
model WorkSession {
  id           String   @id @default(cuid())
  managerId    String
  checkIn      DateTime
  checkOut     DateTime?
  totalMinutes Int?
  manager      Manager  @relation(fields: [managerId], references: [id])
}

model JarimaRule {
  id                String @id @default(cuid())
  companyId         String
  delayThresholdMin Int
  ratePerMin        Int
  company           Company @relation(fields: [companyId], references: [id])
}

// Sprint 4
model KpiRule {
  id         String @id @default(cuid())
  companyId  String
  minAmount  BigInt
  maxAmount  BigInt?
  percentage Float
  company    Company @relation(fields: [companyId], references: [id])
}

model FilterPreset {
  id         String @id @default(cuid())
  userId     String
  name       String
  criteria   Json
}

// Sprint 3
model AuditTemplate {
  id         String @id @default(cuid())
  companyId  String
  name       String
  criteria   Json
  weights    Json   // category -> weight%
}
```

### 6.4. Frontend kengaytirish — yangi sahifalar
- `frontend/src/pages/work-control/` — KUNLIK KONTROL sahifasi (Sprint 2)
- `frontend/src/pages/kpi/` — KPI dashboard (Sprint 4)
- `frontend/src/components/RadarChart.tsx` — Audit radar (Sprint 3)
- `frontend/src/components/FilterPresets.tsx` — Saqlanadigan filter (Sprint 4)

---

## 7. UMUMIY XULOSA

**Yig'ilish mavzusi:** Dashboard'ni mijozning real iste'mol qatoriga moslashtirish. Asosiy uchta yo'nalish:

1. **Hisobot avtomatlashtirish** — Telegram botda har kun 20:10 da avtomat ko'rsatkichlar (umumiy + per-sotuvchi + audit + 9-kunlik trend). **Eng tez impact**, qo'lda screenshot tashlash to'xtaydi.

2. **Audit baholash mexanizmi qayta sozlash** — 7 etap (8-ostonali), vizual 65/35 + radar chart, kategoriya vaznlari (Sapronova metodikasi). Hozir konversiya hisobi bug'lar bilan.

3. **KPI moduli yangidan qurish** — summa bo'yicha plan, bosqichli foizlar, bonus summasi, Sheets bilan integratsiya. Sotuvchi/admin uchun alohida ko'rinishlar.

**Ikkilamchi:** voronka kengaytirish (manba bo'yicha), lid qidiruv (telefon, cross-potok), menejer soft-delete, parol himoya, awards moduli, knowledge base.

**28-aprel datadan kuzatuvlar:**
- Jamoaning **umumiy konversiyasi 13%** — Jahongir 20% bilan etalon, Madina/Setora 7-8% bilan kritik.
- **28-aprel kuni Setora 0 to'liq sotuv** — kunlik kontrol moduli aniq shu holatlarni topishi va alarm bersi kerak.
- **K.Gulmatova 3 ta sotuv** (eng ko'p), **Nozima 3 ta** — playlist'da eng yaxshi sotuvchi bu ikkisi (Setora playlist 1-o'rni audit logikasi tekshirish kerak).
- **TOTAL AVG call duration alarmlari** — K.Xodjayeva 27:45 va Hilola 29:36 past → coaching prioritet.

**Implementatsiya:** ~6 hafta, 6 sprint. Birinchi haftadan keyin qo'lda screenshot to'xtaydi, oxirgi haftada to'liq tizim ishga tushadi.

---

## 8. VERSIYALAR TARIXI

- **v1.0** (`docs/video-edits-plan.md`) — 36 EDIT-ID, per-edit Holat/Talab/Kontekst format.
- **v1.0-meeting** (`meeting-2026-05-04-plan.md`) — P0-P11 strategic grouping, sprint roadmap, audit vaznlari.
- **v2.0** (bu fayl) — Birlashtirilgan: 44 EDIT-ID + sprint roadmap + audit vaznlari (P0-P11 nomlash → EDIT-IDlar bilan moslangan) + data tuzatishlari (Gulmatova 3 ta, Hilola 1 ta) + texnik Prisma model takliflari.
