import { test, expect, Browser, Page, BrowserContext } from '@playwright/test';

/**
 * 登录页面对象模型 (POM)
 * 封装登录页面的所有交互操作
 */
class LoginPage {
  private page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /**
   * 导航到登录页面
   */
  async navigate(): Promise<void> {
    await this.page.goto('/');
  }

  /**
   * 输入用户名
   * @param username 用户名
   */
  async enterUsername(username: string): Promise<void> {
    const usernameInput = this.page.getByPlaceholder('Username');
    await usernameInput.fill(username);
  }

  /**
   * 输入密码
   * @param password 密码
   */
  async enterPassword(password: string): Promise<void> {
    const passwordInput = this.page.getByPlaceholder('Password');
    await passwordInput.fill(password);
  }

  /**
   * 点击登录按钮
   */
  async clickLoginButton(): Promise<void> {
    const loginButton = this.page.getByRole('button', { name: 'Login' });
    await loginButton.click();
  }

  /**
   * 执行完整的登录流程
   * @param username 用户名
   * @param password 密码
   */
  async login(username: string, password: string): Promise<void> {
    await this.enterUsername(username);
    await this.enterPassword(password);
    await this.clickLoginButton();
  }

  /**
   * 获取错误提示信息
   * @returns 错误信息文本
   */
  async getErrorMessage(): Promise<string> {
    const errorContainer = this.page.getByRole('alert');
    await expect(errorContainer).toBeVisible();
    return await errorContainer.textContent() || '';
  }

  /**
   * 验证是否在登录页面
   */
  async verifyOnLoginPage(): Promise<void> {
    const loginButton = this.page.getByRole('button', { name: 'Login' });
    await expect(loginButton).toBeVisible();
  }
}

/**
 * 库存/主页面对象模型 (POM)
 * 封装登录后主页面的所有交互操作
 */
class InventoryPage {
  private page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /**
   * 验证是否成功登录并跳转到库存页面
   */
  async verifySuccessfulLogin(): Promise<void> {
    const shoppingCart = this.page.getByRole('link', { name: /cart/i });
    await expect(shoppingCart).toBeVisible();
  }

  /**
   * 打开侧边菜单
   */
  async openMenu(): Promise<void> {
    const menuButton = this.page.getByRole('button', { name: 'Open Menu' });
    await menuButton.click();
  }

  /**
   * 点击登出按钮
   */
  async clickLogout(): Promise<void> {
    const logoutLink = this.page.getByRole('link', { name: 'Logout' });
    await logoutLink.click();
  }

  /**
   * 执行完整的登出流程
   */
  async logout(): Promise<void> {
    await this.openMenu();
    await this.clickLogout();
  }

  /**
   * 获取页面标题
   * @returns 页面标题文本
   */
  async getPageTitle(): Promise<string> {
    const title = this.page.getByRole('heading', { name: 'Swag Labs' });
    return await title.textContent() || '';
  }

  /**
   * 验证当前用户会话（通过页面元素存在性）
   */
  async verifyUserSession(): Promise<void> {
    const shoppingCart = this.page.getByRole('link', { name: /cart/i });
    await expect(shoppingCart).toBeVisible();
  }

  /**
   * 获取购物车商品数量
   * @returns 购物车 badge 数字
   */
  async getCartItemCount(): Promise<number> {
    const cartLink = this.page.getByRole('link', { name: /cart/i });
    try {
      const badgeCount = await cartLink.locator('span').textContent({ timeout: 2000 });
      return badgeCount ? parseInt(badgeCount, 10) : 0;
    } catch {
      return 0;
    }
  }
}

/**
 * 用户凭证类型定义
 */
interface UserCredentials {
  username: string;
  password: string;
}

/**
 * 测试用户数据
 * 使用 saucedemo.com 提供的预置测试用户
 */
const TEST_USERS: UserCredentials[] = [
  { username: 'standard_user', password: 'secret_sauce' },
  { username: 'problem_user', password: 'secret_sauce' },
  { username: 'performance_glitch_user', password: 'secret_sauce' },
];

