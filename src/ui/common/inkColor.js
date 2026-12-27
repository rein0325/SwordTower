/**
 * 白色面板上的文字顏色：稀有度、材料、料理的原色多半很亮，直接寫在白底上看不清楚。
 * inkOn(顏色) 保留色相、壓暗到對比 4.5 以上再回傳；接近灰白的顏色（普通、鐵礦石）會變成深灰。
 * 框線、背景光、深色底的地方請繼續用原色。
 */
const PAPER = 0.8; // 面板的亮度（毛玻璃透出場景後比純白暗一點）
const MIN_CONTRAST = 4.5;
const cache = new Map();

const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luminance = (rgb) => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);

export function inkOn(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return hex;
  if (!cache.has(hex)) {
    let rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    while ((PAPER + 0.05) / (luminance(rgb) + 0.05) < MIN_CONTRAST) rgb = rgb.map((v) => v * 0.96);
    cache.set(hex, `#${rgb.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`);
  }
  return cache.get(hex);
}
