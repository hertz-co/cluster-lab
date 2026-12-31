"""Personal lab backup: ship only the reproducible inputs, never VM state."""
from pathlib import Path
import hashlib, json, zipfile, sys, re, os
ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT.parent/'UbuntuLab-data'
DEST=ROOT.parent/'ClusterLab-Ubuntu.zip'
def digest(path):
    with path.open('rb') as f: return hashlib.file_digest(f,'sha256').hexdigest()

def selected():
    data=('ubuntu-24.04-base.qcow2','ubuntu-24.04-tools.qcow2','ubuntu-image.json','installer.json',
          'ubuntu-22.04.5-live-server-amd64.iso')
    for item in data:yield BASE/item
    for item in sorted((BASE/'qemu').rglob('*')):
        if not item.is_file():continue
        part=item.relative_to(BASE/'qemu')
        if not item.resolve().is_relative_to(BASE/'qemu'):raise ValueError(part)
        if part.parts[0]=='bin' and (part.suffix.lower()=='.dll' or part.name in ('qemu-system-x86_64.exe','qemu-img.exe')):
            yield item
        if part.as_posix().startswith(('lib/qemu/','share/qemu/','share/licenses/')):
            yield item
    for name in ('dist/index.html','README.md','启动 Ubuntu 实验室.cmd','build.mjs','package.json','package-lock.json','THIRD_PARTY.md'):
        yield ROOT/name
    for pattern in ('src/*.css','src/*.js','src/page.html','runtime/*.cjs','runtime/*.py','runtime/msys2.lock.json','tests/*.cjs','tests/*.py','examples/*.sh','examples/*.conf','examples/*.dat','examples/*.yaml','examples/*.c'):
        for item in sorted(ROOT.glob(pattern)):yield item

def verify(path):
    with zipfile.ZipFile(path) as z:
        names=z.namelist()
        if len(names)!=len(set(names)):raise RuntimeError('Duplicate entries')
        info={item.filename:item.file_size for item in z.infolist()}
        for file in selected():
            name=file.relative_to(ROOT.parent).as_posix()
            if not file.is_file() or info.get(name)!=file.stat().st_size:raise ValueError(name)
        if any(re.search(r'(seed\.img|node\d+\.qcow2|check\d+\.qcow2|\.vars\.fd|\.git/|__pycache__|tests/artifacts/|node_modules/)',name) for name in names):
            raise RuntimeError('Unexpected mutable content')
        for need in ('cluster-lab/dist/index.html','cluster-lab/runtime/server.cjs','UbuntuLab-data/qemu/bin/qemu-system-x86_64.exe','UbuntuLab-data/qemu/bin/qemu-img.exe','cluster-lab/启动 Ubuntu 实验室.cmd'):
            if need not in names:raise ValueError(need)
        error=z.testzip()
        if error:raise RuntimeError('CRC failed for '+error)
        print('Verified archive and all',len(names),'entries,',path.stat().st_size,'bytes',flush=True)
    return digest(path)

def pack():
    for file,record in [('ubuntu-22.04.5-live-server-amd64.iso','installer.json'),('ubuntu-24.04-base.qcow2','ubuntu-image.json')]:
        if digest(BASE/file)!=json.loads((BASE/record).read_text())['sha256']:raise RuntimeError('Wrong image: '+file)
    files=list(selected())
    for f in files:
        if not f.is_file() or f.is_symlink() or not f.resolve().is_relative_to(ROOT.parent):raise ValueError(str(f))
    temp=DEST.with_suffix('.zip.part')
    if DEST.exists() or temp.exists():raise FileExistsError('Choose a new archive name or move the previous personal backup first.')
    with zipfile.ZipFile(temp,mode='x',compression=zipfile.ZIP_DEFLATED,compresslevel=3,allowZip64=True) as z:
        for f in files:
            name=f.relative_to(ROOT.parent).as_posix()
            if f.stat().st_size>100*1024**2:print('Adding',name,flush=True)
            method=zipfile.ZIP_STORED if f.suffix in ('.iso','.qcow2') else zipfile.ZIP_DEFLATED
            z.write(f,name,compress_type=method)
    fingerprint=verify(temp)
    temp.rename(DEST)
    with DEST.with_suffix('.zip.sha256').open('x',encoding='ascii') as f:f.write(fingerprint+'  '+DEST.name+'\n')
    print('Saved',DEST.name,flush=True)
if __name__=='__main__':
    if '--verify' in sys.argv:
        if verify(DEST)!=DEST.with_suffix('.zip.sha256').read_text().split()[0]:raise RuntimeError('Unexpected ZIP hash')
    else:pack()

