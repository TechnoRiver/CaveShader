#!/usr/bin/env python3
"""Offline frame renderer for the same WebGL pipeline as the interactive player."""
from pathlib import Path
import argparse
import base64
import time
from playwright.sync_api import sync_playwright

def positive(value):
    n = int(value)
    if n < 1:
        raise argparse.ArgumentTypeError('Expected a positive integer')
    return n

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--mode', choices=['story', 'walk', 'cave'], default='story')
    parser.add_argument('--camera', choices=['hero','back','film','wide','portrait','side'], default='back')
    parser.add_argument('--time', type=float, default=14.0)
    parser.add_argument('--frames', type=positive, default=1)
    parser.add_argument('--fps', type=positive, default=24)
    parser.add_argument('--samples', type=positive, default=8)
    parser.add_argument('--quality', type=int, choices=range(4), default=2)
    parser.add_argument('--size', default='720x720', help='WIDTHxHEIGHT')
    parser.add_argument('--offset', type=float, default=0)
    parser.add_argument('--speed', type=float, default=.85)
    parser.add_argument('--seed', type=int, default=43)
    parser.add_argument('--shutter', type=float, default=0, help='Exposure in frames')
    parser.add_argument('--aperture', type=float, default=.006)
    parser.add_argument('--output', type=Path, default=Path('renders'))
    parser.add_argument('--browser', type=Path, help='Local Chromium executable')
    parser.add_argument('--software', action='store_true')
    parser.add_argument('--resume', action='store_true', help='Skip existing frame names')
    a = parser.parse_args()
    w, h = map(positive, a.size.lower().split('x'))
    if a.time < 0 or not 0 <= a.shutter <= 1:
        parser.error('Use nonnegative time and shutter between 0 and 1')
    a.output.mkdir(exist_ok=True, parents=True)
    errors = []
    with sync_playwright() as pl:
        args = ['--disable-dev-shm-usage']
        if a.software:
            args += ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
        browser = pl.chromium.launch(executable_path=str(a.browser.resolve()) if a.browser else None,
                                     headless=True, args=args)
        try:
            page = browser.new_page()
            page.on('pageerror', lambda exc: errors.append(str(exc)))
            page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
            page.goto(Path(__file__).resolve().with_name('index.html').as_uri()+'?test')
            if errors:
                raise RuntimeError(errors[0])
            page.evaluate("""args => {
                Object.assign(state,args.settings);
                opt.seed=args.seed;
                resize(args.w,args.h);
                if(gl.drawingBufferWidth!==args.w||gl.drawingBufferHeight!==args.h)
                  throw Error('Requested size is too large for the drawing buffer');
            }""", dict(w=w,h=h,seed=a.seed,
                       settings=dict(mode=a.mode,camera=a.camera,dist=a.offset,
                                     speed=a.speed,aperture=a.aperture)))
            for i in range(a.frames):
                out = a.output / f'{a.mode}-{a.camera}-{i:06d}.png'
                if out.exists():
                    if a.resume:
                        continue
                    raise FileExistsError(f'{out} exists. Select a fresh output folder or use --resume.')
                start = time.perf_counter()
                t = a.time + i / a.fps
                for j in range(a.samples):
                    error = page.evaluate("""p => {
                        draw(p.t,p.q,p.samples,p.shutter,p.j);
                        return gl.isContextLost() ? -1 : gl.getError();
                    }""", dict(t=t,q=a.quality,samples=a.samples,shutter=a.shutter/a.fps,j=j))
                    if error or errors:
                        raise RuntimeError(errors[0] if errors else f'WebGL error {error}')
                encoded = page.evaluate("canvas.toDataURL('image/png').split(',')[1]")
                data = base64.b64decode(encoded,validate=True)
                if data[:8] != bytes.fromhex('89504e470d0a1a0a') or errors:
                    raise RuntimeError(errors[0] if errors else 'Invalid frame')
                tmp = out.with_suffix('.part')
                tmp.write_bytes(data)
                tmp.replace(out)
                print(f'{i+1}/{a.frames}  {t:.4f}s  {out}  {time.perf_counter()-start:.1f}s', flush=True)
        finally:
            browser.close()

if __name__ == '__main__':
    main()
