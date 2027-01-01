const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const client=process.env.HOME+'/.t3/sidebar-activity/0.1.18/client';
const dir=process.argv[2]||client;
const html=fs.readFileSync(dir+'/index.html','utf8');
const map=html.match(/<script type="importmap".*?<\/script>/)[0];
const [main]=Object.keys(JSON.parse(map.split('>')[1].split('<')[0]).imports);
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
 const page=await browser.newPage({viewport:{width:290,height:600}});
 page.setDefaultTimeout(4000);
 const errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',route=>{
   const url=new URL(route.request().url()),p=url.pathname;
   if(url.hostname!=='test.local')return route.abort();
   if(p==='/')return route.fulfill({contentType:'text/html',body:map+'<div id="root"></div><script type=module>import "'+main+'"</script>'});
   if(!/^\/assets\/[\w.-]+\.js$/.test(p))return route.abort();
   if(p.includes('main-activity-'))return route.fulfill({contentType:'text/javascript',body:fs.readFileSync(dir+p,'utf8')+
   `\nwindow.api=t3Activity;window.groups=Nne;E6.createRoot(document.getElementById("root")).render(Z.createElement(function Demo(){
 const h=Z.createElement, row=k=>h('li',{key:k,style:{height:35}},k);
 return h('div',null,h(api.Controls),h('div',{'data-slot':'scroll-area-viewport',style:{height:510,overflow:'auto'}},h(api.Split,{children:[[row('draft-sessions'),row('pinned-header'),...Array.from({length:18},(_,i)=>row('pin'+i)),row('pinned-divider'),...Array.from({length:40},(_,i)=>row('thread'+i))],null]})))
}));`});
   return route.fulfill({path:path.resolve(dir)+p});
 });
 await page.goto('http://test.local/');
 assert.deepEqual(errors,[]);
 await page.getByLabel('Ustawienia sortowania').waitFor();
 async function order(){return page.evaluate(()=>{
 const row=(id,projectId,s,r)=>({id,environmentId:'local',projectId,latestUserAuthoredMessageAt:'2026-01-0'+s,latestRun:{status:'completed',completedAt:'2026-01-0'+r}});
 const rows=[row('A','one',1,5),row('B','two',3,4),row('C','one',2,3)];
 const sorted=api.active(rows);
 const projects=['one','two'].map(projectId=>({projectId,memberProjectRefs:[{projectId,environmentId:'local'}]}));
 const folders=api.folders(groups(projects,sorted,()=>true));
 return [sorted.map(t=>t.id).join(''),folders.map(g=>g.threads.map(t=>t.id).join('')).join('/')];
 })}
 assert.deepEqual(await order(),['BCA','B/CA']);
 await page.getByLabel('Ustawienia sortowania').click();
 await page.getByRole('switch',{name:'Grupuj po projektach'}).click();
 await page.getByRole('switch',{name:'Sortuj też projekty'}).uncheck();
 assert.deepEqual(await order(),['BCA','CA/B']);
 await page.getByRole('switch',{name:'Sortuj też projekty'}).click();
 await page.getByRole('switch',{name:'Odpowiedzi modelu'}).click();await page.getByRole('switch',{name:'Mojej wiadomości'}).click();
 assert.deepEqual(await order(),['ABC','AC/B']);
 await page.reload();await page.getByLabel('Ustawienia sortowania').waitFor();
 assert.deepEqual(await order(),['ABC','AC/B']);
 await page.getByLabel('Ustawienia sortowania').click();
 await page.getByRole('switch',{name:'Mojej wiadomości'}).click();
 assert.deepEqual(await order(),['ABC','AC/B']);
 assert.equal(await page.evaluate(()=>{
 const old={id:'old',environmentId:'x',latestRun:{status:'completed',completedAt:'2026-01-03'}};
 const fresh={id:'new',environmentId:'x',latestUserAuthoredMessageAt:'2026-01-04',latestRun:{status:'running'}};
 const failed={id:'error',environmentId:'x',latestRun:{status:'failed',completedAt:'2026-01-05'}};
 return api.active([failed,old,fresh]).map(x=>x.id).join(',');
 }), 'new,old,error');
 await page.getByRole('switch',{name:'Mojej wiadomości'}).click();
 await page.getByRole('switch',{name:'Odpowiedzi modelu'}).click();
 await page.getByRole('switch',{name:'Przypięte na dole'}).click();
 await page.keyboard.press('Escape');
 const bar=page.getByRole('separator');
 const pos=async()=>await bar.boundingBox();
 const before=await pos();
 await page.mouse.move(110,before.y+5);await page.mouse.down();await page.mouse.move(110,before.y-85,{steps:8});await page.mouse.up();
 const after=await pos();assert.ok(Math.abs(before.y-after.y-90)<2);
 const panes=page.locator('[data-activity-scroll]');
 const scroll=async()=>panes.evaluateAll(els=>els.map(e=>e.scrollTop));
 for(const i of [0,1]){
   const rect=await panes.nth(i).boundingBox();
   await page.mouse.move(90,rect.y+15);await page.mouse.wheel(0,125);
   await page.waitForFunction(i=>document.querySelectorAll('[data-activity-scroll]')[i].scrollTop>0,i);
   if(!i)assert.equal((await scroll())[1],0);
 }
 assert.deepEqual(await scroll(),[125,125]);
 await page.reload();await bar.waitFor();
 assert.ok(Math.abs((await pos()).y-after.y)<2);
 await page.getByLabel('Ustawienia sortowania').click();
 assert.ok(await page.getByRole('switch',{name:'Przypięte na dole'}).isChecked());
 assert.deepEqual(await order(),['ABC','AC/B']);
 assert.deepEqual(errors,[]);
 console.log('PASS controls, sort, folders, off, split drag, independent scroll, reload');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
