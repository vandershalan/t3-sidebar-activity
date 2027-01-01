"""Maintain the local T3 desktop frontend. No writes inside the app bundle."""
import ctypes, fcntl, hashlib, json, os, plistlib, re, shutil, struct, subprocess, sys, tempfile
from pathlib import Path
from datetime import datetime
root=Path.home()/'.t3/sidebar-activity'
# T3 remembers the absolute path chosen in its Custom Frontend dialog.
slot=root/'0.1.18'
target=slot/'client'
app=Path('/Applications/T3 Code (Beta).app/Contents')
archive=app/'Resources/app.asar'
here=Path(__file__).resolve().parent
def digest(b): return hashlib.sha256(b).hexdigest()
def unpack(out):
    with archive.open('rb') as f:
        _,size,_,length=struct.unpack('<4I',f.read(16))
        tree=json.loads(f.read(length))
        for key in 'apps/server/dist/client'.split('/'): tree=tree['files'][key]
        def visit(node,p):
            if 'files' in node:
                p.mkdir()
                for name,sub in node['files'].items():
                    if name in ('','.','..') or '/' in name: raise ValueError('Unsafe path')
                    visit(sub,p/name)
            else:
                if node.get('unpacked'):
                    data=(Path(str(archive)+'.unpacked')/'apps/server/dist/client'/p.relative_to(out)).read_bytes()
                else:
                    f.seek(8+size+int(node['offset']))
                    data=f.read(node['size'])
                if len(data)!=node['size'] or digest(data)!=node['integrity']['hash']: raise ValueError(p)
                p.write_bytes(data)
        visit(tree,out)
def patch(client):
    index=client/'index.html'
    html=index.read_text()
    if 'type="importmap"' in html: raise ValueError('Unexpected import map')
    entry,=re.findall(r'src="/assets/(index-[\w-]+.js)"',html)
    main,=set(re.findall(r'\bmain-[\w-]+\.js',(client/'assets'/entry).read_text()))
    src=(client/'assets'/main).read_text()
    def one(pattern):
        found=list(re.finditer(pattern,src))
        if len(found)!=1: raise ValueError('Incompatible T3 layout: '+pattern)
        return found[0]
    def sub(pattern,replacement):
        nonlocal src
        m=one(pattern)
        src=src[:m.start()]+replacement(m)+src[m.end():]
    # Match structural keys, allowing the bundler to rename local variables.
    selector=one(r'function ([\w$]+)\(([\w$]+)\)\{return \2\.boringSidebarEnabled\}')[1]
    sub(r'[\w$]+\('+re.escape(selector)+r'\)',lambda m:'t3Activity.useFolders('+m[0]+')')
    header=one(r'\(0,([\w$]+)\.jsxs\)\(`div`,\{className:`flex shrink-0 items-center`,children:\[([\w$]+),([\w$]+)\]\}\)(?=.{0,220}isolate flex items-center gap-1)')
    pos=header.start(2)
    src=src[:pos]+'(0,'+header[1]+'.jsx)(t3Activity.Controls,{}),'+src[pos:]
    sub(r'(activeThreads:[\w$]+\?\.section!==`active`\|\|[\w$]+\.order===null\?)([\w$]+\.activeThreads)(?=:)',lambda m:m[1]+'t3Activity.active('+m[2]+')')
    sub(r'(visibleWorkingThreads:[\w$]+\}=[\w$]+,[\w$]+=[\w$]+===null\?null:)([\w$]+\([\w$]+,[\w$]+,[\w$]+\))(?=\.map)',lambda m:m[1]+'t3Activity.folders('+m[2]+')')
    react=one(r'([\w$]+)\.useSyncExternalStore\)\([\w$]+\.subscribe,[\w$]+\.getSnapshot\),[\w$]+=[\w$]+\([\w$]+\),\[[\w$]+,[\w$]+\]=[\w$]+\([\w$]+,!1,')[1]
    sub(r'let [\w$]+=[\w$]+\.scopeKey===[\w$]+\?[\w$]+\.count:10,[\w$]+=[\w$]+\(\{threads:([\w$]+),scopedProjectKeys:',lambda m:react+'.useEffect(()=>{t3Activity.remember('+m[1]+')},['+m[1]+']);'+m[0])
    sub(r'\[\.\.\.([\w$]+),\.\.\.([\w$]+===null\?[\w$]+:[\w$]+\.flatMap\([\w$]+\)),\.\.\.',lambda m:'[...t3Activity.sections('+m[1]+','+m[2]+'),...')
    sub(r'(snoozedThreadCount:[\w$]+\.length,children:\(0,[\w$]+\.jsxs\)\()\x60ul\x60,\{ref:(?=[\w$]+,role:\x60presentation\x60,className:[\w$]+\(\x60relative flex flex-col gap-px\x60)',lambda m:m[1]+'t3Activity.Split,{listRef:')
    for marker in ('pinned-header','pinned-divider','draft-sessions'):
        if '`'+marker+'`' not in src:raise ValueError('Missing list marker: '+marker)
    if 'latestUserAuthoredMessageAt' not in ''.join(p.read_text() for p in (client/'assets').glob('ownerWindow-*.js')): raise ValueError('Unsupported thread data')
    src+='\n;'+(here/'sidebar.js').read_text().replace('Z.',react+'.')
    subprocess.run(['node','--input-type=module','--check'],input=src.encode(),check=True)
    asset='main-activity-'+digest(src.encode())[:16]+'.js'
    (client/'assets'/asset).write_text(src)
    mapping=json.dumps({'imports':{'/assets/'+main:'/assets/'+asset}})
    pos=html.index('    <script type="module"')
    index.write_text(html[:pos]+'    <script type="importmap" data-local-t3-activity>'+mapping+'</script>\n'+html[pos:])
    return asset
