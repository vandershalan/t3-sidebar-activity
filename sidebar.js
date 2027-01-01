// Loaded in the T3 main module. Z is React, Q is the JSX runtime.
const t3Activity = (() => {
  const key = 'local.t3.activity.v1', historyKey = key + '.replies';
  const defaults = { enabled:true, trigger:'user', folders:false, projects:true, pinsBelow:false };
  function read(k) {
    try { return JSON.parse(localStorage.getItem(k)) } catch { return null }
  }
  function load() {
    const raw = read(key);
    const cfg = {...defaults};
    for (const k of ['enabled','folders','projects','pinsBelow'])
      if (typeof raw?.[k] === 'boolean') cfg[k] = raw[k];
    if (['user','model','both'].includes(raw?.trigger)) cfg.trigger = raw.trigger;
    return cfg;
  }
  let cfg = load();
  const watchers = new Set();
  function notify() { for (const fn of watchers) fn() }
  function subscribe(fn) { watchers.add(fn); return () => watchers.delete(fn) }
  const useConfig = () => Z.useSyncExternalStore(subscribe, () => cfg);
  function change(patch) {
    cfg = {...cfg,...patch};
    try { localStorage.setItem(key,JSON.stringify(cfg)) } catch {}
    notify();
  }
  const previous = new Map();
  function restore() {
    const entries = read(historyKey);
    if (Array.isArray(entries)) for (const row of entries)
      if (Array.isArray(row) && typeof row[0]==='string' && Number.isFinite(row[1]))
        previous.set(row[0],Math.max(previous.get(row[0])||0,row[1]));
  }
  restore();
  window.addEventListener('storage', e => {
    if (e.key===key || !e.key) { cfg=load(); notify() }
    if (e.key===historyKey) restore();
  });
  const time = x => Date.parse(x) || 0;
  const id = t => t.environmentId + ':' + t.id;
  const response = t => t.latestRun?.status==='completed' ? time(t.latestRun.completedAt) : 0;
  // A new run replaces latestRun before its answer arrives.
  function remember(rows) {
    let dirty=false;
    for (const t of rows) {
      const n=response(t);
      if (n > (previous.get(id(t))||0)) { previous.set(id(t),n); dirty=true }
    }
    if (!dirty) return;
    const entries=[...previous].sort((a,b)=>b[1]-a[1]).slice(0,2000);
    try { localStorage.setItem(historyKey,JSON.stringify(entries)) } catch {}
  }
  function stamp(t) {
    const sent=t.latestUserAuthoredMessageAt===undefined?t.latestUserMessageAt:t.latestUserAuthoredMessageAt;
    return Math.max(cfg.trigger==='model'?0:time(sent),
      cfg.trigger==='user'?0:Math.max(response(t),previous.get(id(t))||0));
  }
  function ranked(rows,score) {
    return rows.map(t=>[t,score(t)]).sort((a,b)=>b[1]-a[1]).map(pair=>pair[0]);
  }
  function active(rows) {
    return cfg.enabled ? ranked(rows,stamp) : rows;
  }
  function folders(groups) {
    return cfg.enabled && cfg.projects ? ranked(groups,g=>g.threads.length?stamp(g.threads[0]):0) : groups;
  }
  function useFolders(native) {
    const c=useConfig();
    return c.folders || (!c.enabled && native);
  }
  function sections(pins,threads) {
    return cfg.pinsBelow ? [...threads,...pins] : [...pins,...threads];
  }
  function Split({children,listRef,...props}) {
    const h=Z.createElement, c=useConfig(), root=Z.useRef(null);
    const [rows,more]=children;
    const start=rows.findIndex(x=>x?.key==='pinned-header');
    const end=rows.findIndex(x=>x?.key==='pinned-divider');
    const split=start>=0 && end>start+1;
    const sizeKey=key+'.pinSize';
    const [ratio,setRatio]=Z.useState(()=>Number(read(sizeKey))||0.22);
    const [height,setHeight]=Z.useState(0);
    const drag=Z.useRef(null);
    Z.useLayoutEffect(()=>{
      if(!split)return;
      const box=root.current,viewport=box.closest('[data-slot="scroll-area-viewport"]') || box.parentElement;
      const measure=()=>{
        const top=box.getBoundingClientRect().top-viewport.getBoundingClientRect().top+viewport.scrollTop;
        const pad=parseFloat(getComputedStyle(box.parentElement).paddingBottom)||0;
        setHeight(Math.max(0,Math.floor(viewport.clientHeight-top-pad)));
      };
      const observer=new ResizeObserver(measure);
      observer.observe(viewport);
      measure();
      return ()=>observer.disconnect();
    },[split]);
    if(!split)return h('ul',{...props,ref:listRef},children);
    const pins=rows.slice(start,end), rest=[...rows.slice(0,start),...rows.slice(end),more];
    const available=Math.max(2,height-10), min=Math.min(65,available/2);
    const clamp=n=>Math.min(available-min,Math.max(min,n));
    const pixels=clamp(ratio*available);
    const resize=(n,save)=>{
      const next=clamp(n)/available;
      setRatio(next);
      if(save)try{localStorage.setItem(sizeKey,JSON.stringify(next))}catch{}
    };
    const dir=c.pinsBelow?-1:1;
    const pane=(isPin,items)=>h('section',{key:isPin?'pins':'rest','aria-label':isPin?'Przypięte':'Pozostałe wątki',
      style:{display:'flex',flexDirection:'column',minHeight:0,flex:isPin?'0 0 '+pixels+'px':'1 1 0',overflow:'hidden'}},
      isPin && h('div',{style:{display:'flex',gap:6,alignItems:'center',height:24,flexShrink:0,
        paddingLeft:10,fontSize:12,fontWeight:500,opacity:.72}},'Przypięte'),
      h('ul',{'data-activity-scroll':isPin?'pinned':'threads',className:'relative flex flex-col gap-px',
        style:{flex:'1 1 0',overflowY:'auto',overscrollBehavior:'contain',minHeight:0,scrollbarWidth:'thin',
          listStyle:'none',padding:0,margin:0,overflowAnchor:'none'}},items));
    const bar=h('div',{key:'split',role:'separator',tabIndex:0,'aria-label':'Rozmiar przypiętych wątków',
      'aria-orientation':'horizontal','aria-valuenow':Math.round(100*pixels/available),
      title:'Przeciągnij, aby zmienić wysokość. Dwuklik przywraca domyślną.',
      style:{height:10,flexShrink:0,cursor:'row-resize',touchAction:'none',userSelect:'none',display:'grid',
        placeItems:'center',WebkitAppRegion:'no-drag',background:'linear-gradient(#8885,#8885) center/100% 1px no-repeat'},
      onPointerDown:e=>{
        if(e.button!==0)return;
        e.preventDefault();e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current={y:e.clientY,size:pixels,id:e.pointerId};
      },
      onPointerMove:e=>{const d=drag.current;if(d?.id===e.pointerId)resize(d.size+dir*(e.clientY-d.y),false)},
      onPointerUp:e=>{const d=drag.current;if(d?.id===e.pointerId){resize(d.size+dir*(e.clientY-d.y),true);drag.current=null}},
      onLostPointerCapture:()=>{drag.current=null},
      onDoubleClick:()=>resize(available*.22,true),
      onKeyDown:e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();e.stopPropagation();
        resize(pixels+dir*(e.key==='ArrowDown'?12:-12),true)}}},
      h('span',{style:{width:32,height:4,borderRadius:4,background:'currentColor',opacity:.36}}));
    const pinned=pane(true,pins),main=pane(false,rest);
    return h('div',{...props,ref:listRef,style:{...props.style,minHeight:0,flex:'0 0 auto'}},
      h('style',null,'[data-activity-scroll] > * { flex-shrink: 0 !important }'),
      h('div',{ref:root,style:{display:'flex',flexDirection:'column',height,minHeight:0}},
        c.pinsBelow?[main,bar,pinned]:[pinned,bar,main]));
  }
  function Controls() {
    const c=useConfig(), h=Z.createElement, panel=Z.useRef(null), btn=Z.useRef(null);
    const user=c.enabled && c.trigger!=='model',model=c.enabled && c.trigger!=='user';
    function triggers(u,m){change({enabled:u||m,trigger:u&&m?'both':m?'model':'user'})}
    const toggleRow=(title,on,action)=>h('button',{type:'button',role:'switch','aria-checked':on,onClick:action,
      style:{display:'flex',alignItems:'center',justifyContent:'space-between',gap:9,minHeight:32,
        width:'100%',textAlign:'left',cursor:'pointer'}},title,
      h('span',{style:{display:'flex',width:28,height:16,padding:2,borderRadius:9,flexShrink:0,boxSizing:'border-box',
        background:on?'#168768':'#8887',justifyContent:on?'flex-end':'flex-start'}},
        h('span',{style:{width:12,height:12,borderRadius:9,background:'white'}})));
    const check=(name,title)=>toggleRow(title,c[name],()=>change({[name]:!c[name]}));
    const heading=text=>h('div',{style:{opacity:.68,fontSize:12,fontWeight:500,margin:'7px 0 2px'}},text);
    const line=()=>h('div',{style:{borderTop:'1px solid #8884',margin:'7px 0'}});
    function toggle(){
      const p=panel.current, b=btn.current.getBoundingClientRect();
      if(p.matches(':popover-open')) return p.hidePopover();
      p.style.left=Math.max(6,Math.min(innerWidth-282,b.right-270))+'px';
      p.style.top=(b.bottom+5)+'px';
      p.style.maxHeight=Math.max(80,innerHeight-b.bottom-14)+'px';
      p.showPopover();
    }
    return h(Z.Fragment,null,
      h('button',{ref:btn,type:'button','aria-label':'Ustawienia sortowania',title:'Sortowanie i przypięte wątki',
        'aria-haspopup':'dialog',onClick:toggle,className:'flex size-7 shrink-0 items-center justify-center rounded-[var(--control-radius)] hover:bg-sidebar-row-hover [&>svg]:text-[var(--sidebar-icon-color)] hover:[&>svg]:text-sidebar-foreground active:[&>svg]:text-sidebar-foreground',
        style:{WebkitAppRegion:'no-drag',cursor:'pointer',position:'relative'}},
        h('svg',{width:16,height:16,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.75,strokeLinecap:'round'},
          h('path',{d:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h5m4 0h9'}),
          ...[[9,6],[15,12],[10,18]].map(([cx,cy])=>h('circle',{key:cy,cx,cy,r:2})))),
      h('div',{ref:panel,popover:'auto',role:'dialog','aria-label':'Układ wątków',
        onToggle:e=>btn.current?.setAttribute('aria-expanded',String(e.currentTarget.matches(':popover-open'))),
        style:{position:'fixed',margin:0,inset:'auto',width:'min(276px, 96vw)',fontSize:13,
          padding:'10px 14px',border:'1px solid #8884',borderRadius:12,overflowY:'auto',
          WebkitAppRegion:'no-drag',background:'var(--popover,Canvas)',color:'var(--popover-foreground,CanvasText)',
          boxShadow:'0 8px 26px #0003'}},
        heading('Przenieś na górę po'),
        toggleRow('Mojej wiadomości',user,()=>triggers(!user,model)),
        toggleRow('Odpowiedzi modelu',model,()=>triggers(user,!model)),
        line(),check('folders','Grupuj po projektach'),
        c.folders && check('projects','Sortuj też projekty'),
        line(),check('pinsBelow','Przypięte na dole')));
  }
  return {Controls,Split,useFolders,active,folders,remember,change,sections};
})();
