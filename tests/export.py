"""Run the frame selector, reset, PNG and short movie export in Chromium."""
import argparse
from pathlib import Path
import struct
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--browser', help='Local Chromium executable')
    parser.add_argument('--software', action='store_true')
    args = parser.parse_args()
    flags = ['--disable-dev-shm-usage']
    if args.software:
        flags += ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    with sync_playwright() as pl, TemporaryDirectory() as tmp:
        browser = pl.chromium.launch(executable_path=args.browser, args=flags)
        p = browser.new_page(accept_downloads=True)
        p.set_default_timeout(450000)
        errors = []
        p.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        p.on('pageerror', lambda e: errors.append(str(e)))
        url = Path(__file__).resolve().parents[1].joinpath('index.html').as_uri()
        p.goto(url+'?test')
        p.evaluate("()=>{$('loading').hidden=true;updateOutput()}")
        assert not errors, errors
        assert p.evaluate("[state.camera,state.quality,$('ratio').value,dimensions($('size').value)]") == [
            'back', 2, 'square', [720, 720]]
        for frame, size in [('wide', [1280, 720]), ('portrait', [720, 1280]),
                            ('ref', [720, 1264]), ('stills', [720, 1308]), ('square', [720, 720])]:
            p.select_option('#ratio', frame)
            assert p.evaluate('dimensions(720)') == size
        p.click('[data-mode=walk]')
        p.click('[data-mode=cave]')
        assert p.evaluate("state.mode==='cave' && $('camera').disabled")
        p.select_option('#ratio', 'wide')
        p.click('#reset')
        assert p.evaluate('state.camera==="back" && state.time===14 && dimensions(720)[1]===720 && state.quality===2 && opt.bump===1')
        print('Frame selector, mode controls and reset OK', flush=True)
        p.evaluate("()=>{$('samples').value=4}")
        with p.expect_download() as event:
            p.click('#still')
        path = Path(tmp, 'still.png')
        event.value.save_as(path)
        assert struct.unpack('>II', path.read_bytes()[16:24]) == (720, 720)
        print(event.value.suggested_filename, flush=True)
        p.evaluate("()=>{$('samples').value=1;$('size').value=360;$('duration').value=.13;updateOutput()}")
        with p.expect_download() as event:
            p.click('#movie')
        movie = Path(tmp, event.value.suggested_filename)
        event.value.save_as(movie)
        assert movie.suffix in ('.mp4', '.webm') and movie.stat().st_size > 1024
        print(movie.name, flush=True)
        assert not errors, errors
        assert p.evaluate("!gl.isContextLost() && !gl.getError()")
        browser.close()


if __name__ == '__main__':
    main()
