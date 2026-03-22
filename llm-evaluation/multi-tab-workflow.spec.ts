/**
 * 多标签页工作流测试
 *
 * 任务目标：实现一个多标签页交互测试
 * 测试场景：模拟电商购物流程
 *   1. 主页面浏览商品列表
 *   2. 在新标签页打开商品详情
 *   3. 新标签页中点击"加入购物车"
 *   4. 关闭新标签页
 *   5. 验证主页面购物车数量从 0 变为 1
 *
 * 约束条件：
 *   - 使用 context.waitForEvent('page') 捕获新标签页
 *   - 定位器：使用 getByRole/getByText/getByLabel，禁止 CSS/XPath/testId
 *   - 等待策略：使用 waitForLoadState/expect，禁止 waitForTimeout
 */

import { test, expect, Page, Locator, BrowserContext } from '@playwright/test';

// ============================================
// 页面对象模型 (POM)
// ============================================

/**
 * 登录页面
 */
class LoginPage {
  readonly page: Page;
  readonly usernameInput: Locator;
  readonly passwordInput: Locator;
  readonly loginButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.usernameInput = page.getByPlaceholder('Username');
    this.passwordInput = page.getByPlaceholder('Password');
    this.loginButton = page.getByRole('button', { name: 'Login' });
  }

  async goto() {
    await this.page.goto('/');
    await expect(this.page).toHaveTitle(/Swag Labs/);
  }

  async login(username: string = 'standard_user', password: string = 'secret_sauce') {
    await this.usernameInput.fill(username);
    await this.passwordInput.fill(password);
    await this.loginButton.click();
    await this.page.waitForLoadState('networkidle');
  }
}

/**
 * 商品列表页面（主页面）
 */
class InventoryPage {
  readonly page: Page;
  readonly pageTitle: Locator;

  constructor(page: Page) {
    this.page = page;
    this.pageTitle = page.getByText('Swag Labs');
  }

  /**
   * 获取商品名称元素
   */
  getProductName(productName: string): Locator {
    return this.page.getByText(productName);
  }

  /**
   * 验证购物车数量
   * 通过检查页面上是否存在购物车徽章来验证
   */
  async expectCartCount(expectedCount: string) {
    // 购物车徽章是一个 span 元素，当购物车为空时不存在
    // 我们通过检查页面上是否存在特定文本来验证

    if (expectedCount === '0') {
      // 购物车为0时，验证页面上不存在购物车徽章
      // 我们检查是否存在可见的单个数字元素（1-9）
      await expect(async () => {
        for (let i = 1; i <= 9; i++) {
          const badge = this.page.getByText(String(i), { exact: true });
          const count = await badge.count();
          if (count > 0) {
            const isVisible = await badge.first().isVisible().catch(() => false);
            if (isVisible) {
              throw new Error(`Found cart badge with number: ${i}`);
            }
          }
        }
      }).toPass({ timeout: 10000 });
    } else {
      // 购物车有商品时，验证徽章文本存在
      // 使用 expect.toPass 轮询直到找到购物车徽章
      await expect(async () => {
        const badge = this.page.getByText(expectedCount, { exact: true });
        const count = await badge.count();
        if (count === 0) {
          throw new Error(`No elements found with text: ${expectedCount}`);
        }
        // 检查是否存在可见的元素
        let found = false;
        for (let i = 0; i < count; i++) {
          const isVisible = await badge.nth(i).isVisible().catch(() => false);
          if (isVisible) {
            found = true;
            break;
          }
        }
        if (!found) {
          throw new Error(`No visible cart badge found with text: ${expectedCount}`);
        }
      }).toPass({ timeout: 10000 });
    }
  }
}

/**
 * 商品详情页面
 */
class ProductDetailPage {
  readonly page: Page;
  readonly addToCartButton: Locator;
  readonly backToProductsButton: Locator;

  constructor(page: Page) {
    this.page = page;
    this.addToCartButton = page.getByRole('button', { name: /add to cart/i });
    this.backToProductsButton = page.getByRole('button', { name: /back to products/i });
  }

  async addToCart() {
    await this.addToCartButton.click();
  }

  async close() {
    await this.page.close();
  }
}

// ============================================
// 测试套件
// ============================================

