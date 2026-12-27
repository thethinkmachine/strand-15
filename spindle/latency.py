"""Optional local latency comparison with Playwright and Chromium.

Pass one or more site directories. Times run from dispatch to the first
animation frame observing Ready, excluding physical input and scanout.
"""

import os
import shutil
import sys
from pathlib import Path
from statistics import median
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or shutil.which("chromium"))
    for folder in sys.argv[1:] or [Path(__file__).resolve().parents[1] / "site"]:
        page = browser.new_page(viewport={"width": 1350, "height": 950})
        site = Path(folder)
        files = {p.name: p for p in site.iterdir() if p.is_file()}

        def serve(r):
            p = files.get(urlparse(r.request.url).path.lstrip("/"))
            if p:
                r.fulfill(path=p)
            else:
                r.abort()

        page.route("**/*", serve)
        page.on("pageerror", lambda e: print(e))
        page.goto("http://localhost:8177/index.html#os")
        page.locator("#os-bezel").scroll_into_view_if_needed()
        page.wait_for_function('document.querySelector("#os-state").textContent==="Ready"')
        print(folder, flush=True)
        rows = page.evaluate("""async () => {
        const b=document.querySelector('#os-bezel'), canvas=document.querySelector('#os-display');
        const ready=document.querySelector('#os-state');
        const frame=()=>new Promise(f=>requestAnimationFrame(f));
        const log={};
        async function act(name, fn){
          await frame();
          const start=performance.now();
          fn();await frame();
          for(let i=0;ready.textContent!=='Ready';i++){if(i>600)throw new Error(ready.textContent);await frame()}
          if(name)(log[name]??=[]).push(performance.now()-start);
        }
        function mouse(kind,x,y) {
          let r=canvas.getBoundingClientRect();
          // Synthetic mouse sequences stay in this canvas. No pointer capture required.
          return new PointerEvent('pointer'+kind,{pointerId:1,button:0,clientX:r.x+(x+.5)*r.width/160,clientY:r.y+(y+.5)*r.height/120});
        }
        canvas.setPointerCapture=()=>{};
        const move=(name,x,y)=>act(name,()=>canvas.dispatchEvent(mouse('move',x,y)));
        const click=(name,x,y)=>act(name,()=>{canvas.dispatchEvent(mouse('down',x,y));canvas.dispatchEvent(mouse('up',x,y))});
        const reset=()=>act('',()=>document.querySelector('#os-desktop').click());
        const key=(name,key)=>act(name,()=>b.dispatchEvent(new KeyboardEvent('keydown',{key})));
        for(let i=0;i<3;i++){
          await reset(); await click("Notes",10,68);
          for(const c of 'abcdefghij')await key('Letter',c);
          await act('',()=>{for(const key of 'xy'.repeat(45))b.dispatchEvent(new KeyboardEvent('keydown',{key}))});
          await act("Press title",()=>canvas.dispatchEvent(mouse("down",49,22)));
          await move('First drag',51,24);
          for(let j=0;j<8;j++)await move("Drag",52+j%2,24);
          await act('',()=>canvas.dispatchEvent(mouse('up',53,24)));
          await key("Backspace","Backspace");
          await reset();await click("Paint",10,91);
          await act("",()=>canvas.dispatchEvent(mouse("down",60,60)));
          for(let j=0;j<16;j++)await move("Stroke",62+j*2,60);
          await act('',()=>canvas.dispatchEvent(mouse("up",92,60)));
          await reset();await click("Calculator",42,114);
          await key("Digit","6");
        }
        if (document.querySelector('#os-engine').value !== "tm") throw Error("wrong engine");
        return log;
        }""")
        print("Action, Samples, Median ms, Max ms")
        for k, v in rows.items():
            print(k, len(v), round(median(v), 1), round(max(v), 1), sep=", ", flush=True)
        page.close()
    browser.close()
