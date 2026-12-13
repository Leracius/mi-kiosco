import { test, expect, type Page } from '@playwright/test'

const service = 'http://127.0.0.1:54399'
const stamp = '2026-01-01T00:00:00Z'
const products = [
  { id: '00000000-0000-4000-8000-000000000001', name: 'Coca-Cola Original', price: 1500, barcode: '7790895000997', category: 'Bebidas', presentation: '500 ml', is_frequent: false, created_at: stamp, updated_at: stamp },
  { id: '00000000-0000-4000-8000-000000000002', name: 'Alfajor Guaymallén', price: 800, barcode: null, category: 'Golosinas', presentation: 'Triple', is_frequent: false, created_at: stamp, updated_at: stamp },
]

async function mockCatalog(page: Page, options: { fail?: () => boolean } = {}) {
  await page.route(`${service}/rest/v1/products**`, async route => {
    const url = new URL(route.request().url())
    if (options.fail?.()) return route.fulfill({ status: 400, json: { message: 'Temporalmente no disponible' } })
    return route.fulfill({ json: url.searchParams.has('id') ? [] : products })
  })
}

test('busca por nombre y muestra el precio en móvil', async ({ page }) => {
  await mockCatalog(page)
  await page.goto('/#productos')
  const catalog = page.getByRole('region', { name: 'Catálogo de productos' })
  await catalog.getByRole('searchbox', { name: 'Nombre o código de barras' }).fill('guaymallen')
  if (process.env.RECORD_DEMO) await page.screenshot({ path: 'docs/catalogo-movil.png' })
  await expect(catalog.getByRole('link', { name: /Alfajor Guaymallén/ })).toBeVisible()
  await expect(catalog.getByText('Coca-Cola Original', { exact: true })).toHaveCount(0)
  await catalog.getByRole('link', { name: /Alfajor Guaymallén/ }).click()
  await expect(page.getByRole('region', { name: 'Producto encontrado' }).getByText(/\$\s*800/)).toBeVisible()
})

test('consulta un código manual y muestra el producto encontrado', async ({ page }) => {
  await mockCatalog(page)
  await page.goto('/#escanear')
  await page.getByRole('button', { name: /ingresar el código manualmente/i }).click()
  await page.getByRole('textbox', { name: 'Código de barras' }).fill('7790895000997')
  await page.locator('form').filter({ has: page.getByRole('textbox', { name: 'Código de barras' }) })
    .getByRole('button', { name: 'Buscar', exact: true }).click()
  const result = page.getByRole('region', { name: 'Producto encontrado' })
  await expect(result.getByText('Coca-Cola Original', { exact: true })).toBeVisible()
  await expect(result.getByText(/\$\s*1\.500/)).toBeVisible()
})

test('reintenta el catálogo después de un error de red', async ({ page }) => {
  let offline = true
  await mockCatalog(page, { fail: () => offline })
  await page.goto('/#productos')
  await expect(page.getByRole('alert')).toContainText('No pudimos cargar el catálogo')
  offline = false
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await expect(page.getByRole('region', { name: 'Catálogo de productos' }).getByRole('link', { name: /Coca-Cola Original/ })).toBeVisible()
})

test('protege la administración cuando se abre un enlace directo sin sesión', async ({ page }) => {
  await mockCatalog(page)
  await page.goto('/#agregar')
  await expect(page.getByText('Para modificar el catálogo,')).toBeVisible()
  await page.getByRole('link', { name: 'iniciá sesión como administrador' }).click()
  await expect(page.getByRole('textbox', { name: 'Correo electrónico' })).toBeVisible()
  await expect(page.getByLabel('Contraseña')).toBeVisible()
})

test('demostración de administración con datos ficticios', async ({ page }) => {
  const created = { ...products[0], id: '00000000-0000-4000-8000-000000000003', name: 'Agua de ejemplo', barcode: null, price: 1200 }
  const user = { id: '00000000-0000-4000-8000-000000000004', aud: 'authenticated', role: 'authenticated', email: 'demo@example.invalid', app_metadata: { kiosk_admin: true }, user_metadata: {} }
  await page.route(`${service}/auth/v1/token**`, route => route.fulfill({ json: {
    access_token: 'demo-local-only',
    refresh_token: 'demo-local-only',
    expires_in: 3600,
    token_type: 'bearer',
    user,
  } }))
  await page.route(`${service}/rest/v1/products**`, route => {
    if (route.request().method() === 'POST') {
      expect(route.request().postDataJSON()).toMatchObject({ name: created.name, price: created.price.toFixed(2) })
      return route.fulfill({ status: 201, json: created })
    }
    return route.fulfill({ json: new URL(route.request().url()).searchParams.has('id') ? [] : products })
  })
  await page.goto('/#admin')
  await page.getByRole('textbox', { name: 'Correo electrónico' }).fill(user.email)
  await page.getByLabel('Contraseña').fill('demo-ficticia')
  await page.getByRole('button', { name: 'Iniciar sesión' }).click()
  await expect(page.getByText('Sesión de administración activa.')).toBeVisible()

  await page.goto('/#agregar')
  await page.getByLabel('Nombre del producto').fill(created.name)
  await page.getByRole('textbox', { name: /Precio de venta/ }).fill('1200')
  if (process.env.RECORD_DEMO) await page.waitForTimeout(1200)
  await page.getByRole('button', { name: /guardar/i }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Producto agregado.' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Agua de ejemplo/ })).toBeVisible()
  if (process.env.RECORD_DEMO) await page.waitForTimeout(1600)
})