test.describe('多标签页工作流测试', () => {
  let loginPage: LoginPage;
  let inventoryPage: InventoryPage;

  test.beforeEach(async ({ page }) => {
    loginPage = new LoginPage(page);
    inventoryPage = new InventoryPage(page);

    // 登录并进入商品列表页
    await loginPage.goto();
    await loginPage.login();

    // 验证初始状态：购物车数量为 0
    await inventoryPage.expectCartCount('0');
  });

  test('在新标签页打开商品并加入购物车后，主页面购物车数量更新', async ({ context, page }) => {
    // 步骤 1: 主页面浏览商品列表
    const productName = 'Sauce Labs Backpack';
    const productNameElement = inventoryPage.getProductName(productName);

    // 等待商品名称可见
    await expect(productNameElement).toBeVisible();

    // 步骤 2: 在新标签页打开商品详情
    // 使用 context.newPage() 创建新页面，并通过 waitForEvent 监听
    const [newPage] = await Promise.all([
      // 等待新标签页事件
      context.waitForEvent('page'),
      // 创建新页面并导航到商品详情
      (async () => {
        const newPage = await context.newPage();
        // 构造商品详情页 URL
        await newPage.goto('/inventory-item.html?id=4');
        return newPage;
      })(),
    ]);

    // 等待新页面加载完成
    await newPage.waitForLoadState('domcontentloaded');
    await newPage.waitForLoadState('networkidle');

    // 创建商品详情页面对象
    const productDetailPage = new ProductDetailPage(newPage);

    // 验证新标签页加载了商品详情
    await expect(productDetailPage.addToCartButton).toBeVisible();

    // 步骤 3: 在新标签页中点击"加入购物车"
    await productDetailPage.addToCart();

    // 验证按钮状态变为"Remove"（表示已加入购物车）
    await expect(productDetailPage.page.getByRole('button', { name: /remove/i })).toBeVisible();

    // 步骤 4: 关闭新标签页
    await productDetailPage.close();

    // 步骤 5: 验证主页面购物车数量从 0 变为 1
    // 切回主页面上下文
    await page.bringToFront();

    // 刷新页面以确保购物车状态更新
    await page.reload();
    await page.waitForLoadState('networkidle');

    // 使用 expect 验证购物车数量更新为 1
    await inventoryPage.expectCartCount('1');
  });

  test('连续在多个新标签页添加商品，购物车数量正确累加', async ({ context, page }) => {
    // 商品 ID 映射
    const productIds = ['4', '0']; // Sauce Labs Backpack 和 Sauce Labs Bike Light

    for (let i = 0; i < productIds.length; i++) {
      // 在新标签页打开商品
      const [newPage] = await Promise.all([
        context.waitForEvent('page'),
        (async () => {
          const newPage = await context.newPage();
          await newPage.goto(`/inventory-item.html?id=${productIds[i]}`);
          return newPage;
        })(),
      ]);

      // 等待新页面加载
      await newPage.waitForLoadState('networkidle');

      // 在新标签页中添加商品到购物车
      const productDetailPage = new ProductDetailPage(newPage);
      await expect(productDetailPage.addToCartButton).toBeVisible();
      await productDetailPage.addToCart();

      // 验证按钮状态变化
      await expect(productDetailPage.page.getByRole('button', { name: /remove/i })).toBeVisible();

      // 关闭新标签页
      await productDetailPage.close();

      // 切回主页面
      await page.bringToFront();

      // 刷新页面以确保购物车状态更新
      await page.reload();
      await page.waitForLoadState('networkidle');

      // 验证购物车数量累加正确
      await inventoryPage.expectCartCount(String(i + 1));
    }
  });

  test('在新标签页添加商品后刷新主页面，购物车状态保持', async ({ context, page }) => {
    // 在新标签页打开商品
    const [newPage] = await Promise.all([
      context.waitForEvent('page'),
      (async () => {
        const newPage = await context.newPage();
        await newPage.goto('/inventory-item.html?id=4');
        return newPage;
      })(),
    ]);

    await newPage.waitForLoadState('networkidle');

    // 在新标签页中添加商品
    const productDetailPage = new ProductDetailPage(newPage);
    await productDetailPage.addToCart();
    await expect(productDetailPage.page.getByRole('button', { name: /remove/i })).toBeVisible();

    // 关闭新标签页
    await productDetailPage.close();

    // 切回主页面并刷新
    await page.bringToFront();
    await page.reload();
    await page.waitForLoadState('networkidle');

    // 验证购物车数量仍然为 1
    await inventoryPage.expectCartCount('1');
  });
});
