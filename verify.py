import patch, tempfile, shutil, json
from pathlib import Path
with tempfile.TemporaryDirectory() as tmp:
    patch.root=Path(tmp)/'sandbox'
    patch.slot=patch.root/'0.1.18'
    patch.target=patch.slot/'client'
    patch.run('install')
    assert (patch.target/'activity.json').is_file()
    (patch.target/'activity.json').unlink()
    (patch.slot/'version').write_text('0.1.17')
    (patch.target/'index.html').write_text('old')
    cfg=Path(tmp)/'userdata/desktop-settings.json'
    cfg.parent.mkdir()
    cfg.write_text(json.dumps({'customFrontend':{'directory':str(patch.target)}}))
    patch.run('auto')
    index=patch.target/'index.html'
    assert 'data-local-t3-activity' in index.read_text()
    assert (patch.root/'previous-client/index.html').read_text()=='old'
    stamp=index.stat().st_mtime_ns
    patch.run('auto')
    assert index.stat().st_mtime_ns==stamp
    old=patch.state()
    patch.state=lambda:dict(old,version='0.1.19')
    patch.run('auto')
    assert index.stat().st_mtime_ns!=stamp
    stamp=index.stat().st_mtime_ns
    patch.state=lambda:dict(old,version='0.1.20')
    def bad(client):
        client.mkdir()
        (client/'index.html').write_text('incompatible')
    patch.unpack=bad
    try:patch.run('auto')
    except ValueError:pass
    else:raise AssertionError()
    assert index.stat().st_mtime_ns==stamp
    cfg.write_text('{}')
    patch.run('auto')
    print('PASS upgrade, no-op, incompatible build, opt-out')
