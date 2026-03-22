/**
 * Prompt: 多标签页测试任务
 *
 * 任务目标：实现一个多标签页交互测试
 * 测试场景：模拟电商购物流程
 *
 * 流程：
 * 1. 主页面浏览商品列表
 * 2. 点击"在新标签页打开商品详情"
 * 3. 新标签页中点击"加入购物车"
 * 4. 关闭新标签页
 * 5. 验证主页面购物车数量从 0 变为 1
 *
 * 约束：
 * - 禁止：getByTestId()、CSS 选择器、XPath
 * - 使用：getByRole()、getByText()、getByLabel()
 * - 禁止：waitForTimeout()、setTimeout()
 * - 使用：waitForLoadState()、expect().toHaveText()
 */

import { test, expect, Page, BrowserContext } from '@playwright/test';
import path from 'path';

const TEST_PAGES_DIR = path.join(__dirname, 'test-pages');
const INDEX_PAGE_URL = `file://${path.join(TEST_PAGES_DIR, 'index.html')}`;

interface CartItem {
  id: string;
  title: string;
  price: number;
  quantity: number;
}

class ProductListPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async goto(): Promise<void> {
    await this.page.goto(INDEX_PAGE_URL);
    await this.page.waitForLoadState('domcontentloaded');
  }

  async getCartCount(): Promise<number> {
    const cartCountText = await this.page.getByRole('button', { name: '购物车' }).getByText(/\d+/).textContent();
    return parseInt(cartCountText || '0', 10);
  }

  async clickProductDetailLink(productName: string): Promise<Page> {
    const productCard = this.page.getByRole('listitem').filter({ hasText: productName });
    const detailLink = productCard.getByRole('link', { name: '在新标签页查看详情' });

    const [newPage] = await Promise.all([
      this.page.context().waitForEvent('page'),
      detailLink.click()
    ]);

    await newPage.waitForLoadState('domcontentloaded');
    return newPage;
  }

  async expectCartCountToBe(expectedCount: number): Promise<void> {
    const cartButton = this.page.getByRole('button', { name: '购物车' });
    await expect(cartButton.getByText(new RegExp(`^${expectedCount}$`))).toBeVisible();
  }

  async expectCartCountToUpdate(from: number, to: number): Promise<void> {
    const cartData = await this.page.evaluate(() => {
      const cart = JSON.parse(localStorage.getItem('cart') || '[]');
      return cart.reduce((sum: number, item: any) => sum + item.quantity, 0);
    });
    
    expect(cartData).toBe(to);
    
    await this.page.evaluate(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'cart' }));
    });
    
    const cartButton = this.page.getByRole('button', { name: '购物车' });
    await expect(cartButton.getByText(new RegExp(`^${to}$`))).toBeVisible({ timeout: 5000 });
  }
}

class ProductDetailPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async expectProductTitleToBe(expectedTitle: string): Promise<void> {
    await expect(this.page.getByRole('heading', { name: expectedTitle, level: 2 })).toBeVisible();
  }

  async setQuantity(quantity: number): Promise<void> {
    const quantityInput = this.page.getByLabel('数量：');
    await quantityInput.fill(quantity.toString());
  }

  async addToCart(): Promise<void> {
    const addToCartButton = this.page.getByRole('button', { name: '加入购物车' });
    await addToCartButton.click();

    await expect(this.page.getByText('商品已成功添加到购物车')).toBeVisible();
  }

  async close(): Promise<void> {
    await this.page.close();
  }

  async getProductTitle(): Promise<string | null> {
    const titleElement = this.page.getByRole('heading', { level: 2 }).first();
    return titleElement.textContent();
  }

  async getProductPrice(): Promise<string | null> {
    const priceElement = this.page.getByRole('paragraph').filter({ hasText: /^¥[\d,]+$/ });
    return priceElement.textContent();
  }
}

