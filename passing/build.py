"""Build a standalone offline 2.0 edition from the shipped Project Superstar assets."""
from pathlib import Path
import re
import sys

root = Path(sys.argv[1]) if len(sys.argv)>1 else Path('.')
src = Path(__file__).resolve().parent
html = (root/'index.html').read_text()
bundle = re.search(r'<script type="module" crossorigin src="([^"]+)"></script>', html)
css = re.search(r'<link rel="stylesheet" crossorigin href="([^"]+)">', html)
js = (root/bundle[1]).read_text()
def patch(old,new):
    global js
    if js.count(old)!=1: raise ValueError('Unexpected base build at '+old[:80])
    js=js.replace(old,new)

# Integrate stride phase from elapsed time to avoid snapping when running speed changes.
patch('let e=6.5+Math.min(8,t*1.15),n=this.animTime*e,','let n=this.stridePhase,')
patch('if(this.animTime+=e,this.kickTimer>0', 'if(this.stridePhase=((this.stridePhase||0)+e*(6.5+Math.min(8,t*1.15)))%(2*Math.PI),this.animTime+=e,this.kickTimer>0')
patch('-Math.sign(t.x||1)*3.2','-Math.tanh(t.x/6)*3.2')
# Preserve the original scene, career, input raycasts, animation rigs and competition flows.
patch('this.defenders[0]&&this.defenders[0].rig.triggerKick(`kick`),this.physics.launch(r,','this.physics.launch(r,')
patch('BALL_RADIUS:.16','BALL_RADIUS:.11')
patch('!this.physics.scored&&!this.gkSaved&&this.gk){','!this.physics.scored&&!this.gkSaved&&this.gk&&t){')
patch('window.addEventListener(`pointercancel`,this._onUp)', 'window.addEventListener(`pointercancel`,this._cancel=()=>{this.isDragging=false;this.activePointerId=null;this.clearPreview()})')
patch('window.removeEventListener(`pointercancel`,this._onUp)', 'window.removeEventListener(`pointercancel`,this._cancel)')
patch('this.mode===`keeper-dive`?this._resolveKeeperDive()', 'this.points.push(this._extractPoint(e)),this.mode===`keeper-dive`?this._resolveKeeperDive()')
patch('let t={targets:{type:', 'let t={passing:{type:`open-play`,title:`Passing & Finishing Lab`,stat:`passing`},targets:{type:')
patch('[{id:`targets`,name:`Top-Bins Targets`', '[{id:`passing`,name:`Passing & Finishing Lab`,desc:`Try every delivery against live defenders. Tap grass to steer your first touch or swipe during flight for a first-time finish.`,badge:`2.0`},{id:`targets`,name:`Top-Bins Targets`')
extension='\n'.join((src/file).read_text() for file in ['physics.js','gestures.js','movement.js','gameplay.js','pad.js','controls.js'])
patch('Gu.init(),document.addEventListener', ';(()=>{'+extension+'\ninstallPhysics(Lu,W,Z);installGestures(zu,W);installGameplay(Bu,W,Q,Z);installControls(Gu);})();Gu.init(),document.addEventListener')
# Standalone files run directly. Hosted copies register their own scoped offline shell.
patch('`serviceWorker`in navigator&&window.addEventListener',
      'location.protocol!=="file:"&&`serviceWorker`in navigator&&window.addEventListener')
html=html.replace(bundle[0],'<script type="module">'+js.replace('</script','<\\/script')+'</script>')
html=html.replace(css[0],'<style>'+(root/css[1]).read_text()+(src/'pad.css').read_text()+'</style>')
html=re.sub(r'  <link rel="(?:manifest|apple-touch-icon|icon)"[^>]*>\n','',html)
html=html.replace('PROJECT SUPERSTAR — Road to Glory','SUPERSTAR 3D 2.0 — Passing &amp; Finishing')
release=root/'release-2.0'
release.mkdir(exist_ok=True)
assets='<link rel="manifest" href="./manifest.webmanifest"><link rel="apple-touch-icon" href="../apple-touch-icon.png">'
html=html.replace('</head>', '<script>if(location.protocol!=="file:")document.write('+repr(assets)+')</script></head>')
(release/'Superstar-3D-2.0.html').write_text(html)

