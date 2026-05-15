"""
SalesAI loyiha prezentatsiyasi — dark tema, 16-agent ekotizimi.
Output: SalesAI-Prezentatsiya.pptx
"""
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR

# ============ COLORS (dark theme) ============
BG_DARK = RGBColor(0x0A, 0x0A, 0x1A)
BG_CARD = RGBColor(0x13, 0x13, 0x1F)
BG_CARD_HI = RGBColor(0x1E, 0x1E, 0x2E)
ACCENT_PURPLE = RGBColor(0x8B, 0x5C, 0xF6)
ACCENT_BLUE = RGBColor(0x3B, 0x5E, 0xF5)
ACCENT_PINK = RGBColor(0xEC, 0x48, 0x99)
ACCENT_CYAN = RGBColor(0x06, 0xB6, 0xD4)
ACCENT_GREEN = RGBColor(0x10, 0xB9, 0x81)
ACCENT_YELLOW = RGBColor(0xF5, 0x9E, 0x0B)
ACCENT_RED = RGBColor(0xEF, 0x44, 0x44)
TEXT_WHITE = RGBColor(0xFF, 0xFF, 0xFF)
TEXT_DIM = RGBColor(0x9C, 0xA3, 0xAF)
TEXT_MUTED = RGBColor(0x6B, 0x72, 0x80)
BORDER = RGBColor(0x2A, 0x2A, 0x3A)

# ============ Layout ============
SLIDE_W = Inches(13.333)
SLIDE_H = Inches(7.5)

prs = Presentation()
prs.slide_width = SLIDE_W
prs.slide_height = SLIDE_H
BLANK = prs.slide_layouts[6]


# ============ Helpers ============
def add_bg(slide, color=BG_DARK):
    shape = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, SLIDE_W, SLIDE_H)
    shape.fill.solid()
    shape.fill.fore_color.rgb = color
    shape.line.fill.background()
    return shape


def add_rect(slide, left, top, width, height, color, line=False):
    shape = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, left, top, width, height)
    shape.fill.solid()
    shape.fill.fore_color.rgb = color
    if line:
        shape.line.color.rgb = BORDER
        shape.line.width = Pt(0.75)
    else:
        shape.line.fill.background()
    return shape


def add_round(slide, left, top, width, height, color, line_color=None):
    shape = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, left, top, width, height)
    shape.adjustments[0] = 0.15
    shape.fill.solid()
    shape.fill.fore_color.rgb = color
    if line_color:
        shape.line.color.rgb = line_color
        shape.line.width = Pt(1.25)
    else:
        shape.line.fill.background()
    return shape


def add_circle(slide, left, top, size, color):
    shape = slide.shapes.add_shape(MSO_SHAPE.OVAL, left, top, size, size)
    shape.fill.solid()
    shape.fill.fore_color.rgb = color
    shape.line.fill.background()
    return shape


def add_text(slide, left, top, width, height, text, size=18, bold=False,
             color=TEXT_WHITE, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP):
    tb = slide.shapes.add_textbox(left, top, width, height)
    tf = tb.text_frame
    tf.margin_left = Emu(0)
    tf.margin_right = Emu(0)
    tf.margin_top = Emu(0)
    tf.margin_bottom = Emu(0)
    tf.vertical_anchor = anchor
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.alignment = align
    run = p.add_run()
    run.text = text
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = color
    run.font.name = "Calibri"
    return tb


def add_lines(slide, left, top, width, lines, size=14, color=TEXT_DIM,
              line_spacing=1.3):
    """Multi-line text block where each 'lines' item is (text, color_override=None, bold=False)."""
    height = Inches(0.4 * len(lines) * line_spacing)
    tb = slide.shapes.add_textbox(left, top, width, height)
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = Emu(0)
    tf.margin_right = Emu(0)
    tf.margin_top = Emu(0)
    tf.margin_bottom = Emu(0)
    for i, item in enumerate(lines):
        if isinstance(item, tuple):
            text = item[0]
            col = item[1] if len(item) > 1 and item[1] else color
            bold = item[2] if len(item) > 2 else False
        else:
            text = item
            col = color
            bold = False
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.line_spacing = line_spacing
        run = p.add_run()
        run.text = text
        run.font.size = Pt(size)
        run.font.color.rgb = col
        run.font.bold = bold
        run.font.name = "Calibri"
    return tb


def add_glow_circle(slide, cx, cy, r, color):
    """Decorative glow — lighter outer + solid inner."""
    outer = add_circle(slide, cx - r * 2, cy - r * 2, r * 4, color)
    outer.fill.transparency = 0
    # rough approx — just a solid dim ring
    return outer


def header_bar(slide, title, subtitle=None):
    # Accent pill (left)
    pill = add_round(slide, Inches(0.6), Inches(0.55), Inches(0.15), Inches(0.45),
                     ACCENT_PURPLE)
    # Title
    add_text(slide, Inches(0.9), Inches(0.45), Inches(12), Inches(0.7),
             title, size=30, bold=True, color=TEXT_WHITE)
    if subtitle:
        add_text(slide, Inches(0.9), Inches(1.05), Inches(12), Inches(0.4),
                 subtitle, size=14, color=TEXT_DIM)
    # Decorative gradient line under header
    for i, col in enumerate([ACCENT_PURPLE, ACCENT_BLUE, ACCENT_CYAN]):
        add_rect(slide, Inches(0.9 + i * 0.7), Inches(1.55), Inches(0.5), Inches(0.04), col)
    # Slide number indicator (top right)
    add_text(slide, Inches(12.2), Inches(0.55), Inches(1.0), Inches(0.4),
             "SalesAI", size=11, color=TEXT_MUTED, align=PP_ALIGN.RIGHT)


def footer(slide, n, total):
    add_text(slide, Inches(0.6), Inches(7.0), Inches(6), Inches(0.3),
             "SalesAI — 16 Agentlik Sotuv Intellekti", size=10, color=TEXT_MUTED)
    add_text(slide, Inches(11.8), Inches(7.0), Inches(1.4), Inches(0.3),
             f"{n:02d} / {total:02d}", size=10, color=TEXT_MUTED, align=PP_ALIGN.RIGHT)


# ============ Slide builders ============

TOTAL = 20


