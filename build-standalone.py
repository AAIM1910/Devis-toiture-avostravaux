#!/usr/bin/env python3
# Génère devis-toiture-standalone.html (1 seul fichier, minifié). Outils : npm i terser clean-css-cli html-minifier-terser (dans /tmp/afm)
import base64,subprocess,os,sys
BIN=os.environ.get('MINBIN','/tmp/afm/node_modules/.bin')
def run(cmd,inp): return subprocess.run(cmd,input=inp,capture_output=True,text=True,check=True).stdout
h=open('index.html').read()
b64=lambda f,m:'data:%s;base64,%s'%(m,base64.b64encode(open(f,'rb').read()).decode())
css=run([BIN+'/cleancss'],open('style.css').read())
h=h.replace('<link rel="stylesheet" href="style.css">','<style>'+css+'</style>')
for f,m in [('logo.jpg','image/jpeg'),('tampon.jpg','image/jpeg')]:
    h=h.replace('src="%s"'%f,'src="%s"'%b64(f,m))
for s in ['mini-pdf.js','cgv.js','app.js']:
    js=run([BIN+'/terser','--compress','--mangle'],open(s).read()) if s!='cgv.js' else open(s).read().split('\n',1)[-1]
    h=h.replace('<script src="%s"></script>'%s,'<script>'+js.replace('</script>','<\\/script>')+'</script>')
open('devis-toiture-standalone.html','w').write(run([BIN+'/html-minifier-terser','--collapse-whitespace','--remove-comments'],h))
print(os.path.getsize('devis-toiture-standalone.html'))
