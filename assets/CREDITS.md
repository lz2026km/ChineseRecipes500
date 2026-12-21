# 配图版权说明

本目录所有图片均为项目自绘的 SVG 插画，使用菜系主题色 + emoji + 菜名字样生成，未使用第三方摄影素材。

- `dishes/`：每道菜一张封面图，共 955 张，按 `id` 命名
- `categories/`：12 个分类封面
- `eras/`：7 个朝代封面
- `utensils/`：20 个厨具插画

生成脚本：`node scripts/gen_assets.mjs`

版权：© LZ。如需替换为真实摄影图，请将 `recipes_data.json` 中的 `image` 字段改为新路径/URL，并同步更新 `imageCredit`。
