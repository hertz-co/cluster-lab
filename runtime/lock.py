"""Record the MSYS2 archives actually used, with upstream SHA-256 pins."""
from pathlib import Path
from fetch import CACHE, database, sha
import json

def generate():
    if not (CACHE/'ucrt64.db').is_file():
        raise RuntimeError("Missing MSYS2 package database")
    records=database()
    keyed={r["FILENAME"]: r for r in records.values()}
    out={}
    for file in sorted(CACHE.glob('*.pkg.tar.zst')):
        r=keyed[file.name]
        if sha(file)!=r["SHA256SUM"] or file.stat().st_size!=int(r["CSIZE"]):
            raise RuntimeError(f"Unexpected contents of {file.name}")
        out[r["NAME"]]={k:r[k] for k in ('FILENAME','SHA256SUM','CSIZE')}
        out[r["NAME"]]['LICENSE']=r.get('LICENSE','')
        out[r["NAME"]]['URL']=r.get('URL','')
    if not any('qemu-' in k for k in out):
        raise RuntimeError("Missing QEMU archives")
    dest=Path(__file__).with_name('msys2.lock.json')
    dest.write_text(json.dumps(out,indent=2,ensure_ascii=True,sort_keys=True)+'\n',encoding='utf8')
    print("Verified",len(out),"archives. Lock created.")
if __name__=='__main__': generate()

