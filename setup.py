from pathlib import Path
import os,plistlib,subprocess,shutil
home=Path.home()
root=home/'.t3/sidebar-activity'
slot=root/'0.1.18'
name='local.t3.sidebar-activity'
service='gui/'+str(os.getuid())
plist=home/'Library/LaunchAgents'/(name+'.plist')
subprocess.run(['/usr/bin/python3',str(Path(__file__).with_name('patch.py')),'install'],check=True)
plist.parent.mkdir(parents=True,exist_ok=True)
for file in ('patch.py','sidebar.js','test.cjs','setup.py'):
    src=Path(__file__).resolve().with_name(file)
    if src!=slot/file:shutil.copyfile(src,slot/file)
spec=dict(Label=name,ProgramArguments=['/usr/bin/python3',str(slot/'patch.py'),'auto'],
          WatchPaths=['/Applications/T3 Code (Beta).app/Contents/Resources/app.asar','/Applications/T3 Code (Beta).app/Contents/Info.plist'],
          StartInterval=300,RunAtLoad=True,ThrottleInterval=20,ProcessType='Background',
          EnvironmentVariables=dict(PATH='/opt/homebrew/bin:/usr/bin:/bin:/usr/local/bin'),
          StandardOutPath=str(root/'updates.log'),StandardErrorPath=str(root/'updates.log'))
if plist.exists():
    if plistlib.loads(plist.read_bytes()).get('ProgramArguments')!=spec['ProgramArguments']:raise ValueError('Different agent')
    subprocess.run(['launchctl','bootout',service+'/'+name],check=False)
plist.write_bytes(plistlib.dumps(spec))
subprocess.run(['plutil','-lint',str(plist)],check=True)
subprocess.run(['launchctl','bootstrap',service,str(plist)],check=True)
