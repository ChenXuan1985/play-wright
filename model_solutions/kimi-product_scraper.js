/**
 * 电商网站商品信息爬虫
 * 使用 Playwright 语义化定位器实现
 */

const { chromium } = require('playwright');
const fs = require('fs').promises;

class ProductScraper {
  constructor() {
    this.browser = null;
    this.page = null;
    this.products = [];
    this.baseUrl = 'https://demo.ecommerce.com';
  }

  /**
   * 初始化浏览器
   */
  async init() {
    this.browser = await chromium.launch({ headless: true });
    this.page = await this.browser.newPage();
    
    // 设置视口大小
    await this.page.setViewportSize({ width: 1920, height: 1080 });
    
    console.log('浏览器初始化完成');
  }

  /**
   * 访问首页并搜索商品
   * @param {string} keyword - 搜索关键词
   */
  async searchProducts(keyword) {
    try {
      // 访问首页
      await this.page.goto(this.baseUrl, { waitUntil: 'networkidle' });
      console.log(`已访问首页: ${this.baseUrl}`);

      // 使用 getByRole 查找搜索输入框 (假设搜索框有 role="searchbox" 或作为 textbox)
      const searchInput = this.page.getByRole('searchbox');
      
      // 如果找不到 searchbox，尝试使用 getByLabel 查找带有搜索标签的输入框
      const searchInputByLabel = await searchInput.count() > 0 
        ? searchInput 
        : this.page.getByLabel(/搜索|Search/i);
      
      // 等待搜索框可见并输入关键词
      await searchInputByLabel.waitFor({ state: 'visible' });
      await searchInputByLabel.fill(keyword);
      console.log(`已输入搜索关键词: ${keyword}`);

      // 使用 getByRole 查找搜索按钮 (role="button" 且包含搜索文本)
      const searchButton = this.page.getByRole('button', { name: /搜索|Search|查找/i });
      
      // 如果找不到带文本的按钮，尝试查找提交按钮
      const submitButton = await searchButton.count() > 0
        ? searchButton
        : this.page.getByRole('button', { name: '' }).first();

      // 点击搜索按钮
      await submitButton.click();
      
      // 等待页面加载完成
      await this.page.waitForLoadState('networkidle');
      console.log('搜索完成，等待页面加载...');

      // 等待商品列表出现
      await this.waitForProductList();
      
    } catch (error) {
      console.error('搜索商品时出错:', error.message);
      throw error;
    }
  }

  /**
   * 等待商品列表加载
   */
  async waitForProductList() {
    try {
      // 使用 getByRole 等待商品列表区域
      // 假设商品列表是一个 region 或 list 角色
      const productList = this.page.getByRole('list').or(
        this.page.getByRole('region', { name: /商品|产品|Products/i })
      );
      
      await productList.waitFor({ state: 'visible', timeout: 10000 });
      console.log('商品列表已加载');
    } catch (error) {
      // 如果找不到特定角色，等待页面稳定
      await this.page.waitForLoadState('domcontentloaded');
      console.log('使用备用等待策略');
    }
  }

  /**
   * 提取当前页面的商品数据
   */
  async extractProductsFromPage() {
    const pageProducts = [];
    
    try {
      // 使用 getByRole 查找所有商品卡片
      // 假设每个商品卡片是一个 article 或 listitem 角色
      const productCards = this.page.getByRole('article').or(
        this.page.getByRole('listitem')
      );
      
      const count = await productCards.count();
      console.log(`找到 ${count} 个商品卡片`);

      for (let i = 0; i < count; i++) {
        const card = productCards.nth(i);
        
        try {
          const product = await this.extractProductInfo(card);
          if (product.title) {
            pageProducts.push(product);
          }
        } catch (error) {
          console.warn(`提取第 ${i + 1} 个商品信息时出错:`, error.message);
        }
      }
      
    } catch (error) {
      console.error('提取商品数据时出错:', error.message);
    }
    
    return pageProducts;
  }

  /**
   * 从单个商品卡片提取信息
   * @param {Locator} card - 商品卡片定位器
   */
  async extractProductInfo(card) {
    const product = {
      title: '',
      originalPrice: '',
      salePrice: '',
      rating: '',
      reviewCount: '',
      imageUrl: '',
      detailUrl: ''
    };

    // 1. 提取商品标题 - 使用 getByRole 查找 heading
    try {
      const titleElement = card.getByRole('heading');
      if (await titleElement.count() > 0) {
        product.title = await titleElement.textContent();
      }
    } catch (e) {
      // 尝试使用 getByText 查找包含商品名称的文本
      try {
        const titleByText = card.getByText(/.+/).first();
        product.title = await titleByText.textContent();
      } catch (e2) {
        product.title = '';
      }
    }

    // 2. 提取价格信息 - 使用 getByText 匹配价格格式
    try {
      // 查找促销价（通常带有特定格式或标签）
      const salePriceElement = card.getByText(/¥\d+\.?\d*|\$\d+\.?\d*|\d+\.?\d*元/).first();
      if (await salePriceElement.count() > 0) {
        product.salePrice = await salePriceElement.textContent();
      }
      
      // 查找原价（通常带有删除线或特定文本）
      const originalPriceElement = card.getByText(/原价|原价|Original|Was/i).locator('..').getByText(/¥\d+\.?\d*|\$\d+\.?\d*/);
      if (await originalPriceElement.count() > 0) {
        product.originalPrice = await originalPriceElement.textContent();
      }
    } catch (e) {
      // 价格提取失败，保持空值
    }

    // 3. 提取评分和评价数量 - 使用 getByText 匹配
    try {
      // 查找评分（通常包含星级或数字评分）
      const ratingElement = card.getByText(/\d\.\d.*分|\d\.\d.*star|\d\.\d/);
      if (await ratingElement.count() > 0) {
        product.rating = await ratingElement.textContent();
      }
      
      // 查找评价数量
      const reviewElement = card.getByText(/\d+.*评价|\d+.*reviews|\d+.*comment/i);
      if (await reviewElement.count() > 0) {
        product.reviewCount = await reviewElement.textContent();
      }
    } catch (e) {
      // 评分提取失败，保持空值
    }

    // 4. 提取图片URL - 使用 getByRole 查找 img
    try {
      const imageElement = card.getByRole('img');
      if (await imageElement.count() > 0) {
        product.imageUrl = await imageElement.getAttribute('src');
      }
    } catch (e) {
      // 图片提取失败，保持空值
    }

    // 5. 提取详情页链接 - 使用 getByRole 查找 link
    try {
      const linkElement = card.getByRole('link');
      if (await linkElement.count() > 0) {
        const href = await linkElement.getAttribute('href');
        product.detailUrl = href.startsWith('http') ? href : new URL(href, this.baseUrl).href;
      }
    } catch (e) {
      // 链接提取失败，保持空值
    }

    // 清理数据
    product.title = product.title?.trim() || '';
    product.salePrice = product.salePrice?.trim() || '';
    product.originalPrice = product.originalPrice?.trim() || '';
    product.rating = product.rating?.trim() || '';
    product.reviewCount = product.reviewCount?.trim() || '';
    product.imageUrl = product.imageUrl?.trim() || '';
    product.detailUrl = product.detailUrl?.trim() || '';

    return product;
  }

