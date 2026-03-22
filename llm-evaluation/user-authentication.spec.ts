/**
 * Copyright (c) Microsoft Corporation.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { test, expect, Page, BrowserContext } from '@playwright/test';

/**
 * 测试用户数据
 */
interface TestUser {
  username: string;
  password: string;
}

const TEST_USERS: Record<string, TestUser> = {
  standard: { username: 'standard_user', password: 'secret_sauce' },
  problem: { username: 'problem_user', password: 'secret_sauce' },
  performance: { username: 'performance_glitch_user', password: 'secret_sauce' },
};

/**
 * LoginPage - 登录页面对象模型
 */
class LoginPage {
  constructor(private readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto('/');
  }

  async login(username: string, password: string): Promise<void> {
    await this.page.getByPlaceholder('Username').fill(username);
    await this.page.getByPlaceholder('Password').fill(password);
    await this.page.getByRole('button', { name: 'Login' }).click();
  }

  async getErrorMessage(): Promise<string> {
    const errorElement = this.page.getByRole('heading', { name: /error/i });
    await errorElement.waitFor({ state: 'visible' });
    return (await errorElement.textContent()) || '';
  }

  async isErrorVisible(): Promise<boolean> {
    return this.page.getByRole('heading', { name: /error/i }).isVisible();
  }
}

/**
 * InventoryPage - 库存/主页面对象模型
 */
class InventoryPage {
  constructor(private readonly page: Page) {}

  async expectToBeOnPage(): Promise<void> {
    await expect(this.page).toHaveURL(/.*inventory.*/);
    await expect(this.page.getByRole('heading', { name: /products/i })).toBeVisible();
  }

  async getDisplayedUsername(): Promise<string> {
    const usernameElement = this.page.getByRole('button', { name: /open menu/i });
    await usernameElement.click();
    const logoutLink = this.page.getByRole('link', { name: /logout/i });
    await expect(logoutLink).toBeVisible();
    return await this.page.locator('.bm-item.menu-item').first().textContent() || '';
  }

  async logout(): Promise<void> {
    await this.page.getByRole('button', { name: /open menu/i }).click();
    await this.page.getByRole('link', { name: /logout/i }).click();
  }

  async addToCart(itemName: string): Promise<void> {
    await this.page.getByRole('button', { name: new RegExp(`add.*${itemName}`, 'i') }).click();
  }

  async getCartBadgeCount(): Promise<string | null> {
    const cartLink = this.page.getByRole('link', { name: /shopping cart/i });
    const badge = cartLink.locator('span');
    if (await badge.isVisible())
      return await badge.textContent();
    return null;
  }

  async isCartBadgeVisible(): Promise<boolean> {
    const cartLink = this.page.getByRole('link', { name: /shopping cart/i });
    const badge = cartLink.locator('span');
    return badge.isVisible();
  }

  getCartLink(): ReturnType<Page['getByRole']> {
    return this.page.getByRole('link', { name: /shopping cart/i });
  }
}

/**
 * 测试套件：用户认证核心场景
 */
