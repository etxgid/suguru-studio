# Plain build: concatenates the sources into one HTML file. No string patching of any base file.
import re, os, datetime
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here)
rd = lambda n: open(os.path.join(here, n), encoding='utf8').read()
VER = rd('VERSION').strip()
STAMP = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d %H:%M UTC')
JS = '\n'.join(rd(n) for n in ['engine.js', 'generator.js', 'game.js', 'i18n.js', 'ui.js', 'tutor.js', 'examples.js', 'learn.js', 'solver.js', 'print.js', 'app.js'])
html = rd('shell.html').replace('{{CSS}}', rd('app.css')).replace('{{VER}}', VER).replace('{{STAMP}}', STAMP).replace('{{JS}}', JS.replace('</script>', '<\\/script>'))
out = os.path.join(root, 'tectonic-studio-v' + VER + '.html')
open(out, 'w', encoding='utf8').write(html)
for old in os.listdir(root):
    if re.match(r'tectonic-studio-v[\d.]+\.html$', old) and old != os.path.basename(out): os.remove(os.path.join(root, old))
site = os.path.join(root, 'site')
open(os.path.join(site, 'index.html'), 'w', encoding='utf8').write(html)
sw = rd('sw.js').replace("const CACHE = 'suguru-v0';", "const CACHE = 'suguru-v" + VER + "';")
open(os.path.join(site, 'sw.js'), 'w', encoding='utf8').write(sw)
print('wrote', out, len(html))
