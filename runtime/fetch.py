"""Fetch just the portable QEMU subset and a verified Ubuntu disk.
Never installs software on the host. Uses only the lab data directory."""
from pathlib import Path
import os, sys, hashlib, tarfile, urllib.request, urllib.error, time, re, json
from concurrent.futures import ThreadPoolExecutor, as_completed
BASE=Path(__file__).resolve().parents[2]/'UbuntuLab-data'
CACHE=BASE/'cache'
QEMU=BASE/'qemu'
for p in (BASE,CACHE,QEMU): p.mkdir(exist_ok=True)
def get(url,timeout=65,headers=None):
    return urllib.request.urlopen(urllib.request.Request(url,headers=headers or {}),timeout=timeout)
def data(urls):
    for _ in range(3):
        for url in urls:
            try:
                with get(url,25) as f: return f.read()
            except Exception as e: print('Retry',url,type(e).__name__,str(e)[:85],flush=True)
    raise RuntimeError('Sources unavailable for '+urls[0])
def sha(filename):
    with open(filename,'rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def fetch(urls,expected,dest,size=None):
    if dest.exists() and sha(dest)==expected:return
    temp=dest.with_suffix(dest.suffix+'.partial')
    # A previous run may have stopped after the last byte, before the rename.
    if temp.exists() and (size is None or temp.stat().st_size==size) and sha(temp)==expected:
        os.replace(temp,dest)
        return
    for i in range(4):
        for url in urls:
            try:
                offset=temp.stat().st_size if temp.exists() else 0
                if offset and size and offset>=size: offset=0
                headers={'Range':f'bytes={offset}-'} if offset else {}
                with get(url,90,headers) as src:
                    if src.status==206:
                        span=re.fullmatch(r'bytes (\d+)-(\d+)/(\d+|\*)',src.headers.get('Content-Range',''))
                        if not span or int(span[1])!=offset or int(span[2])<offset:
                            raise ValueError('Unexpected content range')
                        total=int(span[3]) if span[3]!='*' else int(span[2])+1
                    else:
                        offset=0
                        total=int(src.headers.get('Content-Length',0))
                    total=size or total
                    with open(temp,'ab' if offset else 'wb') as out:
                        mark=time.monotonic()
                        while True:
                            chunk=src.read(512*1024)
                            if not chunk:break
                            out.write(chunk)
                            if time.monotonic()-mark>10:
                                print(dest.name,round(out.tell()/2**20,1),'of',round(total/2**20,1),'MiB',flush=True);mark=time.monotonic()
                # Ubuntu cloud images often have no preset length. Preserve
                # a short response instead of clearing it as a digest failure.
                if total and temp.stat().st_size<total:continue
                if sha(temp)!=expected:
                    print('Digest mismatch',url,flush=True)
                    temp.write_bytes(b'')
                    continue
                os.replace(temp,dest)
                print('Verified',dest.name,dest.stat().st_size,flush=True)
                return
            except urllib.error.HTTPError as e:
                if e.code==416 and offset and size is None:
                    # The server cannot resume this (possibly stale) image.
                    temp.write_bytes(b'')
                print('Retry',url,'HTTP',e.code,flush=True)
            except Exception as e:print('Retry',url,type(e).__name__,str(e)[:110],flush=True)
    raise RuntimeError('Failed to get a verified copy of '+dest.name)
def ubuntu():
    fname='ubuntu-24.04-minimal-cloudimg-amd64.img'
    srcs=['https://cloud-images.ubuntu.com/minimal/releases/noble/release/','https://mirrors.nju.edu.cn/ubuntu-cloud-images/minimal/releases/noble/release/']
    dest=BASE/'ubuntu-24.04-base.qcow2'
    record=BASE/'ubuntu-image.json'
    if record.exists() and dest.exists() and sha(dest)==json.loads(record.read_text())['sha256']:
        print('Existing Ubuntu disk verified');return
    if dest.exists() or any(BASE.glob('*.qcow2')):
        raise RuntimeError('Refusing to replace a base disk in an existing lab. Restore it from the matching backup, or rebuild in an empty directory.')
    sums=data([srcs[0]+'SHA256SUMS']).decode()
    digest=next((line.split()[0] for line in sums.splitlines() if line.endswith(fname)),'')
    if not re.fullmatch('[a-f0-9]{64}',digest):
        raise RuntimeError('Ubuntu 24.04 image was not found in the official checksum list.')
    print('Canonical SHA256',digest,flush=True)
    fetch([x+fname for x in srcs[::-1]],digest,dest)
    if dest.open('rb').read(4)!=b'QFI\xfb':raise ValueError('Invalid QCOW2 header')
    record.write_text(json.dumps(dict(url=srcs[0]+fname,sha256=digest),indent=2))
MIRRORS=['https://mirrors.ustc.edu.cn/msys2/mingw/ucrt64/','https://mirrors.tuna.tsinghua.edu.cn/msys2/mingw/ucrt64/','https://repo.msys2.org/mingw/ucrt64/']
PREFIX='mingw-w64-ucrt-x86_64-'
def database():
    db=CACHE/'ucrt64.db'
    if not db.exists():
        # Match package hashes against the upstream package index.
        db.write_bytes(data([p+'ucrt64.db' for p in MIRRORS[::-1]]))
    result={}
    with tarfile.open(db) as t:
        for m in t:
            if not m.name.endswith('/desc'):continue
            rec={s.splitlines()[0].strip('%'):'\n'.join(s.splitlines()[1:]) for s in t.extractfile(m).read().decode('utf-8','replace').strip().split('\n\n') if s.strip()}
            if 'NAME' in rec:result[rec['NAME'].removeprefix(PREFIX)]=rec
    return result
def unpack(name,rec):
    fname=rec['FILENAME']
    if Path(fname).name!=fname or not re.fullmatch('[a-f0-9]{64}',rec['SHA256SUM']):
        raise ValueError('Invalid package record: '+name)
    part=CACHE/fname
    fetch([p+fname for p in MIRRORS],rec['SHA256SUM'],part,int(rec['CSIZE']))
    with tarfile.open(part,'r|*') as t:
        for m in t:
            path=Path(m.name)
            if not m.isfile() or path.is_absolute() or '..' in path.parts or not m.name.startswith('ucrt64/'):continue
            rel=m.name.removeprefix('ucrt64/')
            # Only the headless x86 tools, firmware, license files and runtime DLLs.
            if rel.startswith('bin/') and rel.lower().endswith('.dll') or rel in ('bin/qemu-system-x86_64.exe','bin/qemu-img.exe') or rel.startswith(('share/qemu/','share/licenses/','lib/qemu/')):
                target=(QEMU/rel).resolve()
                if not target.is_relative_to(QEMU):raise RuntimeError('Unexpected archive path')
                target.parent.mkdir(parents=True,exist_ok=True)
                target.write_bytes(t.extractfile(m).read())
    return name
def qemu():
    lock=Path(__file__).with_name('msys2.lock.json')
    if lock.exists() and len(sys.argv)==2:
        db=json.loads(lock.read_text(encoding='utf-8'))
        print('Using verified package lock:',len(db),'archives',flush=True)
        # Executables can appear before their DLLs. Do not launch a partial installation.
        marker=QEMU/'.preparing'
        marker.touch()
        with ThreadPoolExecutor(max_workers=4) as pool:
            tasks=[pool.submit(unpack,k,r) for k,r in db.items()]
            try:
                for done,task in enumerate(as_completed(tasks),1):
                    task.result()
                    if done%10==0 or done==len(tasks):print('QEMU',done,'/',len(tasks),flush=True)
            except BaseException:
                for task in tasks:task.cancel()
                raise
        marker.unlink(missing_ok=True)
        return
    db=database()
    def deps(name):
        if name not in db:return []
        return [re.split(r'[><=]',x)[0].removeprefix(PREFIX) for x in db[name].get('DEPENDS','').splitlines()]
    names={'qemu','qemu-common','qemu-image-util'}
    for _ in range(15):names|={d for k in names for d in deps(k)}
    names|={'gcc-libs','libwinpthread','libgcc','libstdc++'}
    missing=names-set(db)
    names-=missing
    print('QEMU',db['qemu']['VERSION'],len(names),'packages,',round(sum(int(db[k]['CSIZE']) for k in names)/2**20),'MiB available. Virtual dependencies:',sorted(missing),flush=True)
    if 'list' in sys.argv:
        print(','.join(sorted(names)))
        return
    def extract_group(group):
        with ThreadPoolExecutor(max_workers=4) as pool:
            tasks={pool.submit(unpack,k,db[k]):k for k in group if k in db}
            for future in as_completed(tasks):future.result()
    if 'core' in sys.argv:
        extract_group(['qemu','qemu-common','qemu-image-util']);return
    args=[k for k in sys.argv[2:] if k!='list']
    if args:extract_group(args);return
    extract_group(sorted(names,key=lambda k:-int(db[k]['CSIZE'])))
    (BASE/'qemu-packages.json').write_text(json.dumps({k:{'file':db[k]['FILENAME'],'sha256':db[k]['SHA256SUM']} for k in sorted(names)},indent=2))
if __name__=='__main__':
    if 'ubuntu' in sys.argv:ubuntu()
    if 'qemu' in sys.argv:qemu()

