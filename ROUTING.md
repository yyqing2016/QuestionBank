# 路由配置说明

## 安装依赖

首先需要安装 `react-router-dom`：

```bash
npm install react-router-dom
```

## 路由配置

项目已配置以下路由：

### 1. 默认路由 `/`
- 自动重定向到 `/payment`

### 2. 微信支付页面 `/payment`
- 组件：`WeChatPayment`
- 访问地址：`http://localhost:5173/payment` 或 `https://your-domain.com/payment`
- 功能：原有的微信支付功能

### 3. 在线支付页面 `/pay-online`
- 组件：`PayOnline`
- 访问地址：`http://localhost:5173/pay-online` 或 `https://your-domain.com/pay-online`
- 功能：新的在线支付功能（复制自 WeChatPayment）

## 访问方式

### 开发环境

1. **微信支付页面**：
   ```
   http://localhost:5173/payment?id=123
   ```

2. **在线支付页面**：
   ```
   http://localhost:5173/pay-online?id=123
   ```

3. **带调试工具**：
   ```
   http://localhost:5173/pay-online?id=123&vconsole=1
   ```

### 生产环境

1. **微信支付页面**：
   ```
   https://your-domain.com/payment?id=123
   ```

2. **在线支付页面**：
   ```
   https://your-domain.com/pay-online?id=123
   ```

## URL 参数说明

- `id`: 设备ID（必需）
- `vconsole`: 是否显示调试工具（值为 `1` 时显示）
- `code`: 微信授权回调的 code（自动处理）
- `state`: 微信授权回调的 state（自动处理）

## 示例

### 访问 PayOnline 页面
```
http://localhost:5173/pay-online?id=12345
```

### 访问 PayOnline 页面（带调试工具）
```
http://localhost:5173/pay-online?id=12345&vconsole=1
```

### 访问原微信支付页面
```
http://localhost:5173/payment?id=12345
```

## 注意事项

1. 两个页面都依赖微信环境，需要在微信浏览器中打开
2. 两个页面共享相同的 localStorage，支付状态会同步
3. 路由使用 BrowserRouter，需要服务器配置支持（生产环境）

## 服务器配置（生产环境）

如果使用 Nginx，需要配置：

```nginx
location / {
  try_files $uri $uri/ /index.html;
}
```

如果使用 Apache，需要配置 `.htaccess`：

```apache
<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteBase /
  RewriteRule ^index\.html$ - [L]
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteRule . /index.html [L]
</IfModule>
```

