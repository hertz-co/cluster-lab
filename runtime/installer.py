"""Fetch the unmodified Ubuntu Server 22.04.5 USB installer image."""
from fetch import BASE, fetch, data, sha
import json
NAME='ubuntu-22.04.5-live-server-amd64.iso'
EXPECTED='9bc6028870aef3f74f4e16b900008179e78b130e6b0b9a140635434a46aa98b0'
LENGTH=2136926208
sources=['https://mirrors.nju.edu.cn/ubuntu-releases/22.04/','https://mirrors.ustc.edu.cn/ubuntu-releases/22.04/','https://mirrors.tuna.tsinghua.edu.cn/ubuntu-releases/22.04/','https://releases.ubuntu.com/22.04/']
if __name__=='__main__':
    path=BASE/NAME
    if not path.exists():
        official=data([p+'SHA256SUMS' for p in sources[::-1]]).decode()
        if not any(row.endswith(NAME) and row.split()[0]==EXPECTED for row in official.splitlines()):
            raise RuntimeError('The official Ubuntu checksum has changed. See https://releases.ubuntu.com/22.04/')
    fetch([url+NAME for url in sources],EXPECTED,path,LENGTH)
    if path.stat().st_size!=LENGTH:raise ValueError('Unexpected image size')
    (BASE/'installer.json').write_text(json.dumps({'image':NAME,'sha256':EXPECTED,'url':sources[-1]+NAME,'length':LENGTH},indent=2))
    print('USB image verified.',flush=True)