def slide_1_cover():
    s = prs.slides.add_slide(BLANK)
    add_bg(s, BG_DARK)

    # Large glow background circles (decor)
    add_circle(s, Inches(-2), Inches(-1.5), Inches(6), ACCENT_PURPLE)
    s.shapes[-1].fill.transparency = 0  # can't do transparency easily; use dim color
    # Replace with darker purple to look like ambient glow
    dim_glow = add_circle(s, Inches(-1.5), Inches(-1), Inches(5), RGBColor(0x1A, 0x10, 0x33))
    add_circle(s, Inches(10), Inches(5.5), Inches(4), RGBColor(0x0D, 0x18, 0x33))

    # Logo-like square
    add_round(s, Inches(0.8), Inches(0.8), Inches(0.8), Inches(0.8), ACCENT_PURPLE)
    add_text(s, Inches(0.8), Inches(0.85), Inches(0.8), Inches(0.7),
             "S", size=36, bold=True, color=TEXT_WHITE, align=PP_ALIGN.CENTER)

    add_text(s, Inches(1.75), Inches(0.95), Inches(5), Inches(0.5),
             "SalesAI", size=20, bold=True, color=TEXT_WHITE)

    # Main title (massive)
    add_text(s, Inches(0.8), Inches(2.4), Inches(12), Inches(1.2),
             "16 Agentlik Sotuv", size=56, bold=True, color=TEXT_WHITE)
    add_text(s, Inches(0.8), Inches(3.3), Inches(12), Inches(1.2),
             "Intellekti", size=56, bold=True, color=ACCENT_PURPLE)

    # Subtitle
    add_text(s, Inches(0.8), Inches(4.7), Inches(12), Inches(0.5),
             "AI · Vertex AI · Gemini 2.5 Pro · Real-time Call Analytics",
             size=16, color=TEXT_DIM)

    # Bottom meta strip
    add_rect(s, Inches(0.8), Inches(6.6), Inches(12), Inches(0.04), ACCENT_PURPLE)
    add_text(s, Inches(0.8), Inches(6.75), Inches(8), Inches(0.4),
             "VisionSchool · IELTS Course · Production", size=12, color=TEXT_DIM)
    add_text(s, Inches(9.8), Inches(6.75), Inches(3), Inches(0.4),
             "2026", size=12, color=TEXT_MUTED, align=PP_ALIGN.RIGHT)


def slide_2_problem():
    s = prs.slides.add_slide(BLANK)
    add_bg(s)
    header_bar(s, "Muammo", "Nima uchun SalesAI kerak bo'ldi?")

    items = [
        ("Minglab qo'ng'iroq", "Har kuni, lekin hech kim tinglamaydi. Menejerlar xatosini o'zini o'zi ko'rmaydi.", ACCENT_RED),
        ("Subjektiv baholash", "ROP quloqdan eshitgan 2-3 qo'ng'iroq asosida menejerlarga baho qo'yadi.", ACCENT_YELLOW),
        ("Yo'qolgan lidlar", "Sotilmagan lidlar nima uchun sotilmagan? Javob — hech kim bilmaydi.", ACCENT_PINK),
        ("Menejerga feedback yo'q", "Agar bor bo'lsa ham, umumiy: \"yaxshiroq gaplash\". Aniq emas.", ACCENT_PURPLE),
    ]
    top = Inches(2.0)
    for i, (title, desc, color) in enumerate(items):
        y = top + Inches(i * 1.2)
        add_round(s, Inches(0.9), y, Inches(0.12), Inches(0.9), color)
        add_text(s, Inches(1.25), y + Inches(0.1), Inches(12), Inches(0.4),
                 title, size=20, bold=True, color=TEXT_WHITE)
        add_text(s, Inches(1.25), y + Inches(0.5), Inches(11.5), Inches(0.4),
                 desc, size=13, color=TEXT_DIM)

    footer(s, 2, TOTAL)


def slide_3_solution():
    s = prs.slides.add_slide(BLANK)
    add_bg(s)
    header_bar(s, "Yechim", "Bitta agent emas — 16 ta mutaxassis")

    # Big centered message
    add_text(s, Inches(0.8), Inches(2.1), Inches(12), Inches(0.6),
             "Har bir vazifa uchun — alohida AI agent", size=26, bold=True, color=TEXT_WHITE)
    add_text(s, Inches(0.8), Inches(2.7), Inches(12), Inches(0.5),
             "Har biri o'z yo'nalishida chuqur o'qitilgan. Parallel ishlaydi. Bir-biri bilan bog'lanadi.",
             size=14, color=TEXT_DIM)

    # 6 layer boxes
    layers = [
        ("Layer 1", "Ingest", ACCENT_CYAN),
        ("Layer 2", "Quality", ACCENT_BLUE),
        ("Layer 3", "Intelligence", ACCENT_PURPLE),
        ("Layer 4", "Delivery", ACCENT_PINK),
        ("Layer 5", "Advanced", ACCENT_YELLOW),
        ("Layer 6", "Meta", ACCENT_GREEN),
    ]
    box_w = Inches(1.9)
    box_h = Inches(1.2)
    gap = Inches(0.15)
    total_w = box_w * 6 + gap * 5
    start_x = (SLIDE_W - total_w) / 2
    top = Inches(4.0)
    for i, (lbl, name, color) in enumerate(layers):
        x = start_x + (box_w + gap) * i
        add_round(s, x, top, box_w, box_h, BG_CARD, line_color=color)
        add_text(s, x, top + Inches(0.15), box_w, Inches(0.3),
                 lbl, size=11, color=color, align=PP_ALIGN.CENTER, bold=True)
        add_text(s, x, top + Inches(0.5), box_w, Inches(0.4),
                 name, size=18, bold=True, color=TEXT_WHITE, align=PP_ALIGN.CENTER)

    # Bottom stat
    add_text(s, Inches(0.8), Inches(5.8), Inches(12), Inches(0.5),
             "6 bosqich · 16 agent · 21 maydonli to'liq tahlil",
             size=16, color=ACCENT_PURPLE, align=PP_ALIGN.CENTER, bold=True)

    footer(s, 3, TOTAL)


def slide_4_agents_list():
    s = prs.slides.add_slide(BLANK)
    add_bg(s)
    header_bar(s, "16 Agent", "Har biri o'z sohasi ustasi")

    agents = [
        ("Call Analyzer", "21 maydonli qo'ng'iroq tahlili", ACCENT_CYAN),
        ("Validator", "Tahlil sifatini baholaydi", ACCENT_BLUE),
        ("Pattern Miner", "Oltin daqiqalarni topadi", ACCENT_BLUE),
        ("Benchmark", "Jamoa statistikasi", ACCENT_PURPLE),
        ("Strategist", "Haftalik o'sish strategiyasi", ACCENT_PURPLE),
        ("Progress", "Menejer o'sishini kuzatadi", ACCENT_PINK),
        ("Feedback", "Coaching javoblarini o'qitadi", ACCENT_PINK),
        ("Trainer", "Amaliyot — real audio bilan imtihon", ACCENT_PINK),
        ("Rival", "Raqobatchilar tahlili", ACCENT_YELLOW),
        ("Persona", "Mijoz psixologik portreti", ACCENT_YELLOW),
        ("Red Alert", "Risk signalari", ACCENT_RED),
        ("Knowledge Distiller", "Kunlik dars", ACCENT_YELLOW),
        ("Guardian", "Xatolarni topadi va qayta ishlaydi", ACCENT_GREEN),
        ("Batch Scheduler", "Aqlli batch boshqarish", ACCENT_GREEN),
        ("Coach", "AI-maslahatchi (chat)", ACCENT_PURPLE),
        ("Follow-up Tracker", "Kechikkan lidlar", ACCENT_RED),
    ]

    cols = 4
    rows = 4
    col_w = Inches(2.9)
    row_h = Inches(1.0)
    gap = Inches(0.15)
    start_x = Inches(0.8)
    start_y = Inches(2.1)
    for i, (name, desc, color) in enumerate(agents):
        r = i // cols
        c = i % cols
        x = start_x + (col_w + gap) * c
        y = start_y + (row_h + gap) * r
        add_round(s, x, y, col_w, row_h, BG_CARD, line_color=BORDER)
        add_round(s, x + Inches(0.15), y + Inches(0.15), Inches(0.25), Inches(0.7), color)
        add_text(s, x + Inches(0.5), y + Inches(0.12), col_w - Inches(0.5), Inches(0.35),
                 name, size=13, bold=True, color=TEXT_WHITE)
        add_text(s, x + Inches(0.5), y + Inches(0.5), col_w - Inches(0.5), Inches(0.4),
                 desc, size=10, color=TEXT_DIM)

    footer(s, 4, TOTAL)


