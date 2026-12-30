# 组件与资料来源

项目的静态版本只包含 HTML、前端代码及网页依赖。真实 Ubuntu、固件、原版 USB 镜像、用户虚拟磁盘和 QEMU 不随网页部署。程序名称、标记及第三方软件的权利归各自权利人。硬件模型和实验流程按交接记录及公开资料绘制，未获得服务器厂商的实物精确度认证。

## 网页

- [just-bash](https://github.com/vercel-labs/just-bash) 负责浏览器 Bash 语义和内存文件系统。ClusterLab 自行实现设备、网络、编辑器、包管理与调度等实验行为。
- [xterm.js](https://github.com/xtermjs/xterm.js) 用于真实来宾的浏览器串口。
- [yaml](https://eemeli.org/yaml/) 负责 Netplan 解析。[fflate](https://github.com/101arrowz/fflate) 和 [buffer](https://github.com/feross/buffer) 用于离线浏览器兼容代码。
- [esbuild](https://esbuild.github.io/) 在构建时打包依赖。软件版本与完整性散列见 `package-lock.json`。网页「实验手册 → 说明与资料 → 网页第三方许可」收录打包输入依赖的许可文本。
- [Node.js](https://nodejs.org/) 由用户环境提供。本地程序使用 Node.js 标准库，包含一个私有以太网转发器、固定的来宾启动配置、PNG 帧生成、QMP 控制与 RFB 输入客户端。

## 仅本地的系统镜像与执行环境

- 预装底盘来自 [Canonical Ubuntu Minimal 24.04 x86_64](https://cloud-images.ubuntu.com/minimal/releases/noble/release/)，配套摘要保存在 `UbuntuLab-data/ubuntu-image.json`。本项目用 NoCloud 追加教学用网卡命名、本地用户、主机名与控制台。工具层的来源与准备方式见 `tests/prepare-guest.cjs`。
- 原版安装介质来自 [Ubuntu Server 22.04.5](https://releases.ubuntu.com/22.04/)，固定 SHA-256 见 `runtime/installer.py`。软件包来自 Ubuntu 软件源。软件包各自的版权与许可可查看来宾内的 `/usr/share/doc/<包名>/copyright` 及 [Ubuntu 包资料](https://packages.ubuntu.com/)。
- 便携式 [QEMU](https://www.qemu.org/) 的 x86_64 系统模拟器、磁盘工具、固件、模块与运行库摘自 [MSYS2 UCRT64](https://repo.msys2.org/mingw/ucrt64/) 的二进制包。QEMU 上游许可见 [QEMU License](https://www.qemu.org/docs/master/about/license.html)，对应源代码见 [QEMU 下载页](https://www.qemu.org/download/#source) 及 [MSYS2 MINGW-packages](https://github.com/msys2/MINGW-packages/tree/master/mingw-w64-qemu)。依赖版本、上游网址、许可字段、二进制包名及校验值列在 `runtime/msys2.lock.json`。随包附带的许可文件保留在 `UbuntuLab-data/qemu/share/licenses`。
- 个人备份用于在自己的 Windows 环境中恢复练习，未上传运行器的第三方二进制包。对外分享时优先分享 HTML 和源代码，根据各上游的许可另行取得系统、运行器和固件。

## 硬件与运维参考

[Lenovo System x3650 M5](https://lenovopress.lenovo.com/lp0068) 提供机箱与插槽参考。[Netplan 静态地址](https://netplan.readthedocs.io/en/stable/using-static-ip-addresses/)、[Open MPI SSH 启动](https://docs.open-mpi.org/en/main/launching-apps/ssh.html)、[Slurm 管理入门](https://slurm.schedmd.com/quickstart_admin.html) 与 [Slurm MPI 指南](https://slurm.schedmd.com/mpi_guide.html) 可用于复核真实虚拟机中的操作。

## 基准测试

[Netlib HPL](https://netlib.org/benchmark/hpl/) 与 [HPCG](https://www.hpcg-benchmark.org/software/index.html) 由使用者按手册在来宾中下载、核验与编译。离线模型使用教学假设，不包含或替代官方基准程序。实测导入只解析用户指定的文本，不授予正式测评资格。

