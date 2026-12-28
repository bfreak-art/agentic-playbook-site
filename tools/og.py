"""Link-preview images (1200x630) for each page. Run: python3 tools/og.py (needs Pillow and the Jost/Marcellus fonts)."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
F = sys.argv[1] if len(sys.argv) > 1 else '/tmp/fonts'
MAR = lambda s: ImageFont.truetype(F + '/marcellus-latin-400-normal.ttf', s)
JOST = lambda s, w=400: ImageFont.truetype(F + '/jost-latin-%d-normal.ttf' % w, s)
W, H = 1200, 630
BONE, MUTED, BLUE, ORANGE = (236, 230, 218), (160, 168, 196), (125, 199, 255), (255, 139, 69)
def bg():
    im = Image.new('RGB', (W, H), (12, 16, 40)); d = ImageDraw.Draw(im)
    for y in range(H):
        t = y / H; d.line([(0, y), (W, y)], fill=(int(12 + 8 * t), int(16 + 6 * t), int(40 + 22 * t)))
    glow = Image.new('L', (W, H), 0); ImageDraw.Draw(glow).ellipse((700, -300, 1500, 400), fill=70)
    im.paste((60, 50, 130), mask=glow.filter(ImageFilter.GaussianBlur(120)))
    return im
LOGO = Image.open(os.path.join(ROOT, 'og.png')).convert('RGB').crop((140, 145, 480, 485))
def page(name, eyebrow, lines, sub, accent=BLUE):
    im = bg(); d = ImageDraw.Draw(im)
    lg = LOGO.resize((96, 96)); im.paste(lg, (80, 72))
    d.text((196, 98), 'The Agentic Playbook', font=JOST(30, 500), fill=BONE)
    d.text((80, 230), eyebrow.upper(), font=JOST(26, 600), fill=accent, spacing=0)
    y = 276
    for i, ln in enumerate(lines):
        d.text((78, y), ln, font=MAR(64), fill=BONE); y += 78
    d.text((80, y + 22), sub, font=JOST(32, 300), fill=MUTED)
    d.rectangle((80, 560, 200, 564), fill=ORANGE)
    g = Image.new('L', (W, H), 0); ImageDraw.Draw(g).ellipse((850, 150, 1170, 470), fill=90)
    im.paste((40, 70, 160), mask=g.filter(ImageFilter.GaussianBlur(60)))
    im.paste(LOGO.resize((250, 250)), (885, 190))
    im.save(os.path.join(ROOT, 'img/og', name + '.jpg'), quality=88)
def spb():
    im = bg(); d = ImageDraw.Draw(im)
    pic = Image.open(os.path.join(ROOT, 'img/spb/01.webp')).convert('RGB')
    pic = pic.resize((int(pic.width * H / pic.height), H)); cx = pic.width // 2
    pic = pic.crop((cx - 290, 0, cx + 290, H)); im.paste(pic, (0, 0))
    fade = Image.new('L', (80, H)); [ImageDraw.Draw(fade).line([(x, 0), (x, H)], fill=int(255 * x / 79)) for x in range(80)]
    im.paste(bg().crop((500, 0, 580, H)), (500, 0), fade)
    x = 640
    d.text((x, 92), 'THE STARTUP PLAYBOOK', font=JOST(26, 600), fill=ORANGE)
    d.text((x - 2, 150), 'Build your', font=MAR(68), fill=BONE)
    d.text((x - 2, 232), 'business,', font=MAR(68), fill=BONE)
    d.text((x - 2, 314), 'step by step.', font=MAR(68), fill=BONE)
    d.text((x, 428), '6 stages · 38 founder tools', font=JOST(32, 300), fill=MUTED)
    d.text((x, 472), 'Your decisions saved', font=JOST(32, 300), fill=MUTED)
    lg = LOGO.resize((48, 48)); im.paste(lg, (x, 548)); d.text((x + 62, 556), 'by The Agentic Playbook', font=JOST(24, 400), fill=MUTED)
    im.save(os.path.join(ROOT, 'img/og', 'startup-playbook.jpg'), quality=88)
spb()
page('founders', 'For founders', ['Get real work done', 'with AI agents.'], '1:1 builds on your own business')
page('professionals', 'For professionals', ['AI assistants that', 'give you hours back.'], '1:1 build sessions, no code')
page('accelerators', 'For accelerators', ['AI skills your founders', 'use straight away.'], 'A pilot workshop and six practical modules')
page('research', 'The research', ['What UK startup teams', 'taught me about AI agents.'], '40 survey responses · 12 interviews · UCL')
page('about', 'About', ['Build AI agents', 'you can rely on.'], 'The method, the research and the person behind it')
page('contact', 'Get in touch', ['Not sure which is', 'right for you?'], 'Tell Jakub what you’re working on')
print('ok')
