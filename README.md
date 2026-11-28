# Momentum Scalper v1.0

轻量级 Binance USDⓈ-M 永续合约短线交易辅助工具。纯静态 HTML/CSS/JavaScript，可直接部署到 GitHub Pages。

## 功能

- 读取 Binance USDⓈ-M 公共市场数据
- 扫描涨幅榜、跌幅榜或综合活跃榜
- 过滤 USDT 永续、24h 成交额、盘口价差
- 获取候选合约 5m / 15m K线
- 计算 EMA20、ATR(14)、EMA斜率、简化结构方向
- 显示 EMA20 回调观察区与收盘K线突破确认
- 绘制轻量 K 线图及 EMA20
- 交易计划计算：风险预算、名义仓位、数量、预估保证金、手续费估算、R倍数
- 本地交易日志、CSV 导出

## 重要限制

1. 这是交易辅助工具，不会连接账户、不读取账户资产、不下单。
2. 数据来自 Binance USDⓈ-M 公共 REST API，不需要 API Key。
3. GitHub Pages 是静态托管，交易日志和设置保存在当前浏览器 localStorage；清除浏览器站点数据会丢失。CSV 导出用于备份。
4. 信号规则是研究版启发式筛选，不代表已验证的盈利策略。
5. 交易计划计算未包含滑点、资金费率、维持保证金、强平价格、交易所最小数量/精度等完整约束。下单前必须自行核对。
6. EMA、ATR 使用已收盘K线计算，扫描结果可能与实时未收盘K线不同。
7. Binance API 可能受地区访问、网络、CORS、限频或服务状态影响。应用会尝试多个 USDⓈ-M API 域名，但不能保证所有网络环境均可访问。

## 本地运行

无需安装依赖。推荐使用任意静态服务器，避免浏览器对本地文件的限制。

Python：
```bash
python -m http.server 8000
```
然后访问 `http://localhost:8000`。

也可以使用 VS Code Live Server。

## 部署到 GitHub Pages

### 方法一：GitHub Actions（推荐）

1. 在 GitHub 新建一个空仓库，例如 `momentum-scalper`。
2. 将本项目所有文件上传到仓库根目录。
3. 打开仓库 `Settings` → `Pages`。
4. 在 Build and deployment 中选择 `GitHub Actions`。
5. 推送到 `main` 分支后，工作流会自动部署。
6. 在 Pages 页面查看网站地址。

工作流文件：`.github/workflows/deploy.yml`

### 方法二：Deploy from a branch

1. 上传文件到仓库。
2. `Settings` → `Pages`。
3. Source 选择 `Deploy from a branch`。
4. Branch 选择 `main`，目录选择 `/ (root)`。
5. 保存并等待发布。

## 目录结构

```text
momentum-scalper/
├── index.html
├── styles.css
├── app.js
├── README.md
├── .nojekyll
└── .github/
    └── workflows/
        └── deploy.yml
```

## 当前信号逻辑（v1.0研究版）

- 15m EMA20 与 5m EMA20/结构方向一致，才认为方向明确。
- 5m EMA20斜率使用最近3根已收盘K线计算。
- 5m结构使用最近12根K线的前后区段高低点做简化判断。
- 回调观察区：价格距离 EMA20 不超过 0.8 ATR。
- 多头触发：已收盘的最新K线为阳线，且收盘价高于前一根K线高点。
- 空头触发：已收盘的最新K线为阴线，且收盘价低于前一根K线低点。
- 止损参考最近7根已收盘K线局部高低点，增加0.2 ATR缓冲。

这些参数均可在后续回测中调整。当前结构识别不是专业的摆动点算法，不应视为完整的市场结构识别器。
