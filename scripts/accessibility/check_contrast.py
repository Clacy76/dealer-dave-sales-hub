import asyncio,json,os
from pathlib import Path
from playwright.async_api import async_playwright
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  context=await browser.new_context(viewport={"width":1280,"height":1800})
  page=await context.new_page()
  key=os.environ.get('LOVABLE_BROWSER_SUPABASE_STORAGE_KEY')
  session=os.environ.get('LOVABLE_BROWSER_SUPABASE_SESSION_JSON')
  cookies=json.loads(os.environ.get('LOVABLE_BROWSER_SUPABASE_COOKIES_JSON') or '[]')
  if cookies: await context.add_cookies([{**c,'url':'http://localhost:8080'} for c in cookies])
  await page.goto('http://localhost:8080')
  if key and session: await page.evaluate('([k,v])=>localStorage.setItem(k,v)',[key,session])
  for mode in ['light','dark']:
   for path in ['', 'integrations','inventory','print','leads','trade-ins','inspect','inventory-manager','deals','conversations','onboarding','admin']:
    await page.goto('http://localhost:8080/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/'+path)
    await page.locator('.workspace-content').wait_for(timeout=30000)
    await page.wait_for_timeout(1000)
    await page.evaluate("m=>document.documentElement.setAttribute('data-theme',m)", mode)
    results=await page.evaluate("""()=>{const probe=document.createElement('div');document.body.append(probe);const c=document.createElement('canvas').getContext('2d');function rgb(v){probe.style.color=v;c.fillStyle=getComputedStyle(probe).color;c.fillRect(0,0,1,1);return [...c.getImageData(0,0,1,1).data].slice(0,3).map(x=>x/255)}function l(v){return rgb(v).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0)}const pairs=[['--foreground','--background'],['--muted-foreground','--card'],['--warning','--card'],['--success','--card'],['--input','--background'],['--primary-foreground','--primary']];const style=getComputedStyle(document.documentElement);const r=pairs.map(([f,b])=>{let a=l(style.getPropertyValue(f)),z=l(style.getPropertyValue(b));return [f,(Math.max(a,z)+.05)/(Math.min(a,z)+.05)]});probe.remove();return r}""")
    print(mode,path or 'dashboard',results)
    for token,ratio in results:
     assert ratio >= (3 if token == '--input' else 4.5), (mode,path,token,ratio)
    await page.screenshot(path='/tmp/browser/contrast/'+mode+'-'+(path or 'dashboard')+'.png')
  await page.set_viewport_size({'width':390,'height':844})
  await page.goto('http://localhost:8080/d/18e41ad9-fe06-407b-9533-d02c7c1830b9/integrations')
  await page.locator('.workspace-content').wait_for(timeout=30000)
  for mode in ['light','dark']:
   await page.evaluate("m=>document.documentElement.setAttribute('data-theme',m)",mode)
   await page.screenshot(path='/tmp/browser/contrast/mobile-'+mode+'.png')
   print('mobile overflow',mode,await page.evaluate('document.documentElement.scrollWidth>innerWidth'))
  await page.get_by_role('button',name='Mode',exact=True).click()
  await page.get_by_role('radio',name='Night',exact=True).click()
  await page.wait_for_timeout(3500)
  await page.keyboard.press('Escape')
  await page.reload()
  await page.locator('.workspace-content').wait_for(timeout=30000)
  assert await page.get_attribute('html','data-theme') == 'dark'
  await page.get_by_role('button',name='Mode',exact=True).click()
  await page.get_by_role('radio',name='Day',exact=True).click()
  await page.wait_for_timeout(3500)
  await page.keyboard.press('Escape')
  await page.reload()
  await page.locator('.workspace-content').wait_for(timeout=30000)
  assert await page.get_attribute('html','data-theme') == 'light'
  print('Theme control and reload persistence passed')
  await browser.close()
asyncio.run(main())
