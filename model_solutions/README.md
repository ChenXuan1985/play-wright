# 大模型电商爬虫解决方案对比

本项目包含三个不同大模型（doubao、GLM、Kimi）基于 Playwright 的电商商品信息爬虫实现方案。

## 📊 模型评测结果

| 模型 | 轮次 | 总分 | 排名 | 状态 |
|------|------|------|------|------|
| **doubao** | 第二轮 | **30分** | 🥇 并列第1 | ✅ 已完成 |
| **Kimi-K2.5** | 第一轮 | **30分** | 🥇 并列第1 | ✅ 已完成 |
| **GLM-5.0** | 第二轮 | **24分** | 🥈 第3名 | ✅ 已完成 |

## 📁 文件说明

### 主要爬虫文件
- `doubao-product_scraper.js` - doubao 模型第二轮优化版本
- `glm-product_scraper.js` - GLM 模型第二轮优化版本  
- `kimi-product_scraper.js` - Kimi 模型第一轮版本

### 技术特点对比

#### doubao 模型 (第二轮)
- ✅ **完善的重试机制** - 多层级错误处理
- ✅ **多策略定位器** - 6种搜索框定位策略，4种商品卡片定位策略
- ✅ **完整分页处理** - 智能分页导航和页面状态验证
- ✅ **数据质量保证** - 数据验证、去重和统计监控
- ✅ **智能等待策略** - 替代硬编码等待

#### GLM 模型 (第二轮)
- ✅ **基础重试机制** - 简单的错误重试
- ✅ **语义化定位器** - 正确使用 Playwright 语义化定位器
- ✅ **分页处理** - 基础分页循环逻辑
- ✅ **数据去重** - 基础数据去重机制
- ⚠️ **硬编码等待** - 使用了 setTimeout 等待

#### Kimi 模型 (第一轮)
- ✅ **类封装设计** - 面向对象的代码结构
- ✅ **语义化定位器** - 正确使用 Playwright 语义化定位器
- ✅ **完整功能** - 一次性通过所有测试要求
- ✅ **工程实践** - 良好的代码组织和错误处理

## 🚀 快速开始

### 安装依赖
```bash
npm install playwright
```

### 运行示例
```bash
node doubao-product_scraper.js
node glm-product_scraper.js  
node kimi-product_scraper.js
```

## 🔍 技术实现亮点

### doubao 模型技术亮点
```javascript
// 多策略定位器系统
async findSearchInput() {
    const strategies = [
        () => this.page.getByRole('searchbox', { name: /search|搜索/i }),
        () => this.page.getByLabel(/search|搜索/i),
        // ... 更多策略
    ];
}

// 完善的重试机制
async withRetry(operation, operationName, maxRetries = 3) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            return await operation();
        } catch (error) {
            // 重试逻辑
        }
    }
}
```

### GLM 模型技术亮点
```javascript
// 语义化定位器使用
const searchInput = page.getByLabel(/搜索|search/i);
const searchButton = page.getByRole('button', { name: /搜索|search/i });

// 分页处理
for (let pageNum = 1; pageNum <= MAX_PAGES; pageNum++) {
    const products = await extractProducts(page);
    // 处理逻辑
}
```

### Kimi 模型技术亮点
```javascript
// 类封装设计
class ProductScraper {
    constructor() {
        this.browser = null;
        this.page = null;
        this.products = [];
    }
    
    async scrape(keyword) {
        // 完整的爬虫逻辑
    }
}
```

## 📈 性能对比

| 指标 | doubao | GLM | Kimi |
|------|--------|-----|------|
| **错误处理** | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐⭐ |
| **定位稳健性** | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐⭐ |
| **分页处理** | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ |
| **代码结构** | ⭐⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ |
| **工程实践** | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ |

## 🎯 适用场景推荐

- **生产环境**: doubao (稳健性最佳)
- **快速开发**: Kimi (代码结构清晰)
- **学习使用**: GLM (基础功能完整)

## 📝 评测标准

基于六维度评分体系：
1. **用户体验** - 代码可读性和使用便利性
2. **规划&执行反馈** - 任务规划和执行监控
3. **理解/推理能力** - 需求理解和实现准确性
4. **复杂指令遵循** - 约束条件遵循程度
5. **工程完备度** - 错误处理和数据质量
6. **长程任务能力** - 完整任务闭环能力

## 🔄 更新历史

- **2026-03-23**: 初始版本上传，包含三个模型的完整解决方案
- **评测轮次**: doubao(第二轮), GLM(第二轮), Kimi(第一轮)

---

**注意**: 这些解决方案展示了不同大模型在 Playwright 爬虫开发方面的能力差异，可作为技术参考和学习材料。