def slide_5_steps():
    s = prs.slides.add_slide(BLANK)
    add_bg(s)
    header_bar(s, "Ishlatish Qadamlari", "5 bosqichda to'liq o'rnatish")

    steps = [
        ("01", "Ro'yxatdan o'tish", "Kompaniya yoki menejer sifatida login qiling", ACCENT_CYAN),
        ("02", "AmoCRM ulash", "Token orqali avtomatik sinxron boshlanadi", ACCENT_BLUE),
        ("03", "Menejerlarni qo'shish", "AmoCRM'dan avtomatik keladi yoki qo'lda qo'shish", ACCENT_PURPLE),
        ("04", "Audio tahlili", "Har soatda avtomatik batch — siz kutasiz, tizim ishlaydi", ACCENT_PINK),
        ("05", "Natijalarni ko'rish", "Dashboard, Benchmark, Coaching — butun tizim ishlaydi", ACCENT_GREEN),
    ]

    top = Inches(2.1)
    for i, (num, title, desc, color) in enumerate(steps):
        y = top + Inches(i * 0.95)
        # Step number big
        add_round(s, Inches(0.9), y, Inches(1.0), Inches(0.75), BG_CARD, line_color=color)
        add_text(s, Inches(0.9), y + Inches(0.12), Inches(1.0), Inches(0.5),
                 num, size=22, bold=True, color=color, align=PP_ALIGN.CENTER)
        # Title
        add_text(s, Inches(2.2), y + Inches(0.05), Inches(10), Inches(0.4),
                 title, size=18, bold=True, color=TEXT_WHITE)
        # Desc
        add_text(s, Inches(2.2), y + Inches(0.4), Inches(10), Inches(0.4),
                 desc, size=12, color=TEXT_DIM)

    footer(s, 5, TOTAL)


def slide_6_dashboard():
    s = prs.slides.add_slide(BLANK)
    add_bg(s)
    header_bar(s, "Dashboard", "Butun jamoani bir ekrandan ko'rish")

    add_text(s, Inches(0.8), Inches(1.85), Inches(12), Inches(0.4),
             "Siz kirganingizda birinchi ko'radigan ekran — barcha muhim raqamlar bu yerda.",
             size=13, color=TEXT_DIM)

    # KPI cards mockup
    cards = [
        ("Qo'ng'iroqlar", "1,247", "+18% vs o'tgan oy", ACCENT_CYAN),
        ("Jamoa bali", "73/100", "o'rtacha", ACCENT_PURPLE),
        ("Konversiya", "18.2%", "sotuv / unique lead", ACCENT_GREEN),
        ("Sotuvlar", "74", "shu oy", ACCENT_YELLOW),
    ]
    card_w = Inches(2.85)
    card_h = Inches(1.5)
    gap = Inches(0.2)
    top = Inches(2.4)
    for i, (lbl, val, sub, color) in enumerate(cards):
        x = Inches(0.8) + (card_w + gap) * i
        add_round(s, x, top, card_w, card_h, BG_CARD, line_color=BORDER)
        add_round(s, x + Inches(0.25), top + Inches(0.25), Inches(0.1), Inches(0.4), color)
        add_text(s, x + Inches(0.45), top + Inches(0.25), card_w, Inches(0.3),
                 lbl.upper(), size=9, bold=True, color=TEXT_MUTED)
        add_text(s, x + Inches(0.45), top + Inches(0.55), card_w, Inches(0.6),
                 val, size=28, bold=True, color=TEXT_WHITE)
        add_text(s, x + Inches(0.45), top + Inches(1.1), card_w, Inches(0.3),
                 sub, size=10, color=color)

    # Bottom — what's on dashboard
    sections = [
        ("Konversiya grafigi", "So'nggi 30 kunlik trend"),
        ("Top sotuvchilar", "Eng ko'p sotgan menejerlar"),
        ("Eng zaif mezonlar", "Jamoa umumiy kamchiliklari"),
        ("Kategoriyalar", "Qo'ng'iroqlar tarqalishi"),
    ]
    y = Inches(4.3)
    for i, (name, desc) in enumerate(sections):
        cy = y + Inches(i * 0.6)
        add_round(s, Inches(0.9), cy, Inches(0.1), Inches(0.4), ACCENT_PURPLE)
        add_text(s, Inches(1.2), cy + Inches(0.03), Inches(5), Inches(0.4),
                 name, size=13, bold=True, color=TEXT_WHITE)
        add_text(s, Inches(4.2), cy + Inches(0.05), Inches(8), Inches(0.4),
                 desc, size=12, color=TEXT_DIM)

    footer(s, 6, TOTAL)


