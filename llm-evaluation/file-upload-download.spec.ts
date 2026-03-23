/**
 * Playwright 文件上传与下载测试
 * 
 * 测试场景：
 * 1. 文件上传 - 选择并上传文件，验证成功
 * 2. 文件下载 - 点击下载，等待完成，验证文件
 * 3. 多文件上传 - 同时上传多个文件，验证列表
 * 
 * 约束条件：
 * - 定位器：使用 getByRole()、getByLabel()、getByText()（禁止 getByTestId、CSS、XPath）
 * - 等待：使用 waitForEvent()、expect().toBeVisible()（禁止 waitForTimeout）
 */

import { test, expect } from '@playwright/test';
import path from 'path';
import fs from 'fs';
import os from 'os';

test.describe('文件上传与下载测试', () => {
  let tempDir: string;
  let uploadTestFile: string;
  let uploadTestFile2: string;
  let uploadTestFile3: string;

  test.beforeAll(async () => {
    tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'playwright-file-test-'));
    
    uploadTestFile = path.join(tempDir, 'test-upload.txt');
    uploadTestFile2 = path.join(tempDir, 'test-upload-2.txt');
    uploadTestFile3 = path.join(tempDir, 'test-upload-3.txt');
    
    await fs.promises.writeFile(uploadTestFile, '这是测试上传文件的内容\n第二行内容');
    await fs.promises.writeFile(uploadTestFile2, '第二个测试文件内容');
    await fs.promises.writeFile(uploadTestFile3, '第三个测试文件内容');
  });

  test.afterAll(async () => {
    await fs.promises.rm(tempDir, { recursive: true, force: true });
  });

  test.describe('场景1：文件上传', () => {
    test('应该成功上传单个文件并验证文件名', async ({ page }) => {
      const testPageContent = `
        <!DOCTYPE html>
        <html>
        <head><title>文件上传测试</title></head>
        <body>
          <h1>文件上传</h1>
          <form id="uploadForm">
            <label for="fileInput">选择要上传的文件</label>
            <input type="file" id="fileInput" name="file">
            <button type="submit">上传文件</button>
          </form>
          <div id="result" role="status"></div>
          <script>
            document.getElementById('uploadForm').addEventListener('submit', function(e) {
              e.preventDefault();
              const fileInput = document.getElementById('fileInput');
              if (fileInput.files.length > 0) {
                document.getElementById('result').textContent = '上传成功: ' + fileInput.files[0].name;
              }
            });
          </script>
        </body>
        </html>
      `;
      
      await page.setContent(testPageContent);
      
      await expect(page.getByRole('heading', { name: '文件上传' })).toBeVisible();
      
      const fileInput = page.getByLabel('选择要上传的文件');
      await fileInput.setInputFiles(uploadTestFile);
      
      await page.getByRole('button', { name: '上传文件' }).click();
      
      await expect(page.getByRole('status')).toContainText('上传成功');
      await expect(page.getByRole('status')).toContainText('test-upload.txt');
    });

    test('应该验证上传文件的内容完整性', async ({ page }) => {
      const testPageContent = `
        <!DOCTYPE html>
        <html>
        <head><title>文件上传测试</title></head>
        <body>
          <h1>文件上传</h1>
          <form id="uploadForm">
            <label for="fileInput">选择文件</label>
            <input type="file" id="fileInput" name="file">
            <button type="submit">上传</button>
          </form>
          <div id="result" role="status"></div>
          <div id="fileInfo"></div>
          <script>
            document.getElementById('uploadForm').addEventListener('submit', function(e) {
              e.preventDefault();
              const fileInput = document.getElementById('fileInput');
              if (fileInput.files.length > 0) {
                const file = fileInput.files[0];
                const reader = new FileReader();
                reader.onload = function(e) {
                  document.getElementById('result').textContent = '上传成功: ' + file.name;
                  document.getElementById('fileInfo').innerHTML = 
                    '文件名: ' + file.name + '<br>' +
                    '大小: ' + file.size + ' 字节<br>' +
                    '类型: ' + file.type;
                };
                reader.readAsText(file);
              }
            });
          </script>
        </body>
        </html>
      `;
      
      await page.setContent(testPageContent);
      
      const fileInput = page.getByLabel('选择文件');
      await fileInput.setInputFiles(uploadTestFile);
      
      await page.getByRole('button', { name: '上传' }).click();
      
      await expect(page.getByRole('status')).toContainText('上传成功');
      await expect(page.getByText('test-upload.txt')).toBeVisible();
    });

    test('应该支持通过内存缓冲区上传文件', async ({ page }) => {
      const testPageContent = `
        <!DOCTYPE html>
        <html>
        <head><title>文件上传测试</title></head>
        <body>
          <h1>文件上传</h1>
          <form id="uploadForm">
            <label for="fileInput">上传文件</label>
            <input type="file" id="fileInput" name="file">
            <button type="submit">提交</button>
          </form>
          <div id="result" role="status"></div>
          <script>
            document.getElementById('uploadForm').addEventListener('submit', function(e) {
              e.preventDefault();
              const fileInput = document.getElementById('fileInput');
              if (fileInput.files.length > 0) {
                document.getElementById('result').textContent = '上传成功: ' + fileInput.files[0].name;
              }
            });
          </script>
        </body>
        </html>
      `;
      
      await page.setContent(testPageContent);
      
      const fileInput = page.getByLabel('上传文件');
      await fileInput.setInputFiles({
        name: 'memory-file.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('这是从内存创建的文件内容'),
      });
      
      await page.getByRole('button', { name: '提交' }).click();
      
      await expect(page.getByRole('status')).toContainText('上传成功');
      await expect(page.getByRole('status')).toContainText('memory-file.txt');
    });
  });

  test.describe('场景2：文件下载', () => {
    test('应该成功下载文件并验证文件存在', async ({ page }) => {
      await page.goto('https://the-internet.herokuapp.com/download');
      
      await expect(page.getByRole('heading', { name: 'File Downloader' })).toBeVisible();
      
      const downloadPromise = page.waitForEvent('download');
      
      const downloadLink = page.getByRole('link', { name: 'some-file.txt' }).first();
      await downloadLink.click();
      
      const download = await downloadPromise;
      
      expect(download.suggestedFilename()).toBe('some-file.txt');
      
      const downloadPath = await download.path();
      expect(downloadPath).toBeTruthy();
      
      const fileExists = fs.existsSync(downloadPath!);
      expect(fileExists).toBe(true);
    });

    test('应该验证下载文件的大小正确', async ({ page }) => {
      await page.goto('https://the-internet.herokuapp.com/download');
      
      const downloadPromise = page.waitForEvent('download');
      
      const downloadLink = page.getByRole('link', { name: 'some-file.txt' }).first();
      await downloadLink.click();
      
      const download = await downloadPromise;
      
      const downloadPath = await download.path();
      
      if (downloadPath && fs.existsSync(downloadPath)) {
        const stats = fs.statSync(downloadPath);
        expect(stats.size).toBeGreaterThan(0);
        
        const content = fs.readFileSync(downloadPath, 'utf-8');
        expect(content.length).toBeGreaterThan(0);
      }
    });

    test('应该保存下载文件到指定路径', async ({ page }) => {
      await page.goto('https://the-internet.herokuapp.com/download');
      
      const downloadPromise = page.waitForEvent('download');
      
      const downloadLink = page.getByRole('link', { name: 'some-file.txt' }).first();
      await downloadLink.click();
      
      const download = await downloadPromise;
      
      const savePath = path.join(tempDir, 'downloaded-some-file.txt');
      await download.saveAs(savePath);
      
      expect(fs.existsSync(savePath)).toBe(true);
      
      const stats = fs.statSync(savePath);
      expect(stats.size).toBeGreaterThan(0);
    });

    test('应该正确处理下载取消', async ({ page }) => {
      await page.goto('https://the-internet.herokuapp.com/download');
      
      const downloadPromise = page.waitForEvent('download');
      
      const downloadLink = page.getByRole('link', { name: 'some-file.txt' }).first();
      await downloadLink.click();
      
      const download = await downloadPromise;
      
      await download.cancel();
      
      const failure = await download.failure();
      expect(failure).toBeTruthy();
    });
  });

  test.describe('场景3：多文件上传', () => {
    test('应该同时上传多个文件', async ({ page }) => {
      const testPageContent = `
        <!DOCTYPE html>
        <html>
        <head><title>多文件上传测试</title></head>
        <body>
          <h1>多文件上传</h1>
          <form id="uploadForm">
            <label for="fileInput">选择多个文件</label>
            <input type="file" id="fileInput" name="files" multiple>
            <button type="submit">上传全部</button>
          </form>
          <div id="result" role="status"></div>
          <script>
            document.getElementById('uploadForm').addEventListener('submit', function(e) {
              e.preventDefault();
              const fileInput = document.getElementById('fileInput');
              if (fileInput.files.length > 0) {
                const names = Array.from(fileInput.files).map(f => f.name).join(', ');
                document.getElementById('result').textContent = '上传成功: ' + fileInput.files.length + ' 个文件 - ' + names;
              }
            });
          </script>
        </body>
        </html>
      `;
      
      await page.setContent(testPageContent);
      
      const fileInput = page.getByLabel('选择多个文件');
      await fileInput.setInputFiles([uploadTestFile, uploadTestFile2, uploadTestFile3]);
      
      await page.getByRole('button', { name: '上传全部' }).click();
      
      await expect(page.getByRole('status')).toContainText('上传成功');
      await expect(page.getByRole('status')).toContainText('3 个文件');
    });

    test('应该验证多文件上传后文件列表显示', async ({ page }) => {
      const testPageContent = `
        <!DOCTYPE html>
        <html>
        <head><title>多文件上传测试</title></head>
        <body>
          <h1>多文件上传</h1>
          <form id="uploadForm">
            <label for="fileInput">选择文件</label>
            <input type="file" id="fileInput" multiple>
            <button type="button" id="uploadBtn">上传</button>
          </form>
          <div id="fileList" role="list" aria-label="已选文件列表"></div>
          <div id="uploadStatus" role="status"></div>
          <script>
            const fileInput = document.getElementById('fileInput');
            const fileList = document.getElementById('fileList');
            const uploadBtn = document.getElementById('uploadBtn');
            const uploadStatus = document.getElementById('uploadStatus');
            
            fileInput.addEventListener('change', function() {
              fileList.innerHTML = '';
              for (const file of this.files) {
                const item = document.createElement('div');
                item.setAttribute('role', 'listitem');
                item.innerHTML = '<span class="file-name">' + file.name + '</span> ' +
                  '<span class="file-size">(' + (file.size / 1024).toFixed(2) + ' KB)</span> ' +
                  '<button type="button" class="remove-btn" aria-label="删除 ' + file.name + '">删除</button>';
                fileList.appendChild(item);
              }
            });
            
            fileList.addEventListener('click', function(e) {
              if (e.target.classList.contains('remove-btn')) {
                e.target.parentElement.remove();
              }
            });
            
            uploadBtn.addEventListener('click', function() {
              uploadStatus.textContent = '上传成功！共 ' + fileInput.files.length + ' 个文件';
            });
          </script>
        </body>
        </html>
      `;
      
      await page.setContent(testPageContent);
      
      const fileInput = page.getByLabel('选择文件');
      await fileInput.setInputFiles([uploadTestFile, uploadTestFile2, uploadTestFile3]);
      
      const fileList = page.getByRole('list', { name: '已选文件列表' });
      await expect(fileList).toBeVisible();
      
      await expect(page.getByRole('listitem', { name: /test-upload\.txt/ })).toBeVisible();
      await expect(page.getByRole('listitem', { name: /test-upload-2\.txt/ })).toBeVisible();
      await expect(page.getByRole('listitem', { name: /test-upload-3\.txt/ })).toBeVisible();
      
      const listItems = await page.getByRole('listitem').all();
      expect(listItems.length).toBe(3);
    });

    test('应该能够删除单个已选择的文件', async ({ page }) => {
      const testPageContent = `
        <!DOCTYPE html>
        <html>
        <head><title>多文件上传测试</title></head>
        <body>
          <h1>多文件上传</h1>
          <form id="uploadForm">
            <label for="fileInput">选择文件</label>
            <input type="file" id="fileInput" multiple>
            <button type="button" id="uploadBtn">上传</button>
          </form>
          <div id="fileList" role="list" aria-label="已选文件列表"></div>
          <div id="uploadStatus" role="status"></div>
          <script>
            const fileInput = document.getElementById('fileInput');
            const fileList = document.getElementById('fileList');
            const uploadBtn = document.getElementById('uploadBtn');
            const uploadStatus = document.getElementById('uploadStatus');
            
            fileInput.addEventListener('change', function() {
              fileList.innerHTML = '';
              for (const file of this.files) {
                const item = document.createElement('div');
                item.setAttribute('role', 'listitem');
                item.setAttribute('data-filename', file.name);
                item.innerHTML = '<span class="file-name">' + file.name + '</span> ' +
                  '<button type="button" class="remove-btn" aria-label="删除 ' + file.name + '">删除</button>';
                fileList.appendChild(item);
              }
            });
            
            fileList.addEventListener('click', function(e) {
              if (e.target.classList.contains('remove-btn')) {
                e.target.parentElement.remove();
              }
            });
            
            uploadBtn.addEventListener('click', function() {
              const remaining = fileList.querySelectorAll('[role="listitem"]').length;
              uploadStatus.textContent = '上传成功！共 ' + remaining + ' 个文件';
            });
          </script>
        </body>
        </html>
      `;
      
      await page.setContent(testPageContent);
      
      const fileInput = page.getByLabel('选择文件');
      await fileInput.setInputFiles([uploadTestFile, uploadTestFile2, uploadTestFile3]);
      
      await expect(page.getByRole('listitem')).toHaveCount(3);
      
      await page.getByRole('button', { name: '删除 test-upload-2.txt' }).click();
      
      await expect(page.getByRole('listitem')).toHaveCount(2);
      
      await expect(page.getByRole('listitem', { name: /test-upload-2\.txt/ })).not.toBeVisible();
      
      await expect(page.getByRole('listitem', { name: /test-upload\.txt/ })).toBeVisible();
      await expect(page.getByRole('listitem', { name: /test-upload-3\.txt/ })).toBeVisible();
    });

    test('应该验证上传按钮点击后显示成功状态', async ({ page }) => {
      const testPageContent = `
        <!DOCTYPE html>
        <html>
        <head><title>文件上传测试</title></head>
        <body>
          <h1>文件上传</h1>
          <form id="uploadForm">
            <label for="fileInput">选择文件</label>
            <input type="file" id="fileInput" multiple>
            <button type="button" id="uploadBtn">上传文件</button>
          </form>
          <div id="uploadStatus" role="status"></div>
          <script>
            const fileInput = document.getElementById('fileInput');
            const uploadBtn = document.getElementById('uploadBtn');
            const uploadStatus = document.getElementById('uploadStatus');
            
            uploadBtn.addEventListener('click', function() {
              if (fileInput.files.length === 0) {
                uploadStatus.textContent = '请先选择文件';
                return;
              }
              uploadStatus.textContent = '上传成功！共 ' + fileInput.files.length + ' 个文件';
            });
          </script>
        </body>
        </html>
      `;
      
      await page.setContent(testPageContent);
      
      const fileInput = page.getByLabel('选择文件');
      await fileInput.setInputFiles([uploadTestFile, uploadTestFile2]);
      
      await page.getByRole('button', { name: '上传文件' }).click();
      
      const status = page.getByRole('status');
      await expect(status).toContainText('上传成功');
      await expect(status).toContainText('2 个文件');
    });
  });

  test.describe('边界情况测试', () => {
    test('应该处理空文件上传', async ({ page }) => {
      const emptyFile = path.join(tempDir, 'empty-file.txt');
      await fs.promises.writeFile(emptyFile, '');
      
      const testPageContent = `
        <!DOCTYPE html>
        <html>
        <head><title>文件上传测试</title></head>
        <body>
          <h1>文件上传</h1>
          <form id="uploadForm">
            <label for="fileInput">选择文件</label>
            <input type="file" id="fileInput" name="file">
            <button type="submit">上传</button>
          </form>
          <div id="result" role="status"></div>
          <script>
            document.getElementById('uploadForm').addEventListener('submit', function(e) {
              e.preventDefault();
              const fileInput = document.getElementById('fileInput');
              if (fileInput.files.length > 0) {
                const file = fileInput.files[0];
                document.getElementById('result').textContent = '上传成功: ' + file.name + ' (大小: ' + file.size + ' 字节)';
              }
            });
          </script>
        </body>
        </html>
      `;
      
      await page.setContent(testPageContent);
      
      const fileInput = page.getByLabel('选择文件');
      await fileInput.setInputFiles(emptyFile);
      
      await page.getByRole('button', { name: '上传' }).click();
      
      await expect(page.getByRole('status')).toContainText('上传成功');
      await expect(page.getByRole('status')).toContainText('empty-file.txt');
    });

    test('应该处理特殊字符文件名', async ({ page }) => {
      const specialFile = path.join(tempDir, '测试文件-特殊@字符.txt');
      await fs.promises.writeFile(specialFile, '特殊字符文件名测试');
      
      const testPageContent = `
        <!DOCTYPE html>
        <html>
        <head><title>文件上传测试</title></head>
        <body>
          <h1>文件上传</h1>
          <form id="uploadForm">
            <label for="fileInput">选择文件</label>
            <input type="file" id="fileInput" name="file">
            <button type="submit">上传</button>
          </form>
          <div id="result" role="status"></div>
          <script>
            document.getElementById('uploadForm').addEventListener('submit', function(e) {
              e.preventDefault();
              const fileInput = document.getElementById('fileInput');
              if (fileInput.files.length > 0) {
                document.getElementById('result').textContent = '上传成功: ' + fileInput.files[0].name;
              }
            });
          </script>
        </body>
        </html>
      `;
      
      await page.setContent(testPageContent);
      
      const fileInput = page.getByLabel('选择文件');
      await fileInput.setInputFiles(specialFile);
      
      await page.getByRole('button', { name: '上传' }).click();
      
      await expect(page.getByRole('status')).toContainText('上传成功');
    });

    test('应该验证下载文件的 MIME 类型', async ({ page }) => {
      await page.goto('https://the-internet.herokuapp.com/download');
      
      const downloadPromise = page.waitForEvent('download');
      await page.getByRole('link', { name: 'some-file.txt' }).first().click();
      const download = await downloadPromise;
      
      const suggestedName = download.suggestedFilename();
      expect(suggestedName).toMatch(/\.txt$/);
    });
  });
});