  /**
   * 处理分页 - 获取下一页
   */
  async goToNextPage() {
    try {
      // 使用 getByRole 查找下一页按钮
      // 通常分页按钮有 role="button" 或作为 link
      const nextButton = this.page.getByRole('button', { name: /下一页|Next|›|>/i }).or(
        this.page.getByRole('link', { name: /下一页|Next|›|>/i })
      );
      
      // 检查下一页按钮是否存在且可用
      if (await nextButton.count() === 0) {
        console.log('没有找到下一页按钮');
        return false;
      }
      
      // 检查按钮是否禁用
      const isDisabled = await nextButton.evaluate(el => 
        el.disabled || el.getAttribute('aria-disabled') === 'true'
      ).catch(() => false);
      
      if (isDisabled) {
        console.log('下一页按钮已禁用');
        return false;
      }

      // 点击下一页
      await nextButton.click();
      
      // 等待页面加载
      await this.page.waitForLoadState('networkidle');
      
      // 等待商品列表重新加载
      await this.waitForProductList();
      
      console.log('成功切换到下一页');
      return true;
      
    } catch (error) {
      console.error('切换到下一页时出错:', error.message);
      return false;
    }
  }

  /**
   * 爬取多页商品数据
   * @param {number} maxPages - 最大爬取页数
   */
  async scrapeMultiplePages(maxPages = 3) {
    for (let currentPage = 1; currentPage <= maxPages; currentPage++) {
      console.log(`\n========== 正在爬取第 ${currentPage} 页 ==========`);
      
      // 提取当前页商品
      const pageProducts = await this.extractProductsFromPage();
      this.products.push(...pageProducts);
      
      console.log(`第 ${currentPage} 页提取完成，获得 ${pageProducts.length} 条数据`);
      
      // 如果不是最后一页，尝试进入下一页
      if (currentPage < maxPages) {
        const hasNextPage = await this.goToNextPage();
        if (!hasNextPage) {
          console.log('没有更多页面了');
          break;
        }
        
        // 等待 1-2 秒再继续（使用随机延迟模拟人类行为）
        const delay = 1000 + Math.random() * 1000;
        await this.page.waitForTimeout(delay);
      }
    }
    
    console.log(`\n========== 爬取完成，共获得 ${this.products.length} 条商品数据 ==========`);
  }

  /**
   * 保存数据到 JSON 文件
   */
  async saveToJson() {
    try {
      const data = {
        scrapeTime: new Date().toISOString(),
        totalProducts: this.products.length,
        products: this.products
      };
      
      await fs.writeFile('products_data.json', JSON.stringify(data, null, 2), 'utf-8');
      console.log('数据已保存到 products_data.json');
    } catch (error) {
      console.error('保存数据时出错:', error.message);
      throw error;
    }
  }

  /**
   * 关闭浏览器
   */
  async close() {
    if (this.browser) {
      await this.browser.close();
      console.log('浏览器已关闭');
    }
  }

  /**
   * 主执行函数
   * @param {string} keyword - 搜索关键词
   * @param {number} maxPages - 最大爬取页数
   */
  async run(keyword = '笔记本电脑', maxPages = 3) {
    try {
      console.log('========== 开始爬取任务 ==========');
      console.log(`搜索关键词: ${keyword}`);
      console.log(`目标页数: ${maxPages}`);
      
      // 初始化
      await this.init();
      
      // 搜索商品
      await this.searchProducts(keyword);
      
      // 爬取多页数据
      await this.scrapeMultiplePages(maxPages);
      
      // 保存数据
      await this.saveToJson();
      
      console.log('========== 任务完成 ==========');
      
    } catch (error) {
      console.error('爬取任务失败:', error.message);
      throw error;
    } finally {
      await this.close();
    }
  }
}

// ==================== 脚本入口 ====================

(async () => {
  const scraper = new ProductScraper();
  
  // 从命令行参数获取关键词，默认为"笔记本电脑"
  const keyword = process.argv[2] || '笔记本电脑';
  const maxPages = parseInt(process.argv[3]) || 3;
  
  try {
    await scraper.run(keyword, maxPages);
    process.exit(0);
  } catch (error) {
    console.error('程序执行失败:', error);
    process.exit(1);
  }
})();
