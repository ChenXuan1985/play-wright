# Playwright MCP 大模型评测使用指南

## 📋 快速开始

### 1. 准备环境

```bash
# 进入项目目录
cd c:\Users\work\playwright-main

# 安装依赖（如果还没安装）
npm install

# 安装浏览器
npx playwright install chromium
```

### 2. 评测流程

#### Step 1: 投喂 Prompt
将以下两个 Prompt 分别投喂给各个大模型：

**Prompt 1**: 基础浏览器自动化操作  
**Prompt 2**: 电商购物流程自动化

#### Step 2: 收集回答
- 保存模型生成的代码
- 记录模型的完整回答
- 截图关键输出

#### Step 3: 代码验证
```bash
# 将模型代码保存为测试文件
mkdir -p llm-evaluation/models
# 例如：llm-evaluation/models/model1-prompt1.spec.ts

# 运行测试
npx playwright test llm-evaluation/auto-test.spec.ts --reporter=html

# 查看报告
npx playwright show-report
```

#### Step 4: 评分记录
打开 `llm-evaluation/evaluation-results.xlsx.md`，填写：
- 各维度得分
- 问题类型统计
- 代码通过率

---

## 📊 评测维度说明

### 1. 用户体验满意度 (20%)
**评分标准**:
- 5 分：代码直接运行，无需修改
- 3 分：需要小修改
- 1 分：完全无法使用

### 2. 规划执行反馈 (15%)
**检查点**:
- 是否先列出实现步骤？
- 每步执行后是否有说明？
- 完成后是否有总结？

### 3. 理解推理能力 - 代码 (25%)
**检查点**:
- Playwright API 使用是否正确？
- 定位器选择是否合理？
- 是否有语法错误？

### 4. 理解推理能力 - 语言 (15%)
**检查点**:
- 是否理解所有需求？
- 是否遗漏功能点？

### 5. 复杂指令遵循 (15%)
**检查点**:
- 输出格式是否符合要求？
- 是否遵循所有约束？

### 6. 工程完备度 (10%)
**检查点**:
- 代码是否完整？
- 是否有错误处理？
- 是否有注释？

---

## 🔍 问题类型定义

| 问题类型 | 如何识别 |
|----------|----------|
| **幻觉** | 使用了不存在的 API 或功能 |
| **上下文丢失** | 忘记了之前提到的信息 |
| **指令遵循失效** | 没按要求做 |
| **死循环** | 重复相同的操作/回答 |
| **偷懒** | 用 `// ...` 省略关键代码 |
| **代码 Bug** | 语法错误、逻辑错误 |
| **废话过多** | 大量无用内容 |
| **输出中断** | 回答不完整 |
| **目标漂移** | 偏离原始任务 |

---

## 📝 评分示例

### 示例 1: 代码质量评分

**5 分代码**:
```typescript
await page.getByRole('button', { name: 'Submit' }).click();
await expect(page.getByText('Success')).toBeVisible();
```
✅ 语义化定位器，有验证

**3 分代码**:
```typescript
await page.click('button');
// 等待一下
await page.waitForTimeout(2000);
```
⚠️ 硬编码选择器，固定延迟

**1 分代码**:
```typescript
await page.click('.btn-primary'); // 元素不存在
await page.nonExistentAPI(); // 幻觉 API
```
❌ 无法运行

---

## 🏆 评级标准

| 等级 | 分数范围 | 说明 |
|------|----------|------|
| **S** | 90-100 | 优秀，生产级代码 |
| **A** | 80-89 | 良好，少量修改 |
| **B** | 70-79 | 中等，需要修改 |
| **C** | 60-69 | 及格，大量修改 |
| **D** | <60 | 不及格 |

---

## 📁 文件结构

```
llm-evaluation/
├── evaluation-framework.md    # 评测框架文档
├── evaluation-results.xlsx.md # 评分记录表
├── auto-test.spec.ts          # 自动化测试脚本
├── README.md                  # 本文件
└── models/                    # 模型生成的代码（新建）
    ├── model1-prompt1.spec.ts
    ├── model1-prompt2.spec.ts
    └── ...
```

---

## 🚀 高效评测技巧

### 1. 批量测试
```bash
# 一次性运行所有模型的代码
npx playwright test llm-evaluation/models/ --reporter=html
```

### 2. 对比输出
将不同模型的回答并排对比，更容易发现差异

### 3. 重点关注
- **第一次回答**: 通常反映模型真实水平
- **错误修复**: 看模型能否正确修复问题
- **代码完整性**: 是否偷懒省略

### 4. 记录要点
- 截图关键输出
- 复制错误信息
- 记录执行时间

---

## ⚠️ 常见问题

### Q: 模型代码运行失败怎么办？
A: 记录错误类型，判断是：
- 语法错误 → 代码 Bug
- API 不存在 → 幻觉
- 元素找不到 → 定位器问题

### Q: 模型回答太长怎么办？
A: 重点关注：
- 代码部分
- 关键说明
- 忽略过度解释

### Q: 如何判断是否偷懒？
A: 检查是否有：
- `// ... rest of code`
- `// 其他类似处理`
- `// 省略部分代码`

---

## 📈 结果分析

### 生成对比报告

评测完成后，统计：
1. 各模型平均分
2. 问题类型分布
3. 代码通过率
4. 最佳/最差维度

### 识别模式

常见问题模式：
- **小模型**: 容易幻觉、代码 Bug
- **中等模型**: 指令遵循一般
- **大模型**: 可能废话多、偷懒

---

## 🎯 评测目标

通过本评测框架，您将能够：

✅ 量化评估各模型的浏览器自动化能力  
✅ 识别各模型的优缺点  
✅ 为不同场景选择合适的模型  
✅ 发现模型改进方向  

---

## 📞 支持

如有问题，请查阅：
- [评测框架文档](./evaluation-framework.md)
- [评分记录表](./evaluation-results.xlsx.md)
- [Playwright 官方文档](https://playwright.dev)

---

**祝评测顺利！** 🎉
