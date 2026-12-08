import json, pathlib, urllib.request, urllib.parse, time, re
root=pathlib.Path('music')
root.mkdir(exist_ok=True)
tracks=json.loads((root/'selection.json').read_text())
out=[]
def request(url):
    for attempt in range(4):
        try:
            return urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'AJugarJuan/1.13 (https://github.com/JMRB92/-A-JUGAR-JUAN-; offline folk music collection)'}),timeout=90).read()
        except Exception:
            if attempt==3: raise
            time.sleep(3*(attempt+1))
for t in tracks:
    query=urllib.parse.urlencode({'action':'query','format':'json','titles':'File:'+t['file'],'prop':'imageinfo','iiprop':'url|extmetadata|mime'})
    pages=json.loads(request('https://commons.wikimedia.org/w/api.php?'+query))['query']['pages']
    page=next(iter(pages.values()))
    info=page['imageinfo'][0]
    meta=info['extmetadata']
    license=meta.get('LicenseShortName',{}).get('value','')
    license_url=meta.get('LicenseUrl',{}).get('value','')
    if not re.fullmatch(r'CC BY(?:-SA)? [34]\.0',license) or not license_url.startswith('https://creativecommons.org/'):
        raise RuntimeError('License not verified: '+t['file']+' '+license)
    name=t['id']+'.ogg'
    audio=request(info['url'])
    if not audio.startswith(b'OggS') or len(audio)<1000: raise RuntimeError('Invalid audio '+name)
    (root/name).write_bytes(audio)
    out.append(dict(id=t['id'],name=t['name'],artist=t['artist'],file=name,source=info['descriptionurl'],license=license,licenseUrl=license_url,bytes=len(audio)))
    time.sleep(0.5)
assert len(out)==25
(root/'library.json').write_text(json.dumps(out,ensure_ascii=False,indent=2))
(root/'CREDITS.md').write_text('# Música tradicional — Fundación Joaquín Díaz / Wikimedia Commons\n\nGrabaciones originales sin modificar.\n\n'+'\n'.join('- '+t['name']+' — '+t['artist']+'; Fundación Joaquín Díaz. ['+t['license']+']('+t['licenseUrl']+') · [Fuente]('+t['source']+')' for t in out))
print('Verified and downloaded',len(out),'tracks')
