#!/usr/bin/env python3
"""Build cronus.html: the whole Final app in one file that runs offline.

Usage (from the repository root):  python3 final/tools/bundle.py [out.html]

Every local script, the boost Lua script, the regression baseline, three.js,
the logo and the Hanken Grotesk font are inlined. The two background workers
(studies and verification checks) are rebuilt from blobs, with importScripts
and fetch pointed at the inlined copies, so it also works when opened
straight from disk (file://). Nothing is changed in the model code.
"""
import base64, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
FINAL = os.path.dirname(HERE)
VENDOR = os.path.join(HERE, 'vendor')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(FINAL), 'cronus.html')


def read(*p, mode='r'):
    with open(os.path.join(*p), mode) as f:
        return f.read()


def b64(path):
    return base64.b64encode(read(path, mode='rb')).decode()


def inline_js(src):
    # a literal </script> inside a script would end it early
    return '<script>\n' + src.replace('</script', '<\\/script') + '\n</script>'


html = read(FINAL, 'index.html')

# files the page fetches, and the scripts the workers import
files = {name: read(FINAL, name) for name in
         ['airprops.js', 'cfd.js', 'phys.js', 'lap.js', 'aero.js', 'model.js',
          'study.js', 'vvworker.js', 'test/checks.js', 'dart_boost.lua', 'test/baseline.json']}

shim = r"""
(function(){
  var F=JSON.parse(document.getElementById('cronus-files').textContent),U={};
  function url(n){n=String(n).replace(/^\.\//,'');if(!(n in F))return null;
    if(!U[n])U[n]=URL.createObjectURL(new Blob([F[n]],{type:/\.json$/.test(n)?'application/json':'text/javascript'}));return U[n]}
  var f0=window.fetch&&window.fetch.bind(window);
  window.fetch=function(r,o){var n=typeof r==='string'?r:'';if(n&&(n.replace(/^\.\//,'') in F))return Promise.resolve(new Response(F[n.replace(/^\.\//,'')]));return f0(r,o)};
  var W0=window.Worker;
  if(W0)window.Worker=function(n,o){var k=String(n).replace(/^\.\//,'');
    if(!(k in F))return new W0(n,o);
    var m={};Object.keys(F).forEach(function(x){m[x]=url(x)});
    var pre='var __F='+JSON.stringify(m)+';var __I=self.importScripts;self.importScripts=function(){var a=[].slice.call(arguments).map(function(x){return __F[x]||x});return __I.apply(self,a)};'+
      'var __f=self.fetch;self.fetch=function(r,o){if(typeof r==="string"&&__F[r])return __f(__F[r]);return __f(r,o)};\n';
    return new W0(URL.createObjectURL(new Blob([pre+F[k]],{type:'text/javascript'})),o)};
})();
"""

data_tag = ('<script type="application/json" id="cronus-files">'
            + json.dumps(files).replace('</', '<\\/') + '</script>')

local = ['airprops.js', 'cfd.js', 'phys.js', 'aero.js', 'lap.js', 'fengari-web.js', 'model.js', 'final.js',
         'study.js', 'studies.js', 'vv.js', 'booster.js', 'course.js', 'ar.js', 'showcase.js']
for name in local:
    tag = '<script src="%s"></script>' % name
    assert tag in html, tag
    html = html.replace(tag, inline_js(read(FINAL, name)), 1)

for tag, path in [
        ('<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>', 'three.min.js'),
        ('<script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js"></script>', 'OrbitControls.js')]:
    assert tag in html, tag
    html = html.replace(tag, inline_js(read(VENDOR, path)), 1)

# shim and file table go before the first script
first = html.index('<script')
html = html[:first] + data_tag + '\n' + inline_js(shim) + '\n' + html[first:]

# logo and favicon as data URIs
for svg in ['cronus-logo-white.svg', 'cronus-favicon.svg']:
    html = html.replace('"%s"' % svg, '"data:image/svg+xml;base64,%s"' % b64(os.path.join(FINAL, svg)))

# font: the Google Fonts links become an inline @font-face with the woff2 files embedded
css = read(VENDOR, 'hanken.css')
for m in set(re.findall(r'url\(([^)]+\.woff2)\)', css)):
    css = css.replace('url(%s)' % m, 'url(data:font/woff2;base64,%s)' % b64(os.path.join(VENDOR, m)))
html = re.sub(r'<link rel="preconnect" href="https://fonts.googleapis.com">.*?\n', '', html, count=1)
html = re.sub(r'<link href="https://fonts.googleapis.com/css2[^>]*>', '<style>' + css + '</style>', html, count=1)
assert 'fonts.googleapis' not in html and 'cdnjs' not in html

with open(OUT, 'w') as f:
    f.write(html)
print('wrote %s (%.1f MB)' % (OUT, len(html.encode()) / 1e6))
