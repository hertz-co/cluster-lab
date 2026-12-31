# ClusterLab 超算集群实验室

从装入一条内存、接通两张网卡，到在三台 Ubuntu 节点上提交第一个 Slurm 作业。可以先在浏览器里熟悉整套流程，再在自己的电脑上启动真实的 Ubuntu 系统。

| 我想做什么 | 下载入口 | 运行环境 |
| --- | --- | --- |
| 拆装服务器、练习布线、模拟装机和性能调优 | **[只下载网页 · index.html](https://github.com/hertz-co/cluster-lab/raw/refs/heads/main/dist/index.html)** | 现代浏览器，下载后可离线使用 |
| 运行真实 Linux 命令、修改 `/etc`、部署 Slurm、编译 MPI 和测试程序 | **[下载整个项目 · ZIP](https://github.com/hertz-co/cluster-lab/archive/refs/heads/main.zip)** | Windows x64，首次使用需联网准备虚拟机 |

## 方式一 · 只下载网页

1. 点击上面的 **只下载网页**，将文件保存为 `index.html`。如果浏览器显示源码，也可以打开 [dist/index.html](dist/index.html)，点击 GitHub 文件页右上方的 **Download raw file**。请确认文件名末尾没有 `.txt`。
2. 双击下载的文件，用 Chrome、Edge 或 Firefox 打开。无需安装 Git、Node.js、Python 或虚拟机。
3. 第一次建议选 **硬件装配 → 手动装拆 → SAS 硬盘 → 05**。戴好接地腕带，点开释放钮，拖动托架或滑块，再合上拉手。想直接试作业调度，可以从 **实验场景 → 三节点调度练习** 开始。

网页内置三台模拟服务器，可扩展到 23 台。终端、文件、网络、Slurm 和基准测试在浏览器中模拟，HPL、HPCG 和功耗数值用于比较调参效果。机架存档只保存在当前浏览器和访问地址下。换电脑、换浏览器或移动 HTML 后，原进度可能无法读取。可在右上角菜单选择 **下载实验报告** 保留记录，报告无法恢复存档。

在 **更多 → 本地存档** 可保存三个独立进度。遇到存档损坏或另一页面已更新，自动保存会暂停。建议先把当前练习存到空位，再读取最新进度或确认替换。浏览器空间不足时，可删除不需要的手动存档后重试。离线控制台切换节点时会暂存未执行的命令，按 ↑、↓ 浏览历史可回到原草稿。刷新页面不会保留命令草稿。

## 方式二 · 网页与 Ubuntu 虚拟机一起使用

网页负责操作和显示，QEMU 在你的电脑上运行各节点。命令在对应的 Ubuntu 系统中执行。**GitHub 的 ZIP 包含网页、源码和启动器。QEMU 和 Ubuntu 镜像由下方脚本另行下载。** 每位使用者都有独立的虚拟磁盘。

### 1. 准备项目

- 使用 **Windows x64**，安装 [Node.js 22 或以上版本](https://nodejs.org/) 和支持 Zstandard 的 [Python 3.14](https://www.python.org/downloads/)。Python 用于下载和解包，日常启动只需要 Node.js 和已下载的数据。
- 建议运行三个预装节点时有至少 8 GiB 可用内存，并为镜像、缓存和虚拟磁盘增长留出空间。
- [下载完整项目 ZIP](https://github.com/hertz-co/cluster-lab/archive/refs/heads/main.zip)，将其**完整解压**到可写目录。进入能看到 `runtime`、`dist` 和 `启动 Ubuntu 实验室.cmd` 的文件夹。项目已附带构建好的网页，无需运行 `npm install`。

已安装 Git 的用户也可以用这两条命令代替下载和解压。

```powershell
git clone https://github.com/hertz-co/cluster-lab.git
Set-Location cluster-lab
```

### 2. 双击启动器，选择安装方式

双击 **`启动 Ubuntu 实验室.cmd`**。首次运行会显示各组件的状态、数据目录和可用磁盘空间。按数字后回车，启动器会自动查找 Python，只下载缺少的组件并校验下载文件。

| 输入 | 适用场景 | 准备内容 |
| --- | --- | --- |
| `1` | 直接练习 Linux、组网和 Slurm | QEMU 和 Ubuntu 24.04 预装基础盘 |
| `2` | 还想从 U 盘启动、分区和安装 | 以上组件与 Ubuntu Server 22.04.5 安装镜像，额外约 2 GB |
| `0` 或直接回车 | 暂时只使用网页 | 退出，不下载文件 |

准备完成后会打开本机网页。以后双击即可启动。中途断网时可重新双击，启动器会复用缓存，在服务器支持时续传。安装镜像可以稍后添加，在项目目录打开 PowerShell，运行 `node runtime/setup.cjs` 并选 `2`。若只想检查文件是否就绪，运行 `node runtime/setup.cjs --check`，该命令不会下载文件或启动虚拟机。

数据放在项目文件夹**旁边**的 `UbuntuLab-data`。两个文件夹应保持同级。

```text
我的实验目录/
├── cluster-lab-main/          # 用 Git 克隆时通常叫 cluster-lab
│   ├── dist/index.html
│   ├── runtime/
│   └── 启动 Ubuntu 实验室.cmd
└── UbuntuLab-data/
    ├── qemu/
    └── ubuntu-24.04-base.qcow2
```

<details>
<summary>手动准备各组件或预装课程工具（可选）</summary>

在项目文件夹的地址栏输入 `powershell` 并回车。确认 Python 为 3.14，可用 `py -3.14` 代替下方的 `python`。已有运行环境可以跳过这些命令。

```powershell
python -B runtime/fetch.py qemu
python -B runtime/fetch.py ubuntu
# 仅在需要虚拟 U 盘时执行下一行
python -B runtime/installer.py
```

若希望预装常用工具，可在环境准备完成、第一次创建节点前运行 `node tests/prepare-guest.cjs`。它使用单独的临时来宾准备 Nano、OpenSSH Server 等工具并缓存部分 MPI 和 Slurm 软件包。此步骤需要联网，耗时较长。已有节点不会自动改用新工具层。

</details>

### 3. 启动节点

1. 保留启动窗口。若浏览器没有自动打开，访问 [本机实验室](http://127.0.0.1:47821/?ubuntu)。请使用启动器提供的本机页面，双击 `dist/index.html` 只会进入方式一。
2. 选中 **node001 → 启动虚拟机 → Ubuntu 24.04 预装盘**，保留自动补齐管理网与计算网接线。若要练习手动分区，先下载 ISO，再选择 **U 盘安装**。
3. 等待预装系统自动登录 `asc`。在页面的 Ubuntu 终端中运行下面三条命令，检查系统版本、节点名和网卡地址。

```bash
cat /etc/os-release
hostname
ip -br address
```

看到 Ubuntu 24.04、`node001` 和两张实验网卡后，可以依次启动 `node002`、`node003`。在 **系统控制台 → 操作手册 → 真实 Ubuntu** 中继续配置 SSH、MPI、Slurm 和基准测试。示例文件见 [examples](examples/)。

### 4. 保存和退出

在每台已启动的 Ubuntu 终端中运行 `sudo poweroff`。等所有实例显示已关机，再关闭启动窗口。**关闭浏览器标签页不会关机。** 下次直接双击启动器即可。预装节点使用独立的 12 GiB 虚拟盘，文件按实际写入增长。需要迁移时，关机后将整个 `UbuntuLab-data` 一起备份。网页存档只覆盖模拟机架。

### 常见问题

| 现象 | 处理方式 |
| --- | --- |
| 环境不完整或找不到基础盘 | 运行 `node runtime/setup.cjs --check`。已有节点盘依赖原基础盘，缺失时请恢复配套备份，或在另一个父目录中新建实验环境。 |
| 找不到 U 盘安装选项 | 在项目目录运行 `node runtime/setup.cjs` 并选 `2`，完成后重新打开启动对话框。 |
| Ubuntu 缺少 `nano`、`ping` 或 SSH 服务 | 基础盘是最小系统。接通管理网和 WAN，在来宾内运行 `sudo apt update` 和 `sudo apt install nano iputils-ping openssh-server`。 |
| 页面打不开或提示端口被占用 | 检查是否已经运行了一个启动器，使用现有窗口中的本地地址。 |
| 上游包下载失败 | 先检查网络，再重试对应命令。旧版本包可能已从镜像站移除。不要用另一版本的基础盘覆盖已有节点的底盘。 |

> **实验环境说明**　运行器只监听 `127.0.0.1:47821`。预装系统使用本地自动登录和免密码 sudo，SSH 口令登录已禁用。请只使用实验专用数据和密钥。接通 WAN 后会产生实际网络流量。机架接线会改变虚拟机网络，模拟硬件的拆装不会改变虚拟机的 CPU、内存或磁盘规格。
>
> QEMU 使用软件模拟。预装节点各占 2 vCPU 和 1280 MiB 内存，手动安装模式各占 2 vCPU 和 3072 MiB 内存。最多同时运行 4 台，总分配内存上限 7 GiB。虚拟机中的测试结果只适合验证配置与执行流程。

## 实验指南

<details>
<summary>查看节点地址、硬件装拆、系统安装、Netplan、Slurm、MPI 与性能测试步骤</summary>

### 交接现场与实验设定

| 节点 | 机身编号 | eno4 管理网 | enp17s0f0 计算网 | Dell 端口 | 规划 IMM2 |
|---|---|---|---|---|---|
| node001 | ESX08 | 192.168.137.11 | 192.168.4.11 | P1 | 192.168.138.11 |
| node002 | ESX09 | 192.168.137.12 | 192.168.4.12 | P3 | 192.168.138.12 |
| node003 | ESX10（补充） | 192.168.137.13 | 192.168.4.13 | 按接线台空口分配 | 192.168.138.13 |

- 预装盘主机名依据节点号固定为 node001 至 node023，可在来宾中手动重命名。前两台的双网地址、接口、Dell P1 与 P3 以及 P1–P5 同 VLAN 取自交接记录。`192.168.137.1` 是网关。节点 1 的 SSH 目标是 `asc@192.168.137.11`。使用实验专用凭据，未采用记录中的密码。
- 原始信息有 IMM2、双路六核、24 逻辑 CPU 等线索，3D 机箱参考 Lenovo System x3650 M5。Dell 机型描述不明确，按 S4048-ON 光口布局近似。Cisco 为教学用 48 口二层模型。机内件布局、容量、VLAN 号、第三台编号、故障原因、带外地址及功耗参数均为补充设定。第三台原始现象只是安装时看不到磁盘。
- RJ45 电口接 Cisco P1–P23，P24 接管理网关。LC 双芯光纤两端装 10G-SR 光模块，接入 Dell 计算 VLAN 4。扩容时留意 P6 之后的 VLAN。Cisco P25–P47 接带外，P48 接带外工作站。现场笔记本使用 Wi-Fi 共享。这里保留网关地址并增加可插拔外网线。
- 机架接线同步到本地虚拟机。Ubuntu 通过两块 VirtIO 网卡接入隔离的虚拟网络，管理网用户态 NAT 提供公网 IPv4 出站和 DNS 转发。拔掉上联后集群内部同网段仍可通信。虚拟 WAN 不提供内网路由。外网探测用 DNS、curl 或 apt，ICMP 的行为可能与直连环境不同。
- 本地模式下的 IMM2 是教学界面。完成待机电源、专用网口和管理地址设置后，可以从「带外管理 → Ubuntu」对对应虚拟机开关机并打开 VGA。机架电源、RAID、各部件和功耗显示不控制虚拟机的硬件规格。机架关机或拆机前另行确认虚拟机状态。

### 用鼠标装拆部件

打开网页后，在「硬件装配」的机箱右上角点「手动装拆」。也可以点机箱中的零件，再在详情里选手动拆下或安装。下方的硬盘、内存条和风扇可直接拖到对应的机箱位置。进入维护时请先确认是要操作的模拟节点。

- 新机默认有 4 块盘。选 05 号空盘位，佩戴接地腕带，点橙色释放钮。按住硬盘托架向右推到止点，然后点拉手末端，将拉手扣紧。向外拆时先解锁，再沿导轨抽出。
- 内存条先点开左右卡扣，横向拖动使金手指缺口与定位键对齐，再向下拖入插槽。点上缘压紧两端。拆卸时先松开两端，再垂直上提。更改内存后请核对模拟集群的 Slurm 配置。
- 风扇从上方提起，电源沿导轨抽出。先点击图中高亮的锁扣。上盖、电源线、腕带、背板和阵列状态会影响维护流程或后续自检。
- 可用行程滑块前进、暂停和回退，用正视或侧视查看接合位置。键盘可用 Tab 选中操作按钮和滑块，方向键微调。完成装拆会立即更新当前节点，已完成的操作可撤销。复位、切换槽位或退出会放弃未完成的移动。
- 特写是针对离线机架的结构示意，运动距离和间隙为教学近似。不会增加虚拟机内存或更改虚拟磁盘。

### 练习一　拆装与原版安装器

1. 在离线机架拖动旋转模型，滚轮缩放，Shift 拖动平移。切换正面、背面、内部和爆炸视图。选中标签或「部件清单」查看插槽关系。断电、拔掉两路电源、使用接地腕带后再拆内部件。第三台可用备用控制卡验证存储故障。
2. 通过托盘准备镜像与 U 盘，连接显示器、键鼠。按 F1 建阵列，F12 选启动介质。完成安装并拔盘。用离线机架熟悉 RAID、USB 和带外虚拟光驱的顺序。
3. 需要原版安装过程时，在本地启动器选「U 盘安装」。使用单独的虚拟 USB 存储、UEFI 和一块安装目标盘。这个模式不读取或写入物理 U 盘。单击 VGA 屏幕后，用方向键和 Enter 选择 Try or Install Ubuntu Server。安装器采用文本界面，主要用 Tab、方向键、空格和 Enter。鼠标支持取决于当前程序。
4. 可以先选择 Continue without network，装完再配置。需要联网时，请用静态 IPv4。实测手动装机时 `enp0s5` 对应管理 MAC `52:54:00:4c:89:xx`，`enp0s6` 对应计算 MAC `52:54:00:4c:04:xx`。请以实际 MAC 为准。xx 为节点号的两位十六进制值。
5. 核对 `/dev/vda` 24 GiB 后选引导式 LVM 或自定义分区。约 1.99 GiB 的 ClusterLab-USB 是安装介质。确认 EFI、/boot 和根目录的挂载点，检查已有手动系统盘是否可覆盖。为不同节点设置匹配的主机名与统一的普通用户名，另设实验口令，可勾选 OpenSSH Server。
6. 安装结束跟随提示拔出虚拟 U 盘并重启。如果已回到 GRUB 安装菜单，正常关机后改选「手动安装的系统」。保留原来的 24.04 预装盘，两个系统不会互相覆盖。

### 练习二　网络与运维

启动三台预装的 24.04，保留「为本节点补齐管理网与计算网接线」，或先在布线页手动完成。USB 装机后配置文件和网卡名称可能不同。下面的文件名用于预装环境。

```bash
hostnamectl
id
ip -br link
ip -br address
ip route
sudo ls -la /etc/netplan
sudo cat /etc/netplan/50-cloud-init.yaml
sudo cp /etc/netplan/50-cloud-init.yaml ~/netplan.before
sudo nano -m /etc/netplan/50-cloud-init.yaml
```

基础系统若缺少编辑器，请先在来宾中运行 `sudo apt update` 和 `sudo apt install nano vim-tiny iputils-ping`。Nano 中 Ctrl+O、Enter 写入，Ctrl+X 退出。`vi` 可用，完整 Vim 可用 `sudo apt install vim` 安装。Vim 用 i 插入，Esc 后输入 `:wq` 保存。串口支持 Ctrl+Shift+C 复制、Ctrl+V 粘贴和工具栏分段粘贴。VGA 使用虚拟键盘及绝对坐标鼠标，与串口属于不同登录会话。

保留 MAC 匹配和 set-name。每台管理地址使用 /24，默认路由只指向 192.168.137.1，预装虚拟机 DNS 为 192.168.137.2。计算网只设直连地址。若预装机需要改名，请同时更新各节点 `/etc/hosts` 和 Slurm 配置。

```bash
sudo netplan generate
sudo netplan try --timeout 120
ip -br address
ip route
ping -c 3 node002-fast
getent ahostsv4 archive.ubuntu.com
sudo apt update
```

在 try 的时限内核对连通性，满意后按 Enter。超时会尝试恢复运行时配置，磁盘上的 YAML 需自行修正。若改错，在本地 KVM 或带外 VGA 将备份复制回去，再运行 `sudo netplan generate && sudo netplan apply`。

### 练习三　Slurm、Open MPI、HPL 与 HPCG

从系统控制台点「操作手册」。顶部切换到「真实 Ubuntu」，依次使用「SSH 与 MPI」「Slurm 部署」「作业调度」「HPL / HPCG」。每个代码框可复制，命令和配置内容分开放置。仅把命令贴到 Shell，配置内容贴到对应文件。阅读命令后再执行。

1. 比对节点的主机名、UID/GID、时钟和地址。准备过课程工具层的预装机包含 Nano、网络工具、OpenSSH Server 和部分 APT 缓存。安装 MPI、Slurm 和编译工具仍需自己从命令行完成。未联网时保留原有包索引，用 `sudo apt install --no-install-recommends …` 尝试缓存中已有的包。包版本改变或缓存缺失时需要 WAN。
2. 通过各节点控制台配置 SSH 公钥，核对指纹。确保节点间的 MUNGE 密钥相同，权限和属主正确。请勿把密钥内容复制到聊天、实验报告或公共日志。
3. 在三台节点写入相同的 `/etc/slurm/slurm.conf`。node001 运行 slurmctld，三台运行 slurmd。使用 `scontrol ping`、`sinfo -N -l`、`srun -N3 -n3 hostname` 检查，提交 `sbatch`，通过 `squeue` 和作业输出文件验收。未配置 SlurmDBD 的来宾不保证可查 sacct 历史。添加第 4 台时相应修改控制器与计算节点配置中的两处节点范围，并同步 MUNGE 密钥。
4. `srun --mpi=pmix` 需要正确的 PMIx 支持。随附手册与 `examples` 目录提供三节点配置和 MPI_Allreduce 测试程序。三台各一个进程时，应能看到三个不同的 rank，归约结果均为 3。
5. 在真实系统用手册里的下载、SHA-256 校验与编译步骤构建 HPL 2.3 和 HPCG 3.1。先用单节点小规模参数验证 HPL 残差和 HPCG 的 Final Summary。手册包含 HPCG 3.1 在 GCC 13 下的 OpenMP 显式共享变量修正。不要把离线模型中面向大内存服务器的参数直接用于小虚拟机。
6. 在「性能调优」中比较分块、进程网格、线程、通信网络与内存占用。离线队列展示模型估计，运行时间压缩。选「实测记录」手动导入原版 xhpl 输出和 HPCG-Benchmark*.txt，分别导出 CSV。只有手动导入的数值字段会进入浏览器存档。模型与实测分开列入 Markdown 报告。
7. 虚拟机的耗时受软件模拟与同时运行的实例数影响。短测只验证程序执行和数值检查。不能把虚拟机吞吐当作实体集群成绩，也不能把短测当作正式 HPCG 成绩。

</details>

## 开发与复现

使用已打包的网页和启动器无需安装前端依赖。修改 [src](src/) 后，在项目根目录运行以下命令，重新生成 `dist/index.html` 和 [示例文件](examples/)。

```powershell
npm ci
npm run build
```

使用 `npm ci` 时会一并安装 Playwright。测试会尝试使用本机 Chrome 或 Edge，也可设置 `CHROME_PATH` 指向浏览器。未安装浏览器时，先运行 `npx playwright install chromium`。

```powershell
npm run test:quick
python -B tests/downloads.py
```

第一条命令短测启动器、串口、节点输入、存档恢复和鼠标装拆，第二条用模拟响应检查断点续传和文件校验。两项都不启动虚拟机，也不下载大镜像。`npm test` 用于更完整的网页回归测试。

项目使用的网页依赖、Ubuntu 镜像、便携式 QEMU 及硬件参考资料见 [THIRD_PARTY.md](THIRD_PARTY.md)。虚拟机软件包清单见 [runtime/msys2.lock.json](runtime/msys2.lock.json)。
