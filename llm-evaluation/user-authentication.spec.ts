/**
 * Copyright (c) Microsoft Corporation.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { test, expect, type Page, type Browser, type BrowserContext } from '@playwright/test';

// ============================================
// Test Data
// ============================================

interface UserCredentials {
  username: string;
  password: string;
}

const TEST_USERS: Record<string, UserCredentials> = {
  standard: { username: 'standard_user', password: 'secret_sauce' },
  problem: { username: 'problem_user', password: 'secret_sauce' },
  performance: { username: 'performance_glitch_user', password: 'secret_sauce' },
};

const INVALID_CREDENTIALS: UserCredentials = {
  username: 'standard_user',
  password: 'wrong_password',
};

// ============================================
// Page Object Model - LoginPage
// ============================================

class LoginPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async goto(): Promise<void> {
    await this.page.goto('/');
  }

  async fillUsername(username: string): Promise<void> {
    await this.page.getByPlaceholder('Username').fill(username);
  }

  async fillPassword(password: string): Promise<void> {
    await this.page.getByPlaceholder('Password').fill(password);
  }

  async clickLoginButton(): Promise<void> {
    await this.page.getByRole('button', { name: 'Login' }).click();
  }

  async login(credentials: UserCredentials): Promise<void> {
    await this.fillUsername(credentials.username);
    await this.fillPassword(credentials.password);
    await this.clickLoginButton();
  }

  async getErrorMessage(): Promise<string | null> {
    const errorElement = this.page.getByRole('heading', { name: /Epic sadface/i });
    if (await errorElement.isVisible().catch(() => false)) {
      return errorElement.textContent();
    }
    return null;
  }

  async isErrorVisible(): Promise<boolean> {
    return this.page.getByRole('heading', { name: /Epic sadface/i }).isVisible().catch(() => false);
  }

  async isLoginFormVisible(): Promise<boolean> {
    return this.page.getByPlaceholder('Username').isVisible().catch(() => false);
  }
}

// ============================================
// Page Object Model - InventoryPage
// ============================================

class InventoryPage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async isVisible(): Promise<boolean> {
    return this.page.getByText('Products').isVisible().catch(() => false);
  }

  async getPageTitle(): Promise<string | null> {
    return this.page.getByText('Products').textContent();
  }

  async clickMenuButton(): Promise<void> {
    await this.page.getByRole('button', { name: 'Open Menu' }).click();
  }

  async clickLogoutLink(): Promise<void> {
    await this.page.getByRole('link', { name: 'Logout' }).click();
  }

  async logout(): Promise<void> {
    await this.clickMenuButton();
    await this.clickLogoutLink();
  }

  async getInventoryItemsCount(): Promise<number> {
    return this.page.getByText('Add to cart').count();
  }

  async isShoppingCartVisible(): Promise<boolean> {
    return this.page.getByRole('link', { name: 'Shopping Cart' }).isVisible().catch(() => false);
  }
}

// ============================================
// Test Suite
// ============================================

test.describe('User Authentication', () => {
  let browser: Browser;

  test.beforeAll(async ({ browser: b }) => {
    browser = b;
  });

  test.describe('Login Scenarios', () => {
    test('should login with valid credentials and display inventory page', async ({ page }) => {
      try {
        const loginPage = new LoginPage(page);
        const inventoryPage = new InventoryPage(page);

        await test.step('Navigate to login page', async () => {
          await loginPage.goto();
          await expect(page.getByPlaceholder('Username')).toBeVisible();
        });

        await test.step('Fill in valid credentials', async () => {
          await loginPage.login(TEST_USERS.standard);
        });

        await test.step('Verify successful navigation to inventory page', async () => {
          await expect(page).toHaveURL(/.*inventory.html/);
          await expect(page.getByText('Products')).toBeVisible();
        });

        await test.step('Verify inventory items are displayed', async () => {
          const itemCount = await inventoryPage.getInventoryItemsCount();
          expect(itemCount).toBeGreaterThan(0);
          await expect(page.getByRole('link', { name: 'Shopping Cart' })).toBeVisible();
        });
      } catch (error) {
        console.error('Login test failed:', error);
        throw error;
      }
    });

    test('should display error message with invalid credentials', async ({ page }) => {
      try {
        const loginPage = new LoginPage(page);

        await test.step('Navigate to login page', async () => {
          await loginPage.goto();
          await expect(page.getByPlaceholder('Username')).toBeVisible();
        });

        await test.step('Fill in invalid credentials', async () => {
          await loginPage.login(INVALID_CREDENTIALS);
        });

        await test.step('Verify error message is displayed', async () => {
          await expect(page.getByRole('heading', { name: /Epic sadface/i })).toBeVisible();
          const errorText = await loginPage.getErrorMessage();
          expect(errorText).toContain('Username and password do not match');
        });

        await test.step('Verify user remains on login page', async () => {
          await expect(page).toHaveURL(/\/$/);
          await expect(page.getByPlaceholder('Username')).toBeVisible();
        });
      } catch (error) {
        console.error('Invalid login test failed:', error);
        throw error;
      }
    });
  });

  test.describe('Logout Scenarios', () => {
    test('should logout successfully and redirect to login page', async ({ page }) => {
      try {
        const loginPage = new LoginPage(page);
        const inventoryPage = new InventoryPage(page);

        await test.step('Login first', async () => {
          await loginPage.goto();
          await loginPage.login(TEST_USERS.standard);
          await expect(page.getByText('Products')).toBeVisible();
        });

        await test.step('Click menu button to open navigation', async () => {
          await inventoryPage.clickMenuButton();
          await expect(page.getByRole('link', { name: 'Logout' })).toBeVisible();
        });

        await test.step('Click logout link', async () => {
          await inventoryPage.clickLogoutLink();
        });

        await test.step('Verify redirect to login page', async () => {
          await expect(page).toHaveURL(/\/$/);
          await expect(page.getByPlaceholder('Username')).toBeVisible();
          await expect(page.getByPlaceholder('Password')).toBeVisible();
          await expect(page.getByRole('button', { name: 'Login' })).toBeVisible();
        });
      } catch (error) {
        console.error('Logout test failed:', error);
        throw error;
      }
    });
  });

  test.describe('Multi-User Session Isolation', () => {
    test('should maintain independent sessions for multiple users', async () => {
      const contexts: BrowserContext[] = [];

      try {
        const userSessions = [
          { user: TEST_USERS.standard, name: 'standard_user' },
          { user: TEST_USERS.problem, name: 'problem_user' },
          { user: TEST_USERS.performance, name: 'performance_glitch_user' },
        ];

        const sessions: Array<{ context: BrowserContext; page: Page; loginPage: LoginPage; inventoryPage: InventoryPage }> = [];

        await test.step('Create independent browser contexts for each user', async () => {
          for (let i = 0; i < userSessions.length; i++) {
            const context = await browser.newContext();
            contexts.push(context);
            const page = await context.newPage();
            const loginPage = new LoginPage(page);
            const inventoryPage = new InventoryPage(page);
            sessions.push({ context, page, loginPage, inventoryPage });
          }
        });

        await test.step('Login each user in their own context', async () => {
          for (let i = 0; i < sessions.length; i++) {
            const { page, loginPage } = sessions[i];
            const { user, name } = userSessions[i];

            await test.step(`Login ${name}`, async () => {
              await loginPage.goto();
              await loginPage.login(user);
              await expect(page.getByText('Products')).toBeVisible();
              await expect(page).toHaveURL(/.*inventory.html/);
            });
          }
        });

        await test.step('Verify session isolation - each user has independent session', async () => {
          for (const { page } of sessions) {
            await expect(page.getByText('Products')).toBeVisible();
            await expect(page.getByRole('link', { name: 'Shopping Cart' })).toBeVisible();
          }
        });

        await test.step('Logout one user and verify others remain logged in', async () => {
          await sessions[0].inventoryPage.logout();
          await expect(sessions[0].page.getByPlaceholder('Username')).toBeVisible();

          // Verify other users are still logged in
          for (let i = 1; i < sessions.length; i++) {
            await expect(sessions[i].page.getByText('Products')).toBeVisible();
          }
        });
      } catch (error) {
        console.error('Multi-user session test failed:', error);
        throw error;
      } finally {
        await test.step('Cleanup: close all contexts', async () => {
          for (const context of contexts) {
            await context.close();
          }
        });
      }
    });
  });

  test.describe('User Registration Flow', () => {
    test('should simulate new user registration via standard login flow', async ({ page }) => {
      try {
        const loginPage = new LoginPage(page);
        const inventoryPage = new InventoryPage(page);

        // Note: saucedemo.com does not have actual registration
        // We simulate the flow by using a pre-configured user as "newly registered"
        const newUserCredentials = TEST_USERS.standard;

        await test.step('Navigate to login page (simulating post-registration redirect)', async () => {
          await loginPage.goto();
          await expect(page.getByPlaceholder('Username')).toBeVisible();
        });

        await test.step('Login with newly "registered" user credentials', async () => {
          await loginPage.login(newUserCredentials);
        });

        await test.step('Verify automatic redirect to inventory after login', async () => {
          await expect(page).toHaveURL(/.*inventory.html/);
          await expect(page.getByText('Products')).toBeVisible();
        });

        await test.step('Verify user has access to full application features', async () => {
          await expect(page.getByRole('link', { name: 'Shopping Cart' })).toBeVisible();
          const itemCount = await inventoryPage.getInventoryItemsCount();
          expect(itemCount).toBeGreaterThan(0);
        });
      } catch (error) {
        console.error('Registration flow test failed:', error);
        throw error;
      }
    });
  });

  test.describe('Concurrent Login Scenarios', () => {
    test('should handle multiple simultaneous login requests', async () => {
      const contexts: BrowserContext[] = [];

      try {
        const concurrentUsers = [
          { user: TEST_USERS.standard, name: 'user1' },
          { user: TEST_USERS.problem, name: 'user2' },
          { user: TEST_USERS.performance, name: 'user3' },
        ];

        const sessions: Array<{ context: BrowserContext; page: Page; loginPage: LoginPage }> = [];

        await test.step('Create multiple browser contexts', async () => {
          for (let i = 0; i < concurrentUsers.length; i++) {
            const context = await browser.newContext();
            contexts.push(context);
            const page = await context.newPage();
            const loginPage = new LoginPage(page);
            sessions.push({ context, page, loginPage });
          }
        });

        await test.step('Navigate all users to login page concurrently', async () => {
          await Promise.all(
            sessions.map(({ loginPage }) => loginPage.goto())
          );
        });

        await test.step('Perform concurrent logins', async () => {
          const loginPromises = sessions.map(({ loginPage, page }, index) =>
            test.step(`Concurrent login for ${concurrentUsers[index].name}`, async () => {
              await loginPage.login(concurrentUsers[index].user);
              await expect(page.getByText('Products')).toBeVisible();
            })
          );

          await Promise.all(loginPromises);
        });

        await test.step('Verify all users successfully logged in', async () => {
          for (const { page } of sessions) {
            await expect(page).toHaveURL(/.*inventory.html/);
            await expect(page.getByText('Products')).toBeVisible();
            await expect(page.getByRole('link', { name: 'Shopping Cart' })).toBeVisible();
          }
        });

        await test.step('Verify session independence after concurrent logins', async () => {
          // Add items to cart for each user independently
          for (let i = 0; i < sessions.length; i++) {
            const { page } = sessions[i];
            const addToCartButtons = page.getByText('Add to cart');
            await addToCartButtons.nth(i).click();
          }

          // Verify each user has different cart state
          for (let i = 0; i < sessions.length; i++) {
            const { page } = sessions[i];
            const cartBadge = page.locator('[data-test="shopping-cart-badge"]');
            await expect(cartBadge).toHaveText('1');
          }
        });
      } catch (error) {
        console.error('Concurrent login test failed:', error);
        throw error;
      } finally {
        await test.step('Cleanup: close all contexts', async () => {
          for (const context of contexts) {
            await context.close();
          }
        });
      }
    });
  });
});
