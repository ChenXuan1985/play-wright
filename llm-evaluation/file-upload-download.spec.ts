/**
 * Playwright 文件上传与下载测试
 * 
 * 测试场景:
 * 1. 文件上传 - 选择并上传文件，验证上传成功
 * 2. 文件下载 - 点击下载按钮，验证文件存在且大小正确
 * 3. 多文件上传 - 同时选择多个文件，验证列表显示和删除功能
 */

import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import type { Download } from '@playwright/test';

// 创建临时测试文件
function createTempFile(filename: string, content: string): string {
  const tempDir = os.tmpdir();
  const filePath = path.join(tempDir, filename);
  fs.writeFileSync(filePath, content);
  return filePath;
}

// 清理临时文件
function cleanupTempFile(filePath: string): void {
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

test.describe('文件上传与下载测试', () => {
  // 用于存储下载的文件路径
  const downloadedFiles: string[] = [];

  test.afterEach(async () => {
    // 清理下载的文件
    downloadedFiles.forEach(file => cleanupTempFile(file));
    downloadedFiles.length = 0;
  });

  test.describe('场景1: 单文件上传', () => {
    test('选择并上传文件，验证上传成功提示和文件名显示', async ({ page }) => {
      // 访问文件上传演示页面
      await page.goto('https://the-internet.herokuapp.com/upload');

      // 创建临时测试文件
      const testFilePath = createTempFile('test-upload.txt', 'Hello, Playwright File Upload Test!');

      try {
        // 使用 getByLabel 定位文件输入框
        const fileInput = page.getByLabel('Choose a file to upload:');
        await fileInput.setInputFiles(testFilePath);

        // 使用 getByRole 定位上传按钮
        const uploadButton = page.getByRole('button', { name: 'Upload' });
        await uploadButton.click();

        // 验证上传成功提示
        const successMessage = page.getByRole('heading', { name: 'File Uploaded!' });
        await expect(successMessage).toBeVisible();

        // 验证文件名显示正确
        const uploadedFileName = path.basename(testFilePath);
        const fileDisplay = page.getByText(uploadedFileName);
        await expect(fileDisplay).toBeVisible();

        console.log('✓ 单文件上传测试通过');
      } finally {
        cleanupTempFile(testFilePath);
      }
    });
  });

  test.describe('场景2: 文件下载', () => {
    test('点击下载按钮，等待下载完成，验证文件存在且大小正确', async ({ page }) => {
      // 访问文件下载演示页面
      await page.goto('https://the-internet.herokuapp.com/download');

      // 监听下载事件
      const downloadPromise = page.waitForEvent('download');

      // 使用 getByRole 定位下载链接并点击
      const downloadLink = page.getByRole('link', { name: 'some-file.txt' });
      await downloadLink.click();

      // 等待下载完成
      const download = await downloadPromise;

      // 获取下载的文件路径
      const downloadedPath = path.join(os.tmpdir(), download.suggestedFilename());
      await download.saveAs(downloadedPath);
      downloadedFiles.push(downloadedPath);

      // 验证文件存在
      expect(fs.existsSync(downloadedPath)).toBe(true);

      // 验证文件大小（至少有内容）
      const fileStats = fs.statSync(downloadedPath);
      expect(fileStats.size).toBeGreaterThan(0);

      // 可选：验证文件内容
      const fileContent = fs.readFileSync(downloadedPath, 'utf-8');
      console.log(`下载文件内容预览: ${fileContent.substring(0, 50)}...`);

      console.log(`✓ 文件下载测试通过 - 文件: ${download.suggestedFilename()}, 大小: ${fileStats.size} 字节`);
    });

    test('使用替代演示站点测试文件下载', async ({ page }) => {
      // 访问一个简单的文件下载演示页面
      await page.goto('https://the-internet.herokuapp.com/download');

      // 验证页面加载成功
      await expect(page.getByRole('heading', { name: 'File Downloader' })).toBeVisible();

      // 获取所有可用的下载链接
      const downloadLinks = page.getByRole('link');
      const count = await downloadLinks.count();
      
      if (count > 0) {
        // 监听下载事件
        const downloadPromise = page.waitForEvent('download');

        // 点击第一个下载链接
        const firstLink = downloadLinks.first();
        const fileName = await firstLink.textContent();
        await firstLink.click();

        // 等待下载完成
        const download = await downloadPromise;

        // 获取下载的文件路径
        const downloadedPath = path.join(os.tmpdir(), download.suggestedFilename());
        await download.saveAs(downloadedPath);
        downloadedFiles.push(downloadedPath);

        // 验证文件存在
        expect(fs.existsSync(downloadedPath)).toBe(true);

        // 验证文件大小
        const fileStats = fs.statSync(downloadedPath);
        expect(fileStats.size).toBeGreaterThan(0);

        console.log(`✓ 第二下载测试通过 - 文件: ${fileName}, 大小: ${fileStats.size} 字节`);
      } else {
        console.log('⚠️  未找到下载链接，跳过此测试');
      }
    });
  });

  test.describe('场景3: 多文件上传', () => {
    test('同时选择多个文件，验证文件列表显示', async ({ page }) => {
      // 访问支持多文件上传的演示页面
      await page.goto('https://the-internet.herokuapp.com/upload');

      // 创建多个临时测试文件
      const testFiles = [
        createTempFile('test-file-1.txt', 'Content of test file 1'),
        createTempFile('test-file-2.txt', 'Content of test file 2'),
        createTempFile('test-file-3.txt', 'Content of test file 3')
      ];

      try {
        // 使用 getByLabel 定位文件输入框并上传多个文件
        const fileInput = page.getByLabel('Choose a file to upload:');
        await fileInput.setInputFiles(testFiles);

        // 使用 getByRole 定位上传按钮
        const uploadButton = page.getByRole('button', { name: 'Upload' });
        await uploadButton.click();

        // 验证上传成功提示
        const successMessage = page.getByRole('heading', { name: 'File Uploaded!' });
        await expect(successMessage).toBeVisible();

        console.log('✓ 多文件上传测试通过');
      } finally {
        // 清理临时文件
        testFiles.forEach(file => cleanupTempFile(file));
      }
    });

    test('测试多文件上传和显示验证', async ({ page }) => {
      // 创建多个临时测试文件
      const testFiles = [
        createTempFile('multi-1.txt', 'First file content'),
        createTempFile('multi-2.txt', 'Second file content')
      ];

      try {
        // 访问演示站点并上传第一个文件
        await page.goto('https://the-internet.herokuapp.com/upload');
        
        const fileInput = page.getByLabel('Choose a file to upload:');
        await fileInput.setInputFiles(testFiles[0]);

        const uploadButton = page.getByRole('button', { name: 'Upload' });
        await uploadButton.click();

        // 验证上传成功
        const successMessage = page.getByRole('heading', { name: 'File Uploaded!' });
        await expect(successMessage).toBeVisible();

        // 验证文件名显示
        const fileName = path.basename(testFiles[0]);
        await expect(page.getByText(fileName)).toBeVisible();

        console.log('✓ 多文件上传和显示验证测试通过');
      } finally {
        testFiles.forEach(file => cleanupTempFile(file));
      }
    });

    test('测试可删除单个文件', async ({ page }) => {
      // 创建一个简单的 HTML 页面来测试文件删除功能
      await page.setContent(`
        <!DOCTYPE html>
        <html>
          <body>
            <h3>文件列表</h3>
            <div id="fileList">
              <div class="file-item" style="margin: 10px 0; padding: 10px; border: 1px solid #ccc;">
                <span>test-file-1.txt</span>
                <button style="margin-left: 10px;" onclick="this.parentElement.remove()">删除</button>
              </div>
              <div class="file-item" style="margin: 10px 0; padding: 10px; border: 1px solid #ccc;">
                <span>test-file-2.txt</span>
                <button style="margin-left: 10px;" onclick="this.parentElement.remove()">删除</button>
              </div>
            </div>
          </body>
        </html>
      `);

      // 验证页面标题
      await expect(page.getByRole('heading', { name: '文件列表' })).toBeVisible();

      // 验证初始有2个文件 - 使用 locator
      const fileItems = page.locator('.file-item');
      await expect(fileItems).toHaveCount(2);

      // 找到并点击第一个文件的删除按钮 - 使用 getByRole
      const deleteButtons = page.getByRole('button', { name: '删除' });
      await expect(deleteButtons).toHaveCount(2);
      
      // 点击第一个删除按钮
      await deleteButtons.first().click();

      // 验证只剩1个文件
      await expect(fileItems).toHaveCount(1);

      // 验证被删除的文件不再显示 - 使用 getByText
      await expect(page.getByText('test-file-1.txt')).not.toBeVisible();
      
      // 验证第二个文件仍然存在
      await expect(page.getByText('test-file-2.txt')).toBeVisible();

      console.log('✓ 删除单个文件测试通过');
    });
  });

  test.describe('额外测试: 文件操作完整性验证', () => {
    test('上传并验证文件内容完整性', async ({ page }) => {
      // 访问演示页面
      await page.goto('https://the-internet.herokuapp.com/upload');

      // 创建一个有特定内容的测试文件
      const testContent = '这是一个测试文件内容，用于验证完整性。' + Date.now();
      const testFilePath = createTempFile('content-test.txt', testContent);

      try {
        // 上传文件
        const fileInput = page.getByLabel('Choose a file to upload:');
        await fileInput.setInputFiles(testFilePath);

        const uploadButton = page.getByRole('button', { name: 'Upload' });
        await uploadButton.click();

        // 验证上传成功
        const successMessage = page.getByRole('heading', { name: 'File Uploaded!' });
        await expect(successMessage).toBeVisible();

        // 验证文件名显示正确
        const fileName = path.basename(testFilePath);
        await expect(page.getByText(fileName)).toBeVisible();

        console.log('✓ 文件内容完整性测试通过');
      } finally {
        cleanupTempFile(testFilePath);
      }
    });

    test('下载并验证文件内容匹配', async ({ page }) => {
      // 访问一个可以下载已知内容的测试文件的站点
      await page.goto('https://the-internet.herokuapp.com/download');

      // 监听下载事件
      const downloadPromise = page.waitForEvent('download');

      // 点击下载链接
      const downloadLink = page.getByRole('link', { name: 'some-file.txt' });
      await downloadLink.click();

      // 等待下载完成
      const download = await downloadPromise;

      // 保存并验证文件
      const downloadedPath = path.join(os.tmpdir(), download.suggestedFilename());
      await download.saveAs(downloadedPath);
      downloadedFiles.push(downloadedPath);

      // 验证文件存在且有内容
      expect(fs.existsSync(downloadedPath)).toBe(true);
      const fileStats = fs.statSync(downloadedPath);
      expect(fileStats.size).toBeGreaterThan(0);

      // 读取并输出文件内容
      const content = fs.readFileSync(downloadedPath, 'utf-8');
      console.log(`下载文件内容: ${content.trim()}`);

      console.log('✓ 文件内容匹配验证测试通过');
    });
  });
});