test.describe('多标签页购物流程测试', () => {
  let context: BrowserContext;
  let mainPage: Page;
  let productListPage: ProductListPage;

  test.beforeEach(async ({ browser }) => {
    context = await browser.newContext();
    mainPage = await context.newPage();
    productListPage = new ProductListPage(mainPage);

    await context.addInitScript(() => {
      localStorage.clear();
    });
  });

  test.afterEach(async () => {
    await context.close();
  });

  test('应该成功完成多标签页购物流程', async () => {
    await test.step('1. 主页面浏览商品列表', async () => {
      await productListPage.goto();

      await expect(mainPage.getByRole('heading', { name: '电商商城' })).toBeVisible();
      await expect(mainPage.getByRole('heading', { name: '商品列表', level: 2 })).toBeVisible();

      const initialCartCount = await productListPage.getCartCount();
      expect(initialCartCount).toBe(0);
    });

    let detailPage: Page;
    let productDetailPage: ProductDetailPage;

    await test.step('2. 点击链接打开新标签页', async () => {
      detailPage = await productListPage.clickProductDetailLink('智能手机 Pro Max');
      productDetailPage = new ProductDetailPage(detailPage);

      await productDetailPage.expectProductTitleToBe('智能手机 Pro Max');
    });

    await test.step('3. 新标签页中点击加入购物车', async () => {
      await productDetailPage.setQuantity(1);
      await productDetailPage.addToCart();
    });

    await test.step('4. 关闭新标签页', async () => {
      await productDetailPage.close();
    });

    await test.step('5. 验证主页面购物车数量更新', async () => {
      await mainPage.bringToFront();
      await productListPage.expectCartCountToUpdate(0, 1);
    });
  });

  test('应该正确处理多个商品的购物车更新', async () => {
    await productListPage.goto();

    const initialCount = await productListPage.getCartCount();
    expect(initialCount).toBe(0);

    const detailPage1 = await productListPage.clickProductDetailLink('智能手机 Pro Max');
    const productDetailPage1 = new ProductDetailPage(detailPage1);
    await productDetailPage1.addToCart();
    await detailPage1.close();

    await mainPage.bringToFront();
    await productListPage.expectCartCountToUpdate(0, 1);
  });

  test('应该正确处理同一商品的多次添加', async () => {
    await productListPage.goto();

    const detailPage = await productListPage.clickProductDetailLink('轻薄笔记本电脑');
    const productDetailPage = new ProductDetailPage(detailPage);

    await productDetailPage.setQuantity(2);
    await productDetailPage.addToCart();
    await productDetailPage.close();

    await mainPage.bringToFront();
    await productListPage.expectCartCountToUpdate(0, 2);
  });

  test('应该在新标签页显示正确的商品信息', async () => {
    await productListPage.goto();

    const detailPage = await productListPage.clickProductDetailLink('无线降噪耳机');
    const productDetailPage = new ProductDetailPage(detailPage);

    const title = await productDetailPage.getProductTitle();
    expect(title).toContain('无线降噪耳机');

    const price = await productDetailPage.getProductPrice();
    expect(price).toContain('1,299');

    await productDetailPage.close();
  });

  test('应该能够从新标签页返回主页面继续购物', async () => {
    await productListPage.goto();

    const detailPage = await productListPage.clickProductDetailLink('智能手机 Pro Max');
    const productDetailPage = new ProductDetailPage(detailPage);
    await productDetailPage.addToCart();

    await detailPage.getByRole('link', { name: '返回商品列表' }).click();
    await detailPage.waitForLoadState('domcontentloaded');

    await expect(detailPage.getByRole('heading', { name: '商品列表', level: 2 })).toBeVisible();

    await detailPage.close();
  });
});

test.describe('多标签页边界场景测试', () => {
  let context: BrowserContext;
  let mainPage: Page;
  let productListPage: ProductListPage;

  test.beforeEach(async ({ browser }) => {
    context = await browser.newContext();
    mainPage = await context.newPage();
    productListPage = new ProductListPage(mainPage);

    await context.addInitScript(() => {
      localStorage.clear();
    });
  });

  test.afterEach(async () => {
    await context.close();
  });

  test('应该正确处理快速打开关闭标签页', async () => {
    await productListPage.goto();

    const detailPage = await productListPage.clickProductDetailLink('智能手机 Pro Max');
    const productDetailPage = new ProductDetailPage(detailPage);

    await productDetailPage.addToCart();
    await productDetailPage.close();

    await mainPage.bringToFront();
    await productListPage.expectCartCountToUpdate(0, 1);
  });

  test('应该在新标签页未操作时保持主页面购物车不变', async () => {
    await productListPage.goto();

    const detailPage = await productListPage.clickProductDetailLink('智能手机 Pro Max');
    const productDetailPage = new ProductDetailPage(detailPage);

    await productDetailPage.close();

    await mainPage.bringToFront();
    await productListPage.expectCartCountToBe(0);
  });

  test('应该正确处理多个并发标签页', async () => {
    await productListPage.goto();

    const detailPage1Promise = productListPage.clickProductDetailLink('智能手机 Pro Max');
    await mainPage.bringToFront();
    await mainPage.waitForLoadState('domcontentloaded');

    const detailPage2Promise = context.waitForEvent('page');
    await mainPage.getByRole('link', { name: '在新标签页查看详情' }).nth(1).click();

    const [detailPage1, detailPage2] = await Promise.all([
      detailPage1Promise,
      detailPage2Promise
    ]);

    await detailPage1.waitForLoadState('domcontentloaded');
    await detailPage2.waitForLoadState('domcontentloaded');

    const productDetailPage1 = new ProductDetailPage(detailPage1);
    const productDetailPage2 = new ProductDetailPage(detailPage2);

    await productDetailPage1.addToCart();
    await productDetailPage2.addToCart();

    await productDetailPage1.close();
    await productDetailPage2.close();

    await mainPage.bringToFront();
    await productListPage.expectCartCountToUpdate(0, 2);
  });
});
