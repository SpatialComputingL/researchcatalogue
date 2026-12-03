"""Performance/behaviour check. Usage: python tools/check.py [base_url]
Needs: pip install playwright && playwright install chromium"""
import json
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8765/index.html"

OBS = """
window.__lt = [];
new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push(Math.round(e.duration)))).observe({type:'longtask', buffered:true});
"""


def take(page):
    return page.evaluate("(() => { const a = window.__lt.slice(); window.__lt.length = 0; return a; })()")


def dom(page):
    return page.evaluate("document.querySelectorAll('*').length")


def scale(page):
    return page.evaluate("window.__catalogueCanvas && window.__catalogueCanvas.getScale()")


def run(p, name, size, mobile):
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport=size, is_mobile=mobile, has_touch=mobile)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script(OBS)
    page.goto(BASE + "?nocache=1")
    page.wait_for_timeout(4500)
    res = {"env": name, "dom_start": dom(page), "scale_start": scale(page), "load_long": take(page)}
    if not mobile:
        page.mouse.move(size["width"] / 2, size["height"] / 2)
        for _ in range(10):
            page.mouse.wheel(0, -120)
            page.wait_for_timeout(60)
        page.wait_for_timeout(900)
        res["zoom_long"] = take(page)
        res["scale_zoomed"] = scale(page)
    page.evaluate("""(() => {
      const g = window.__cataloguePanels;
      const n = g.graph.nodes.find(x => x.title === 'Calculations') || g.graph.nodes[0];
      g.openNode(n.id); })()""")
    page.wait_for_timeout(2500)
    res["open_long"] = take(page)
    res["dom_panels"] = dom(page)
    res["scale_after_open"] = scale(page)
    try:
        page.evaluate("(() => { const p = window.__cataloguePanels; const n = p.graph.nodes[3]; p.startTourStop({nodeId: n.id}, 0, 1); })()")
        page.wait_for_timeout(2500)
        res["tour_long"] = take(page)
    except Exception as exc:  # noqa: BLE001
        res["tour_long"] = f"skipped: {exc}"[:80]
    res["errors"] = errors
    browser.close()
    return res


def main():
    with sync_playwright() as p:
        out = [
            run(p, "desktop", {"width": 1440, "height": 900}, False),
            run(p, "mobile", {"width": 390, "height": 844}, True),
        ]
    ok = True
    for r in out:
        longs = [x for k in ("zoom_long", "open_long", "tour_long") if isinstance(r.get(k), list) for x in r[k]]
        r["worst_long_task"] = max([0] + longs)
        print(json.dumps(r))
        if r["errors"]:
            ok = False
    sys.exit(0 if ok else 1)


main()