def state():
    stat=archive.stat()
    return dict(version=plistlib.loads((app/'Info.plist').read_bytes())['CFBundleShortVersionString'],
        stamp=stat.st_mtime_ns,size=stat.st_size,code=digest(Path(__file__).read_bytes()+(here/'sidebar.js').read_bytes()))
def run(mode):
    before=state()
    failed=root/'incompatible.json'
    if mode=='auto':
        if failed.exists() and json.loads(failed.read_text())==before:return
        cfg=json.loads((root.parent/'userdata/desktop-settings.json').read_text())
        if cfg.get('customFrontend')!={'directory':str(target)}:return
        if (target/'activity.json').exists() and json.loads((target/'activity.json').read_text())==before:return
    if mode=='stage':
        stage=Path(sys.argv[2]);unpack(stage);print(patch(stage));return
    if mode not in ('auto','install','undo'):raise ValueError('Use install, auto or undo')
    if mode=='install':
        slot.mkdir(parents=True,exist_ok=True)
    if (target.exists() and not (slot/'version').exists()) or target.is_symlink():raise ValueError('Unknown frontend directory')
    with (root/'update.lock').open('w') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX)
        with tempfile.TemporaryDirectory(dir=root) as tmp:
            new=Path(tmp)/'client'
            unpack(new)
            if mode!='undo':
                try:
                    asset=patch(new)
                except (ValueError,subprocess.CalledProcessError):
                    failed.write_text(json.dumps(before))
                    raise
                print(datetime.now(),before['version'],asset,flush=True)
                (new/'activity.json').write_text(json.dumps(before))
            if before!=state(): raise RuntimeError('Application changed during build')
            # Exchange only complete builds. Retain the previous tree for recovery.
            if not target.exists():
                new.rename(target)
            else:
                libc=ctypes.CDLL(None,use_errno=True)
                if libc.renamex_np(os.fsencode(new),os.fsencode(target),2)!=0:raise OSError(ctypes.get_errno(),'swap failed')
                backup=root/'previous-client'
                if backup.exists():shutil.rmtree(backup)
                new.rename(backup)
            (slot/'version').write_text(before['version'])
            (target/'index.html').touch()
            failed.unlink(missing_ok=True)
if __name__=='__main__':run(sys.argv[1] if len(sys.argv)>1 else 'auto')
