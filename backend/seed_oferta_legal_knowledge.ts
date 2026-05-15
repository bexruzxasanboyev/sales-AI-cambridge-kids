/**
 * One-shot: VisionSchool kompaniyasi LegalKnowledge'ga "Oferta shartlari"ni
 * yuklaydi. Smart-Advokat shu hujjatdan refund/da'vo bandlarini topishi uchun.
 *
 * Ishlatish (prod'da):
 *   cd /var/www/salesai-backend
 *   npx ts-node seed_oferta_legal_knowledge.ts
 */
import 'dotenv/config';
import { prisma } from './src/utils/prisma';

const COMPANY_ID = 'cmnip6jb1000075z6oed7lnlx'; // VisionSchool
const TITLE = 'Ommaviy Oferta — IELTS FLOW 2.0 (D SH SH ZIYO NTM)';
const CATEGORY = 'offer';

const OFERTA_TEXT = `# XIZMAT KO'RSATISH BO'YICHA OMMAVIY OFERTA

"D SH SH ZIYO" Nodavlat ta'lim muassasasi (keyingi o'rinlarda — Ijrochi),
ta'lim xizmatlarini ko'rsatish bo'yicha quyidagi Ommaviy ofertaga aksept
yuborgan har qanday jismoniy shaxslarga (Buyurtmachilarga) mazkur shartnoma
shartlariga binoan ta'lim xizmatlarini ko'rsatish majburiyatini oladi.

## 1. Atamalar
- Ijrochi — ta'lim xizmatlarini ko'rsatuvchi yuridik shaxs.
- Buyurtmachi — Oferta shartlariga rozilik bildirgan jismoniy shaxs.
- Aksept — Oferta shartlariga hech qanday istisnosiz rozilik.
- Kurs — Ijrochi tomonidan ishlab chiqilgan o'quv dasturi.

## 2. Shartnoma predmeti
Ijrochi IELTS FLOW 2.0 onlayn o'quv kursiga qatnashish imkoniyatlarini berish
va Buyurtmachini o'zining metodikasi bo'yicha o'qitish majburiyatini oladi.
Buyurtmachi to'lovni amalga oshirish majburiyatini oladi. Individual
maslahatlar shartnoma predmetiga kirmaydi.

## 3. Shartnoma tuzish va kirishni ta'minlash tartibi
Ushbu Shartnoma O'zR FK 369-modda 2-qismi bo'yicha ommaviy oferta
hisoblanadi. Aksept FK 360-modda asosida — to'lov amalga oshirilishi yoki
bank kredit shartnomasi tuzilishi orqali (FK 370-modda 4-qism) yuz beradi.
FK 366-modda 4 va 5-qismlariga muvofiq Shartnoma oddiy yozma shaklda tuzilgan
deb e'tirof etiladi.

## 4. Tomonlarning huquq va majburiyatlari
4.1. Ijrochining majburiyatlari: xizmatlarni ko'rsatish; o'quvchiga sharoit
yaratish; nazarda tutilgan hollarda to'langan summani qaytarish; shaxsiy
ma'lumotlarni himoyalash.
4.2. Ijrochining huquqlari — Quyidagi hollarda ofertani **bir tomonlama bekor
qilish**:
  - Buyurtmachi tinglovchilar safidan chiqarilganida (Ustavga muvofiq);
  - Buyurtmachi Oferta shartlarini bajarmaganida;
  - Buyurtmachi uzrli sabablarsiz mashg'ulotlarni rad etganida.
**Bunda dars uchun to'lovlar qaytarilmaydi.**
4.3. Ijrochi narxlarni o'zgartirishi mumkin — ammo joriy oyning o'rtasida
yangi narx qo'llanilmaydi.
4.4. Buyurtmachining majburiyatlari: aksept va to'lovdan oldin Oferta va
narx bilan tanishib chiqish; topshiriqlarni vijdonan bajarish; darslarni
qoldirmaslik; o'quv-uslubiy materiallardan nusxa olmaslik.

## 5. Xizmat ko'rsatish tartibi
5.1. Ijrochi 100% oldindan to'lov tushganidan keyin va guruh shakllantirilgach
xizmatlarni boshlaydi.
5.2. Mashg'ulotlar muddati va soni Ijrochi metodikasi bo'yicha belgilanadi.
5.3. **3.2.1-band bajarilmaganida** Buyurtmachi chetlashtiriladi va to'langan
summa keyingi oyga o'tkazilmaydi va qaytarilmaydi.
5.4. Subyektiv qoniqmaslik (kutilgan natijaga mos kelmaslik) **refund uchun
asos emas**.
5.5. Texnik uzilishlar majburiyatlarni buzish sifatida baholanmaydi.

## 6. Shartnomani bekor qilish tartibi (KRITIK BAND — refund keyslarida)
**6.1. Paylater orqali bekor qilish:**
Shartnoma tuzilgan kundan **3 kalendar kun ichida** o'qishdan voz kechish
mumkin. Bunda mijoz shartnoma summasining **20%** komission xizmatlari
uchun to'laydi.

**6.2. UzumNasiya orqali bekor qilish:**
- **3 kalendar kun ichida** — hech qanday summa ushlanmaydi (to'liq qaytariladi).
- **3 kalendar kundan keyin** — shartnoma summasining **20%** komission ushlanadi.

**6.3. Darslarda qatnashgandan keyin bekor qilish:**
Agar mijoz **1–2 ta darsda qatnashib, keyin bekor qilish to'g'risida ariza
bersa**, shartnoma summasining **30%** kompaniyaning komission, servis xizmatlari
(joy berish, jarayonni tashkil qilish) va kompaniyaga yetkazilgan zarar
uchun ushlab qolinadi.

**6.4. 3 kun o'tgach Ijrochi tomonidan bekor qilish:**
Buyurtmachi 3 kundan keyin shartnomani bekor qilishni so'rasa — Ijrochi
shartnomani bekor qilish huquqiga ega, **ammo dars uchun qilingan to'lovlar
qaytarilmaydi.**

## 7. Tomonlarning javobgarligi va nizolarni hal qilish
7.1. O'zR amaldagi qonunchiligiga muvofiq javobgarlik.
7.2. Sudgacha — talabnoma orqali o'zaro muzokara. Talabnomani ko'rib chiqish
muddati 15 (o'n besh) kalendar kun.
7.3. Murosa tuzilmasa — Ijrochi yuridik manzili bo'yicha fuqarolik ishlari
sudida ko'rib chiqiladi.

## 8. Fors-major
Tomonlar oldindan ko'ra olmaydigan va oqilona choralar bilan oldini ola
olmaydigan holatlar — javobgarlikdan ozod qiladi.

## 9. Shaxsiy ma'lumotlardan foydalanish
Buyurtmachining shaxsiy ma'lumotlari uchinchi shaxslarga rozilik bilan
beriladi (qonunda nazarda tutilgan hollar bundan mustasno).

## 10. Intellektual mulk
Barcha o'quv materiallari, metodikalar, kontent — Ijrochining intellektual
mulki. Tarqatish, nusxalash, uchinchi shaxslarga berish qat'iyan man etiladi.

## 11. Alohida shartlar
Aksept yo'llash bilan Buyurtmachi barcha majburiyatlarni o'z zimmasiga oladi.
18 yoshga to'lmaganlar uchun aksept ota-onalari tomonidan yuboriladi.
Ofertaga kiritilgan o'zgarishlar saytga joylashtirilgandan so'ng yuridik
kuchga ega.

## 12. Ijrochining rekvizitlari
"D SH SH ZIYO" NTM
Manzil: Toshkent shahar, Farobiy tor Dutorchi ko'chasi, 9-d-uy.
STIR: 305719452
BANK: Юнусабадский ЦБУ ЧАКБ "Ориент Финанс"
X/R: 2020 8000 2009 1311 8001
MFO: 01071
TEL: +99897 727 37 97

---

# REFUND KEYSLARI UCHUN QO'LLANMA (smart-advokat'ga)

Mijoz refund (qaytar/da'vo) bilan murojaat qilganda, quyidagi tartibda
oferta bandlarini qo'llash kerak:

1. **To'lov turi qanday?** UzumNasiya, Paylater yoki naqd?
2. **Aksept sanasi qachon edi?** (shartnoma tuzilgan sana)
3. **Mijoz qachon murojaat qildi?**
   - 3 kalendar kun ichidami → UzumNasiya'da 0%, Paylater'da 20%.
   - 3 kundan keyinmi → 20% (4.2/6.1/6.2-band).
4. **Mijoz darsda qatnashganmi?**
   - Ha → **30% ushlanadi (6.3-band)** — bu eng katta ushlash.
   - Yo'q → 20% qoladi.
5. **Mijoz oferta majburiyatlarini buzganmi?**
   (4.4-band: dars qoldirish, vazifani bajarmaslik, materialni tarqatish)
   - Ha → 4.2-band bo'yicha bir tomonlama bekor qilish + dars to'lovlari
     qaytmaydi (6.4-band).
6. **Subyektiv qoniqmaslik bormi?** → 5.4-band bo'yicha refund asosi emas.

**Komission hisoblash:** shartnoma summasi × foiz / 100.
Misol: 2 100 000 × 30% = 630 000 ushlanadi → 1 470 000 qaytariladi.
Yoki agar 6.4-band qo'llanilsa: dars uchun to'lovlar = (oylik to'lov × o'tgan oylar) — bu summa qaytmaydi.
`;

async function main() {
  const exists = await prisma.legalKnowledge.findFirst({
    where: { companyId: COMPANY_ID, title: TITLE },
    select: { id: true },
  });
  if (exists) {
    await prisma.legalKnowledge.update({
      where: { id: exists.id },
      data: { content: OFERTA_TEXT, category: CATEGORY },
    });
    console.log('UPDATED:', exists.id);
  } else {
    const created = await prisma.legalKnowledge.create({
      data: {
        companyId: COMPANY_ID,
        title: TITLE,
        category: CATEGORY,
        content: OFERTA_TEXT,
      },
      select: { id: true },
    });
    console.log('CREATED:', created.id);
  }
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
