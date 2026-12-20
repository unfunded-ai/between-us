"""Run with Playwright, Google Chrome and Playwright WebKit installed.
Exercise the real game menu using simulated orientations without a level sample.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright


def check(browser, options, url):
    page = browser.new_page(**options, reduced_motion="reduce")
    page.add_init_script("""
        window.addEventListener('deviceorientation', e => {
            if (e.isTrusted) e.stopImmediatePropagation();
        }, true);
        Object.defineProperty(DeviceOrientationEvent,'requestPermission',{
            value: () => Promise.resolve('granted')
        });
        window.tiltRight = d => {
            const a = (screen.orientation?.angle ?? window.orientation ?? 0)*Math.PI/180;
            const sample = new Event('deviceorientation');
            Object.assign(sample,{beta:d*Math.sin(a),gamma:d*Math.cos(a)});
            window.dispatchEvent(sample);
        };
    """)
    page.goto(url)
    for selector in ['#cover', '#to-cards', '[data-classic]', '[data-game=labyrinth]', '.maze-play']:
        page.locator(selector).tap()
    page.locator('.maze-intro').wait_for(state='hidden')
    canvas = page.locator('.maze-area canvas')

    # The first route starts in the top lane. Track the actual white ball.
    def position():
        return canvas.evaluate("""c => {
            const p=c.getContext('2d').getImageData(0,0,c.width,Math.round(c.height*.2)).data;
            let count=0, x=0;
            for(let i=0;i<p.length;i+=4){
                if(p[i]>245 && p[i+3]>230){count++;x+=i/4%c.width;}
            }
            return Math.round(x/count*562/c.width);
        }""")

    start = position()
    timer = page.locator('.maze-clock b')
    page.wait_for_timeout(250)
    assert timer.inner_text() == '0:00.0', "Clock started before the ball moved"
    for angle in [6, 7, 5, 6, 5, 4]:
        page.evaluate('d=>tiltRight(d)', angle)
        page.wait_for_timeout(90)
    assert position() > start + 30, "Angled start froze"
    page.evaluate('tiltRight(42)')
    page.wait_for_timeout(100)
    page.evaluate('tiltRight(-7)')
    page.wait_for_timeout(240)
    before = position()
    page.evaluate('tiltRight(-6)')
    page.wait_for_timeout(240)
    assert position() < before, "Steep reading disabled tilt"
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    page.evaluate('tiltRight(5)')
    page.wait_for_timeout(300)
    before = position()
    page.wait_for_timeout(300)
    assert position() > before, "Tilt failed after resuming"
    page.evaluate('tiltRight(0)')
    page.wait_for_timeout(480)
    stopped = position()
    page.wait_for_timeout(300)
    assert position() == stopped, "Ball continued to drift"
    page.locator('#menu-button').tap()
    paused = timer.text_content()
    assert paused != '0:00.0'
    assert page.locator('.maze-route-label span').inner_text() == 'Paused at ' + paused
    page.wait_for_timeout(350)
    assert timer.text_content() == paused, "Clock continued while menu was open"
    page.locator('#sheet-close').tap()
    page.locator('.maze-reset').tap()
    assert timer.inner_text() == '0:00.0' and position() == start
    page.close()


if __name__ == '__main__':
    root = Path(__file__).resolve().parents[1] / "app"
    handler = partial(SimpleHTTPRequestHandler, directory=str(root))
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            for engine in [pw.chromium, pw.webkit]:
                browser = engine.launch(headless=True, channel="chrome" if engine.name=="chromium" else None)
                try:
                    check(browser, pw.devices['iPhone 13'], f'http://127.0.0.1:{server.server_port}/')
                    print(engine.name, 'passed')
                finally:
                    browser.close()
        finally:
            server.shutdown()
