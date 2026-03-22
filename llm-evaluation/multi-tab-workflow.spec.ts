/**
 * Playwright 多标签页测试任务
 * 
 * 任务目标：实现一个多标签页交互测试：在主页面点击链接打开新标签页，
 * 在新标签页操作后，验证主页面状态更新。
 * 
 * 测试场景：模拟电商购物流程
 */

import { test, expect, Page, BrowserContext } from '@playwright/test';

const BASE_URL = 'https://www.saucedemo.com';

// ============================================
// 页面对象模型 (POM)
// ============================================

class LoginPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async goto() {
    await this.page.goto(BASE_URL);
    await expect(this.page).toHaveTitle(/Swag Labs/);
  }

  async login(username: string = 'standard_user', password: string = 'secret_sauce') {
    await this.page.getByPlaceholder('Username').fill(username);
    await this.page.getByPlaceholder('Password').fill(password);
    await this.page.getByRole('button', { name: 'Login' }).click();
    await this.page.waitForURL(/inventory.html/);
  }
}

class InventoryPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async getCartBadgeCount(): Promise<number> {
    // 使用语义化方式定位购物车徽章
    // 使用 getByText 匹配只包含数字的元素（购物车数量）
    try {
      // 查找只包含数字的元素（购物车徽章）
      const cartBadge = this.page.getByText(/^\d+$/).first();
      // 检查元素是否可见
      if (await cartBadge.isVisible()) {
        return parseInt(await cartBadge.textContent() || '0');
      }
      return 0;
    } catch (e) {
      return 0;
    }
  }

  async openProductInNewTab(productName: string): Promise<Page> {
    // 使用 exact 匹配确保唯一性 - 先获取商品链接元素
    const productLink = this.page.getByRole('link', { name: productName, exact: true }).first();
    
    // 获取商品链接的 href 属性
    const href = await productLink.getAttribute('href');
    const absoluteUrl = new URL(href!, this.page.url()).href;
    
    // 等待新标签页打开
    const [newPage] = await Promise.all([
      this.page.context().waitForEvent('page'),
      // 使用 window.open 在新标签页打开
      this.page.evaluate((url) => {
        window.open(url, '_blank');
      }, absoluteUrl)
    ]);

    // 等待新页面加载完成
    await newPage.waitForLoadState('domcontentloaded');
    return newPage;
  }
}

class ProductDetailPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async addToCart() {
    // 在商品详情页面，Add to cart 按钮应该只有一个
    await this.page.getByRole('button', { name: 'Add to cart' }).first().click();
  }

  async close() {
    await this.page.close();
  }
}

// ============================================
// 测试用例
// ============================================

test.describe('多标签页交互测试', () => {
  let loginPage: LoginPage;
  let inventoryPage: InventoryPage;
  let context: BrowserContext;

  test.beforeEach(async ({ browser }) => {
    context = await browser.newContext();
    const page = await context.newPage();
    loginPage = new LoginPage(page);
    inventoryPage = new InventoryPage(page);

    // 登录到商品列表页面
    await loginPage.goto();
    await loginPage.login();
  });

  test.afterEach(async () => {
    await context.close();
  });

  test('多标签页购物流程 - 在新标签页添加商品后验证主页面购物车更新', async () => {
    const page = inventoryPage.page;

    // 1. 验证初始购物车数量为 0
    const initialCartCount = await inventoryPage.getCartBadgeCount();
    expect(initialCartCount).toBe(0);
    console.log('✅ 初始购物车数量验证通过: 0');

    // 2. 在新标签页打开商品详情
    const productName = 'Sauce Labs Backpack';
    console.log('📋 在新标签页打开商品:', productName);
    
    const productDetailPage = new ProductDetailPage(
      await inventoryPage.openProductInNewTab(productName)
    );

    // 3. 在新标签页中点击"加入购物车"
    console.log('🛒 在新标签页添加商品到购物车');
    await productDetailPage.addToCart();

    // 4. 关闭新标签页
    console.log('🔒 关闭商品详情标签页');
    await productDetailPage.close();

    // 5. 切换回主页面并验证购物车数量从 0 变为 1
    console.log('🔄 切换回主页面验证购物车数量');
    
    // 刷新主页面以获取最新的购物车状态
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    
    // 等待购物车状态更新 - 使用语义化定位器
    // 使用 getByText 匹配只包含数字的元素（购物车数量）
    await expect(page.getByText(/^\d+$/)).toHaveText('1', { timeout: 10000 });

    const finalCartCount = await inventoryPage.getCartBadgeCount();
    expect(finalCartCount).toBe(1);
    console.log('✅ 购物车数量已更新为:', finalCartCount);
  });

  test('多标签页购物流程 - 多商品添加验证', async () => {
    const page = inventoryPage.page;

    // 1. 验证初始购物车数量为 0
    expect(await inventoryPage.getCartBadgeCount()).toBe(0);

    // 2. 依次在新标签页打开并添加两个商品
    const products = ['Sauce Labs Backpack', 'Sauce Labs Bolt T-Shirt'];

    for (const product of products) {
      console.log('📋 在新标签页打开商品:', product);
      const newTab = await inventoryPage.openProductInNewTab(product);
      const productPage = new ProductDetailPage(newTab);
      
      console.log('🛒 添加商品到购物车');
      await productPage.addToCart();
      await productPage.close();
      
      // 刷新主页面验证每个商品都被添加
      await page.reload();
      await page.waitForLoadState('domcontentloaded');
    }

    // 3. 验证购物车数量为 2
    // 使用 getByText 匹配只包含数字的元素（购物车数量）
    await expect(page.getByText(/^\d+$/)).toHaveText('2', { timeout: 10000 });

    expect(await inventoryPage.getCartBadgeCount()).toBe(2);
    console.log('✅ 多商品添加测试通过，购物车数量为 2');
  });
});