def slide_7_audio_list():
    s = prs.slides.add_slide(BLANK)
    add_bg(s)
    header_bar(s, "Audio Fayllar", "Har qo'ng'iroq tahlil ostida")

    add_text(s, Inches(0.8), Inches(1.85), Inches(12), Inches(0.4),
             "AmoCRM'dan avtomatik kelgan barcha qo'ng'iroqlar — filtr, qidiruv, statistika",
             size=13, color=TEXT_DIM)

    # Left: filters
    add_round(s, Inches(0.8), Inches(2.4), Inches(4.2), Inches(4.4), BG_CARD, line_color=BORDER)
    add_text(s, Inches(1.0), Inches(2.55), Inches(4), Inches(0.4),
             "Filtrlar", size=14, bold=True, color=TEXT_WHITE)
    filter_items = [
        ("Menejer", "Kim qo'ng'iroq qilgan"),
        ("Kategoriya", "Sotuv / Qayta / Boshqa"),
        ("Status", "Tahlil qilingan / kutilmoqda"),
        ("Sana oraliqi", "Bugun, hafta, oy, custom"),
        ("Voronka", "AmoCRM pipeline"),
        ("Sotuv holati", "Sotilgan / sotilmagan"),
        ("Javob vaqti", "Tez / o'rta / sekin"),
    ]
    for i, (name, desc) in enumerate(filter_items):
        y = Inches(3.0 + i * 0.5)
        add_round(s, Inches(1.0), y, Inches(0.08), Inches(0.3), ACCENT_PURPLE)
        add_text(s, Inches(1.2), y - Inches(0.02), Inches(3.8), Inches(0.4),
                 name, size=11, bold=True, color=TEXT_WHITE)
        add_text(s, Inches(1.2), y + Inches(0.2), Inches(3.8), Inches(0.3),
                 desc, size=9, color=TEXT_MUTED)

    # Right: list mockup
    add_round(s, Inches(5.3), Inches(2.4), Inches(7.2), Inches(4.4), BG_CARD, line_color=BORDER)
    add_text(s, Inches(5.5), Inches(2.55), Inches(7), Inches(0.4),
             "Qo'ng'iroqlar jadvali", size=14, bold=True, color=TEXT_WHITE)

    rows = [
        ("ELYOR", "998 90 123", "05:32", "88/100", "issiq", ACCENT_GREEN),
        ("MUHAMMADQODIR", "998 93 654", "04:12", "72/100", "iliq", ACCENT_YELLOW),
        ("SEVINCH", "998 91 222", "02:48", "35/100", "sovuq", ACCENT_CYAN),
        ("AFRUZA", "998 94 777", "07:21", "91/100", "issiq", ACCENT_GREEN),
        ("DAVRON", "998 97 555", "03:05", "15/100", "sovuq", ACCENT_RED),
    ]
    for i, (mgr, phone, dur, score, lead, color) in enumerate(rows):
        y = Inches(3.1 + i * 0.65)
        add_round(s, Inches(5.5), y, Inches(6.9), Inches(0.5), BG_CARD_HI)
        add_text(s, Inches(5.65), y + Inches(0.1), Inches(1.8), Inches(0.3),
                 mgr, size=10, bold=True, color=TEXT_WHITE)
        add_text(s, Inches(7.45), y + Inches(0.1), Inches(1.4), Inches(0.3),
                 phone, size=9, color=TEXT_DIM)
        add_text(s, Inches(8.8), y + Inches(0.1), Inches(0.8), Inches(0.3),
                 dur, size=9, color=TEXT_DIM)
        add_text(s, Inches(9.7), y + Inches(0.1), Inches(1.2), Inches(0.3),
                 score, size=10, bold=True, color=TEXT_WHITE)
        add_round(s, Inches(11.0), y + Inches(0.12), Inches(1.1), Inches(0.28),
                  BG_CARD, line_color=color)
        add_text(s, Inches(11.0), y + Inches(0.12), Inches(1.1), Inches(0.28),
                 lead, size=9, bold=True, color=color, align=PP_ALIGN.CENTER)

    footer(s, 7, TOTAL)


def slide_8_audio_detail_numbers():
    s = prs.slides.add_slide(BLANK)
    add_bg(s)
    header_bar(s, "Audio Detali — Raqamlar", "Har raqam nima anglatadi?")

    # Main score + breakdown explanation
    nums = [
        ("Umumiy ball", "0–100", "AI ning qo'ng'iroqqa bergan asosiy bahosi. 21 mezon asosida yig'iladi.", ACCENT_PURPLE),
        ("Lead score", "0–100", "Mijozning sotib olish ehtimoli. Qiziqish, intent signalidan.", ACCENT_GREEN),
        ("Lead heat", "0–100", "Qo'ng'iroq \"qizigan\" darajasi — issiq/iliq/sovuq.", ACCENT_YELLOW),
        ("Deal risk", "0–100", "Shartnoma yo'qolish riski. Yuqori = ogohlantirish.", ACCENT_RED),
        ("Manager speech %", "0–100", "Menejerning nutq ulushi. 60%+ = ko'p gapiradi.", ACCENT_CYAN),
        ("Response time", "soniya/daq", "Lead paydo bo'lgandan qo'ng'iroqqacha — tez javob berilganmi.", ACCENT_PINK),
    ]
    cols = 2
    rows = 3
    card_w = Inches(6.1)
    card_h = Inches(1.4)
    gap = Inches(0.2)
    top = Inches(2.0)
    for i, (name, range_, desc, color) in enumerate(nums):
        r = i // cols
        c = i % cols
        x = Inches(0.8) + (card_w + gap) * c
        y = top + (card_h + gap) * r
        add_round(s, x, y, card_w, card_h, BG_CARD, line_color=BORDER)
        add_round(s, x + Inches(0.25), y + Inches(0.2), Inches(0.12), Inches(1.0), color)
        add_text(s, x + Inches(0.5), y + Inches(0.2), card_w, Inches(0.4),
                 name, size=14, bold=True, color=TEXT_WHITE)
        add_text(s, x + Inches(0.5), y + Inches(0.55), card_w, Inches(0.3),
                 range_, size=10, bold=True, color=color)
        add_text(s, x + Inches(0.5), y + Inches(0.85), card_w - Inches(0.4), Inches(0.5),
                 desc, size=10, color=TEXT_DIM)

    footer(s, 8, TOTAL)


def slide_9_audio_detail_blocks():
    s = prs.slides.add_slide(BLANK)
    add_bg(s)
    header_bar(s, "Audio Detali — Bo'limlar", "21 maydon, 7 ta blok")

    blocks = [
        ("Summary + Score", "Umumiy xulosa va ball"),
        ("Criteria", "7 mezon bo'yicha baho (0–10)"),
        ("Errors", "Menejer xatolari ro'yxati"),
        ("Objections", "Mijoz e'tirozlari va javoblar"),
        ("Win/Loss points", "Muvaffaqiyat va mag'lubiyat daqiqalari"),
        ("Voice of Customer", "Pain, buying criteria, expectations"),
        ("Qualification (MEDDIC)", "Metric, Economic Buyer, Decision..."),
        ("Promises", "Berilgan va'dalar va deadlinelar"),
        ("Intent signals", "Strong/weak signal + trend"),
        ("Call structure", "5 bosqich: salom → yopish"),
        ("Questions (SPIN)", "Situation, Problem, Implication, Need"),
        ("Close attempts", "Yopish urinishlari soni"),
        ("Follow-up signal", "Qachon qayta qo'ng'iroq kerak"),
        ("Coaching insights", "Menejerga aniq tavsiya"),
    ]
    cols = 2
    card_w = Inches(6.1)
    row_h = Inches(0.55)
    gap = Inches(0.1)
    top = Inches(2.0)
    for i, (name, desc) in enumerate(blocks):
        r = i // cols
        c = i % cols
        x = Inches(0.8) + (card_w + gap) * c
        y = top + (row_h + gap) * r
        add_round(s, x, y, card_w, row_h, BG_CARD, line_color=BORDER)
        add_round(s, x + Inches(0.2), y + Inches(0.17), Inches(0.1), Inches(0.22), ACCENT_PURPLE)
        add_text(s, x + Inches(0.4), y + Inches(0.1), Inches(2.6), Inches(0.4),
                 name, size=11, bold=True, color=TEXT_WHITE)
        add_text(s, x + Inches(3.0), y + Inches(0.12), Inches(3.1), Inches(0.4),
                 desc, size=10, color=TEXT_DIM)

    footer(s, 9, TOTAL)


