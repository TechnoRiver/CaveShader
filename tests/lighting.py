"""Check startup defaults and measure the four shader controls at a locked camera."""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright

def main():
    options = argparse.ArgumentParser(description=__doc__)
    options.add_argument('--browser', help='Local Chromium executable')
    options.add_argument('--software', action='store_true')
    args = options.parse_args()
    flags = ['--disable-dev-shm-usage']
    if args.software:
        flags += ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    with sync_playwright() as pl:
        browser = pl.chromium.launch(executable_path=args.browser, args=flags)
        page = browser.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        url = Path(__file__).resolve().parents[1].joinpath('index.html').as_uri()
        page.goto(url+'?test')
        assert not errors, errors
        assert page.evaluate("""() => state.camera==='back' && $('camera').value==='back'
            && state.quality===2 && $('preview').value==='2' && $('samples').value==='8'
            && dimensions($('size').value).join('x')==='720x720'""")
        page.evaluate("""() => {
          state.camera='portrait';
          resize(228,360);
          window.measureFrame=()=>{
            draw(14,1,1);
            const data=new Uint8Array(canvas.width*canvas.height*4);
            gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,data);
            if(gl.getError()||gl.isContextLost()) throw Error('WebGL failure');
            return data;
          };
          window.baseline=measureFrame();
        }""")
        for setting in ['repeat', 'skinScatter', 'mineralScatter', 'occlusion', 'bump']:
            result = page.evaluate("""key=>{
              const original=opt[key];
              if(key!=='repeat')opt[key]=0;
              const next=measureFrame();
              if(key!=='repeat')opt[key]=original;
              let peak=0,changed=0;
              for(let i=0;i<next.length;i+=4){
                let delta=Math.max(...[0,1,2].map(j=>Math.abs(next[i+j]-baseline[i+j])));
                if(delta>=2)changed++;
                peak=Math.max(peak,delta);
              }
              return {changed,peak};
            }""",setting)
            print(setting, result, flush=True)
            assert not errors, errors
            if setting=='repeat':
                assert result['changed']==0, 'Same view produced different frames'
            else:
                assert result['changed']>10, f'{setting} had little or no effect'
        browser.close()

if __name__=='__main__':
    main()
