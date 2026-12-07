# コミとも

[日本語](README.md) · [中文](README.zh-CN.md) · [English](README.en.md)

用于 Comic Market 收藏、拼团购买、现场巡回和代垫结算的非官方网页应用。东京 Big Sight 地图支持 **C109（2026 年 12 月 29–31 日）** 和 **C108（2026 年 8 月 15–16 日）**。

## 私人清单留在本机，AI 帮你追品书和库存

[![图示：私人采购资料的存储位置、公开品书识别和售罄后的路线更新](docs/images/00-privacy-ai.png)](docs/images/00-privacy-ai.png)

你收藏了哪些社团、私下想买哪些商品、各要几件、写了什么备注，都只保存在当前浏览器。应用服务器不保存你的私人采购清单。拼团成员只能看到你主动共享的社团或商品。

启用 X 和 GPT 后，应用逐个用公开社团名或 X 账号查找本届品书，识别商品、价格并切出单品图。活动当天，应用定期查看共享社团的公开公告，把售罄或补货反映到购物清单和路线。

自部署版本首次打开时，社团清单为空。选择届次并添加社团后，即可查看该届地图、品书和购买清单。分析 X 帖文时，确认页会显示 token 用量和费用估算。

界面语言依次为日本語、简体中文、繁體中文、English、한국어。首次打开时匹配浏览器的首选语言；未匹配时默认简体中文。手动选择会保存在本机。画师名、社团名和商品名保留原文。

## 浏览器演示