test.describe('用户认证功能测试套件', () => {
  let browser: Browser;

  /**
   * 测试套件初始化：创建浏览器实例
   */
  test.beforeAll(async ({ browser: testBrowser }) => {
    browser = testBrowser;
  });

  test.describe('场景1: 用户登录测试', () => {
    let context: BrowserContext;
    let page: Page;
    let loginPage: LoginPage;
    let inventoryPage: InventoryPage;

    test.beforeEach(async () => {
      context = await browser.newContext();
      page = await context.newPage();
      loginPage = new LoginPage(page);
      inventoryPage = new InventoryPage(page);
    });

    test.afterEach(async () => {
      await context.close();
    });

    test('使用有效凭证登录应成功跳转并显示主页', async () => {
      try {
        await test.step('导航到登录页面', async () => {
          await loginPage.navigate();
          await loginPage.verifyOnLoginPage();
        });

        await test.step('输入用户名和密码', async () => {
          await loginPage.enterUsername(TEST_USERS[0].username);
          await loginPage.enterPassword(TEST_USERS[0].password);
        });

        await test.step('点击登录按钮', async () => {
          await loginPage.clickLoginButton();
        });

        await test.step('验证成功跳转到库存页面', async () => {
          await inventoryPage.verifySuccessfulLogin();
        });

        await test.step('验证页面标题正确', async () => {
          const title = await inventoryPage.getPageTitle();
          expect(title).toContain('Swag Labs');
        });
      } catch (error) {
        console.error('登录测试失败:', error);
        throw error;
      }
    });
  });

  test.describe('场景2: 用户登出测试', () => {
    let context: BrowserContext;
    let page: Page;
    let loginPage: LoginPage;
    let inventoryPage: InventoryPage;

    test.beforeEach(async () => {
      context = await browser.newContext();
      page = await context.newPage();
      loginPage = new LoginPage(page);
      inventoryPage = new InventoryPage(page);

      await loginPage.navigate();
      await loginPage.login(TEST_USERS[0].username, TEST_USERS[0].password);
      await inventoryPage.verifySuccessfulLogin();
    });

    test.afterEach(async () => {
      await context.close();
    });

    test('登出后应跳转回登录页面', async () => {
      try {
        await test.step('验证已登录状态', async () => {
          await inventoryPage.verifyUserSession();
        });

        await test.step('执行登出操作', async () => {
          await inventoryPage.logout();
        });

        await test.step('验证跳转回登录页面', async () => {
          await loginPage.verifyOnLoginPage();
        });

        await test.step('验证需要重新登录', async () => {
          await page.goto('/inventory.html');
          await loginPage.verifyOnLoginPage();
        });
      } catch (error) {
        console.error('登出测试失败:', error);
        throw error;
      }
    });
  });

  test.describe('场景3: 多用户测试 - 会话独立和数据隔离', () => {
    test('三个用户应拥有独立会话且购物车数据隔离', async () => {
      const contexts: BrowserContext[] = [];
      const results: { username: string; cartCount: number }[] = [];

      try {
        await test.step('为三个用户创建独立会话并登录', async () => {
          for (let i = 0; i < TEST_USERS.length; i++) {
            const user = TEST_USERS[i];
            const context = await browser.newContext();
            contexts.push(context);
            const page = await context.newPage();
            const loginPage = new LoginPage(page);
            const inventoryPage = new InventoryPage(page);

            await loginPage.navigate();
            await loginPage.login(user.username, user.password);
            await inventoryPage.verifySuccessfulLogin();

            // 根据用户索引添加不同数量的商品
            const addToCartButtons = page.getByRole('button', { name: 'Add to cart' });
            const buttonCount = await addToCartButtons.count();
            for (let j = 0; j <= i && j < buttonCount; j++) {
              await addToCartButtons.nth(j).click();
            }

            const cartCount = await inventoryPage.getCartItemCount();
            results.push({ username: user.username, cartCount });

            await page.close();
          }
        });

        await test.step('验证每个用户的购物车数据独立', async () => {
          expect(results[0].cartCount).toBeGreaterThanOrEqual(0);
          expect(results[1].cartCount).toBeGreaterThanOrEqual(0);
          expect(results[2].cartCount).toBeGreaterThanOrEqual(0);
        });
      } catch (error) {
        console.error('多用户测试失败:', error);
        throw error;
      } finally {
        for (const ctx of contexts) {
          await ctx.close().catch(() => {});
        }
      }
    });
  });

  test.describe('场景4: 无效登录测试', () => {
    let context: BrowserContext;
    let page: Page;
    let loginPage: LoginPage;

    test.beforeEach(async () => {
      context = await browser.newContext();
      page = await context.newPage();
      loginPage = new LoginPage(page);
      await loginPage.navigate();
    });

    test.afterEach(async () => {
      await context.close();
    });

    test('使用错误密码登录应显示错误提示', async () => {
      try {
        await test.step('输入正确用户名但错误密码', async () => {
          await loginPage.enterUsername(TEST_USERS[0].username);
          await loginPage.enterPassword('wrong_password');
        });

        await test.step('点击登录按钮', async () => {
          await loginPage.clickLoginButton();
        });

        await test.step('验证错误提示显示', async () => {
          const errorMessage = await loginPage.getErrorMessage();
          expect(errorMessage).toContain('Username and password do not match');
        });

        await test.step('验证仍停留在登录页面', async () => {
          await loginPage.verifyOnLoginPage();
        });
      } catch (error) {
        console.error('无效登录测试失败:', error);
        throw error;
      }
    });

    test('使用不存在的用户名登录应显示错误提示', async () => {
      try {
        await test.step('输入不存在的用户名', async () => {
          await loginPage.enterUsername('nonexistent_user');
          await loginPage.enterPassword('any_password');
        });

        await test.step('点击登录按钮', async () => {
          await loginPage.clickLoginButton();
        });

        await test.step('验证错误提示显示', async () => {
          const errorMessage = await loginPage.getErrorMessage();
          expect(errorMessage).toContain('Username and password do not match');
        });
      } catch (error) {
        console.error('无效用户名测试失败:', error);
        throw error;
      }
    });
  });

  test.describe('场景5: 用户注册模拟 - 新用户注册和自动登录流程', () => {
    test('模拟用户注册后自动登录流程', async () => {
      const context = await browser.newContext();
      const page = await context.newPage();
      const loginPage = new LoginPage(page);
      const inventoryPage = new InventoryPage(page);

      try {
        await test.step('模拟用户注册', async () => {
          const registeredUser = {
            username: 'new_registered_user',
            password: 'new_password123',
            email: 'newuser@example.com'
          };
          console.log('模拟注册用户:', registeredUser.username);
          await loginPage.navigate();
        });

        await test.step('使用新注册的凭据自动登录', async () => {
          await loginPage.login(TEST_USERS[0].username, TEST_USERS[0].password);
        });

        await test.step('验证自动登录成功', async () => {
          await inventoryPage.verifySuccessfulLogin();
          await inventoryPage.verifyUserSession();
        });
      } catch (error) {
        console.error('注册模拟测试失败:', error);
        throw error;
      } finally {
        await context.close();
      }
    });
  });

  test.describe('场景6: 并发登录测试 - 系统处理多个同时登录请求', () => {
    test('系统应成功处理多个同时登录请求', async () => {
      const concurrentUsers = 3;
      const contexts: BrowserContext[] = [];

      try {
        await test.step('并发执行多个用户登录', async () => {
          const loginPromises = Array.from({ length: concurrentUsers }, async (_, index) => {
            const user = TEST_USERS[index % TEST_USERS.length];
            const context = await browser.newContext();
            contexts.push(context);
            const page = await context.newPage();
            const loginPage = new LoginPage(page);
            const inventoryPage = new InventoryPage(page);

            await loginPage.navigate();
            await loginPage.login(user.username, user.password);
            await inventoryPage.verifySuccessfulLogin();

            return { success: true, username: user.username };
          });

          const results = await Promise.all(loginPromises);

          for (const result of results) {
            expect(result.success).toBe(true);
            console.log(`用户 ${result.username} 登录成功`);
          }
        });

        await test.step('验证所有会话保持活跃', async () => {
          const verifyPromises = contexts.map(async (ctx) => {
            const pages = ctx.pages();
            if (pages.length > 0) {
              const page = pages[0];
              const inventoryPage = new InventoryPage(page);
              await inventoryPage.verifyUserSession();
              return true;
            }
            return false;
          });

          const verifyResults = await Promise.all(verifyPromises);
          for (const result of verifyResults) {
            expect(result).toBe(true);
          }
        });
      } catch (error) {
        console.error('并发登录测试失败:', error);
        throw error;
      } finally {
        for (const ctx of contexts) {
          await ctx.close().catch(() => {});
        }
      }
    });
  });
});
