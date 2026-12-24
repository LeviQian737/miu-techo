# 连接 Google Drive：设置步骤

做完这些，把拿到的「客户端 ID」填进 `app/js/config.js`，App 右上角就会出现云朵按钮，点一下用 Google 账号登录即可开始同步。

全程免费，大约 10 分钟。用你自己要存数据的那个 Google 账号操作。

> **已经做完（2026-11-11）**：项目 `miu-techo`，Drive API 已启用，登录页面为「外部 / 测试」，测试用户是你自己的 Gmail，
> 权限只有 `drive.file`，客户端「Miu Techo web」的 ID 已填进 `app/js/config.js`。下面的步骤留着备查
> （换账号、加测试用户、加新的网址时用）。

## 1. 建一个项目

1. 打开 https://console.cloud.google.com/
2. 左上角项目选择器 → 「新建项目」，名字随便，比如 `miu-techo`，创建。
3. 确认左上角已经切到这个新项目。

## 2. 打开 Google Drive API

1. 打开 https://console.cloud.google.com/apis/library/drive.googleapis.com
2. 点「启用」。

## 3. 设置登录页面（Google Auth Platform）

打开 https://console.cloud.google.com/auth/overview ，点「开始」（旧版界面叫「OAuth 同意屏幕」）。

1. **应用信息**：应用名称填 `Miu 手帳`，用户支持邮箱选你自己。
2. **受众群体**：选「外部」。
3. **联系信息**：填你自己的邮箱。
4. 同意条款，创建。

然后在左边菜单：

- **受众群体（Audience）** → 「测试用户」→ 添加你自己的 Gmail 地址。发布状态保持「测试」就行，只有测试用户能登录。
- **数据访问（Data access）** → 「添加或移除范围」→ 勾选 `.../auth/drive.file`（「查看、修改、创建和删除您通过此应用使用的特定 Google 云端硬盘文件」）→ 更新 → 保存。

`drive.file` 的意思是：App 只能看到它自己建的文件，碰不到你云端硬盘里的其他东西。

## 4. 创建客户端 ID

左边菜单「客户端（Clients）」→「创建客户端」：

1. 应用类型：**Web 应用**。
2. 名称随便。
3. **已获授权的 JavaScript 来源** 加两条：
   - `http://localhost:8420` （在电脑上开发、测试用）
   - `https://leviqian737.github.io` （以后放到 GitHub Pages 用）
4. 「已获授权的重定向 URI」不用填。
5. 创建，复制弹出的「客户端 ID」（形如 `1234567890-abc...apps.googleusercontent.com`）。

## 5. 填进 App

把客户端 ID 发给我，或者自己打开 `app/js/config.js`，填进引号里：

```js
export const GOOGLE_CLIENT_ID = '1234567890-abc...apps.googleusercontent.com';
```

客户端 ID 不是密码，放在公开仓库里没关系。

## 注意

- 只能通过网址打开时同步（`http://localhost:8420` 或以后的 GitHub Pages 网址）。双击本地的 `dist/Miu手帳.html` 不能登录 Google，只存在本机。
- 第一次登录会看到「Google 尚未验证此应用」，因为是你自己建的测试应用：点「继续」即可。
- 登录一次管 1 小时。过期后云朵会变成需要点一下的样子，点一下就续上；期间的记录都先存在本机，不会丢。
