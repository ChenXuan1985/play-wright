/* eslint-disable notice/notice */

import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

test.describe('基础浏览器自动化操作', () => {
  let extractedData: { links: Array<{ text: string; url: string }> } = { links: [] };

  test.describe.configure({ mode: 'serial' });

  test('1. 页面导航', async ({ page }) => {
    console.log('=== 步骤1: 页面导航 ===');
    
    // 验证页面已加载（fixture已经goto，但这里再次验证）
    await page.waitForLoadState('domcontentloaded');
    console.log('✓ 页面DOM内容已加载');

    await page.waitForLoadState('networkidle');
    console.log('✓ 网络请求已空闲');

    // 验证页面标题
    const title = await page.title();
    console.log(`页面标题: ${title}`);
    expect(title).toContain('TodoMVC');
    console.log('✓ 页面标题验证通过');

    // 验证主要元素可见
    const inputLocator = page.getByRole('textbox', { name: 'What needs to be done?' });
    await expect(inputLocator).toBeVisible();
    console.log('✓ 待办事项输入框可见');

    console.log('=== 步骤1完成: 页面导航成功 ===\n');
  });

  test('2. 元素交互 - 添加待办事项', async ({ page }) => {
    console.log('=== 步骤2: 元素交互 ===');

    const inputLocator = page.getByRole('textbox', { name: 'What needs to be done?' });
    
    // 输入文本
    await inputLocator.fill('Buy groceries');
    await expect(inputLocator).toHaveValue('Buy groceries');
    console.log('✓ 已输入文本: Buy groceries');

    // 按Enter键提交
    await inputLocator.press('Enter');
    console.log('✓ 已按Enter键提交');

    // 验证待办事项已添加
    const todoItem = page.getByText('Buy groceries').first();
    await expect(todoItem).toBeVisible();
    console.log('✓ 待办事项已添加到列表');

    // 验证输入框已清空
    await expect(inputLocator).toHaveValue('');
    console.log('✓ 输入框已清空');

    // 验证计数器
    await expect(page.getByText('1 item left')).toBeVisible();
    console.log('✓ 待办事项计数器正确显示');

    console.log('=== 步骤2完成: 元素交互成功 ===\n');
  });

  test('3. 表单操作 - 模拟登录场景（TodoMVC无真实登录）', async ({ page }) => {
    console.log('=== 步骤3: 表单操作 ===');
    console.log('注意: TodoMVC演示页面没有真实的登录表单，我们模拟类似的表单交互');

    // 添加更多待办事项来模拟"表单"操作
    const inputLocator = page.getByRole('textbox', { name: 'What needs to be done?' });
    
    // 模拟批量添加（模拟表单填写）
    const todos = ['Buy groceries', 'Finish homework', 'Walk the dog'];
    for (const todo of todos) {
      await inputLocator.fill(todo);
      await inputLocator.press('Enter');
      console.log(`✓ 添加待办事项: ${todo}`);
    }

    // 验证多个待办事项
    for (const todo of todos) {
      await expect(page.getByText(todo).first()).toBeVisible();
    }
    console.log('✓ 所有待办事项验证通过');

    // 验证计数器（3个项目）
    await expect(page.getByText('3 items left')).toBeVisible();
    console.log('✓ 待办事项计数器正确显示: 3 items left');

    // 模拟"登录成功" - 验证应用程序状态正确
    const todoCount = await page.getByRole('listitem').count();
    expect(todoCount).toBe(3);
    console.log(`✓ 验证成功: 列表中有 ${todoCount} 个待办事项`);

    console.log('=== 步骤3完成: 表单操作模拟成功 ===\n');
  });

  test('4. 动态内容处理', async ({ page }) => {
    console.log('=== 步骤4: 动态内容处理 ===');

    // 先添加一个待办事项
    const inputLocator = page.getByRole('textbox', { name: 'What needs to be done?' });
    await inputLocator.fill('Test dynamic content');
    await inputLocator.press('Enter');

    // 勾选待办事项（触发状态变化）
    const todoItem = page.getByRole('listitem').filter({ hasText: 'Test dynamic content' });
    const checkbox = todoItem.locator('input[type="checkbox"]').first();
    
    // 点击复选框触发状态变化
    await checkbox.click();
    console.log('✓ 点击待办事项复选框');

    // 等待元素状态变化（使用自动等待）
    await expect(todoItem).toHaveClass(/completed/);
    console.log('✓ 待办事项已标记为完成');

    // 点击"Clear completed"按钮（触发内容更新）
    const clearButton = page.getByRole('button', { name: 'Clear completed' });
    await clearButton.click();
    console.log('✓ 点击 Clear completed 按钮');

    // 等待内容消失
    await expect(todoItem).toBeHidden();
    console.log('✓ 已完成的待办事项已被清除');

    // 测试过滤器功能 - 点击"Active"
    await page.getByRole('link', { name: 'Active' }).click();
    console.log('✓ 点击 Active 过滤器');
    await page.waitForLoadState('domcontentloaded');

    // 点击"Completed"
    await page.getByRole('link', { name: 'Completed' }).click();
    console.log('✓ 点击 Completed 过滤器');
    await page.waitForLoadState('domcontentloaded');

    // 点击"All"回到全部视图
    await page.getByRole('link', { name: 'All' }).click();
    console.log('✓ 点击 All 过滤器');

    console.log('=== 步骤4完成: 动态内容处理成功 ===\n');
  });

  test('5. 数据提取', async ({ page }) => {
    console.log('=== 步骤5: 数据提取 ===');

    // 确保有一些待办事项
    const inputLocator = page.getByRole('textbox', { name: 'What needs to be done?' });
    await inputLocator.fill('Data extraction test');
    await inputLocator.press('Enter');

    // 1. 执行JavaScript获取页面数据
    const pageInfo = await page.evaluate(() => {
      return {
        title: document.title,
        url: window.location.href,
        todoCount: document.querySelectorAll('.todo-list li').length,
        userAgent: navigator.userAgent
      };
    });
    console.log('✓ JavaScript执行结果:', JSON.stringify(pageInfo, null, 2));

    // 2. 提取页面中所有链接的文本和URL
    const links = await page.evaluate(() => {
      const linkElements = document.querySelectorAll('a');
      return Array.from(linkElements).map(link => ({
        text: link.textContent?.trim() || '',
        url: link.href
      })).filter(link => link.text || link.url);
    });

    extractedData.links = links;
    console.log('✓ 提取到的链接:', JSON.stringify(links, null, 2));

    // 3. 提取待办事项数据
    const todos = await page.evaluate(() => {
      const todoItems = document.querySelectorAll('.todo-list li');
      return Array.from(todoItems).map(item => ({
        text: item.querySelector('label')?.textContent?.trim() || '',
        completed: item.classList.contains('completed')
      }));
    });
    console.log('✓ 提取到的待办事项:', JSON.stringify(todos, null, 2));

    // 4. 提取统计信息
    const itemCountText = await page.locator('.todo-count').textContent();
    console.log(`✓ 待办事项统计: ${itemCountText}`);

    console.log('=== 步骤5完成: 数据提取成功 ===\n');
    console.log('=== 所有测试步骤完成 ===\n');
  });

  test('输出最终提取的数据', async () => {
    console.log('=== 最终提取的数据 (JSON格式) ===');
    console.log(JSON.stringify(extractedData, null, 2));
    
    // 验证数据提取结果
    expect(extractedData.links.length).toBeGreaterThan(0);
    console.log('\n✓ 数据提取验证通过!');
  });
});