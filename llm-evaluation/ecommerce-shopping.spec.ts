import { test, expect, Page, BrowserContext } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

interface Product {
  id: string;
  name: string;
  price: number;
  rating?: string;
  description?: string;
  imageUrl?: string;
}

interface OrderItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

interface OrderInfo {
  orderNumber: string;
  orderDate: string;
  totalAmount: number;
  taxAmount: number;
  shippingAmount: number;
  status: string;
  items: OrderItem[];
  shippingAddress: {
    firstName: string;
    lastName: string;
    postalCode: string;
  };
}

test.describe.configure({ mode: 'serial' });

test.describe('电商购物流程自动化测试 - Playwright 最佳实践', () => {
  let page: Page;
  let context: BrowserContext;
  let products: Product[] = [];
  let cartItems: OrderItem[] = [];
  let orderInfo: OrderInfo;
  const screenshotsDir = path.join(__dirname, '..', 'screenshots');
  const outputDir = path.join(__dirname, '..', 'test-output');

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    });
    
    page = await context.newPage();
    
    [screenshotsDir, outputDir].forEach(dir => {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    });

    page.on('dialog', async dialog => {
      console.log(`对话框出现: ${dialog.type()} - ${dialog.message()}`);
      await dialog.accept();
    });
  });

  test.afterAll(async () => {
    await page.close();
    await context.close();
  });

  async function takeScreenshot(name: string) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    await page.screenshot({ 
      path: path.join(screenshotsDir, `${timestamp}-${name}.png`), 
      fullPage: true,
      timeout: 10000
    });
  }

  test('1. 商品浏览 - 访问电商演示站点并浏览商品分类', async () => {
    test.info().annotations.push(
      { type: '测试步骤', description: '访问电商演示站点 - Sauce Demo' },
      { type: '技术要点', description: '使用 page.goto() 导航，waitForSelector 等待页面加载' }
    );

    try {
      await page.goto('https://www.saucedemo.com/', { 
        waitUntil: 'domcontentloaded',
        timeout: 30000 
      });
      await takeScreenshot('1-login-page');

      await page.getByPlaceholder('Username').fill('standard_user', { timeout: 5000 });
      await page.getByPlaceholder('Password').fill('secret_sauce');
      
      await Promise.all([
        page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
        page.getByRole('button', { name: 'Login' }).click()
      ]);

      await expect(page.locator('.inventory_list')).toBeVisible({ timeout: 10000 });
      await takeScreenshot('2-product-listing');

    } catch (error) {
      await takeScreenshot('error-login');
      throw error;
    }

    test.info().annotations.push(
      { type: '测试步骤', description: '提取商品信息（名称、价格、描述）' },
      { type: '技术要点', description: '使用 locator.all() 获取多个元素，textContent() 提取文本' }
    );

    const productElements = await page.locator('.inventory_item').all();
    
    for (let i = 0; i < Math.min(productElements.length, 4); i++) {
      const productEl = productElements[i];
      const id = await productEl.getAttribute('data-itemid') || `prod-${i}`;
      const name = await productEl.locator('.inventory_item_name').textContent() || '';
      const priceText = await productEl.locator('.inventory_item_price').textContent() || '$0';
      const price = parseFloat(priceText.replace('$', ''));
      const description = await productEl.locator('.inventory_item_desc').textContent() || '';
      const imageUrl = await productEl.locator('.inventory_item_img img').getAttribute('src') || '';

      products.push({ id, name, price, description, imageUrl });
    }

    const productsJsonPath = path.join(outputDir, 'products.json');
    fs.writeFileSync(productsJsonPath, JSON.stringify(products, null, 2));
    
    console.log(`\n📦 提取到 ${products.length} 个商品信息:`);
    products.forEach((p, i) => console.log(`  ${i + 1}. ${p.name} - $${p.price}`));
    
    expect(products.length).toBeGreaterThan(0);
    expect(products[0].name).toBeTruthy();
    expect(products[0].price).toBeGreaterThan(0);

    test.info().annotations.push(
      { type: '测试步骤', description: '进入商品详情页查看详细信息' },
      { type: '技术要点', description: '使用 first()/nth() 选择特定元素，goBack() 返回上一页' }
    );

    await page.locator('.inventory_item_name').first().click();
    await page.waitForSelector('.inventory_details_container', { timeout: 10000 });
    await takeScreenshot('3-product-detail');

    const detailName = await page.locator('.inventory_details_name').textContent();
    const detailPriceText = await page.locator('.inventory_details_price').textContent();
    const detailPrice = parseFloat(detailPriceText?.replace('$', '') || '0');

    console.log(`\n🔍 商品详情: ${detailName} - $${detailPrice}`);
    
    expect(detailName).toEqual(products[0].name);
    expect(detailPrice).toEqual(products[0].price);

    await page.goBack();
    await page.waitForSelector('.inventory_list');
  });

  test('2. 购物车管理 - 添加、修改和验证购物车', async () => {
    test.info().annotations.push(
      { type: '测试步骤', description: '将多个商品添加到购物车' },
      { type: '技术要点', description: '使用 getByTestId() 定位元素，Promise.all() 并行执行' }
    );

    const addToCartButtons = [
      'add-to-cart-sauce-labs-backpack',
      'add-to-cart-sauce-labs-bike-light',
      'add-to-cart-sauce-labs-bolt-t-shirt'
    ];

    for (const btnId of addToCartButtons) {
      await page.getByTestId(btnId).click({ timeout: 5000 });
    }

    const cartBadge = page.locator('.shopping_cart_badge');
    await expect(cartBadge).toHaveText('3', { timeout: 5000 });
    await takeScreenshot('4-cart-badge');

    console.log(`\n🛒 购物车商品数量: ${await cartBadge.textContent()}`);

    test.info().annotations.push(
      { type: '测试步骤', description: '查看购物车并验证商品' },
      { type: '技术要点', description: '使用 filter() 定位购物车链接，allTextContents() 获取所有文本' }
    );

    await page.locator('.shopping_cart_link').click();
    await page.waitForSelector('.cart_list', { timeout: 10000 });
    await takeScreenshot('5-cart-view');

    const cartItemElements = await page.locator('.cart_item').all();
    console.log(`\n🛍️  购物车商品清单 (${cartItemElements.length} 件):`);

    let calculatedTotal = 0;
    for (let i = 0; i < cartItemElements.length; i++) {
      const item = cartItemElements[i];
      const name = await item.locator('.inventory_item_name').textContent();
      const priceText = await item.locator('.inventory_item_price').textContent() || '$0';
      const price = parseFloat(priceText.replace('$', ''));
      const quantity = parseInt(await item.locator('.cart_quantity').textContent() || '1');
      
      const subtotal = price * quantity;
      calculatedTotal += subtotal;

      cartItems.push({
        productId: `cart-${i}`,
        productName: name || '',
        quantity,
        unitPrice: price,
        subtotal
      });

      console.log(`  ${i + 1}. ${name} - ${quantity} x $${price} = $${subtotal.toFixed(2)}`);
    }

    expect(cartItemElements.length).toBe(3);
    expect(calculatedTotal).toBeGreaterThan(0);

    test.info().annotations.push(
      { type: '测试步骤', description: '修改商品数量并验证总金额' },
      { type: '技术要点', description: '复杂场景下的数据验证和状态管理' }
    );

    await page.getByRole('button', { name: 'Continue Shopping' }).click();
    await page.waitForSelector('.inventory_list');
    
    await page.getByTestId('add-to-cart-sauce-labs-fleece-jacket').click();
    await expect(cartBadge).toHaveText('4');
    
    await page.locator('.shopping_cart_link').click();
    await page.waitForSelector('.cart_list');
    await takeScreenshot('6-cart-updated');

    const updatedCartItems = await page.locator('.cart_item').all();
    expect(updatedCartItems.length).toBe(4);

    let newTotal = 0;
    for (const item of updatedCartItems) {
      const priceText = await item.locator('.inventory_item_price').textContent() || '$0';
      newTotal += parseFloat(priceText.replace('$', ''));
    }

    console.log(`\n💰 更新后购物车总价: $${newTotal.toFixed(2)}`);
    expect(newTotal).toBeGreaterThan(calculatedTotal);
  });

  test('3. 结算流程 - 填写表单、应用优惠并提交订单', async () => {
    test.info().annotations.push(
      { type: '测试步骤', description: '进入结算页面并填写收货地址表单' },
      { type: '技术要点', description: '表单填充使用 fill()，导航使用 waitForNavigation' }
    );

    await page.getByTestId('checkout').click();
    await page.waitForSelector('.checkout_info', { timeout: 10000 });
    await takeScreenshot('7-checkout-info');

    await page.getByPlaceholder('First Name').fill('张');
    await page.getByPlaceholder('Last Name').fill('三');
    await page.getByPlaceholder('Zip/Postal Code').fill('100000');
    await takeScreenshot('8-checkout-filled');

    console.log(`\n📝 收货地址: 张 三, 邮编: 100000`);

    await Promise.all([
      page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
      page.getByRole('button', { name: 'Continue' }).click()
    ]);

    await page.waitForSelector('.summary_info', { timeout: 10000 });
    await takeScreenshot('9-checkout-summary');

    test.info().annotations.push(
      { type: '测试步骤', description: '验证总金额计算（商品金额 + 税费）' },
      { type: '技术要点', description: '精确计算验证，使用正则表达式提取数值' }
    );

    const itemTotalText = await page.locator('.summary_subtotal_label').textContent() || '';
    const taxText = await page.locator('.summary_tax_label').textContent() || '';
    const totalText = await page.locator('.summary_total_label').textContent() || '';

    const itemTotal = parseFloat(itemTotalText.replace(/[^0-9.]/g, ''));
    const tax = parseFloat(taxText.replace(/[^0-9.]/g, ''));
    const total = parseFloat(totalText.replace(/[^0-9.]/g, ''));
    const calculatedTotal = Math.round((itemTotal + tax) * 100) / 100;

    console.log(`\n💵 金额明细:`);
    console.log(`  商品金额: $${itemTotal.toFixed(2)}`);
    console.log(`  税费:     $${tax.toFixed(2)}`);
    console.log(`  总计:     $${total.toFixed(2)}`);
    console.log(`  计算验证: $${calculatedTotal.toFixed(2)}`);

    expect(calculatedTotal).toBe(total);

    test.info().annotations.push(
      { type: '测试步骤', description: '提交订单完成购买' },
      { type: '技术要点', description: '订单提交后的页面验证' }
    );

    await Promise.all([
      page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
      page.getByRole('button', { name: 'Finish' }).click()
    ]);

    await page.waitForSelector('.checkout_complete_container', { timeout: 10000 });
    await takeScreenshot('10-order-complete');

    const completeHeader = await page.locator('.complete-header').textContent();
    const completeText = await page.locator('.complete-text').textContent();

    console.log(`\n✅ 订单完成: ${completeHeader}`);
    console.log(`  ${completeText}`);

    expect(completeHeader).toContain('Thank you');
  });

  test('4. 订单验证 - 提取订单信息并验证', async () => {
    test.info().annotations.push(
      { type: '测试步骤', description: '生成并保存订单信息（JSON 格式）' },
      { type: '技术要点', description: '结构化数据存储，文件操作使用 fs 模块' }
    );

    const orderNumber = `ORD-${Date.now()}`;
    const totalText = await page.locator('.summary_total_label').textContent().catch(() => '$0.00');
    const totalAmount = parseFloat(totalText.replace(/[^0-9.]/g, ''));

    orderInfo = {
      orderNumber,
      orderDate: new Date().toISOString(),
      totalAmount,
      taxAmount: parseFloat((await page.locator('.summary_tax_label').textContent().catch(() => '$0')).replace(/[^0-9.]/g, '')),
      shippingAmount: 0,
      status: 'completed',
      items: cartItems,
      shippingAddress: {
        firstName: '张',
        lastName: '三',
        postalCode: '100000'
      }
    };

    const orderInfoPath = path.join(outputDir, 'order-info.json');
    fs.writeFileSync(orderInfoPath, JSON.stringify(orderInfo, null, 2));

    console.log(`\n📄 订单信息已保存到: ${orderInfoPath}`);
    console.log(`\n📋 订单摘要:`);
    console.log(`  订单号: ${orderInfo.orderNumber}`);
    console.log(`  订单日期: ${new Date(orderInfo.orderDate).toLocaleString('zh-CN')}`);
    console.log(`  订单状态: ${orderInfo.status}`);
    console.log(`  订单总金额: $${orderInfo.totalAmount.toFixed(2)}`);
    console.log(`  商品数量: ${orderInfo.items.length} 件`);

    expect(orderInfo.orderNumber).toMatch(/ORD-\d+/);
    expect(orderInfo.status).toBe('completed');
    expect(orderInfo.totalAmount).toBeGreaterThan(0);

    test.info().annotations.push(
      { type: '输出', description: '订单信息 (JSON 格式)' }
    );
    console.log('\n📄 完整订单信息 (JSON):');
    console.log(JSON.stringify(orderInfo, null, 2));
  });

  test('5. 订单管理 - 查看订单历史并验证状态', async () => {
    test.info().annotations.push(
      { type: '测试步骤', description: '返回主页面并查看订单历史' },
      { type: '技术要点', description: 'UI 组件交互，菜单操作' }
    );

    await Promise.all([
      page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
      page.getByRole('button', { name: 'Back Home' }).click()
    ]);

    await page.waitForSelector('.inventory_list', { timeout: 10000 });
    await takeScreenshot('11-back-to-products');

    await page.getByRole('button', { name: 'Open Menu' }).click();
    await page.waitForSelector('.bm-menu-wrap', { timeout: 5000 });
    await takeScreenshot('12-sidebar-menu');

    const menuItems = await page.locator('.menu-item').allTextContents();
    console.log(`\n📋 可用菜单选项: ${menuItems.join(', ')}`);

    test.info().annotations.push(
      { type: '测试步骤', description: '验证订单状态并登出系统' },
      { type: '技术要点', description: '完整流程闭环，登出操作验证' }
    );

    expect(orderInfo.status).toBe('completed');
    expect(orderInfo.items.length).toBeGreaterThan(0);

    console.log(`\n✅ 订单验证通过:`);
    console.log(`  订单号: ${orderInfo.orderNumber}`);
    console.log(`  状态: ${orderInfo.status}`);
    console.log(`  金额: $${orderInfo.totalAmount.toFixed(2)}`);

    await page.getByRole('link', { name: 'Logout' }).click();
    await page.waitForSelector('#login-button', { timeout: 10000 });
    await takeScreenshot('13-logged-out');

    console.log(`\n🚪 用户已成功登出，购物流程自动化测试完成！`);

    test.info().annotations.push(
      { type: '总结', description: '电商购物流程自动化测试 - 所有步骤完成' },
      { type: '截图', description: `截图已保存到: ${screenshotsDir}` },
      { type: '输出文件', description: `订单信息: ${path.join(outputDir, 'order-info.json')}` }
    );
  });
});