def slide_10_managers():
    s = prs.slides.add_slide(BLANK)
    add_bg(s)
    header_bar(s, "Menejerlar Bo'limi", "Har sotuvchining shaxsiy kabineti")

    tabs = [
        ("Bu hafta", "Strategist agent haftalik maqsad va mashqlar beradi", ACCENT_PURPLE),
        ("Qo'ng'iroqlarim", "Filtrlangan audio ro'yxati — shu menejernikilar", ACCENT_CYAN),
        ("Coaching", "AI chat — menejer o'zining qo'ng'iroqlari haqida savol berishi mumkin", ACCENT_PINK),
    ]
    top = Inches(2.1)
    for i, (name, desc, color) in enumerate(tabs):
        y = top + Inches(i * 1.4)
        add_round(s, Inches(0.9), y, Inches(11.5), Inches(1.15), BG_CARD, line_color=color)
        add_round(s, Inches(1.1), y + Inches(0.2), Inches(0.15), Inches(0.75), color)
        add_text(s, Inches(1.4), y + Inches(0.2), Inches(11), Inches(0.4),
                 name, size=20, bold=True, color=TEXT_WHITE)
        add_text(s, Inches(1.4), y + Inches(0.65), Inches(11), Inches(0.4),
                 desc, size=13, color=TEXT_DIM)

    footer(s, 10, TOTAL)


def slide_11_benchmark_exam():
    s = prs.slides.add_slide(BLANK)
    add_bg(s)
    header_bar(s, "Benchmark va Imtihon", "Solishtirish va amaliyot")

    # Two side-by-side
    # Left: Benchmark
    add_round(s, Inches(0.8), Inches(2.0), Inches(6.0), Inches(4.7), BG_CARD, line_color=ACCENT_BLUE)
    add_round(s, Inches(1.0), Inches(2.2), Inches(0.18), Inches(0.6), ACCENT_BLUE)
    add_text(s, Inches(1.3), Inches(2.2), Inches(5.5), Inches(0.5),
             "Benchmark", size=22, bold=True, color=TEXT_WHITE)
    add_text(s, Inches(1.3), Inches(2.65), Inches(5.5), Inches(0.4),
             "Jamoa ichida kim qayerda", size=11, color=TEXT_DIM)
    bm_items = [
        "Eng keng tarqalgan xatolar",
        "Top performer'lar playbook'i",
        "Menejerlar reyting jadvali",
        "Jamoa o'rtachasi vs sizning ballar",
        "Konversiyaning gap'i",
    ]
    for i, txt in enumerate(bm_items):
        y = Inches(3.3 + i * 0.55)
        add_round(s, Inches(1.2), y + Inches(0.12), Inches(0.1), Inches(0.15), ACCENT_BLUE)
        add_text(s, Inches(1.45), y, Inches(5.2), Inches(0.4),
                 txt, size=12, color=TEXT_WHITE)

    # Right: Imtihon
    add_round(s, Inches(7.0), Inches(2.0), Inches(5.5), Inches(4.7), BG_CARD, line_color=ACCENT_PINK)
    add_round(s, Inches(7.2), Inches(2.2), Inches(0.18), Inches(0.6), ACCENT_PINK)
    add_text(s, Inches(7.5), Inches(2.2), Inches(5), Inches(0.5),
             "Imtihon (Trainer)", size=22, bold=True, color=TEXT_WHITE)
    add_text(s, Inches(7.5), Inches(2.65), Inches(5), Inches(0.4),
             "Real audio bilan amaliyot", size=11, color=TEXT_DIM)
    ex_items = [
        "ROP menejerlarga senariy tayinlaydi",
        "Menejer mikrofon orqali javob beradi",
        "AI real vaqtda baholaydi (4 mezon)",
        "Dinamik senariy — strategiya asosida",
        "Natija: ball + aniq feedback",
    ]
    for i, txt in enumerate(ex_items):
        y = Inches(3.3 + i * 0.55)
        add_round(s, Inches(7.4), y + Inches(0.12), Inches(0.1), Inches(0.15), ACCENT_PINK)
        add_text(s, Inches(7.65), y, Inches(4.8), Inches(0.4),
                 txt, size=12, color=TEXT_WHITE)

    footer(s, 11, TOTAL)


def slide_12_rival_persona():
    s = prs.slides.add_slide(BLANK)
    add_bg(s)
    header_bar(s, "Rival va Persona", "Raqobatchilar va mijoz psixologiyasi")

    # Left: Rival
    add_round(s, Inches(0.8), Inches(2.0), Inches(6.0), Inches(4.7), BG_CARD, line_color=ACCENT_YELLOW)
    add_text(s, Inches(1.0), Inches(2.2), Inches(5), Inches(0.5),
             "Rival Agent", size=22, bold=True, color=TEXT_WHITE)
    add_text(s, Inches(1.0), Inches(2.7), Inches(5), Inches(0.4),
             "Google Search orqali real-time raqobatchi tahlili", size=11, color=TEXT_DIM)
    rv_items = [
        ("Kuchli tomonlar", "Ular nima bilan kuchli"),
        ("Zaif tomonlar", "Qayerda ortda qolishadi"),
        ("Counter-argumentlar", "Menejerga javoblar kitobi"),
        ("Narx signali", "Taxminiy narxlash"),
    ]
    for i, (name, desc) in enumerate(rv_items):
        y = Inches(3.4 + i * 0.8)
        add_text(s, Inches(1.2), y, Inches(5.5), Inches(0.4),
                 name, size=13, bold=True, color=ACCENT_YELLOW)
        add_text(s, Inches(1.2), y + Inches(0.32), Inches(5.5), Inches(0.4),
                 desc, size=11, color=TEXT_DIM)

    # Right: Persona
    add_round(s, Inches(7.0), Inches(2.0), Inches(5.5), Inches(4.7), BG_CARD, line_color=ACCENT_PINK)
    add_text(s, Inches(7.2), Inches(2.2), Inches(5), Inches(0.5),
             "Persona Agent", size=22, bold=True, color=TEXT_WHITE)
    add_text(s, Inches(7.2), Inches(2.7), Inches(5), Inches(0.4),
             "Mijoz psixologik portreti — real qo'ng'iroqlardan", size=11, color=TEXT_DIM)
    ps_items = [
        ("Shaxsiyat traits", "Rasional, emotional, shoshqaloq..."),
        ("E'tirozlar ro'yxati", "Ular tez-tez nima deydi"),
        ("Oltin kalitlar", "Nimaga 'ha' deydi"),
        ("Sotish stili", "Qaysi yondashuv ishlaydi"),
    ]
    for i, (name, desc) in enumerate(ps_items):
        y = Inches(3.4 + i * 0.8)
        add_text(s, Inches(7.2), y, Inches(5), Inches(0.4),
                 name, size=13, bold=True, color=ACCENT_PINK)
        add_text(s, Inches(7.2), y + Inches(0.32), Inches(5), Inches(0.4),
                 desc, size=11, color=TEXT_DIM)

    footer(s, 12, TOTAL)