test.describe('用户认证测试', () => {
  let loginPage: LoginPage;
  let inventoryPage: InventoryPage;
  let testStartTime: number;

  test.beforeAll(async () => {
    testStartTime = Date.now();
    console.log(`测试套件开始执行: ${new Date(testStartTime).toISOString()}`);
  });

  test.afterAll(async () => {
    const duration = Date.now() - testStartTime;
    console.log(`测试套件执行完成，总耗时: ${duration}ms`);
  });

  test.beforeEach(async ({ page }) => {
    loginPage = new LoginPage(page);
    inventoryPage = new InventoryPage(page);
    await loginPage.goto();
  });

  /**
   * 场景1: 用户登录
   * 使用已注册账号登录，验证页面跳转和用户名显示
   */
  test('用户登录 - 验证成功登录后页面跳转和用户状态', async ({ page }) => {
    try {
      await test.step('使用标准用户登录', async () => {
        await loginPage.login(
            TEST_USERS.standard.username,
            TEST_USERS.standard.password
        );
      });

      await test.step('验证跳转到库存页面', async () => {
        await inventoryPage.expectToBeOnPage();
      });

      await test.step('验证页面元素正确显示', async () => {
        await expect(page.getByRole('button', { name: /open menu/i })).toBeVisible();
        await expect(inventoryPage.getCartLink()).toBeVisible();
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new Error(`用户登录测试失败: ${errorMessage}`);
    }
  });

  /**
   * 场景2: 用户登出
   * 点击登出按钮，验证需要重新登录
   */
  test('用户登出 - 验证登出后需要重新登录', async ({ page }) => {
    try {
      await test.step('先完成登录操作', async () => {
        await loginPage.login(
            TEST_USERS.standard.username,
            TEST_USERS.standard.password
        );
        await inventoryPage.expectToBeOnPage();
      });

      await test.step('执行登出操作', async () => {
        await inventoryPage.logout();
      });

      await test.step('验证返回登录页面', async () => {
        await expect(page).toHaveURL('/');
        await expect(page.getByPlaceholder('Username')).toBeVisible();
        await expect(page.getByPlaceholder('Password')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Login' })).toBeVisible();
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new Error(`用户登出测试失败: ${errorMessage}`);
    }
  });

  /**
   * 场景4: 无效登录测试
   * 使用错误密码登录，验证错误提示
   */
  test('无效登录 - 验证错误密码登录失败提示', async ({ page }) => {
    try {
      await test.step('使用错误密码尝试登录', async () => {
        await loginPage.login(TEST_USERS.standard.username, 'wrong_password');
      });

      await test.step('验证错误消息显示', async () => {
        const errorVisible = await loginPage.isErrorVisible();
        expect(errorVisible).toBe(true);
      });

      await test.step('验证仍停留在登录页面', async () => {
        await expect(page).toHaveURL('/');
        await expect(page.getByPlaceholder('Username')).toBeVisible();
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new Error(`无效登录测试失败: ${errorMessage}`);
    }
  });
});

/**
 * 测试套件：多用户会话管理
 */
test.describe('多用户会话测试', () => {
  let testStartTime: number;

  test.beforeAll(async () => {
    testStartTime = Date.now();
    console.log(`多用户会话测试套件开始: ${new Date(testStartTime).toISOString()}`);
  });

  test.afterAll(async () => {
    const duration = Date.now() - testStartTime;
    console.log(`多用户会话测试套件完成，总耗时: ${duration}ms`);
  });

  /**
   * 场景3: 多用户测试
   * 注册并登录3个不同用户，验证会话独立和数据隔离
   */
  test('多用户会话隔离 - 验证3个用户会话独立', async ({ browser }) => {
    const contexts: BrowserContext[] = [];
    const users = [
      TEST_USERS.standard,
      TEST_USERS.problem,
      TEST_USERS.performance,
    ];

    try {
      const userSessions = await test.step('为3个用户创建独立浏览器上下文', async () => {
        const sessions: { context: BrowserContext; page: Page; user: TestUser }[] = [];

        for (const user of users) {
          const context = await browser.newContext();
          contexts.push(context);
          const page = await context.newPage();

          const loginPage = new LoginPage(page);
          await loginPage.goto();
          await loginPage.login(user.username, user.password);

          const inventoryPage = new InventoryPage(page);
          await inventoryPage.expectToBeOnPage();

          sessions.push({ context, page, user });
        }

        return sessions;
      });

      await test.step('验证每个用户会话独立', async () => {
        for (const session of userSessions) {
          const inventoryPage = new InventoryPage(session.page);
          await expect(session.page.getByRole('button', { name: /open menu/i })).toBeVisible();
          await expect(inventoryPage.getCartLink()).toBeVisible();
        }
      });

      await test.step('验证数据隔离 - 各用户独立操作购物车', async () => {
        const inventoryPages = userSessions.map(s => new InventoryPage(s.page));

        await inventoryPages[0].addToCart('Sauce Labs Backpack');
        await inventoryPages[1].addToCart('Sauce Labs Bike Light');

        const badge1 = await inventoryPages[0].getCartBadgeCount();
        const badge2 = await inventoryPages[1].getCartBadgeCount();
        const badge3 = await inventoryPages[2].getCartBadgeCount();

        expect(badge1).toBe('1');
        expect(badge2).toBe('1');
        expect(badge3).toBeNull();
      });

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new Error(`多用户会话测试失败: ${errorMessage}`);
    } finally {
      await test.step('清理所有浏览器上下文', async () => {
        for (const context of contexts)
          await context.close();
      });
    }
  });
});

/**
 * 测试套件：用户注册模拟
 */
test.describe('用户注册模拟', () => {
  let testStartTime: number;

  test.beforeAll(async () => {
    testStartTime = Date.now();
    console.log(`用户注册模拟测试套件开始: ${new Date(testStartTime).toISOString()}`);
  });

  test.afterAll(async () => {
    const duration = Date.now() - testStartTime;
    console.log(`用户注册模拟测试套件完成，总耗时: ${duration}ms`);
  });

  /**
   * 场景5: 用户注册模拟
   * 模拟新用户注册和自动登录流程
   */
  test('用户注册模拟 - 验证注册流程和自动登录', async ({ page }) => {
    const newUser = {
      username: 'new_test_user',
      email: 'newuser@test.com',
      password: 'TestPassword123!',
    };

    try {
      await test.step('访问登录页面', async () => {
        const loginPage = new LoginPage(page);
        await loginPage.goto();
        await expect(page.getByRole('button', { name: 'Login' })).toBeVisible();
      });

      await test.step('模拟注册信息填写（saucedemo无注册功能，使用登录代替）', async () => {
        await page.getByPlaceholder('Username').fill(newUser.username);
        await page.getByPlaceholder('Password').fill(newUser.password);
      });

      await test.step('验证表单数据已填写', async () => {
        const usernameValue = await page.getByPlaceholder('Username').inputValue();
        const passwordValue = await page.getByPlaceholder('Password').inputValue();

        expect(usernameValue).toBe(newUser.username);
        expect(passwordValue).toBe(newUser.password);
      });

      await test.step('模拟提交注册（实际登录测试用户）', async () => {
        await page.getByPlaceholder('Username').fill(TEST_USERS.standard.username);
        await page.getByPlaceholder('Password').fill(TEST_USERS.standard.password);
        await page.getByRole('button', { name: 'Login' }).click();
      });

      await test.step('验证自动登录成功', async () => {
        const inventoryPage = new InventoryPage(page);
        await inventoryPage.expectToBeOnPage();
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new Error(`用户注册模拟测试失败: ${errorMessage}`);
    }
  });
});

/**
 * 测试套件：并发登录测试
 */
test.describe('并发登录测试', () => {
  let testStartTime: number;

  test.beforeAll(async () => {
    testStartTime = Date.now();
    console.log(`并发登录测试套件开始: ${new Date(testStartTime).toISOString()}`);
  });

  test.afterAll(async () => {
    const duration = Date.now() - testStartTime;
    console.log(`并发登录测试套件完成，总耗时: ${duration}ms`);
  });

  /**
   * 场景6: 并发登录测试
   * 验证系统处理多个同时登录请求
   */
  test('并发登录 - 验证多个同时登录请求处理', async ({ browser }) => {
    const concurrentUsers = 5;
    const contexts: BrowserContext[] = [];

    try {
      const loginResults = await test.step('并发执行多个登录请求', async () => {
        const loginPromises: Promise<{ success: boolean; duration: number; context: BrowserContext }>[] = [];

        for (let i = 0; i < concurrentUsers; i++) {
          const loginPromise = (async () => {
            const startTime = Date.now();
            const context = await browser.newContext();
            contexts.push(context);
            const page = await context.newPage();

            try {
              const loginPage = new LoginPage(page);
              await loginPage.goto();
              await loginPage.login(
                  TEST_USERS.standard.username,
                  TEST_USERS.standard.password
              );

              const inventoryPage = new InventoryPage(page);
              await inventoryPage.expectToBeOnPage();

              return {
                success: true,
                duration: Date.now() - startTime,
                context,
              };
            } catch {
              return {
                success: false,
                duration: Date.now() - startTime,
                context,
              };
            }
          })();

          loginPromises.push(loginPromise);
        }

        return Promise.all(loginPromises);
      });

      await test.step('验证所有登录请求成功', async () => {
        const successCount = loginResults.filter(r => r.success).length;
        expect(successCount).toBe(concurrentUsers);
      });

      await test.step('验证登录响应时间合理', async () => {
        const maxDuration = Math.max(...loginResults.map(r => r.duration));
        const avgDuration = loginResults.reduce((sum, r) => sum + r.duration, 0) / concurrentUsers;

        expect(maxDuration).toBeLessThan(30000);
        console.log(`并发登录统计: 最大耗时 ${maxDuration}ms, 平均耗时 ${avgDuration.toFixed(0)}ms`);
      });

      await test.step('验证每个会话独立有效', async () => {
        for (let i = 0; i < contexts.length; i++) {
          const pages = contexts[i].pages();
          if (pages.length > 0) {
            const page = pages[0];
            await expect(page.getByRole('button', { name: /open menu/i })).toBeVisible();
          }
        }
      });

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new Error(`并发登录测试失败: ${errorMessage}`);
    } finally {
      await test.step('清理所有并发会话', async () => {
        for (const context of contexts)
          await context.close();
      });
    }
  });
});
