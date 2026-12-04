# 《箱女》显示缩略图

此目录由 `node scripts/optimize-image-assets.mjs` 生成，原始 PNG 和 SVG 仍保留在
各自来源目录。`npm run build` 会先重新生成这里的 WebP，再构建客户端。

- 故事板块和统一眼睛背面：256px 方形 WebP。
- 箱女位置卡额外生成 512px WebP。
- V/P/T 卡：320×480 WebP。
- 长方形板块：640px 宽 WebP；棋子和小标记：128px 宽 WebP。
- `image-manifest.json` 记录来源、输出尺寸和优化前后字节数。
- 显示层通过 `OptimizedImage` 使用缩略图；缩略图缺失或加载失败时回退原始 PNG。
- 卡牌放大检视仍使用原始 1440×2160 PNG，不在打开检视器前请求。

当前清单共 94 个 WebP；不含来源素材、规则数据或 verification 字段。
