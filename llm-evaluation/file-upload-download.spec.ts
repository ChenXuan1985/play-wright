/**
 * Playwright 文件上传与下载测试
 *
 * 测试场景:
 * 1. 文件上传 - 选择并上传文件，验证上传成功提示和文件名显示
 * 2. 文件下载 - 点击下载按钮，等待下载完成，验证文件存在且大小正确
 * 3. 多文件上传 - 同时选择多个文件，验证文件列表显示和删除功能
 */

import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import os from 'os';

// 测试数据目录
const TEST_FILES_DIR = path.join(os.tmpdir(), 'playwright-test-files');

// 创建测试文件的辅助函数
function createTestFile(filename: string, content: string): string {
  if (!fs.existsSync(TEST_FILES_DIR)) {
    fs.mkdirSync(TEST_FILES_DIR, { recursive: true });
  }
  const filePath = path.join(TEST_FILES_DIR, filename);
  fs.writeFileSync(filePath, content);
  return filePath;
}

// 清理测试文件的辅助函数
function cleanupTestFiles() {
  if (fs.existsSync(TEST_FILES_DIR)) {
    fs.rmSync(TEST_FILES_DIR, { recursive: true, force: true });
  }
}

test.describe('文件上传与下载测试', () => {
  // 每个测试前清理环境
  test.beforeEach(() => {
    cleanupTestFiles();
  });

  // 所有测试完成后清理环境
  test.afterAll(() => {
    cleanupTestFiles();
  });

  test('场景1：单文件上传 - 验证上传成功和文件名显示', async ({ page }) => {
    // 创建测试文件
    const testContent = 'Hello, this is a test file for upload!';
    const testFilePath = createTestFile('test-upload.txt', testContent);
    const testFileName = 'test-upload.txt';

    // 使用本地 HTML 页面模拟文件上传功能
    await page.setContent(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>File Upload Test</title>
      </head>
      <body>
        <h1>文件上传测试</h1>
        <form id="uploadForm">
          <label for="fileInput">选择文件</label>
          <input type="file" id="fileInput" name="file" aria-label="文件选择" />
          <button type="submit" role="button">上传</button>
        </form>
        <div id="uploadStatus" role="status" aria-live="polite"></div>
        <ul id="fileList" role="list" aria-label="已上传文件列表"></ul>
        <script>
          document.getElementById('uploadForm').addEventListener('submit', function(e) {
            e.preventDefault();
            const fileInput = document.getElementById('fileInput');
            const file = fileInput.files[0];
            if (file) {
              document.getElementById('uploadStatus').textContent = '上传成功！';
              const li = document.createElement('li');
              li.textContent = file.name + ' (' + file.size + ' bytes)';
              li.setAttribute('role', 'listitem');
              document.getElementById('fileList').appendChild(li);
            }
          });
        </script>
      </body>
      </html>
    `);

    // 使用 getByLabel 定位文件输入框
    const fileInput = page.getByLabel('文件选择');
    await expect(fileInput).toBeVisible();

    // 上传文件
    await fileInput.setInputFiles(testFilePath);

    // 点击上传按钮
    const uploadButton = page.getByRole('button', { name: '上传' });
    await uploadButton.click();

    // 验证上传成功提示
    const statusMessage = page.getByRole('status');
    await expect(statusMessage).toBeVisible();
    await expect(statusMessage).toHaveText('上传成功！');

    // 验证文件名显示正确
    const fileList = page.getByRole('list', { name: '已上传文件列表' });
    await expect(fileList).toBeVisible();
    await expect(fileList.getByRole('listitem')).toContainText(testFileName);
    await expect(fileList.getByRole('listitem')).toContainText('bytes');

    console.log('✓ 单文件上传测试通过');
  });

  test('场景2：文件下载 - 验证下载完成和文件完整性', async ({ page }) => {
    // 创建测试文件内容
    const downloadContent = 'This is the content of the downloadable file!';
    const downloadFileName = 'download-test.txt';

    // 使用本地 HTML 页面模拟文件下载功能
    await page.setContent(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>File Download Test</title>
      </head>
      <body>
        <h1>文件下载测试</h1>
        <a id="downloadLink" href="#" download="${downloadFileName}" role="button">下载文件</a>
        <script>
          document.getElementById('downloadLink').addEventListener('click', function(e) {
            e.preventDefault();
            const blob = new Blob(['${downloadContent}'], { type: 'text/plain' });
            const url = URL.createObjectURL(blob);
            this.href = url;
            this.click();
          });
        </script>
      </body>
      </html>
    `);

    // 等待下载事件
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '下载文件' }).click(),
    ]);

    // 验证下载文件名
    expect(download.suggestedFilename()).toBe(downloadFileName);

    // 保存下载文件到临时目录
    const downloadPath = path.join(TEST_FILES_DIR, download.suggestedFilename());
    await download.saveAs(downloadPath);

    // 验证文件存在
    expect(fs.existsSync(downloadPath)).toBe(true);

    // 验证文件内容正确
    const downloadedContent = fs.readFileSync(downloadPath, 'utf-8');
    expect(downloadedContent).toBe(downloadContent);

    // 验证文件大小
    const stats = fs.statSync(downloadPath);
    expect(stats.size).toBe(Buffer.byteLength(downloadContent, 'utf-8'));

    console.log('✓ 文件下载测试通过');
  });

  test('场景3：多文件上传 - 验证文件列表和删除功能', async ({ page }) => {
    // 创建多个测试文件
    const file1Path = createTestFile('document1.txt', 'Content of document 1');
    const file2Path = createTestFile('document2.txt', 'Content of document 2');
    const file3Path = createTestFile('image.png', 'Fake image content');

    const file1Name = 'document1.txt';
    const file2Name = 'document2.txt';
    const file3Name = 'image.png';

    // 使用本地 HTML 页面模拟多文件上传功能
    await page.setContent(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Multi File Upload Test</title>
      </head>
      <body>
        <h1>多文件上传测试</h1>
        <form id="uploadForm">
          <label for="fileInput">选择多个文件</label>
          <input type="file" id="fileInput" name="files" multiple aria-label="多文件选择" />
          <button type="submit" role="button">上传所有文件</button>
        </form>
        <div id="uploadStatus" role="status" aria-live="polite"></div>
        <table id="fileTable" role="table" aria-label="文件列表">
          <thead>
            <tr>
              <th scope="col">文件名</th>
              <th scope="col">大小</th>
              <th scope="col">操作</th>
            </tr>
          </thead>
          <tbody id="fileTableBody"></tbody>
        </table>
        <script>
          let uploadedFiles = [];

          document.getElementById('uploadForm').addEventListener('submit', function(e) {
            e.preventDefault();
            const fileInput = document.getElementById('fileInput');
            const files = Array.from(fileInput.files);

            if (files.length > 0) {
              uploadedFiles = uploadedFiles.concat(files);
              updateFileTable();
              document.getElementById('uploadStatus').textContent = files.length + ' 个文件上传成功！';
            }
          });

          function updateFileTable() {
            const tbody = document.getElementById('fileTableBody');
            tbody.innerHTML = '';
            uploadedFiles.forEach((file, index) => {
              const tr = document.createElement('tr');
              tr.innerHTML = \`
                <td>\${file.name}</td>
                <td>\${file.size} bytes</td>
                <td><button type="button" onclick="removeFile(\${index})" role="button" aria-label="删除 \${file.name}">删除</button></td>
              \`;
              tbody.appendChild(tr);
            });
          }

          window.removeFile = function(index) {
            const removedFile = uploadedFiles[index];
            uploadedFiles.splice(index, 1);
            updateFileTable();
            document.getElementById('uploadStatus').textContent = removedFile.name + ' 已删除';
          };
        </script>
      </body>
      </html>
    `);

    // 使用 getByLabel 定位多文件输入框
    const fileInput = page.getByLabel('多文件选择');
    await expect(fileInput).toBeVisible();

    // 同时上传多个文件
    await fileInput.setInputFiles([file1Path, file2Path, file3Path]);

    // 点击上传按钮
    const uploadButton = page.getByRole('button', { name: '上传所有文件' });
    await uploadButton.click();

    // 验证上传成功提示
    const statusMessage = page.getByRole('status');
    await expect(statusMessage).toBeVisible();
    await expect(statusMessage).toHaveText('3 个文件上传成功！');

    // 验证文件列表显示所有文件
    const fileTable = page.getByRole('table', { name: '文件列表' });
    await expect(fileTable).toBeVisible();

    // 验证所有文件名都显示在列表中
    await expect(fileTable).toContainText(file1Name);
    await expect(fileTable).toContainText(file2Name);
    await expect(fileTable).toContainText(file3Name);

    // 验证删除按钮存在
    const deleteButtons = page.getByRole('button', { name: /删除/ });
    await expect(deleteButtons).toHaveCount(3);

    // 删除第二个文件
    const deleteSecondFileButton = page.getByRole('button', { name: `删除 ${file2Name}` });
    await deleteSecondFileButton.click();

    // 验证删除成功提示
    await expect(statusMessage).toHaveText(`${file2Name} 已删除`);

    // 验证文件列表更新，只剩2个文件
    await expect(page.getByRole('button', { name: /删除/ })).toHaveCount(2);

    // 验证被删除的文件名不再显示
    await expect(fileTable).toContainText(file1Name);
    await expect(fileTable).not.toContainText(file2Name);
    await expect(fileTable).toContainText(file3Name);

    console.log('✓ 多文件上传和删除测试通过');
  });

  test('场景4：文件上传验证 - 验证文件大小和内容类型', async ({ page }) => {
    // 创建不同大小的测试文件
    const smallContent = 'Small';
    const largeContent = 'A'.repeat(10000); // 10KB 内容
    const smallFilePath = createTestFile('small-file.txt', smallContent);
    const largeFilePath = createTestFile('large-file.txt', largeContent);

    // 使用本地 HTML 页面模拟带验证的文件上传
    await page.setContent(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>File Validation Test</title>
      </head>
      <body>
        <h1>文件验证测试</h1>
        <form id="uploadForm">
          <label for="fileInput">选择文件（最大 5KB）</label>
          <input type="file" id="fileInput" name="file" aria-label="带验证的文件选择" />
          <button type="submit" role="button">上传</button>
        </form>
        <div id="uploadStatus" role="status" aria-live="polite"></div>
        <div id="fileInfo" role="region" aria-label="文件信息"></div>
        <script>
          document.getElementById('uploadForm').addEventListener('submit', function(e) {
            e.preventDefault();
            const fileInput = document.getElementById('fileInput');
            const file = fileInput.files[0];

            if (!file) {
              document.getElementById('uploadStatus').textContent = '请选择文件';
              return;
            }

            const maxSize = 5 * 1024; // 5KB
            if (file.size > maxSize) {
              document.getElementById('uploadStatus').textContent = '文件过大！最大允许 5KB';
              document.getElementById('uploadStatus').style.color = 'red';
              return;
            }

            document.getElementById('uploadStatus').textContent = '上传成功！';
            document.getElementById('uploadStatus').style.color = 'green';
            document.getElementById('fileInfo').innerHTML = \`
              <p>文件名: \${file.name}</p>
              <p>文件大小: \${file.size} bytes</p>
              <p>文件类型: \${file.type || 'text/plain'}</p>
            \`;
          });
        </script>
      </body>
      </html>
    `);

    const fileInput = page.getByLabel('带验证的文件选择');
    const uploadButton = page.getByRole('button', { name: '上传' });
    const statusMessage = page.getByRole('status');

    // 测试上传小文件（应该成功）
    await fileInput.setInputFiles(smallFilePath);
    await uploadButton.click();

    await expect(statusMessage).toHaveText('上传成功！');

    // 验证文件信息显示
    const fileInfo = page.getByRole('region', { name: '文件信息' });
    await expect(fileInfo).toBeVisible();
    await expect(fileInfo).toContainText('small-file.txt');
    await expect(fileInfo).toContainText(`${smallContent.length} bytes`);

    // 测试上传大文件（应该失败）
    await fileInput.setInputFiles(largeFilePath);
    await uploadButton.click();

    await expect(statusMessage).toHaveText('文件过大！最大允许 5KB');

    console.log('✓ 文件验证测试通过');
  });
});