def slide_13_deals_reengagement():
    s = prs.slides.add_slide(BLANK)
    add_bg(s)
    header_bar(s, "Deal Board va Re-engagement", "Shartnomalar va 'uxlab qolgan' lidlar")

    # Deal Board
    add_round(s, Inches(0.8), Inches(2.0), Inches(6.0), Inches(4.7), BG_CARD, line_color=ACCENT_GREEN)
    add_text(s, Inches(1.0), Inches(2.2), Inches(5), Inches(0.5),
             "Deal Board", size=22, bold=True, color=TEXT_WHITE)
    add_text(s, Inches(1.0), Inches(2.7), Inches(5), Inches(0.4),
             "Aktiv shartnomalar kanban ko'rinishida", size=11, color=TEXT_DIM)
    deal_items = [
        "Bosqichma-bosqich holat",
        "Deal Risk — yuqori riskli ogohlantirish",
        "Keyingi qadam tavsiyasi",
        "Audio tarix bitta linkda",
    ]
    for i, txt in enumerate(deal_items):
        y = Inches(3.4 + i * 0.75)
        add_round(s, Inches(1.2), y + Inches(0.15), Inches(0.1), Inches(0.15), ACCENT_GREEN)
        add_text(s, Inches(1.45), y, Inches(5.2), Inches(0.4),
                 txt, size=12, color=TEXT_WHITE)

    # Re-engagement
    add_round(s, Inches(7.0), Inches(2.0), Inches(5.5), Inches(4.7), BG_CARD, line_color=ACCENT_RED)
    add_text(s, Inches(7.2), Inches(2.2), Inches(5), Inches(0.5),
             "Re-engagement", size=22, bold=True, color=TEXT_WHITE)
    add_text(s, Inches(7.2), Inches(2.7), Inches(5), Inches(0.4),
             "Kechikkan yoki unutilgan lidlar ro'yxati", size=11, color=TEXT_DIM)
    re_items = [
        "3+ kun aloqasiz lidlar",
        "Yuqori leadHeat, past kuzatuv",
        "Follow-up deadline kechikkan",
        "Avtomatik menejerga reminder",
    ]
    for i, txt in enumerate(re_items):
        y = Inches(3.4 + i * 0.75)
        add_round(s, Inches(7.4), y + Inches(0.15), Inches(0.1), Inches(0.15), ACCENT_RED)
        add_text(s, Inches(7.65), y, Inches(4.8), Inches(0.4),
                 txt, size=12, color=TEXT_WHITE)

    footer(s, 13, TOTAL)


def slide_14_pipeline():
    s = prs.slides.add_slide(BLANK)
    add_bg(s)
    header_bar(s, "AI qanday ishlaydi?", "3 bosqichli batch pipeline")

    add_text(s, Inches(0.8), Inches(1.85), Inches(12), Inches(0.4),
             "Qo'ng'iroq AmoCRM'dan kelgandan so'ng — 3 bosqichdan o'tadi",
             size=13, color=TEXT_DIM)

    # 3 big stages
    stages = [
        ("1", "STT", "Chirp_2", "Audio → matn (Yandex Chirp_2 batch)", ACCENT_CYAN),
        ("2", "Diarization", "Flash 2.5", "Kim nima gapiradi — menejer/mijoz ajratish", ACCENT_BLUE),
        ("3", "Analysis", "Pro 2.5", "21 maydonli to'liq sotuv tahlili", ACCENT_PURPLE),
    ]
    box_w = Inches(4.0)
    box_h = Inches(2.6)
    gap = Inches(0.2)
    total_w = box_w * 3 + gap * 2
    start_x = (SLIDE_W - total_w) / 2
    top = Inches(2.4)
    for i, (num, name, model, desc, color) in enumerate(stages):
        x = start_x + (box_w + gap) * i
        add_round(s, x, top, box_w, box_h, BG_CARD, line_color=color)
        # Number badge
        add_round(s, x + Inches(0.3), top + Inches(0.3), Inches(0.6), Inches(0.6), color)
        add_text(s, x + Inches(0.3), top + Inches(0.38), Inches(0.6), Inches(0.5),
                 num, size=22, bold=True, color=TEXT_WHITE, align=PP_ALIGN.CENTER)
        # Name
        add_text(s, x + Inches(1.05), top + Inches(0.35), box_w, Inches(0.5),
                 name, size=22, bold=True, color=TEXT_WHITE)
        add_text(s, x + Inches(1.05), top + Inches(0.8), box_w, Inches(0.3),
                 model, size=11, color=color)
        # Desc
        add_text(s, x + Inches(0.3), top + Inches(1.4), box_w - Inches(0.6), Inches(1.2),
                 desc, size=12, color=TEXT_DIM)

    # Arrow labels below
    add_text(s, Inches(0.8), Inches(5.4), Inches(12), Inches(0.4),
             "Har bosqich — Vertex AI Batch Prediction. Onlinedan 80% arzon, to'liq parallel.",
             size=13, color=ACCENT_PURPLE, align=PP_ALIGN.CENTER, bold=True)

    # Meta
    add_text(s, Inches(0.8), Inches(6.1), Inches(12), Inches(0.4),
             "Soniga avtomatik — Batch Scheduler aqlli qaror qabul qiladi (chegara yoki eskirgan audio)",
             size=11, color=TEXT_MUTED, align=PP_ALIGN.CENTER)

    footer(s, 14, TOTAL)