[打开演示](https://ggxxslash-xjx.github.io/comitomo-demo/)

无需登录。首次打开已加入四人示例团，包含 36 个虚构社团、72 件商品和已选需求。可调整数量与买手，查看成员路线、实购分配、交接和互抵结算。也可手动录入社团和商品，即可查看地图和路线、登记购买，并导出或恢复 ZIP。首次缓存完成后可离线使用。

静态演示无法使用 X 搜索、GPT 品书识别与切图、实时库存更新。这些功能需自行部署服务端并配置 `X_BEARER_TOKEN` 和 `OPENAI_API_KEY`。拼团共享与同步也需要后端。

## 图解コミとも

点击图片可看原图。社团、商品、库存帖文、购买记录和结算金额均为虚构示例。

[![主要功能总览](docs/images/04-feature-guide.png)](docs/images/04-feature-guide.png)

从准备购物清单、会场巡回，到团内分单与结算。

[![准备模式的品书原图与单品切图](docs/images/01-preparation.png)](docs/images/01-preparation.png)

对照虚构社团「灯台ラムネ制作室」的原创品书和三件商品切图，查看希望数量与本机备注。

[![当日地图与库存更新](docs/images/02-event-day.png)](docs/images/02-event-day.png)

官方底图上标有虚构停靠点，展示售罄信息如何改变购买清单和路线。

[![拼团购买、交接与互抵结算](docs/images/03-group-settlement.png)](docs/images/03-group-settlement.png)

核对团员需求与实购数量，勾选商品交接，并查看双方互抵后的差额。

[![现场取货、现金支援与备份](docs/images/05-field-tools.png)](docs/images/05-field-tools.png)

预约领取与手信提醒、现金交付的双方确认、离线记录重连同步，以及 ZIP 预览和合并。

## 使用方法

1. 从 Web Catalog 导入收藏 CSV、TSV 或粘贴社团列表。也可手动登记、用 X 账号或帖文链接添加、从上一届继承或恢复 ZIP 备份。同届各天和日期待定的社团都进入本机补图队列。联网打开应用时，后台按公开账号或社团名查找本届公告，在社团清单直接展示封面、品书和可确认的单品切图。尚未发布的资料会再查，额度恢复后继续。
2. 通过商品卡勾选商品、设置数量或写下本机备注。可放大单品切图或打开品书原图。私人查询逐个进行，购物数量、备注和收藏文件均留在本机，只有主动共享的项目进入拼团。
3. 创建拼团时会显示七天内有效的一次性加入码和邀请链接。每个账号同时只能参加一个团，团内资料仅成员可见。各成员设置出席日和出发馆，挑选要共享的社团和商品。拼团显示每项商品的总需求和每人的件数，买手可自动分配或手动指定。对限制访问的部署，受邀者还需要站点访问权。
4. 当日模式按成员显示基于官方布局的八个展馆、真实桌号、巡回顺序和馆内建议路线。可以切换展馆和放大地图，点站点编号打开购买清单。全场馆图显示跨馆通道和访问顺序，现场通行和排队以工作人员指引为准。在「登记实购与分配」填写实购总数，手动分配或按需求比例分配。少买时选择原因，团员会收到缺口提醒。售罄商品移出待买路线，仍有货的缺口可由其他团员认领。
5. 现金不足时可请附近成员支援。推荐排序参考主动报点、在本机用 GPS 估计的展区、最近完成的共享摊位及剩余共享路线。双方确认交付后，现金支援计入结算。
6. 准备模式可试算预算。活动结束后按实际花费算出两人互抵金额，并列出各自要领取和交付的商品。双方各自勾选对账。

每件商品可单独选择是否加入拼团。转为拼团时，如果同一公开帖文的价格或图片与本机资料不同，会显示核对选项。私人已买的部分保留在本机历史，只把剩余数量加入拼团。コミとも业务后台保存并同步拼团清单、代买和结算数据。同一公开 X 帖文的お品書き分析或封面图片引用可跨团复用，设备上传的封面和商品图仍留在设备上。

在社团的「到摊事项」记录差し入れ、手信、取り置き预约、摊位时间和排队状态。商品售罄后，送礼和预约领取仍可留在路线。拼团成员可主动共享公开摊位的排队情况，并约定碰头、现场交接。售罄品可加入本机补购清单。「离线一页纸」可把当日路线与提醒导出为长图 PNG，也可以打印或保存为 PDF。领取凭证仅保存于本机，导出文件中也会省略。

用「ZIP 备份」导出各届的个人清单、购买记录、提醒和本机图片。换设备后可先预览，再合并导入。同一编号的记录冲突时保留目标浏览器的版本。ZIP 含私人资料，请妥善保存。

## 隐私与离线

- 未共享社团、备注、原始 CSV、上传的封面和商品图保存在当前浏览器。共享社团只同步拼团所需字段与公开 X 图片的引用。成员凭证和邀请码在服务端以哈希保存。撤回共享并完成同步后，服务器停止下发该社团，成员已保存的副本仍由成员保管。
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

运行 `node scripts/build-demo.mjs` 在 `dist/demo/` 生成静态演示。将该目录内容发布到独立演示仓库的 GitHub Pages 发布分支根目录。

本地预览默认使用 `http://127.0.0.1:4173`，可用 `COMIKE_PORT` 修改端口。SQLite 数据保存在 Git 忽略的 `.data/`。构建产物是 `dist/server/index.js`。部署需要 HTTPS、名为 `DB` 的 D1 绑定和 `drizzle/` 下的迁移。构建会自动生成 Sites 所需的 `dist/.openai/hosting.json`。如需绑定自己的项目，可在本机另建 `.openai/hosting.json`，填写 `d1`（`DB`）、`r2`（`null`）和 `project_id`。

要启用 X 功能，将 `.env.example` 复制到 `.env.local`，填写自己的值，然后运行 `node --env-file=.env.local scripts/dev.mjs`。线上使用同名服务端秘密变量。

| 环境变量 | 用途 |
| --- | --- |
| `X_BEARER_TOKEN` | 读取和搜索公开 X 帖文，需要 X 开发者项目的读取权限及用量。 |
| `OPENAI_API_KEY` | 仅分析 X 帖文，调用 Responses API 的 `gpt-6.2-sol`，推理级别为 `low`。 |

邮箱内测通过 Brevo 发验证码。先验证发信邮箱，再在服务端配置 `BREVO_API_KEY`、`COMITOMO_EMAIL_FROM` 和随机的 `COMITOMO_EMAIL_OTP_SECRET`。Sites 所有者用 `COMITOMO_LEGACY_OWNER_EMAIL` 对应的账号登录，可在「内测邀请」添加受邀邮箱并单独授权实时 API。在 Sites 上允许无 ChatGPT 账号外部访问时，需在平台开放登录页，由コミとも后端核验受邀人。

所有获准使用实时 X 的账号适用相同的每日配额。普通查询每人 300 次、全站 900 次，当日监控每人 600 次、全站 1,800 次。X 平台报告额度不足时，应用会显示提醒，已开启通知的设备会收到系统提醒，站点管理员每天最多收到一封 Brevo 邮件。

归并、路线、预算和结算由程序直接计算。需要重新生成地图数据时，下载官方 PDF，在安装了 PyMuPDF 和 Pillow 的 Python 环境中运行 `python scripts/extract-venue-map.py C109 C109AppealEnclosure.pdf`。提交修改前运行 `node --test` 和 `node scripts/build.mjs`。[C109 官方会场和摊位图](https://www.comiket.co.jp/info-c/C109/C109AppealEnclosure.pdf)

## 作者与许可

XJX。原创代码采用 [MIT 许可证](LICENSE)。官方会场资料、社团封面和 X 上的商品图片仍归各权利人所有。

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
