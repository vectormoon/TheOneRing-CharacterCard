<div align="center">

# 魔戒 TRPG 角色自动卡

**《魔戒》（*The One Ring* 2e）中文交互式自动人物卡 & 海豹骰检定插件**

[![Online](https://img.shields.io/badge/%E5%9C%A8%E7%BA%BF%E4%BD%BF%E7%94%A8-tor.littlebean.vip-9e1e24?style=flat-square)](https://tor.littlebean.vip/)
[![Release](https://img.shields.io/github/v/release/vectormoon/TheOneRing-CharacterCard?style=flat-square&color=8b261d&label=Release)](https://github.com/vectormoon/TheOneRing-CharacterCard/releases)
[![License](https://img.shields.io/github/license/vectormoon/TheOneRing-CharacterCard?style=flat-square&color=b48a3e)](./LICENSE)
[![Pure Frontend](https://img.shields.io/badge/Tech-HTML%20%2F%20CSS%20%2F%20JS-4a5568?style=flat-square)](#项目结构)
[![SealDice](https://img.shields.io/badge/SealDice-%E6%B5%B7%E8%B1%B9%E9%AA%B0%E6%8F%92%E4%BB%B6-2f855a?style=flat-square)](#海豹骰指令)

[功能特性](#功能特性) · [快速开始](#快速开始) · [保存与导出](#人物卡数据的保存与导出) · [海豹骰指令](#海豹骰指令) · [项目结构](#项目结构)

</div>

---

## 功能特性

- **规则书完整联动**：支持 9 种英雄文化（核心规则书 6 种 + 《荒野之民》拓展 3 种）与 6 种呼召，切换后自动填充文化赐福、生活水平、基础属性修正、可选文化特质、职业特性与初始技艺等级。
- **全自动数值核算**：支持 **普通模式（基础 TN `20`）** 与 **简单模式（基础 TN `18`）** 切换，属性与 TN 双向联动；自动计算耐力上限、希望上限、招架及开卡 10 点加点消耗与战斗熟练提示。
- **装备库与特殊规则适配**：内置武器、护甲、头盔、盾牌预设并支持自定义编辑；自动统计总负重与盾牌招架加值，并自动适配都林矮人「锐不可当」护甲与头盔负重减半（向上取整）规则。
- **英勇勋绩与智慧美德**：随英勇、智慧数值动态增减选择栏位，自动汇总美德属性加成，并支持创建与管理自定义勋绩库。
- **头像上传与手抄卷排版**：内置可视化头像缩放裁剪弹窗，支持本地浏览器自动暂存、JSON 角色档案导入/导出，以及针对横向布局优化的 PDF 打印排版。
- **零依赖离线可用**：纯静态网页实现，解压即开即用；附带配套海豹骰（SealDice）检定插件。

<details>
<summary>查看已支持的文化与呼召清单</summary>

- **英雄所属文化**
  - **核心规则书**：巴德一族的人类、都林一族的矮人、林顿的精灵、夏尔的霍比特人、布理的人类、北方的游民
  - **《荒野之民》拓展**：贝奥恩一族、黑森林的精灵、大荒野的林中居民
- **呼召（职业）**：领袖、勇士、信使、学者、寻宝客、守望者

</details>

---

## 快速开始

### 在线使用（推荐）

直接访问 **[https://tor.littlebean.vip/](https://tor.littlebean.vip/)** 即可开始建卡，无需下载解压；角色数据仅保存在当前浏览器本地。

### 离线使用

1. 前往本仓库的 [Releases 页面](https://github.com/vectormoon/TheOneRing-CharacterCard/releases) 下载最新版本压缩包（或直接克隆本仓库）。
2. 将压缩包完整解压至本地目录。
3. 使用任意现代浏览器直接打开 [`TheOneRing-CharacterCard.html`](./TheOneRing-CharacterCard.html) 即可开始建卡，无需安装任何运行环境。

---

## 人物卡数据的保存与导出

| 操作 | 说明 |
| :--- | :--- |
| **浏览器自动暂存** | 编辑时，人物卡会自动保存到当前浏览器的本地存储（`localStorage`）中。 |
| **导出角色信息** | 点击页面底部的 **导出角色信息**，将人物卡（含头像与自定义勋绩）导出为 `.json` 文件（自动按 `姓名-文化-呼召-英勇-智慧.json` 命名）。 |
| **读取角色信息** | 点击页面底部的 **读取角色信息**，选择本地 `.json` 档案即可完整恢复角色卡。 |
| **导出为 PDF / 打印** | 点击页面底部的 **导出为PDF / 打印** 唤起浏览器打印对话框保存为 PDF。 |
| **重置人物卡** | 点击页面底部的 **重置人物卡** 一键清空当前表单数据。 |

> [!IMPORTANT]
> 直接打开本地 HTML 文件（`file://`）时，不同浏览器对存储空间和访问范围的限制有所不同。请用 **导出角色信息** 备份重要角色。若出现暂存失败提示，请在关闭或刷新页面前导出 `.json` 文件。

> [!TIP]
> 打印样式已默认适配 **A4 横向无边距** 并自动保留背景色彩（Chrome / Edge 直接导出即可）。若在 Safari 等浏览器中发现未自动切换为横向或背景缺失，再在打印设置中手动选择 **横向（Landscape）** 并勾选 **背景图形** 即可。

---

## 海豹骰指令

配套检定脚本位于 [`sealdice/lordice.js`](./sealdice/lordice.js)，在海豹骰后台的 **「扩展功能 → JS 扩展」** 中导入并启用即可使用。

### 指令一览

| 角色类型 | 指令格式 | 描述 | 示例 | 示例结果说明 |
| :--- | :--- | :--- | :--- | :--- |
| **冒险者** | `.lor` | 基础特征骰 | `.lor` | 掷出 `1d12`（`12` 为甘道夫徽记大成功，`11` 索隆之眼计为 `0`） |
| **冒险者** | `.lor[N]` | 技能加成骰 | `.lor3` / `.lor 3` | 技能加成为 3 的检定：`1d12 + 3d6` |
| **冒险者** | `.lor[N]adv` | 优势检定 | `.lor3adv` | 在加成 3 的基础上掷 `2d12` 取高 |
| **冒险者** | `.lor[N]dis` | 劣势检定 | `.lor3dis` | 在加成 3 的基础上掷 `2d12` 取低 |
| **博闻者** | `.lorm` | 基础特征骰 | `.lorm` | 掷出 `1d12`（`11` 为索隆之眼大成功，`12` 甘道夫徽记计为 `0`） |
| **博闻者** | `.lorm[N]` | 技能加成骰 | `.lorm3` / `.lorm 3` | 技能加成为 3 的检定：`1d12 + 3d6` |
| **博闻者** | `.lorm[N]adv` | 优势检定 | `.lorm3adv` | 在加成 3 的基础上掷 `2d12` 取高 |
| **博闻者** | `.lorm[N]dis` | 劣势检定 | `.lorm3dis` | 在加成 3 的基础上掷 `2d12` 取低 |

> [!TIP]
> 技能骰数量 `N` 支持 `0`～`20`；使用优势/劣势指令时可省略 `N`（如 `.loradv`、`.lormdis`，默认为 `0` 颗 `d6`）。每个掷出 `6` 的 `d6` 会自动计入 **成功数**。

<details>
<summary>查看掷骰输出示例</summary>

```text
玩家名 冒险者进行检定
d12=12
d6=6+4+6 (16)
-------------------
成功数：2
总点数：28（甘道夫徽记）
-------------------
```

</details>

---

## 项目结构

```text
TheOneRing-CharacterCard/
├── TheOneRing-CharacterCard.html   # 自动人物卡主页面（直接用浏览器打开）
├── assets/
│   ├── css/styles.css              # 手抄卷风格样式与打印布局
│   ├── fonts/                      # 标题装饰字体
│   └── js/
│       ├── data/                   # 文化、呼召、特质、技艺、装备、勋绩、美德数据
│       ├── modules/                # 属性计算、开卡点数、装备负重、头像裁剪、存取模块
│       └── main.js                 # 应用初始化入口
├── sealdice/
│   └── lordice.js                  # 海豹骰（SealDice）JS 检定插件
└── LICENSE                         # MIT 开源协议
```

---

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
