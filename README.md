# 纸屿 · 照片批量转 PDF

纯前端工具：把多张照片按顺序合并成一个 PDF 文件。**所有照片与 PDF 都在浏览器本地处理，不上传任何服务器。**

## 功能

- 批量导入 JPG / PNG / WebP，最多 100 张，单张最大 30 MB
- 拖拽排序、前移 / 后移、单张旋转、预览大图、删除、清空
- 页面尺寸：A4 / Letter / 匹配照片原始尺寸
- 方向：自动 / 纵向 / 横向
- 缩放：完整显示 / 填满页面
- 页边距：无 / 适中 / 宽
- 画质：40% – 100%
- 自定义 PDF 文件名
- 仅面向 PC 桌面浏览器

## 技术栈

React 19 + TypeScript + Vite 7 + Tailwind CSS，PDF 由 [jsPDF](https://github.com/parallax/jsPDF) 在浏览器内生成（动态导入，不进首屏包体）。

照片处理流程：`URL.createObjectURL` → `Image.decode()` → Canvas 旋转 / 缩放 / 补白底 → JPEG → 写入 PDF。

## 本地运行

```bash
npm install
npm run dev
```

## 构建与发布

```bash
npm run build      # 产物在 dist/
npm run preview    # 本地预览构建结果
```

`dist/` 是纯静态文件，可直接部署到任意静态托管（Vercel、Netlify、GitHub Pages、对象存储、nginx 等）。构建已配置 `base: './'`，支持部署在子路径下。

## 目录结构

```
index.html            页面入口
src/main.tsx          React 挂载
src/App.tsx           全部功能：导入、排序、设置、PDF 渲染与下载
src/App.css           桌面端界面样式
src/index.css         Tailwind 基础层与主题变量
```
