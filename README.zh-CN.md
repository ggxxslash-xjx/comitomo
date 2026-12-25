# コミとも

**[打开浏览器 Demo](https://ggxxslash-xjx.github.io/comitomo-try/?event=C109)**

公开体验站可从真实 X 账号或帖子导入、云端分析品书、查询库存。每个浏览器每天共 10 次，另有全站上限。虚构示例和本机识别不计次。

免登录，用四人示例团体验采购路线和结算。每届含 36 个虚构社团、72 件商品。

[日本語](README.md) · [中文](README.zh-CN.md) · [English](README.en.md)

用于 Comic Market 收藏、拼团购买、现场巡回和代垫结算的非官方网页应用。东京 Big Sight 地图支持 **C109（2026 年 12 月 29–31 日）** 和 **C108（2026 年 8 月 15–16 日）**。

## 私人清单留在本机，AI 帮你追品书和库存

[![图示：私人采购资料的存储位置、公开品书识别和售罄后的路线更新](docs/images/zh-CN/00-privacy-ai.png)](docs/images/zh-CN/00-privacy-ai.png)

## 图解コミとも

点击图片可看原图。社团、商品、库存帖文、购买记录和结算金额均为虚构示例。

[![主要功能总览](docs/images/zh-CN/04-feature-guide.png)](docs/images/zh-CN/04-feature-guide.png)

[![准备模式的品书原图与单品切图](docs/images/zh-CN/01-preparation.png)](docs/images/zh-CN/01-preparation.png)

[![当日地图与库存更新](docs/images/zh-CN/02-event-day.png)](docs/images/zh-CN/02-event-day.png)

[![拼团购买、交接与互抵结算](docs/images/zh-CN/03-group-settlement.png)](docs/images/zh-CN/03-group-settlement.png)

[![现场取货、现金支援与备份](docs/images/zh-CN/05-field-tools.png)](docs/images/zh-CN/05-field-tools.png)

## 使用方法

<details>
<summary>展开使用步骤</summary>

1. 从 Web Catalog 导入收藏 CSV、TSV 或粘贴社团列表。也可手动登记、用 X 账号或帖文链接添加、从上一届继承或恢复 ZIP 备份。同届各天和日期待定的社团都进入本机补图队列。联网打开应用时，后台按公开账号或社团名查找本届公告。若未能确认账号，会另用主宰的公开笔名查询一次。社团清单直接展示封面、品书和可确认的单品切图。尚未发布的资料会再查，额度恢复后继续。
2. 通过商品卡勾选商品、设置数量或写下本机备注。可放大单品切图或打开品书原图。私人查询逐个进行，购物数量、备注和收藏文件均留在本机，只有主动共享的项目进入拼团。
3. 邀请码和链接可供多人加入、退出后重进，直至团长换码、作废或解散拼团。邀请码原文仅保存在生成它的浏览器中，请只私发给可信的伙伴。每个账号同时只能参加一个团，团内资料仅成员可见。各成员设置出席日和出发馆，挑选要共享的社团和商品。拼团显示每项商品的总需求和每人的件数，买手可自动分配或手动指定。对限制访问的部署，受邀者还需要站点访问权。
4. 当日模式按成员显示基于官方布局的八个展馆、真实桌号、巡回顺序和馆内建议路线。可以切换展馆和放大地图，点站点编号打开购买清单。全场馆图显示跨馆通道和访问顺序，现场通行和排队以工作人员指引为准。在「登记实购与分配」填写实购总数，手动分配或按需求比例分配。少买时选择原因，团员会收到缺口提醒。售罄商品移出待买路线，仍有货的缺口可由其他团员认领。
5. 现金不足时可请附近成员支援。推荐排序参考主动报点、在本机用 GPS 估计的展区、最近完成的共享摊位及剩余共享路线。双方确认交付后，现金支援计入结算。
6. 准备模式可试算预算。活动结束后按实际花费算出两人互抵金额，并列出各自要领取和交付的商品。双方各自勾选对账。

共享社团时，请核对待购清单，取消勾选不想共享的商品。已共享的社团可点「共享已选商品」补充需求。单独编辑商品并转为拼团时，如果同一公开帖文的价格或图片与本机资料不同，会显示核对选项。私人已买的部分保留在本机历史，只把剩余数量加入拼团。コミとも业务后台保存并同步拼团清单、代买和结算数据。同一公开 X 帖文的お品書き分析或封面图片引用可跨团复用，设备上传的封面和商品图仍留在设备上。

在社团的「到摊事项」记录差し入れ、手信、取り置き预约、摊位时间和排队状态。商品售罄后，送礼和预约领取仍可留在路线。拼团成员可主动共享公开摊位的排队情况，并约定碰头、现场交接。售罄品可加入本机补购清单。「离线一页纸」可把当日路线与提醒导出为长图 PNG，也可以打印或保存为 PDF。领取凭证仅保存于本机，导出文件中也会省略。

用「ZIP 备份」导出各届的个人清单、购买记录、提醒和本机图片。换设备后可先预览，再合并导入。同一编号的记录冲突时保留目标浏览器的版本。ZIP 含私人资料，请妥善保存。

自部署版本首次打开时，社团清单为空。选择届次并添加社团后，即可查看该届地图、品书和购买清单。分析 X 帖文时，确认页会显示 token 用量和费用估算。

界面语言依次为日本語、简体中文、繁體中文、English、한국어。首次打开时匹配浏览器的首选语言；未匹配时默认日文。手动选择会保存在本机。画师名、社团名和商品名保留原文。

</details>

## 隐私与离线

- 未共享社团、备注、原始 CSV、上传的封面和商品图保存在当前浏览器。共享社团会同步拼团字段、公开 X 图片引用，以及封面和已共享商品的预览图。已有共享记录会在联网时自动补图。冲突时优先采用先共享的版本，旧记录按入团顺序处理。未共享商品和整张品书文件不上传到拼团。成员凭证和邀请码在服务端以哈希保存。撤回共享并完成同步后，服务器停止下发该社团，成员已保存的副本仍由成员保管。
- GPS 经纬度只在本机处理。群友只能看到本人确认发送的展区，报点 20 分钟后停止显示。
- 首次联网打开并完成缓存后，应用、清单和摊位地图可以离线打开。购买修改先存本机，拼团记录重连后自动同步。仅本机的购买、摊位位置和完成时间留在本机，后来共享社团也不会补传旧购买或位置线索。主动报点和请求支援的会合位置由用户确认后发送。X 的新图和切货监控仍需联网。
- Circle.ms 的开发者 API 暂未向 Web 应用开放。封面支持打开官方页面后添加到本机。[Circle.ms 开发者说明](https://docs.circle.ms/webcatalog/ctn/developer/003.html)

## 开发与部署

发布时，在 [web/releases.js](web/releases.js) 顶部加入版本号、日期和更新条目，并补齐界面翻译。页首显示第一条记录的版本号。更新离线资源时一并递增 [web/sw.js](web/sw.js) 的缓存版本。

需要 Node.js 24 或更新版本，无需安装 npm 依赖。

```sh
node scripts/dev.mjs
node --test
node scripts/build.mjs
```

运行 `node scripts/build-demo.mjs` 在 `dist/demo/` 生成静态演示。将该目录内容发布到独立演示仓库的 GitHub Pages 发布分支根目录。 X 查询、AI 品书识别、实时库存和跨设备拼团同步需自建服务。

本地预览默认使用 `http://127.0.0.1:4173`，可用 `COMIKE_PORT` 修改端口。SQLite 数据保存在 Git 忽略的 `.data/`。构建产物是 `dist/server/index.js`。部署需要 HTTPS、名为 `DB` 的 D1 绑定、名为 `BUCKET` 的私有 R2 绑定和 `drizzle/` 下的迁移。构建会自动生成 Sites 所需的 `dist/.openai/hosting.json`。如需绑定自己的项目，可在本机另建 `.openai/hosting.json`，填写 `d1`（`DB`）、`r2`（`BUCKET`）和 `project_id`。

### 本机 API 设置

在源码目录运行 `node scripts/dev.mjs`，在同一台电脑打开 `http://127.0.0.1:4173`，选择 **API 设置**。

1. 在 X Developer Console 选择自己的 App，在密钥与令牌设置中生成应用级 Bearer Token。应用需要相应公开帖文读取权限，历史公告搜索还需要全量历史搜索权限。
2. 在 OpenAI 项目中创建密钥，允许调用 Responses API 和 `gpt-6.2-sol`。在向导输入所需密钥，点「使用输入的密钥」。「已配置」只表示凭据已提供。用「从 X 添加」查参展日期，确认并保存社团后可查品书。点击一键补全或左滑社团可更新封面和品书。后续查询优先使用本机记录的上次查询时间检查新帖。手动查询和当日库存监控可能产生费用。

**密钥保存在哪里？** 默认只在当前页面内存中使用，锁定、刷新或关闭页面即释放。若勾选加密保存，浏览器会用独立口令生成加密密钥，把加密副本写入本来源的 localStorage。下次访问同一地址和端口时输入口令解锁。忘记口令可删除副本后重新录入。删除副本也会锁定本页。如怀疑密钥泄露，请到提供商控制台撤销。

**谁能接触密钥？** 本机 Node 代理在处理相应请求时收到明文密钥，通过 HTTPS 分别用 X 令牌查询账号或帖文、用 OpenAI 密钥提交待分析的帖文、图片引用及该操作所需的说明或商品名。解锁口令留在浏览器。加密保护的是落盘副本，能读取页面的扩展或被篡改的脚本仍可获取输入或已解锁的密钥。

**清理浏览器会怎样？** 仅清 HTTP 缓存通常保留密钥副本和购物资料。清除该来源的站点存储会删除 localStorage 中的加密副本和私人清单，以及 IndexedDB 中的本机图片。清理前可导出购物 ZIP，备份排除 API 密钥。浏览器清理不会删除服务端文件或撤销提供商密钥。

长期使用建议把密钥留在服务端。复制 `.env.example` 为 `.env.local`，填入自己的值并运行 `node --env-file=.env.local scripts/dev.mjs`。该文件在磁盘上是明文，已被 Git 忽略，请限制读取权限。线上部署使用服务端秘密变量。本机向导仅供本人在可信设备上使用，请勿转发本机开发端口。

[OpenAI](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety) · [X](https://docs.x.com/fundamentals/security) · [MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Clear-Site-Data) · [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html)

| 环境变量 | 用途 |
| --- | --- |
| `X_BEARER_TOKEN` | 读取和搜索公开 X 帖文，需要 X 开发者项目的读取权限及用量。 |
| `OPENAI_API_KEY` | 仅分析 X 帖文，调用 Responses API 的 `gpt-6.2-sol`，推理级别为 `low`。 |
| `COMITOMO_UNLIMITED_MENU_ANALYSIS` | 默认为 `0`。设为 `1` 会对所有已获识别权限的账号解除应用内个人、拼团和全站的单品识别次数上限。手动补全也可能产生费用。X 查询、库存监控和服务商限额不变。 |
| `COMITOMO_UNLIMITED_X_LOOKUPS` | 默认为 `0`。仅在可信部署中设为 `1`，对所有已获权限的账号解除站内 X 查询日限额。手动补图和摊位查询也可能产生费用。库存监控、按小时的图片下载限制和服务商限制不变。 |

邮箱内测通过 Brevo 发验证码。先验证发信邮箱，再在服务端配置 `BREVO_API_KEY`、`COMITOMO_EMAIL_FROM` 和随机的 `COMITOMO_EMAIL_OTP_SECRET`。Sites 所有者用 `COMITOMO_LEGACY_OWNER_EMAIL` 对应的账号登录，可在「内测邀请」添加受邀邮箱并单独授权实时 API。在 Sites 上允许无 ChatGPT 账号外部访问时，需在平台开放登录页，由コミとも后端核验受邀人。

所有获准使用实时 X 的账号适用相同的每日配额。普通查询每人 300 次、全站 900 次，当日监控每人 600 次、全站 1,800 次。X 平台报告额度不足时，应用会显示提醒，已开启通知的设备会收到系统提醒，站点管理员每天最多收到一封 Brevo 邮件。

归并、路线、预算和结算由程序直接计算。需要重新生成地图数据时，下载官方 PDF，在安装了 PyMuPDF 和 Pillow 的 Python 环境中运行 `python scripts/extract-venue-map.py C109 C109AppealEnclosure.pdf`。提交修改前运行 `node --test` 和 `node scripts/build.mjs`。[C109 官方会场和摊位图](https://www.comiket.co.jp/info-c/C109/C109AppealEnclosure.pdf)

## 作者与许可

XJX。原创代码采用 [MIT 许可证](LICENSE)。官方会场资料、社团封面和 X 上的商品图片仍归各权利人所有。

### 使用与免责说明

コミとも是独立的非官方工具，与 Comic Market 主办方及参展社团无隶属关系，按 MIT 许可证的担保和责任条款提供。AI 可能误识别商品或价格，库存公告也可能延迟。购买和现场通行请以社团当日说明及会场工作人员指引为准。使用者负责保管自己的密钥、管理 API 用量和费用，并备份希望保留的资料。加密保存仍有风险：具有相应权限的浏览器扩展或被篡改的页面可能取得已解锁的密钥。

## 现场回归测试

安装 Node.js 24、Playwright、Chromium 和 WebKit，并确保 openssl 在 PATH 中。下列命令自动启动仅监听本机的测试服务器和临时数据库。

自动化测试使用虚构的社团、成员和商品，通过浏览器操作选购、分工及结算。测试环境模拟邮件、X 和模型响应。

```sh
npm install --no-save playwright
npx playwright install chromium webkit
node --test
node scripts/browser-suite.mjs
```

## 致谢与来源

项目最初参考了这款用于规划コミケ巡回的网页应用。[コミケ巡回ルートメーカー（試作）](https://comiket-route.web.app/)

会场和摊位数据参考コミックマーケット准备会的公开资料，目录导入参考 Circle.ms 的公开格式。宣传图中的会场资料和社团作品归各自权利人所有，不在本项目源码的 MIT 授权范围内。 [C108](https://www.comiket.co.jp/info-c/C108/C108AppealEnclosure.pdf) · [C109](https://www.comiket.co.jp/info-c/C109/C109AppealEnclosure.pdf) · [Circle.ms](https://docs.circle.ms/webcatalog/ctn/developer/003.html)

地图生成使用 PyMuPDF 和 Pillow，浏览器测试使用 Playwright。 [PyMuPDF](https://pymupdf.readthedocs.io/) · [Pillow](https://python-pillow.org/) · [Playwright](https://playwright.dev/)

会场 GPS 分区参考了 OpenStreetMap 的建筑位置。 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
