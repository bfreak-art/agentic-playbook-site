"""Writes one HTML file per page (founders.html, startup-playbook.html ...) so each link has its own preview
(WhatsApp, LinkedIn and others read the page's meta tags and ignore anything after #).
Run after every change to index.html: python3 tools/pages.py"""
import os, re, html
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = 'https://www.agenticplaybook.app'
PAGES = {
  'startup-playbook': ('The Startup Playbook - Build your business, step by step',
    'Stages 1 to 3 open now: 26 founder tools and a guide that shows your next step, with every decision saved. 1 month free for early testers.', 'The Founder holding a glowing tablet'),
  'founders': ('For founders - Get real work done with AI agents | The Agentic Playbook',
    '1:1 builds on your own business, plus a clear path for every stage of your startup. Practical, no-code AI-agent training.', 'For founders: get real work done with AI agents'),
  'professionals': ('For professionals - AI assistants that give you hours back | The Agentic Playbook',
    '1:1 build sessions in your own accounts. No code, no tool tours. Leave with an AI assistant that does real work for you.', 'For professionals: AI assistants that give you hours back'),
  'accelerators': ('For accelerators - AI skills your founders use straight away | The Agentic Playbook',
    'A pilot workshop and six practical modules for a 12 to 14-week cohort, so your founders build AI agents they keep using.', 'For accelerators: AI skills your founders use straight away'),
  'research': ('What UK startup teams taught me about AI agents | The Agentic Playbook',
    'UCL research: 40 survey responses and 12 interviews with UK founders and teams already running agents. What worked, and what quietly didn\u2019t.', 'The research: what UK startup teams taught me about AI agents'),
  'about': ('About - The method, the research and the person behind it | The Agentic Playbook',
    'Build AI agents you can rely on. The method, the UCL research and the person behind The Agentic Playbook.', 'About The Agentic Playbook'),
  'contact': ('Get in touch | The Agentic Playbook',
    'Not sure which is right for you? Tell Jakub what you\u2019re working on and find the best place to start.', 'Get in touch with Jakub'),
}
src = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
def setm(t, attr, key, val):
    pat = r'(<meta %s="%s" content=")[^"]*(">)' % (attr, re.escape(key))
    t2, n = re.subn(pat, lambda m: m.group(1) + html.escape(val, quote=True) + m.group(2), t, count=1)
    assert n == 1, key; return t2
for slug, (title, desc, alt) in PAGES.items():
    t = re.sub(r'<title>[^<]*</title>', '<title>' + html.escape(title) + '</title>', src, count=1)
    t = setm(t, 'name', 'description', desc)
    t = setm(t, 'property', 'og:url', SITE + '/' + slug)
    t = setm(t, 'property', 'og:title', title); t = setm(t, 'property', 'og:description', desc)
    t = setm(t, 'property', 'og:image', SITE + '/img/og/' + slug + '.jpg'); t = setm(t, 'property', 'og:image:alt', alt)
    t = setm(t, 'name', 'twitter:title', title); t = setm(t, 'name', 'twitter:description', desc)
    t = setm(t, 'name', 'twitter:image', SITE + '/img/og/' + slug + '.jpg')
    t = t.replace('<!-- generated -->', '')
    if slug == 'startup-playbook': t = t.replace('<body class="min-h-screen">', '<body class="min-h-screen is-spb">', 1)
    t = t.replace('<head>', '<head>\n<!-- Generated from index.html by tools/pages.py. Edit index.html, then run the script. -->', 1)
    open(os.path.join(ROOT, slug + '.html'), 'w', encoding='utf-8').write(t)
print('wrote', len(PAGES), 'pages')
