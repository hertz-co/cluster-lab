"""Check the portable distribution for missing DLL dependencies."""
from pathlib import Path
import struct, sys, os, json
ROOT=Path(__file__).resolve().parents[2]/"UbuntuLab-data"/"qemu"
def deps(d):
    u32=lambda p:struct.unpack_from('<I',d,p)[0]
    u16=lambda p:struct.unpack_from('<H',d,p)[0]
    nt=u32(0x3c);op=nt+24;s=op+u16(nt+20)
    regions=[(u32(i+12),u32(i+16),u32(i+20)) for i in range(s,s+40*u16(nt+6),40)]
    def get(rva):
        for start,size,base in regions:
            if start<=rva<start+size:return base+rva-start
        return 0
    i=get(u32(op+(112 if u16(op)==0x20b else 96)+8))
    while i and u32(i+12):
        p=get(u32(i+12));yield d[p:d.index(b'\x00',p)].decode().lower()
        i+=20
def check():
    path=ROOT/'bin'
    pending=list(path.glob('qemu-*.exe'))
    if 'all' in sys.argv:pending+=list((ROOT/'lib'/'qemu').glob('*.dll'))
    seen=set()
    missing={}
    while pending:
        file=pending.pop()
        if file.name in seen:continue
        seen.add(file.name)
        for lib in deps(file.read_bytes()):
            if (path/lib).exists():pending.append(path/lib);continue
            if lib.startswith(('api-ms-','ext-ms-')) or (Path(os.environ['SystemRoot'])/'System32'/lib).exists():continue
            missing.setdefault(lib,[]).append(file.name)
    print(len(seen),'libraries/executables found')
    for lib,users in sorted(missing.items()):print(lib,', '.join(users[:2]))
    if not missing:print('All dependencies present')
if __name__=='__main__':check()

