import asyncio, json, sys, os
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
SHOTS=ROOT/'tests'/'shots'; SHOTS.mkdir(exist_ok=True)
from playwright.async_api import async_playwright
SF=os.environ.get('STOCKFISH_JS','node_modules/stockfish.js/stockfish.js')  # npm i stockfish.js@10.0.2
URL=(ROOT/'index.html').as_uri()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx=await b.new_context(viewport={'width':390,'height':844},device_scale_factor=2)
        async def sf(route): await route.fulfill(path=SF, content_type='application/javascript', headers={'Access-Control-Allow-Origin':'*'})
        await ctx.route('**/stockfish.js', sf)
        page=await ctx.new_page()
        errs=[]
        page.on('console', lambda m: m.type=='error' and errs.append(m.text))
        page.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)))
        await page.goto(URL); await page.wait_for_timeout(500)
        await page.screenshot(path=str(SHOTS)+'/home.png', full_page=True)
        # book legality
        r=await page.evaluate('''()=>window.__vs.BOOK.map(([n,l])=>{const g=new Chess();for(const s of l.split(' ')){if(!g.move(s))return n+' BAD '+s;}return null}).filter(Boolean)''')
        print('book errors:', r)
        # parsing
        cases=await page.evaluate('''()=>{const v=window.__vs;const g=new Chess();
          const t=['e4','Кf3','Nf3','кf3','e2e4','Кс3','b4','Сb5','0-0'];
          const typed=t.map(x=>[x,v.normalizeTyped(x),v.matchMove(g,v.normalizeTyped(x)).map(m=>m.san)]);
          const sp=['конь эф три','е4','e2 e4','пешка е четыре','конь f3','слон цэ четыре','короткая рокировка','Конь F3','ферзь аш пять','дэ два дэ четыре'].map(x=>[x,v.parseSpoken(x)]);
          const g2=new Chess('r1bqkbnr/pppp1ppp/2n5/4p3/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq - 0 3');
          const cap=['exd4','ed4','Кxd4',':d4'].map(x=>[x,v.matchMove(g2,v.normalizeTyped(x)).map(m=>m.san)]);
          const speech=['Nf3','exd5','O-O','e8=Q+','Qxf7#'].map(v.sanSpeech);
          return {typed,sp,cap,speech};}''')
        print(json.dumps(cases,ensure_ascii=False,indent=0))
        # sprints
        for key,label in [('color','Цвет поля'),('diag','Диагонали'),('knight','Маршрут коня'),('attack','Бьёт ли фигура')]:
            await page.click(f'.step:has-text("{label}")')
            for i in range(8):
                await page.wait_for_timeout(300)
                nx=page.locator('#nx')
                if await nx.count(): await nx.click(); continue
                await page.locator('.opts .btn').first.click()
            await page.wait_for_timeout(400)
            if key=='attack': await page.screenshot(path=str(SHOTS)+'/sprint.png')
            await page.click('#back'); await page.wait_for_timeout(200)
        # memory
        await page.click('.step:has-text("Запомни позицию")'); await page.wait_for_timeout(300)
        await page.screenshot(path=str(SHOTS)+'/memory.png')
        await page.wait_for_timeout(5700)
        for i in range(3):
            await page.locator('.opts .btn').first.click(); await page.wait_for_timeout(1800)
        await page.screenshot(path=str(SHOTS)+'/memory_done.png', full_page=True)
        await page.click('#hm')
        # mental, tap mode
        await page.click('.step:has-text("Партия в уме")'); await page.wait_for_timeout(200)
        await page.click('#pace button[data-p="0"]')
        for i in range(5): await page.click('#go'); await page.wait_for_timeout(100)
        await page.screenshot(path=str(SHOTS)+'/mental.png')
        for i in range(3):
            await page.locator('.opts .btn').first.click(); await page.wait_for_timeout(1800)
        await page.screenshot(path=str(SHOTS)+'/mental_done.png', full_page=True)
        await page.click('#hm')
        # game level 1 builtin
        await page.click('.step:has-text("Партия вслепую")'); await page.wait_for_timeout(200)
        await page.click('#lv button[data-l="1"]'); await page.click('#cl button[data-c="w"]'); await page.click('#md button[data-k="empty"]')
        await page.click('#start'); await page.wait_for_timeout(300)
        await page.fill('#inp','e4'); await page.click('#send'); await page.wait_for_timeout(1500)
        # keypad: knight f3
        await page.click('#kp [data-pc="N"]'); await page.click('#kp [data-f="f"]'); await page.click('#kp [data-r="3"]'); await page.click('#kp [data-c="go"]'); await page.wait_for_timeout(1500)
        await page.fill('#inp','Кf6'); await page.click('#send'); await page.wait_for_timeout(300)
        st=await page.text_content('#status'); print('illegal status:', st)
        await page.screenshot(path=str(SHOTS)+'/game.png', full_page=True)
        hist=await page.evaluate('document.querySelector("#ml").innerText'); print('moves:', hist)
        await page.click('#resign') if False else None
        page.once('dialog', lambda d: asyncio.ensure_future(d.accept()))
        await page.click('#resign'); await page.wait_for_timeout(200); await page.click('[data-y]'); await page.wait_for_timeout(400)
        await page.screenshot(path=str(SHOTS)+'/game_over.png', full_page=True)
        # stockfish level
        await page.click('#again'); await page.wait_for_timeout(200)
        await page.click('#lv button[data-l="5"]'); await page.click('#cl button[data-c="b"]'); await page.click('#md button[data-k="blind"]')
        await page.click('#start'); await page.wait_for_timeout(9000)
        ready=await page.evaluate('[window.__vs.Engine.ready, window.__vs.Engine.failed]'); print('SF ready/failed', ready)
        lm=await page.text_content('.lastmove'); st=await page.text_content('#status'); print('engine first move:', lm, '|', st)
        await page.fill('#inp','e5'); await page.click('#send'); await page.wait_for_timeout(3000)
        lm=await page.text_content('.lastmove'); print('engine 2nd:', lm, await page.text_content('#info'))
        await page.screenshot(path=str(SHOTS)+'/game_blind.png', full_page=True)
        print('ERRORS:', errs)
        await b.close()
asyncio.run(main())