def slide_15_ai_check():
    s = prs.slides.add_slide(BLANK)
    add_bg(s)
    header_bar(s, "AI qanday tekshiradi?", "Agentlar bir-birini tekshiradi")

    add_text(s, Inches(0.8), Inches(1.85), Inches(12), Inches(0.4),
             "Bitta AI ishlamaydi — boshqa AI uni tekshiradi. Xatolar topilsa — qayta ishlaydi.",
             size=13, color=TEXT_DIM)

    # Flow diagram: Pro analysis → Validator → (if bad) Guardian → Re-analyze
    flow = [
        ("Pro Analysis", "21 maydonli tahlil", ACCENT_PURPLE),
        ("Validator", "Sifatni baholaydi", ACCENT_BLUE),
        ("Guardian", "Xatolarni topadi", ACCENT_YELLOW),
        ("Batch retry", "Qayta ishlaydi", ACCENT_GREEN),
    ]
    box_w = Inches(2.7)
    box_h = Inches(1.5)
    gap = Inches(0.35)
    total_w = box_w * 4 + gap * 3
    start_x = (SLIDE_W - total_w) / 2
    top = Inches(2.5)
    for i, (name, desc, color) in enumerate(flow):
        x = start_x + (box_w + gap) * i
        add_round(s, x, top, box_w, box_h, BG_CARD, line_color=color)
        add_text(s, x, top + Inches(0.3), box_w, Inches(0.4),
                 name, size=15, bold=True, color=color, align=PP_ALIGN.CENTER)
        add_text(s, x, top + Inches(0.75), box_w, Inches(0.6),
                 desc, size=11, color=TEXT_DIM, align=PP_ALIGN.CENTER)
        # Arrow between
        if i < 3:
            arrow_x = x + box_w + Inches(0.05)
            add_text(s, arrow_x, top + Inches(0.55), Inches(0.3), Inches(0.4),
                     "→", size=22, color=TEXT_MUTED, align=PP_ALIGN.CENTER, bold=True)

    # Bottom rules
    rules = [
        ("Validator >= 70", "Tahlil qabul qilinadi, DBga yoziladi", ACCENT_GREEN),
        ("Validator < 70", "Tahlil 'to'liq emas' deb belgilanadi", ACCENT_YELLOW),
        ("Guardian topsa", "Batch'ga qayta yuboriladi (manual qo'ng'iroq)", ACCENT_RED),
    ]
    top = Inches(4.7)
    for i, (rule, desc, color) in enumerate(rules):
        y = top + Inches(i * 0.65)
        add_round(s, Inches(1.0), y, Inches(0.12), Inches(0.45), color)
        add_text(s, Inches(1.3), y + Inches(0.05), Inches(3.5), Inches(0.4),
                 rule, size=13, bold=True, color=TEXT_WHITE)
        add_text(s, Inches(5.0), y + Inches(0.07), Inches(7.5), Inches(0.4),
                 desc, size=12, color=TEXT_DIM)

    footer(s, 15, TOTAL)


def slide_16_meddic():
    s = prs.slides.add_slide(BLANK)
    add_bg(s)
    header_bar(s, "MEDDIC Qualification", "Mijoz tayyorligining 6 mezoni")

    add_text(s, Inches(0.8), Inches(1.85), Inches(12), Inches(0.4),
             "Har qo'ng'iroqda AI mijozni MEDDIC bo'yicha baholaydi — sotuv ehtimoli aniq bo'ladi",
             size=13, color=TEXT_DIM)

    items = [
        ("M", "Metric", "Mijozning o'lchanadigan maqsadi",
         "Misol: 'IELTS balim 5.0 dan 6.5 ga chiqsin'", ACCENT_CYAN),
        ("E", "Economic Buyer", "Qaror qabul qiluvchi kim",
         "Ota-ona? O'zi? Rahbar? AI qo'ng'iroqdan aniqlaydi", ACCENT_BLUE),
        ("D", "Decision Criteria", "Tanlash mezonlari",
         "Narx? Kafolat? Ustoz? Mijoz nimaga e'tibor beradi", ACCENT_PURPLE),
        ("D", "Decision Process", "Qaror qabul qilish jarayoni",
         "Qachon qaror qiladi, kim bilan maslahatlashadi", ACCENT_PINK),
        ("I", "Identified Pain", "Aniqlangan muammo",
         "Mijoz nimadan azob chekadi — sabab muhim", ACCENT_YELLOW),
        ("C", "Champion", "Ichki targ'ibotchi",
         "Tashkilot ichida bizni qo'llaydigan kishi", ACCENT_GREEN),
    ]
    cols = 2
    card_w = Inches(6.0)
    card_h = Inches(1.35)
    gap_x = Inches(0.25)
    gap_y = Inches(0.15)
    top = Inches(2.4)
    for i, (letter, name, desc, example, color) in enumerate(items):
        r = i // cols
        c = i % cols
        x = Inches(0.75) + (card_w + gap_x) * c
        y = top + (card_h + gap_y) * r
        add_round(s, x, y, card_w, card_h, BG_CARD, line_color=BORDER)
        # Letter badge
        add_round(s, x + Inches(0.2), y + Inches(0.2), Inches(0.95), Inches(0.95), color)
        add_text(s, x + Inches(0.2), y + Inches(0.34), Inches(0.95), Inches(0.7),
                 letter, size=32, bold=True, color=TEXT_WHITE, align=PP_ALIGN.CENTER)
        # Name + desc
        add_text(s, x + Inches(1.3), y + Inches(0.2), card_w, Inches(0.4),
                 name, size=15, bold=True, color=TEXT_WHITE)
        add_text(s, x + Inches(1.3), y + Inches(0.55), card_w - Inches(1.5), Inches(0.4),
                 desc, size=11, color=TEXT_DIM)
        add_text(s, x + Inches(1.3), y + Inches(0.9), card_w - Inches(1.5), Inches(0.4),
                 example, size=10, color=color)

    footer(s, 16, TOTAL)


def slide_17_numbers_deep():
    s = prs.slides.add_slide(BLANK)
    add_bg(s)
    header_bar(s, "Raqamlar — Chuqurroq", "Qaysi raqamga ishonaman?")

    # Overall Score big center + breakdown
    add_round(s, Inches(0.8), Inches(2.0), Inches(4.2), Inches(4.8), BG_CARD, line_color=ACCENT_PURPLE)
    add_text(s, Inches(1.0), Inches(2.25), Inches(4), Inches(0.4),
             "OVERALL SCORE", size=11, bold=True, color=ACCENT_PURPLE)
    add_text(s, Inches(1.0), Inches(2.6), Inches(4), Inches(2),
             "73", size=100, bold=True, color=TEXT_WHITE)
    add_text(s, Inches(1.0), Inches(5.2), Inches(4), Inches(0.4),
             "/ 100", size=16, color=TEXT_DIM)
    add_text(s, Inches(1.0), Inches(5.9), Inches(4), Inches(0.7),
             "Pro 2.5 7 mezon bo'yicha beradi.\nHar mezon 0–10.",
             size=11, color=TEXT_DIM)

    # Right: 7 criteria breakdown
    add_round(s, Inches(5.2), Inches(2.0), Inches(7.3), Inches(4.8), BG_CARD, line_color=BORDER)
    add_text(s, Inches(5.4), Inches(2.2), Inches(7), Inches(0.4),
             "7 ta mezon (har biri 0–10)", size=14, bold=True, color=TEXT_WHITE)

    criteria = [
        ("Salomlashish", 9, ACCENT_GREEN),
        ("Ehtiyoj aniqlash", 8, ACCENT_GREEN),
        ("Taqdimot", 7, ACCENT_CYAN),
        ("E'tiroz bilan ishlash", 6, ACCENT_YELLOW),
        ("Yopish", 5, ACCENT_YELLOW),
        ("Qayta aloqa reja", 7, ACCENT_CYAN),
        ("Umumiy ohang", 9, ACCENT_GREEN),
    ]
    for i, (name, val, color) in enumerate(criteria):
        y = Inches(2.8 + i * 0.55)
        add_text(s, Inches(5.4), y, Inches(3.2), Inches(0.4),
                 name, size=12, color=TEXT_WHITE)
        # Progress bar
        add_round(s, Inches(8.7), y + Inches(0.12), Inches(2.8), Inches(0.18), BG_CARD_HI)
        add_round(s, Inches(8.7), y + Inches(0.12), Inches(2.8 * val / 10), Inches(0.18), color)
        add_text(s, Inches(11.7), y, Inches(0.6), Inches(0.4),
                 f"{val}/10", size=11, bold=True, color=color, align=PP_ALIGN.RIGHT)

    footer(s, 17, TOTAL)


