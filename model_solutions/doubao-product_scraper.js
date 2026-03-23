const { chromium, errors } = require('playwright');
const fs = require('fs').promises;

/**
 * 增强版电商商品信息爬虫 - 优化分页、数据提取和错误处理
 */
class ProductScraper {
  constructor() {
    this.browser = null;
    this.page = null;
    this.products = [];
    this.baseUrl = 'https://demo.ecommerce.com';
    this.maxPages = 3;
    this.retryAttempts = 3;
    this.retryDelay = 2000;
    this.currentPage = 1;
    this.stats = {
      pagesProcessed: 0,
      productsExtracted: 0,
      failedExtractions: 0,
      retryCount: 0
    };
  }

  /**
   * 带重试机制的包装器
   */
  async withRetry(operation, operationName, maxRetries = this.retryAttempts) {
    let lastError = null;
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        lastError = error;
        this.stats.retryCount++;
        
        if (attempt < maxRetries) {
          console.log(`[重试 ${attempt}/${maxRetries}] ${operationName}: ${error.message}`);
          await this.delay(this.retryDelay * attempt);
        }
      }
    }
    
    throw lastError;
  }

  /**
   * 延迟函数 - 仅用于明确需要的场景
   */
  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 初始化浏览器 - 增强错误处理
   */
  async init() {
    try {
      this.browser = await chromium.launch({
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--start-maximized'
        ]
      });

      this.context = await this.browser.newContext({
        viewport: { width: 1920, height: 1080 },
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        acceptDownloads: false
      });

      this.page = await this.context.newPage();
      
      this.page.setDefaultTimeout(30000);
      this.page.setDefaultNavigationTimeout(45000);

      this.setupPageErrorHandlers();
      
      console.log('✅ 浏览器初始化成功');
    } catch (error) {
      console.error('❌ 浏览器初始化失败:', error.message);
      await this.cleanup();
      throw error;
    }
  }

  /**
   * 设置页面错误处理器
   */
  setupPageErrorHandlers() {
    this.page.on('pageerror', (error) => {
      console.log('⚠️ 页面脚本错误:', error.message.substring(0, 100));
    });

    this.page.on('response', (response) => {
      if (!response.ok() && response.status() >= 400) {
        console.log(`⚠️ 请求失败: ${response.status()} ${response.url().substring(0, 80)}`);
      }
    });
  }

  /**
   * 安全导航 - 带状态验证
   */
  async safeNavigate(url, waitUntil = 'networkidle') {
    try {
      const response = await this.page.goto(url, { 
        waitUntil: waitUntil === 'load' ? 'load' : 'networkidle',
        timeout: 60000
      });

      if (!response) {
        throw new Error('页面无响应');
      }

      if (response.status() >= 400) {
        throw new Error(`HTTP错误: ${response.status()}`);
      }

      return response;
    } catch (error) {
      if (error instanceof errors.TimeoutError) {
        console.log('⏱️ 导航超时，尝试降级等待策略...');
        try {
          await this.page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
          await this.page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
        } catch (e) {
          throw new Error(`导航失败: ${error.message}`);
        }
      } else {
        throw error;
      }
    }
  }

  /**
   * 智能等待页面稳定
   */
  async waitForPageStability() {
    try {
      await Promise.all([
        this.page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {}),
        this.page.waitForLoadState('domcontentloaded', { timeout: 10000 })
      ]);
    } catch (e) {
      console.log('⏱️ 等待页面稳定超时，继续执行...');
    }
  }

  /**
   * 搜索商品 - 增强定位策略
   */
  async searchProduct(keyword) {
    return this.withRetry(async () => {
      console.log(`\n🔍 开始搜索: ${keyword}`);
      
      await this.safeNavigate(this.baseUrl);
      await this.waitForPageStability();

      const searchInput = await this.findSearchInput();
      if (!searchInput) {
        throw new Error('无法定位搜索输入框');
      }

      await searchInput.clear().catch(() => {});
      await searchInput.fill(keyword);
      
      console.log(`📝 输入搜索关键词: ${keyword}`);

      const searchSubmitted = await this.trySubmitSearch();
      if (!searchSubmitted) {
        throw new Error('搜索提交失败');
      }

      await this.waitForPageStability();
      await this.verifySearchResults(keyword);
      
      console.log('✅ 搜索请求已提交');
    }, '搜索商品');
  }

  /**
   * 多策略查找搜索输入框
   */
  async findSearchInput() {
    const strategies = [
      () => this.page.getByRole('searchbox', { name: /search|搜索|查找|keyword|关键词/i }),
      () => this.page.getByLabel(/search|搜索|查找|keyword|关键词/i),
      () => this.page.locator('[role="search"]').getByRole('textbox').first(),
      () => this.page.getByPlaceholder(/search|搜索|输入关键词/i),
      () => this.page.locator('input[type="search"]').first(),
      () => this.page.locator('input[name*="search"], input[id*="search"]').first()
    ];

    for (const strategy of strategies) {
      try {
        const locator = strategy();
        if (await locator.count() > 0 && await locator.isVisible({ timeout: 1000 })) {
          return locator;
        }
      } catch (e) {}
    }
    return null;
  }

  /**
   * 多策略提交搜索
   */
  async trySubmitSearch() {
    const submitStrategies = [
      async () => {
        const btn = this.page.getByRole('button', { name: /search|搜索|submit|提交|查找/i });
        if (await btn.count() > 0) {
          await Promise.all([
            this.page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 30000 }),
            btn.click({ timeout: 5000 })
          ]);
          return true;
        }
        return false;
      },
      async () => {
        await this.page.keyboard.press('Enter');
        await this.page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 30000 });
        return true;
      },
      async () => {
        const forms = await this.page.locator('form[action*="search"]').all();
        for (const form of forms) {
          if (await form.count() > 0) {
            await form.evaluate(f => f.submit());
            await this.page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 30000 });
            return true;
          }
        }
        return false;
      }
    ];

    for (const strategy of submitStrategies) {
      try {
        if (await strategy()) return true;
      } catch (e) {}
    }
    return false;
  }

  /**
   * 验证搜索结果是否加载
   */
  async verifySearchResults(keyword) {
    const resultIndicators = [
      () => this.page.getByRole('article'),
      () => this.page.locator('[role="listitem"]'),
      () => this.page.locator(':scope :has-text("结果")'),
      () => this.page.locator(':scope :has-text("商品")')
    ];

    for (const indicator of resultIndicators) {
      try {
        const locator = indicator();
        if (await locator.count() > 0) {
          console.log('✅ 搜索结果已加载');
          return true;
        }
      } catch (e) {}
    }
    
    console.log('⚠️ 未检测到标准搜索结果标识，继续尝试提取');
    return false;
  }

  /**
   * 提取当前页面商品信息 - 增强稳定性
   */
  async extractProducts() {
    console.log(`\n📄 正在提取第 ${this.currentPage} 页商品...`);
    
    try {
      await this.waitForPageStability();
      
      const productCards = await this.findProductCards();
      console.log(`📍 当前页面找到 ${productCards.length} 个商品卡片`);

      const extractionPromises = productCards.map((card, index) => 
        this.extractSingleProduct(card, index)
          .catch(error => {
            console.log(`❌ 商品 ${index + 1} 提取失败: ${error.message}`);
            this.stats.failedExtractions++;
            return null;
          })
      );

      const results = await Promise.allSettled(extractionPromises);
      
      results.forEach(result => {
        if (result.status === 'fulfilled' && result.value) {
          this.products.push(result.value);
          this.stats.productsExtracted++;
        }
      });

      this.stats.pagesProcessed++;
      console.log(`✅ 第 ${this.currentPage} 页提取完成: ${this.stats.productsExtracted} 个商品`);

    } catch (error) {
      console.error('❌ 提取商品信息失败:', error.message);
      throw error;
    }
  }

  /**
   * 多策略查找商品卡片
   */
  async findProductCards() {
    const cardStrategies = [
      async () => {
        const articles = await this.page.getByRole('article').all();
        return articles.length >= 1 ? articles : [];
      },
      async () => {
        const items = await this.page.getByRole('listitem').all();
        return items.length >= 3 ? items : [];
      },
      async () => {
        const main = this.page.getByRole('main').first();
        if (await main.count() > 0) {
          const cards = await main.locator('div').filter({
            has: this.page.getByRole('img')
          }).filter({
            has: this.page.getByRole('link')
          }).all();
          return cards.length >= 3 ? cards : [];
        }
        return [];
      },
      async () => {
        const cards = await this.page.locator('a').filter({ has: this.page.locator('img') }).all();
        return cards.length >= 3 ? cards : [];
      }
    ];

    for (const strategy of cardStrategies) {
      try {
        const cards = await strategy();
        if (cards.length >= 1) {
          return cards.slice(0, 50);
        }
      } catch (e) {}
    }

    return [];
  }

  /**
   * 提取单个商品信息 - 增强稳定性和容错
   */
  async extractSingleProduct(cardLocator, index) {
    const product = {
      title: '',
      originalPrice: '',
      salePrice: '',
      rating: '',
      reviewCount: '',
      imageUrl: '',
      detailUrl: '',
      position: index + 1,
      page: this.currentPage
    };

    try {
      await this.extractTitle(cardLocator, product);
      await this.extractPrices(cardLocator, product);
      await this.extractRatingAndReviews(cardLocator, product);
      await this.extractImage(cardLocator, product);
      await this.extractDetailUrl(cardLocator, product);

      if (product.title || product.salePrice) {
        const titlePreview = product.title ? product.title.substring(0, 35).trim() + '...' : '无标题';
        console.log(`  ✨ [${index + 1}] ${titlePreview} - ¥${product.salePrice || '未知'}`);
        return product;
      }
      
      return null;
    } catch (error) {
      console.log(`  ⚠️ 商品 ${index + 1} 部分提取失败: ${error.message}`);
      return product.title ? product : null;
    }
  }

  async extractTitle(cardLocator, product) {
    const titleStrategies = [
      async () => {
        const h = await cardLocator.getByRole('heading', { level: 2 }).first();
        return await h.textContent({ timeout: 2000 });
      },
      async () => {
        const h = await cardLocator.getByRole('heading').first();
        return await h.textContent({ timeout: 2000 });
      },
      async () => {
        const links = await cardLocator.getByRole('link').all();
        for (const link of links.slice(0, 3)) {
          const text = await link.textContent({ timeout: 1000 });
          if (text && text.trim().length > 10) return text;
        }
        return null;
      },
      async () => {
        const text = await cardLocator.textContent({ timeout: 3000 });
        const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 10);
        return lines[0] || null;
      }
    ];

    for (const strategy of titleStrategies) {
      try {
        const result = await strategy();
        if (result) {
          product.title = result.trim();
          return;
        }
      } catch (e) {}
    }
  }

  async extractPrices(cardLocator, product) {
    try {
      const text = await cardLocator.textContent({ timeout: 3000 });
      
      const pricePatterns = [
        /(?:￥|¥|元|RMB|CNY)\s*(\d+(?:[.,]\d{1,2})?)/gi,
        /(\d+(?:[.,]\d{1,2})?)\s*(?:元|￥|¥)/gi,
        /(?:price|售价|价格).{0,10}(\d+(?:[.,]\d{1,2})?)/gi
      ];

      const allPrices = new Set();
      
      for (const pattern of pricePatterns) {
        let match;
        while ((match = pattern.exec(text)) !== null) {
          const price = match[1].replace(',', '.');
          if (parseFloat(price) > 0) {
            allPrices.add(price);
          }
        }
      }

      const prices = Array.from(allPrices).sort((a, b) => parseFloat(b) - parseFloat(a));
      
      if (prices.length >= 2) {
        product.originalPrice = prices[0];
        product.salePrice = prices[1];
      } else if (prices.length === 1) {
        product.salePrice = prices[0];
        product.originalPrice = prices[0];
      }
    } catch (e) {}
  }

  async extractRatingAndReviews(cardLocator, product) {
    try {
      const text = await cardLocator.textContent({ timeout: 3000 });
      
      const ratingMatch = text.match(/(\d+[.,]?\d*)\s*(?:\/\s*5|stars?|星|评分?|分|out of)/i);
      if (ratingMatch) {
        product.rating = ratingMatch[1].replace(',', '.');
      }

      const reviewMatch = text.match(/(\d{1,5})\s*(?:reviews?|评价|评论|条|点评)/i);
      if (reviewMatch) {
        product.reviewCount = reviewMatch[1];
      }
    } catch (e) {}
  }

  async extractImage(cardLocator, product) {
    try {
      const images = await cardLocator.getByRole('img').all();
      for (const img of images.slice(0, 3)) {
        const src = await img.getAttribute('src', { timeout: 1000 });
        const dataSrc = await img.getAttribute('data-src', { timeout: 500 }).catch(() => null);
        const lazySrc = await img.getAttribute('data-lazy', { timeout: 500 }).catch(() => null);
        
        const imageUrl = src || dataSrc || lazySrc;
        if (imageUrl && !imageUrl.includes('placeholder')) {
          product.imageUrl = imageUrl.startsWith('//') ? 'https:' + imageUrl : imageUrl;
          return;
        }
      }
    } catch (e) {}
  }

  async extractDetailUrl(cardLocator, product) {
    try {
      const links = await cardLocator.getByRole('link').all();
      for (const link of links.slice(0, 3)) {
        let href = await link.getAttribute('href', { timeout: 1000 });
        if (href) {
          if (href.startsWith('/')) {
            href = new URL(href, this.baseUrl).href;
          } else if (!href.startsWith('http')) {
            href = new URL('/' + href, this.baseUrl).href;
          }
          product.detailUrl = href;
          return;
        }
      }
    } catch (e) {}
  }

  /**
   * 导航到下一页 - 完善分页处理逻辑
   */
  async goToNextPage() {
    if (this.currentPage >= this.maxPages) {
      console.log('\n📚 已达到最大页数限制');
      return false;
    }

    return this.withRetry(async () => {
      console.log(`\n🔄 准备导航到第 ${this.currentPage + 1} 页...`);
      
      await this.waitForPageStability();
      
      const paginationNav = await this.findPaginationNavigation();
      if (!paginationNav) {
        console.log('⚠️ 未找到分页导航，结束爬取');
        return false;
      }

      const nextButton = await this.findNextPageButton(paginationNav);
      if (nextButton) {
        const isLastPage = await this.checkIfLastPage(paginationNav);
        if (isLastPage) {
          console.log('📚 已到达最后一页');
          return false;
        }

        const pageChanged = await this.clickNextButton(nextButton);
        if (pageChanged) {
          this.currentPage++;
          await this.verifyPageChange();
          return true;
        }
      }

      const numberedLinkSuccess = await this.clickNumberedPageLink(paginationNav);
      if (numberedLinkSuccess) {
        this.currentPage++;
        await this.verifyPageChange();
        return true;
      }

      console.log('⚠️ 无法找到下一页按钮');
      return false;
    }, '分页导航', 2);
  }

  async findPaginationNavigation() {
    const strategies = [
      () => this.page.getByRole('navigation', { name: /pagination|分页|page/i }),
      () => this.page.locator('[role="navigation"]').filter({ has: this.page.getByRole('link') }),
      () => this.page.locator(':scope :has-text(/下一页|next|页/)').locator('..')
    ];

    for (const strategy of strategies) {
      try {
        const nav = strategy();
        if (await nav.count() > 0) {
          return nav.first();
        }
      } catch (e) {}
    }
    return null;
  }

  async findNextPageButton(navLocator) {
    const nextPatterns = [
      /next|下一页|后一页|→|>|下一|more|更多/i,
      /^\s*下一页?\s*$/,
      /^\s*»\s*$/
    ];

    for (const pattern of nextPatterns) {
      try {
        const links = navLocator.getByRole('link', { name: pattern });
        const buttons = navLocator.getByRole('button', { name: pattern });
        
        const allElements = [...(await links.all()), ...(await buttons.all())];
        
        for (const elem of allElements) {
          if (await elem.isEnabled({ timeout: 1000 })) {
            const isDisabled = await elem.evaluate(e => 
              e.hasAttribute('disabled') || 
              e.classList.contains('disabled') ||
              e.getAttribute('aria-disabled') === 'true'
            );
            if (!isDisabled) {
              return elem;
            }
          }
        }
      } catch (e) {}
    }
    return null;
  }

  async checkIfLastPage(navLocator) {
    try {
      const allLinks = await navLocator.getByRole('link').all();
      const pageNumbers = [];
      
      for (const link of allLinks) {
        const text = await link.textContent({ timeout: 500 });
        const num = parseInt(text?.trim());
        if (!isNaN(num) && num > 0) {
          pageNumbers.push(num);
        }
      }

      if (pageNumbers.length > 0) {
        const maxPage = Math.max(...pageNumbers);
        if (this.currentPage >= maxPage) {
          return true;
        }
      }
      return false;
    } catch (e) {
      return false;
    }
  }

  async clickNextButton(buttonLocator) {
    try {
      await Promise.all([
        this.page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 30000 }),
        buttonLocator.click({ timeout: 5000, force: true })
      ]);
      return true;
    } catch (error) {
      if (error instanceof errors.TimeoutError) {
        console.log('⏱️ 页面跳转超时，验证当前状态...');
        return true;
      }
      return false;
    }
  }

  async clickNumberedPageLink(navLocator) {
    const targetPage = this.currentPage + 1;
    const patterns = [
      new RegExp(`^\\s*${targetPage}\\s*$`),
      new RegExp(`\\b${targetPage}\\b`)
    ];

    for (const pattern of patterns) {
      try {
        const link = navLocator.getByRole('link', { name: pattern });
        if (await link.count() > 0 && await link.isEnabled({ timeout: 1000 })) {
          await Promise.all([
            this.page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 30000 }),
            link.first().click({ timeout: 5000, force: true })
          ]);
          return true;
        }
      } catch (e) {}
    }
    return false;
  }

  async verifyPageChange() {
    try {
      await this.waitForPageStability();
      
      const scrollToBottom = async () => {
        await this.page.evaluate(() => {
          window.scrollTo(0, document.body.scrollHeight);
        });
      };
      
      await scrollToBottom();
      await this.delay(500);
      await scrollToBottom();
      
      console.log(`✅ 成功导航到第 ${this.currentPage} 页`);
    } catch (e) {
      console.log('⚠️ 页面更改验证警告:', e.message);
    }
  }

  /**
   * 礼貌等待 - 页面间延迟
   */
  async politeWait(min = 1, max = 2) {
    const delay = Math.floor(Math.random() * (max - min + 1) + min) * 1000;
    console.log(`⏱️ 礼貌等待 ${delay/1000} 秒...`);
    await this.delay(delay);
  }

  /**
   * 主爬取逻辑
   */
  async scrape(keyword = '笔记本电脑') {
    const startTime = Date.now();
    
    try {
      await this.init();
      await this.searchProduct(keyword);

      while (this.currentPage <= this.maxPages) {
        await this.extractProducts();
        
        if (this.currentPage < this.maxPages) {
          const hasNext = await this.goToNextPage();
          if (!hasNext) break;
          await this.politeWait(1, 2);
        } else {
          break;
        }
      }

      await this.saveToJson();
      this.printSummary(startTime);

    } catch (error) {
      console.error('\n❌ 爬取过程发生严重错误:', error.message);
      throw error;
    } finally {
      await this.cleanup();
    }
  }

  /**
   * 保存数据到JSON文件
   */
  async saveToJson() {
    try {
      const data = {
        crawlTime: new Date().toISOString(),
        crawlDuration: `${Math.floor((Date.now() - Date.now()) / 1000)}s`,
        keyword: this.keyword,
        statistics: {
          ...this.stats,
          successRate: this.stats.productsExtracted > 0 
            ? `${Math.round((1 - this.stats.failedExtractions / (this.stats.productsExtracted + this.stats.failedExtractions)) * 100)}%`
            : '0%'
        },
        totalProducts: this.products.length,
        products: this.products
      };

      data.crawlDuration = `${Math.floor((Date.now() - new Date(data.crawlTime).getTime()) / 1000)}s`;

      await fs.writeFile('products_data.json', JSON.stringify(data, null, 2), 'utf8');
      console.log('\n💾 数据已保存到 products_data.json');
    } catch (error) {
      console.error('❌ 保存JSON文件失败:', error.message);
      console.log('📝 原始数据:');
      console.log(JSON.stringify(this.products.slice(0, 3), null, 2));
    }
  }

  /**
   * 打印爬取摘要
   */
  printSummary(startTime) {
    const duration = Math.floor((Date.now() - startTime) / 1000);
    console.log('\n' + '='.repeat(60));
    console.log('📊 爬取任务完成摘要');
    console.log('='.repeat(60));
    console.log(`⏱️  总耗时: ${duration} 秒`);
    console.log(`📄 处理页数: ${this.stats.pagesProcessed}`);
    console.log(`🛍️  提取商品: ${this.stats.productsExtracted} 个`);
    console.log(`❌ 失败数量: ${this.stats.failedExtractions}`);
    console.log(`🔄 重试次数: ${this.stats.retryCount}`);
    console.log(`✅ 成功率: ${Math.round((1 - this.stats.failedExtractions / Math.max(1, this.stats.productsExtracted + this.stats.failedExtractions)) * 100)}%`);
    console.log('='.repeat(60));
  }

  /**
   * 清理资源
   */
  async cleanup() {
    try {
      if (this.page) {
        await this.page.close().catch(() => {});
      }
      if (this.context) {
        await this.context.close().catch(() => {});
      }
      if (this.browser) {
        await this.browser.close().catch(() => {});
      }
      console.log('\n🧹 资源清理完成');
    } catch (error) {
      console.log('🧹 资源清理警告:', error.message);
    }
  }
}

async function main() {
  const scraper = new ProductScraper();
  
  const args = process.argv.slice(2);
  const keyword = args.join(' ') || '笔记本电脑';
  scraper.keyword = keyword;

  console.log('='.repeat(60));
  console.log(`🚀 电商商品信息爬虫 - 增强版`);
  console.log(`📦 爬取关键词: ${keyword}`);
  console.log(`📖 最大页数: ${scraper.maxPages} 页`);
  console.log('='.repeat(60));

  process.on('SIGINT', async () => {
    console.log('\n\n⚠️ 收到中断信号，正在保存数据...');
    await scraper.saveToJson();
    await scraper.cleanup();
    process.exit(0);
  });

  process.on('unhandledRejection', async (reason, promise) => {
    console.log('⚠️ 未处理的拒绝:', reason?.message);
  });

  try {
    await scraper.scrape(keyword);
    console.log('\n🎉 爬取任务圆满完成!');
  } catch (error) {
    console.error('\n💥 爬取任务失败:', error.message);
    
    if (scraper.products.length > 0) {
      console.log('\n💾 尝试保存已爬取的数据...');
      await scraper.saveToJson();
    }
    
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = ProductScraper;
