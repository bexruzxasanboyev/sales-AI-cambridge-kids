# SalesAI | AmoCRM | Osiyo Ismoilova - To'liq Texnik Topshiriq (TZ) va Tahlil
*(Asos: 28.04-04.05 Video yozuvlari va matnlari)*

Ushbu hujjat mijozning (Osiyo Ismoilova/Sotuv bo'limi rahbari) e'tirozlari, muammolari va talablari asosida shakllantirilgan **to'liq, chuqur va aniq texnik topshiriq (TZ)** hisoblanadi. Unda har bir muammo, uning sababi, va tizimda (Backend/Frontend) qayerda va qanday qilinishi batafsil tushuntirilgan.

---

## 1. Asosiy Dashboard va Sotuv Konversiyalari (00:04 - 01:43)

### 🚨 Muammo:
Hozirgi vaqtda "Umumiy Sotuv" va "O'rtacha Chek" hisoboti noto'g'ri ko'rsatyapti. Mijoz to'liq to'lov qilmagan bo'lsa ham (masalan, 200 ming zaklad tashlagan yoki "qisman to'lov" qilgan) tizim uni umumiy sotuvga qo'shib, o'rtacha chekni buzib yuboryapti (masalan, chek 774 ming bo'lishi kerak bo'lsa, 566 ming ko'rsatyapti).
Shuningdek, "Umumiy konversiya" dan tashqari, "Sifatli konversiya" (ya'ni sifatli lidlarning to'lovga aylanishi) yo'q.

### 💡 Yechim:
- **"Umumiy Sotuv" mantig'ini o'zgartirish:** Sotuv summasiga FAQAT AmoCRM dagi **"Chek tekshirildi"** (yoki "To'liq to'lov") bosqichidagi pullarni olish kerak. Qisman to'lovlar alohida blokda ko'rsatilishi kerak.
- **Sifatli Lids bloki:** "Umumiy Lids → Umumiy Konversiya → Umumiy Sotuv" uchligi ostiga aynan shunday "Sifatli Lids → Sifatli Konversiya → To'liq To'lov" uchligini qo'shish kerak.

### 🛠 Texnik qadamlar:
- **Backend:** `src/controllers/dashboard.controller.ts` yoki `src/services/dashboard.ts` da `getDashboardStats` kabi funksiyalarda AmoCRM pipeline stage lari bo'yicha filter qo'shish. `Lead` yoki `SalesLead` modelida `pipelineStage` ni tekshirib, faqat `SUCCESS` yoki `FULL_PAYMENT` (Chek tekshirildi) statusidagilarni `totalSales` ga qo'shish.
- **Frontend:** `src/pages/dashboard/` ichidagi hisobot komponentlarida qisman to'lovni alohida `div` da chiqarish va "Sifatli Konversiya" uchun yangi UI kartalar qo'shish.

---

## 2. Filtrlar: Manba (UTM) va Potok (Oqim) (04:36 - 05:00)

### 🚨 Muammo:
Admin panelda lidlarni filtrlash qiyin. Mijoz 40-potokni yoki lid qayerdan kelganini (Manba/Tag) filtrlash uchun "5 marta qaytadan filtr qilyapti", chunki sahifa yangilanganda filtrlar uchib ketyapti.

### 💡 Yechim:
- Lid manbasini (Instagram, Telegram, Tarket) va Potokni (masalan, "50-potok") alohida filtr knopkalariga ajratish.
- Filtrlarni URL parametrlarida (query string) saqlash, shunda sahifa yangilanganda filtr uchib ketmaydi.

### 🛠 Texnik qadamlar:
- **Frontend:** `src/pages/leads/` yoki qidiruv sahifalarida `react-router-dom` ning `useSearchParams` hook-idan foydalanib filtrlarni URL da saqlash.
- **Backend:** `src/controllers/leads.controller.ts` ga `source` (Manba) va `potok` bo'yicha qidiruv parametrlarini qabul qilish va Prisma `where` obyektiga qo'shish (`tags` yoki maxsus custom field orqali).

---

## 3. Sotuvchilar faolligi: Tabel, KPI va Oylik Maosh (08:30 - 11:46, 26:45 - 28:06)

### 🚨 Muammo:
Sotuvchilar qancha ishlagani, nechta odam bilan qancha minut gaplashgani aniq emas. Oylik hisoblash tizimi (Asosiy oylik + KPI + Bonuslar) sotuvchiga ko'rinmayapti. KPI lar tushirgan summa foiziga qarab hisoblanishi kerak (masalan, jami summadan 4%). Sotuvchi qancha olgan va qancha qolgani (qoldiq) ko'rinishi kerak.

### 💡 Yechim:
- **Tabel:** Sotuvchi ishga kelgan va ketgan vaqtini kiritishi bilan ishlagan soatlari (masalan, 09:30-18:00 = 8.5 soat) avtomat hisoblanishi.
- **KPI va Oylik Dashboard:** Sotuvchining profilida "Sening oyliging: Fiksa + KPI (jami savdoning 4% i) + Bonus = Jami". "Berilgan: X, Qoldiq: Y" ko'rinishida chiqarish. Ovozli qo'ng'iroqlar statistikasi (kunlik odam soni va gaplashilgan minutlar).

### 🛠 Texnik qadamlar:
- **DB (Prisma):** `schema.prisma` ga `ManagerAttendance` modeli (kelish, ketish, ishlagan vaqti, jarimalar) hamda `ManagerSalary` (fiksa, kpiPercent, kpiSum, bonus, paid, remaining) modellarini qo'shish yoki mavjud `Manager` modelini kengaytirish.
- **Backend:** `src/controllers/managers.controller.ts` yoki yangi `attendance.controller.ts` yaratish. Oylik hisoblash mantig'ini (kunlik savdo * 4%) yozish.
- **Frontend:** `src/pages/managers/ManagerDetail.tsx` yoki `src/pages/profile/` sahifalarida maosh hisobotini vizual ko'rsatish. Hamma ma'lumotlar sotuvchiga emas, faqat unga tegishlilari ko'rinishi kerak (Admin/ROP uchun to'liq ko'rinadi).

---

## 4. Akkauntlarning chalkashishi (Bitta profil - bir nechta odam) (36:28 - 37:35, 51:39)

### 🚨 Muammo:
"Nurgul" ismli bitta AmoCRM akkauntidan bir necha menejerlar galma-gal yoki birga foydalanishyapti. Natijada audio tahlili (STT) kim haqiqatda gaplashganini bilmayapti va natijalarni "Nurgul"ga yozyapti. Xodim ishdan ketsa yoki o'zgarsa, STT baholari aralashib ketadi.

### 💡 Yechim:
- Tizimda audio fayl kim tomonidan yozilganligini **AmoCRM akkauntiga emas, balki aynan o'sha kungi navbatchiga yoki alohida SalesAI profiliga** bog'lash kerak. Yoki ovoz biometriyasi/teglar yordamida ajratish kerak. Vaqtinchalik yechim: Audio yuklanayotganda/tahlil qilinayotganda haqiqiy gapirgan odamni tanlash/tahrirlash imkoniyatini berish.

### 🛠 Texnik qadamlar:
- **Backend/DB:** `AudioFile` yoki `Analysis` modelida `amoUserId` dan tashqari `actualManagerId` (haqiqiy gaplashgan xodim) maydonini kiritish.
- **Frontend:** Audit ekranida "Ushbu qo'ng'iroqni haqiqatda amalga oshirgan menejer"ni tanlash uchun dropdown (select) qo'shish, agar Amo nomi bilan farq qilsa, qo'lda to'g'irlash imkonini berish.

---

## 5. Audit va Baholash Mezonlari (14:23 - 19:03, 24:22)

### 🚨 Muammo:
Hozirgi AI tahlil (Audit) mijozni ko'r-ko'rona baholayapti. Talab qilinayotgan aniq qadamlar:
1. Salomlashish, korxona/o'z nomini aytish (80-100% to'g'ri bo'lsa srazu baho berish).
2. "Suhbat uchun vaqtiz bormi?" deb so'rash.
3. Mijozning ehtiyojini va muammosini aniqlash (15%).
4. Aktiv tinglash (15%).
5. Taqdimot va Afzalliklarni (raqobatchilardan) aytish (15%).
6. Bosim / Qaror qabul qilishga undash (Urgency). Tahlil ohirida shunchaki xayrlashilgani uchun tushib qolmasligi, aynan tezroq to'lov qilishga undovchi so'zlar bo'lishi tekshirilishi shart.

Shuningdek, UI da 65% oyna boshqa narsani, 35% oyna poezd vagonlari kabi ketma-ket bosqichlarni ko'rsatib turishi kerak.

### 💡 Yechim va Texnik qadamlar:
- **AI Promptlar (Backend):** `src/agents/layer2-quality/` yoki analiz promptlarida (Claude/Gemini) aynan shu 7-8 ta qadamni izlashni va 100 ballik (15% dan bo'lingan) sistema asosida baholashni qat'iy kiritish. *Ehtiyoj aniqlash* va *Urgency (Bosim)* ga katta urg'u berish.
- **UI/UX (Frontend):** `src/pages/audit/` sahifasini CSS Grid yoki Flexbox yordamida ikkiga bo'lish (`w-[65%]` va `w-[35%]`). 35% li o'ng tomonda Vertikal Stepper (Poezd ko'rinishida) qo'shib, har bir etapdan (Salomlashish -> Ehtiyoj -> Taqdimot -> E'tiroz -> Yopish) yashil/qizil (galochka) o'tganligini real-time ko'rsatish. Yo'qotish nuqtalari (tochki rosta) degan xulosa blokini qo'shish.

---

## 6. Avtomatik Telegram Hisobotlar (Skrinshotlar) (06:58 - 08:30, 46:31)

### 🚨 Muammo:
Mijoz rahbariga (va guruhga) hisobotlar vaqtida, chiroyli va formatlangan holda yetib bormayapti. Bot hozirda uzun AI xulosasini tashlayapti, lekin unga faqat aniq raqamlar va Dashboard'ning skrinshoti kerak (Kechqurun soat 20:10 larda).

### 💡 Yechim va Texnik qadamlar:
- **Backend (Scheduler):** `src/services/scheduler.ts` da yangi cron job yaratish (masalan `10 20 * * *` da ishlaydigan).
- Ushbu cron job ikkita ishni qiladi:
  1. Kunlik umumiy lidlar, to'liq to'lov, ish vaqti kabi qisqa statistikani yig'ib, chiroyli Markdown formatida yasaydi.
  2. *Skrinshot uchun:* `puppeteer` orqali tizimning backend qismida Chrome-ni ochib, Dashboard sahifasiga kirib (yoki API dan olingan ma'lumotlarni server-side render qilib) rasmga tushiradi va Telegram Bot API orqali guruhga rasmni va qisqa xulosani yuboradi.

---

## UMUMIY XULOSA
Loyiha asosan **Hisobotlarning aniqligi (To'liq to'lov vs Qisman to'lov), Sotuvchilar faolligini nazorat qilish (Ish vaqti, KPI), AI Baholash tizimini O'zbek bozoriga moslash (qattiqroq mezonlar va bosim/urgency talabi)** va **Telegram bot orqali avtomatlashtirilgan kundalik nazorat** ga muhtoj. 

Barcha muammolar tizimli xarakterga ega va ma'lumotlar bazasi modellarini ozroq kengaytirish, filtrlarni qat'iylashtirish hamda UI/UX qismida hisobotlarni tushunarliroq bloklarga ajratishni talab qiladi.

## 7. O'qish (Pley-listlar) va Qidiruv (41:39 - 42:10, 33:38 - 33:59)

### 🚨 Muammo:
Muvaffaqiyatli va muvaffaqiyatsiz qo'ng'iroqlarni tahlil qilib, ularni tajriba sifatida o'rganish mexanizmi (Pley-listlar) va aynan kimningdir raqamini yoki suhbatni izlash (Avliyo qidiruvi) mukammal emas. Raqam bo'yicha qidiruv yomon ishlayapti, eng yaxshi/yomon qo'ng'iroqlar avtomatik guruhlanmayapti.

### 💡 Yechim:
- **Pley-listlar:** AI tahlilidan o'tgan "Eng yaxshi e'tiroz yopish", "O'ylab ko'raman e'tiroziga javoblar", "Ochiq qolgan (tugallanmagan) suhbatlar" degan pley-listlar yaratish.
- **Qidiruv:** Telefon raqami va suhbatdosh ismi bo'yicha "Avliyo" (global) qidiruv tizimini takomillashtirish.

### 🛠 Texnik qadamlar:
- **Backend:** `src/controllers/playlists.controller.ts` yoki `smart-playlists.ts` da tahlil natijasidagi taglarga qarab audiolarni turkumlaydigan API yaratish. Qidiruv (`search.controller.ts`) algoritmiga `phoneNumber` va transcript textlaridan izlashni qo'shish.
- **Frontend:** Pley-listlar sahifasini jozibadorroq qilib, har bir kategoriya bo'yicha audiolarni ro'yxatda chiqarish.