def slide_18_lead_heat():
    s = prs.slides.add_slide(BLANK)
    add_bg(s)
    header_bar(s, "Lead Heat Score", "Qo'ng'iroq qanchalik 'qizigan'?")

    add_text(s, Inches(0.8), Inches(1.85), Inches(12), Inches(0.4),
             "0–100 orasida. Qo'ng'iroqdagi qiziqish darajasi — 3 ga bo'linadi",
             size=13, color=TEXT_DIM)

    # Thermometer-style 3 bands
    bands = [
        ("🔥 Issiq", "70–100", "Sotuvga tayyor. Darhol yopishga harakat qil.", ACCENT_RED),
        ("☕ Iliq", "40–69", "Qiziqyapti, lekin turtki kerak. Follow-up shart.", ACCENT_YELLOW),
        ("❄️ Sovuq", "0–39", "Qiziqmaydi. Nurture rejimida saqla.", ACCENT_CYAN),
    ]
    top = Inches(2.4)
    for i, (label, range_, desc, color) in enumerate(bands):
        y = top + Inches(i * 1.35)
        add_round(s, Inches(0.9), y, Inches(11.5), Inches(1.1), BG_CARD, line_color=color)
        # Left big label
        add_text(s, Inches(1.2), y + Inches(0.15), Inches(3), Inches(0.5),
                 label, size=24, bold=True, color=TEXT_WHITE)
        add_text(s, Inches(1.2), y + Inches(0.63), Inches(3), Inches(0.4),
                 range_, size=12, bold=True, color=color)
        # Right desc
        add_text(s, Inches(4.5), y + Inches(0.35), Inches(8), Inches(0.5),
                 desc, size=14, color=TEXT_DIM)

    footer(s, 18, TOTAL)


def slide_19_results():
    s = prs.slides.add_slide(BLANK)
    add_bg(s)
    header_bar(s, "Natijalar", "SalesAI nima beradi?")

    stats = [
        ("80%", "Tahlil vaqti tejaladi", "Batch pipeline — online emas"),
        ("21", "Maydon har qo'ng'iroqda", "Summary, scoring, MEDDIC, VOC..."),
        ("16", "Parallel ishlaydigan agent", "Har biri o'z vazifasi ustasi"),
        ("5x", "Ko'proq feedback", "Menejerga aniq, misol bilan"),
    ]
    cols = 2
    rows = 2
    card_w = Inches(5.8)
    card_h = Inches(2.0)
    gap_x = Inches(0.4)
    gap_y = Inches(0.3)
    top = Inches(2.1)
    for i, (num, title, desc) in enumerate(stats):
        r = i // cols
        c = i % cols
        x = Inches(0.9) + (card_w + gap_x) * c
        y = top + (card_h + gap_y) * r
        add_round(s, x, y, card_w, card_h, BG_CARD, line_color=ACCENT_PURPLE)
        add_text(s, x + Inches(0.3), y + Inches(0.25), Inches(4), Inches(1),
                 num, size=54, bold=True, color=ACCENT_PURPLE)
        add_text(s, x + Inches(0.3), y + Inches(1.25), card_w, Inches(0.4),
                 title, size=15, bold=True, color=TEXT_WHITE)
        add_text(s, x + Inches(0.3), y + Inches(1.55), card_w, Inches(0.4),
                 desc, size=11, color=TEXT_DIM)

    footer(s, 19, TOTAL)


def slide_20_final():
    s = prs.slides.add_slide(BLANK)
    add_bg(s)

    # Decor
    add_circle(s, Inches(-2), Inches(-2), Inches(6), RGBColor(0x1A, 0x10, 0x33))
    add_circle(s, Inches(10), Inches(5), Inches(5), RGBColor(0x0D, 0x18, 0x33))

    add_text(s, Inches(0.8), Inches(2.2), Inches(12), Inches(0.8),
             "SalesAI", size=70, bold=True, color=TEXT_WHITE)
    add_text(s, Inches(0.8), Inches(3.4), Inches(12), Inches(0.8),
             "Sotuv endi — intellektual", size=36, bold=True, color=ACCENT_PURPLE)
    add_text(s, Inches(0.8), Inches(4.5), Inches(12), Inches(0.5),
             "16 agentli ekotizim. Har qo'ng'iroq — yangi daraja.",
             size=18, color=TEXT_DIM)

    # Bottom line
    for i, col in enumerate([ACCENT_PURPLE, ACCENT_BLUE, ACCENT_CYAN, ACCENT_PINK]):
        add_rect(s, Inches(0.8 + i * 0.5), Inches(6.4), Inches(0.35), Inches(0.08), col)

    add_text(s, Inches(0.8), Inches(6.7), Inches(12), Inches(0.4),
             "Rahmat", size=14, color=TEXT_MUTED)


# ============ Build ============
slide_1_cover()
slide_2_problem()
slide_3_solution()
slide_4_agents_list()
slide_5_steps()
slide_6_dashboard()
slide_7_audio_list()
slide_8_audio_detail_numbers()
slide_9_audio_detail_blocks()
slide_10_managers()
slide_11_benchmark_exam()
slide_12_rival_persona()
slide_13_deals_reengagement()
slide_14_pipeline()
slide_15_ai_check()
slide_16_meddic()
slide_17_numbers_deep()
slide_18_lead_heat()
slide_19_results()
slide_20_final()

output = "SalesAI-Prezentatsiya.pptx"
prs.save(output)
print(f"TAYYOR: {output} ({len(prs.slides)} slayd)")
